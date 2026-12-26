import { and, eq } from "drizzle-orm";
import { getDb } from "../queries/connection";
import { communicationLogs, integrationLogs, integrations } from "@db/schema";

export type Channel = "sms" | "telegram" | "email" | "internal";

export interface MessageResult {
  status: "sent" | "queued_internal" | "not_configured" | "failed";
  provider: string;
  externalId?: string;
  message: string;
}

async function getIntegration(orgId: number, provider: string) {
  const rows = await getDb()
    .select()
    .from(integrations)
    .where(and(eq(integrations.orgId, orgId), eq(integrations.provider, provider)))
    .limit(1);
  return rows[0] ?? null;
}

async function logIntegration(orgId: number, provider: string, action: string, status: string, reqSummary: string, resSummary: string) {
  await getDb().insert(integrationLogs).values({
    orgId,
    provider,
    action,
    status,
    requestSummary: reqSummary.slice(0, 400),
    responseSummary: resSummary.slice(0, 500),
  });
}

async function logComm(orgId: number, channel: Channel, recipient: string, message: string, provider: string, status: string, externalId?: string, memberId?: number) {
  await getDb().insert(communicationLogs).values({
    orgId,
    channel,
    recipient,
    message: message.slice(0, 2000),
    provider,
    status,
    externalId: externalId ?? null,
    createdByMemberId: memberId ?? null,
  });
}

/**
 * Sends an SMS via the tenant's configured provider (Kavenegar or Melipayamak).
 * Never fakes delivery: without verified API credentials it returns `not_configured`
 * and records that status honestly in communication_logs & integration_logs.
 */
export async function sendSms(orgId: number, recipient: string, message: string, actorMemberId?: number): Promise<MessageResult> {
  const kavenegar = await getIntegration(orgId, "kavenegar");
  const melipayamak = await getIntegration(orgId, "melipayamak");
  const provider = kavenegar?.credentials?.apiKey ? "kavenegar" : melipayamak?.credentials?.username ? "melipayamak" : null;

  if (!provider) {
    const msg = "هیچ سرویس پیامکی فعالی با کلید معتبر پیکربندی نشده است؛ پیامک ارسال نشد.";
    await logComm(orgId, "sms", recipient, message, "none", "not_configured", undefined, actorMemberId);
    return { status: "not_configured", provider: "none", message: msg };
  }

  try {
    if (provider === "kavenegar") {
      const cred = kavenegar!.credentials as { apiKey: string; sender?: string };
      const params = new URLSearchParams({
        receptor: recipient,
        message,
        sender: cred.sender || "10008663",
      });
      const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(cred.apiKey)}/sms/send.json`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
        signal: AbortSignal.timeout(12000),
      });
      const body = (await res.json().catch(() => ({}))) as { return?: { status?: number; message?: string }; entries?: Array<{ messageid?: number }> };
      const ok = res.ok && body.return?.status === 200;
      const status = ok ? "sent" : "failed";
      const externalId = body.entries?.[0]?.messageid ? String(body.entries[0].messageid) : undefined;
      await logComm(orgId, "sms", recipient, message, "kavenegar", status, externalId, actorMemberId);
      await logIntegration(orgId, "kavenegar", "sms.send", status, `to=${recipient}`, body.return?.message || `HTTP ${res.status}`);
      await getDb().update(integrations).set({ status: ok ? "connected" : "error", lastCheckedAt: new Date(), lastError: ok ? null : (body.return?.message || "خطای ارسال") }).where(eq(integrations.id, kavenegar!.id));
      return { status, provider: "kavenegar", externalId, message: ok ? "پیامک با موفقیت ارسال شد." : (body.return?.message || "ارسال پیامک ناموفق بود.") };
    }

    const cred = melipayamak!.credentials as { username: string; password: string; from?: string; sender?: string };
    const senderLine = cred.sender || cred.from || "";
    if (!senderLine) {
      const msg = "شماره خط فرستنده ملی‌پیامک در تنظیمات اتصال وارد نشده است.";
      await logComm(orgId, "sms", recipient, message, "melipayamak", "not_configured", undefined, actorMemberId);
      return { status: "not_configured", provider: "melipayamak", message: msg };
    }
    const res = await fetch("https://rest.payamak-panel.com/api/SendSMS/SendSMS", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: cred.username,
        password: cred.password,
        to: [recipient],
        from: senderLine,
        text: message,
        isFlash: false,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const body = (await res.json().catch(() => ({}))) as { Value?: string | number; StrRetStatus?: string; RetStatus?: number };
    const value = Number(body.Value ?? body.RetStatus ?? 0);
    const ok = res.ok && value > 1000;
    const status = ok ? "sent" : "failed";
    await logComm(orgId, "sms", recipient, message, "melipayamak", status, ok ? String(value) : undefined, actorMemberId);
    await logIntegration(orgId, "melipayamak", "sms.send", status, `to=${recipient}`, JSON.stringify(body).slice(0, 300));
    return { status, provider: "melipayamak", externalId: ok ? String(value) : undefined, message: ok ? "پیامک با موفقیت ارسال شد." : "ارسال پیامک در ملی‌پیامک ناموفق بود." };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "خطای شبکه";
    await logComm(orgId, "sms", recipient, message, provider, "failed", undefined, actorMemberId);
    await logIntegration(orgId, provider, "sms.send", "failed", `to=${recipient}`, msg);
    return { status: "failed", provider, message: `خطا در اتصال به سرویس پیامک: ${msg}` };
  }
}

export async function sendTelegram(orgId: number, chatId: string, message: string, actorMemberId?: number): Promise<MessageResult> {
  const integ = await getIntegration(orgId, "telegram");
  const token = (integ?.credentials as { botToken?: string } | undefined)?.botToken;
  if (!token) {
    const msg = "ربات تلگرام پیکربندی نشده است؛ پیام تلگرامی ارسال نشد. از اعلان داخل سامانه استفاده شد.";
    await logComm(orgId, "telegram", chatId, message, "none", "not_configured", undefined, actorMemberId);
    return { status: "not_configured", provider: "none", message: msg };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: message }),
      signal: AbortSignal.timeout(12000),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: { message_id?: number } };
    const ok = res.ok && Boolean(body.ok);
    const status = ok ? "sent" : "failed";
    await logComm(orgId, "telegram", chatId, message, "telegram", status, body.result?.message_id ? String(body.result.message_id) : undefined, actorMemberId);
    await getDb().update(integrations).set({ status: ok ? "connected" : "error", lastCheckedAt: new Date(), lastError: ok ? null : (body.description || "خطای تلگرام") }).where(eq(integrations.id, integ!.id));
    return { status, provider: "telegram", message: ok ? "پیام تلگرام ارسال شد." : (body.description || "ارسال تلگرام ناموفق بود.") };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "خطای شبکه";
    await logComm(orgId, "telegram", chatId, message, "telegram", "failed", undefined, actorMemberId);
    return { status: "failed", provider: "telegram", message: msg };
  }
}

/** Sends via chosen channel and always returns an honest result. */
export async function sendChannelMessage(
  orgId: number,
  channel: string,
  recipient: string,
  message: string,
  actorMemberId?: number,
): Promise<MessageResult> {
  if (channel === "sms") return sendSms(orgId, recipient, message, actorMemberId);
  if (channel === "telegram") return sendTelegram(orgId, recipient || "me", message, actorMemberId);
  const msg = "ایمیل SMTP پیکربندی نشده است؛ از اعلان داخلی استفاده شد.";
  await logComm(orgId, "email", recipient || "internal", message, "internal", "queued_internal", undefined, actorMemberId);
  return { status: "queued_internal", provider: "internal", message: msg };
}

/** Used by integrations router "Test connection" — performs a real provider verification call. */
export async function verifyProviderCredentials(provider: string, credentials: Record<string, string>): Promise<{ ok: boolean; message: string }> {
  try {
    if (provider === "kavenegar") {
      if (!credentials.apiKey) return { ok: false, message: "کلید API کاوه‌نگار وارد نشده است." };
      const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(credentials.apiKey)}/account/info.json`, { signal: AbortSignal.timeout(10000) });
      const body = (await res.json().catch(() => ({}))) as { return?: { status?: number; message?: string } };
      const ok = res.ok && body.return?.status === 200;
      return { ok, message: ok ? "اتصال به کاوه‌نگار با موفقیت تأیید شد." : (body.return?.message || `پاسخ نامعتبر (HTTP ${res.status})`) };
    }
    if (provider === "melipayamak") {
      if (!credentials.username || !credentials.password) return { ok: false, message: "نام کاربری و رمز ملی‌پیامک الزامی است." };
      const res = await fetch("https://rest.payamak-panel.com/api/SendSMS/GetCredit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: credentials.username, password: credentials.password }),
        signal: AbortSignal.timeout(10000),
      });
      const body = (await res.json().catch(() => ({}))) as { RetStatus?: number; Value?: string | number; StrRetStatus?: string };
      const credit = Number(body.Value ?? -1);
      const ok = res.ok && credit >= 0;
      return { ok, message: ok ? `اتصال تأیید شد. اعتبار فعلی پنل: ${credit.toLocaleString("en-US")}` : (body.StrRetStatus || "اعتبارسنجی ناموفق") };
    }
    if (provider === "telegram") {
      if (!credentials.botToken) return { ok: false, message: "توکن ربات تلگرام الزامی است." };
      const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(credentials.botToken)}/getMe`, { signal: AbortSignal.timeout(10000) });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: { username?: string }; description?: string };
      return { ok: res.ok && Boolean(body.ok), message: body.ok ? `ربات @${body.result?.username} متصل شد.` : (body.description || "توکن نامعتبر است.") };
    }
    return { ok: false, message: "ارائه‌دهنده ناشناخته است." };
  } catch (err) {
    return { ok: false, message: `خطای شبکه در اتصال به ارائه‌دهنده: ${err instanceof Error ? err.message : "نامشخص"}` };
  }
}
