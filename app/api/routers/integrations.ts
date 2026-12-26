import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { createRouter } from "../middleware";
import { getDb } from "../queries/connection";
import {
  apiKeys,
  communicationLogs,
  integrationLogs,
  integrations,
  pushSubscriptions,
  webhookDeliveries,
  webhooks,
} from "@db/schema";
import {
  audit,
  guardPublicDemoMutation,
  tenantInputBase,
  tenantMutation,
  tenantQuery,
} from "../lib-local/tenant";
import { sendChannelMessage, verifyProviderCredentials } from "../lib-local/messaging";
import { randomToken, sha256 } from "../lib-local/security";
import { assertSafeWebhookUrl, postWebhookSafe } from "../lib-local/automation";

export const API_KEY_SCOPES = ["customers:read", "customers:write", "orders:read", "orders:write"] as const;

const PROVIDER_META: Record<
  string,
  {
    name: string;
    category: string;
    description: string;
    fields: { key: string; label: string; secret?: boolean; placeholder?: string; optional?: boolean }[];
  }
> = {
  kavenegar: {
    name: "کاوه‌نگار (پیامک)",
    category: "sms",
    description: "ارسال پیامک تراکنشی و اطلاع‌رسانی با کلید API کاوه‌نگار",
    fields: [
      { key: "apiKey", label: "API Key کاوه‌نگار", secret: true, placeholder: "کلید API از پنل کاوه‌نگار" },
      { key: "sender", label: "شماره خط فرستنده (اختیاری)", placeholder: "10008663", optional: true },
    ],
  },
  melipayamak: {
    name: "ملی‌پیامک (پیامک)",
    category: "sms",
    description: "ارسال پیامک از طریق وب‌سرویس REST ملی‌پیامک",
    fields: [
      { key: "username", label: "نام کاربری پنل", placeholder: "0912xxxxxxx" },
      { key: "password", label: "رمز عبور پنل", secret: true },
      { key: "sender", label: "شماره خط فرستنده پنل شما", placeholder: "مثلاً 5000123456" },
    ],
  },
  telegram: {
    name: "ربات تلگرام",
    category: "messaging",
    description: "ارسال اعلان‌ها و پیام‌های اتوماسیون به کاربران و گروه‌های تلگرامی",
    fields: [{ key: "botToken", label: "توکن ربات تلگرام", secret: true, placeholder: "123456:ABC-DEF..." }],
  },
  zarinpal: {
    name: "زرین‌پال (درگاه پرداخت)",
    category: "payment",
    description: "درگاه پرداخت اشتراک — پیکربندی امن در سطح سرور با متغیر محیطی ZARINPAL_MERCHANT_ID",
    fields: [],
  },
  idpay: {
    name: "آیدی‌پی (درگاه پرداخت)",
    category: "payment",
    description: "درگاه جایگزین پرداخت — پیکربندی امن در سطح سرور با متغیر محیطی IDPAY_API_KEY",
    fields: [],
  },
};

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

export const integrationsRouter = createRouter({
  list: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    const db = getDb();
    const rows = await db.select().from(integrations).where(eq(integrations.orgId, tctx.org.id));
    const canManage = tctx.permissions.includes("integrations.manage") || tctx.permissions.includes("settings.manage");
    const providers = Object.entries(PROVIDER_META).map(([id, meta]) => {
      const row = rows.find((r) => r.provider === id);
      const creds = (row?.credentials ?? {}) as Record<string, string>;
      const masked: Record<string, string> = {};
      for (const f of meta.fields) {
        if (creds[f.key]) masked[f.key] = f.secret ? "••••••••" + creds[f.key].slice(-4) : creds[f.key];
      }
      let serverStatus: string | null = null;
      if (id === "zarinpal") serverStatus = process.env.ZARINPAL_MERCHANT_ID ? "connected" : "not_configured";
      if (id === "idpay") serverStatus = process.env.IDPAY_API_KEY ? "connected" : "not_configured";
      return {
        id,
        ...meta,
        status: meta.fields.length === 0 ? serverStatus ?? "not_configured" : row?.status ?? "not_configured",
        maskedCredentials: masked,
        hasCredentials: Object.keys(creds).length > 0,
        settings: canManage ? ((row?.settings ?? {}) as Record<string, unknown>) : {},
        lastCheckedAt: row?.lastCheckedAt ?? null,
        lastError: canManage ? row?.lastError ?? null : null,
      };
    });
    return { providers, canManage };
  }),

  saveConfig: tenantMutation(
    z.object({
      ...tenantInputBase,
      provider: z.string().min(2).max(40),
      credentials: z.record(z.string(), z.string()),
      settings: z.record(z.string(), z.unknown()).optional(),
    }),
    "integrations.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      const meta = PROVIDER_META[input.provider];
      if (!meta) throw new TRPCError({ code: "BAD_REQUEST", message: "سرویس ناشناخته است." });
      if (meta.fields.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "درگاه‌های پرداخت از طریق متغیرهای محیطی سرور پیکربندی می‌شوند." });
      const db = getDb();
      const existing = await db
        .select()
        .from(integrations)
        .where(and(eq(integrations.orgId, tctx.org.id), eq(integrations.provider, input.provider)))
        .limit(1);
      const mergedCreds: Record<string, string> = { ...((existing[0]?.credentials as Record<string, string>) ?? {}) };
      for (const f of meta.fields) {
        const v = input.credentials[f.key];
        if (v && !v.startsWith("••••")) mergedCreds[f.key] = v.trim();
      }
      for (const k of Object.keys(mergedCreds)) if (!mergedCreds[k]) delete mergedCreds[k];
      const missing = meta.fields.filter((f) => !f.optional && !mergedCreds[f.key]).map((f) => f.label);
      if (missing.length) throw new TRPCError({ code: "BAD_REQUEST", message: `فیلدهای زیر الزامی هستند: ${missing.join("، ")}` });
      const status = "configured_unverified";
      if (existing[0]) {
        await db
          .update(integrations)
          .set({
            credentials: mergedCreds,
            settings: input.settings ?? existing[0].settings,
            status,
            lastError: null,
          })
          .where(and(eq(integrations.id, existing[0].id), eq(integrations.orgId, tctx.org.id)));
      } else {
        await db.insert(integrations).values({
          orgId: tctx.org.id,
          provider: input.provider,
          category: meta.category,
          credentials: mergedCreds,
          settings: input.settings ?? {},
          status,
        });
      }
      await audit(tctx, "integration.config_saved", "integration", input.provider, `ذخیره تنظیمات ${meta.name} (در انتظار آزمایش اتصال)`);
      await logIntegration(tctx.org.id, input.provider, "save_config", "ok", "save config", "stored_unverified");
      return {
        ok: true,
        status,
        message: "تنظیمات ذخیره شد. وضعیت «متصل» فقط پس از موفقیت در «آزمایش اتصال واقعی» ثبت می‌شود.",
      };
    },
  ),

  testConnection: tenantMutation(
    z.object({ ...tenantInputBase, provider: z.string().min(2).max(40) }),
    "integrations.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      const meta = PROVIDER_META[input.provider];
      if (!meta) throw new TRPCError({ code: "BAD_REQUEST", message: "سرویس ناشناخته است." });
      const db = getDb();
      let result: { ok: boolean; message: string };
      if (input.provider === "zarinpal" || input.provider === "idpay") {
        const envOk = input.provider === "zarinpal" ? Boolean(process.env.ZARINPAL_MERCHANT_ID) : Boolean(process.env.IDPAY_API_KEY);
        result = envOk
          ? { ok: true, message: "کلید درگاه در متغیرهای محیطی سرور تنظیم شده است (اعتبار تراکنش واقعی هنگام پرداخت سنجیده می‌شود)." }
          : { ok: false, message: "کلید درگاه در متغیرهای محیطی سرور تنظیم نشده است. تا آن زمان درگاه Sandbox آزمایشی فعال است." };
      } else {
        const row = (
          await db
            .select()
            .from(integrations)
            .where(and(eq(integrations.orgId, tctx.org.id), eq(integrations.provider, input.provider)))
            .limit(1)
        )[0];
        const creds = (row?.credentials ?? {}) as Record<string, string>;
        result = await verifyProviderCredentials(input.provider, creds);
        const status = result.ok ? "connected" : "error";
        await db
          .update(integrations)
          .set({ status, lastCheckedAt: new Date(), lastError: result.ok ? null : result.message })
          .where(and(eq(integrations.orgId, tctx.org.id), eq(integrations.provider, input.provider)));
      }
      await logIntegration(tctx.org.id, input.provider, "test_connection", result.ok ? "ok" : "failed", "verify credentials", result.message);
      return { ok: result.ok, status: result.ok ? "connected" : "error", message: result.message };
    },
  ),

  listApiKeys: tenantQuery(z.object({ ...tenantInputBase }), "integrations.manage", async ({ tctx }) => {
    const db = getDb();
    const rows = await db.select().from(apiKeys).where(eq(apiKeys.orgId, tctx.org.id)).orderBy(desc(apiKeys.id));
    return rows.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: k.scopes,
      lastUsedAt: k.lastUsedAt,
      revokedAt: k.revokedAt,
      createdAt: k.createdAt,
    }));
  }),

  createApiKey: tenantMutation(
    z.object({
      ...tenantInputBase,
      name: z.string().min(2).max(120),
      scopes: z.array(z.enum(API_KEY_SCOPES)).min(1),
    }),
    "integrations.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      const db = getDb();
      const secret = `pk_live_${randomToken(24)}`;
      const keyHash = sha256(secret);
      const prefix = secret.slice(0, 18) + "…";
      const inserted = await db.insert(apiKeys).values({
        orgId: tctx.org.id,
        name: input.name,
        prefix,
        keyHash,
        scopes: input.scopes,
        createdByMemberId: tctx.member.id,
      });
      const id = Number((inserted as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      await audit(tctx, "apikey.created", "api_key", String(id), `ساخت کلید API «${input.name}»`);
      await logIntegration(tctx.org.id, "rest_api", "create_api_key", "ok", input.name, prefix);
      return { ok: true, id, apiKey: secret, prefix, warning: "این کلید فقط همین یک‌بار نمایش داده می‌شود. آن را در جای امن نگه دارید." };
    },
  ),

  revokeApiKey: tenantMutation(
    z.object({ ...tenantInputBase, id: z.number().int().positive() }),
    "integrations.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      const db = getDb();
      await db
        .update(apiKeys)
        .set({ revokedAt: new Date() })
        .where(and(eq(apiKeys.id, input.id), eq(apiKeys.orgId, tctx.org.id)));
      await audit(tctx, "apikey.revoked", "api_key", String(input.id), "ابطال کلید API");
      return { ok: true };
    },
  ),

  listWebhooks: tenantQuery(z.object({ ...tenantInputBase }), "integrations.manage", async ({ tctx }) => {
    const db = getDb();
    const hooks = await db.select().from(webhooks).where(eq(webhooks.orgId, tctx.org.id)).orderBy(desc(webhooks.id));
    const deliveries = await db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.orgId, tctx.org.id))
      .orderBy(desc(webhookDeliveries.id))
      .limit(60);
    return {
      webhooks: hooks.map((h) => ({ ...h, secret: undefined, hasSecret: Boolean(h.secret) })),
      deliveries,
    };
  }),

  createWebhook: tenantMutation(
    z.object({
      ...tenantInputBase,
      url: z.string().url(),
      events: z.array(z.string()).min(1),
      secret: z.string().max(80).optional(),
    }),
    "integrations.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      try {
        assertSafeWebhookUrl(input.url);
      } catch (e) {
        throw new TRPCError({ code: "BAD_REQUEST", message: e instanceof Error ? e.message : "آدرس وب‌هوک مجاز نیست." });
      }
      const db = getDb();
      await db.insert(webhooks).values({
        orgId: tctx.org.id,
        url: input.url,
        events: input.events,
        secret: input.secret || randomToken(16),
        isActive: true,
      });
      await audit(tctx, "webhook.created", "webhook", input.url, `ثبت وب‌هوک خروجی ${input.url}`);
      return { ok: true };
    },
  ),

  toggleWebhook: tenantMutation(
    z.object({ ...tenantInputBase, id: z.number().int().positive(), active: z.boolean() }),
    "integrations.manage",
    async ({ input, tctx }) => {
      const db = getDb();
      await db
        .update(webhooks)
        .set({ isActive: input.active })
        .where(and(eq(webhooks.id, input.id), eq(webhooks.orgId, tctx.org.id)));
      return { ok: true };
    },
  ),

  deleteWebhook: tenantMutation(
    z.object({ ...tenantInputBase, id: z.number().int().positive() }),
    "integrations.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      const db = getDb();
      await db.delete(webhooks).where(and(eq(webhooks.id, input.id), eq(webhooks.orgId, tctx.org.id)));
      return { ok: true };
    },
  ),

  testWebhook: tenantMutation(
    z.object({ ...tenantInputBase, id: z.number().int().positive() }),
    "integrations.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      const db = getDb();
      const hook = (await db.select().from(webhooks).where(and(eq(webhooks.id, input.id), eq(webhooks.orgId, tctx.org.id))).limit(1))[0];
      if (!hook) throw new TRPCError({ code: "NOT_FOUND", message: "وب‌هوک یافت نشد" });
      try {
        const res = await postWebhookSafe(hook.url, { event: "test.ping", orgId: tctx.org.id, timestamp: new Date().toISOString() }, hook.secret);
        await db.insert(webhookDeliveries).values({
          orgId: tctx.org.id,
          webhookId: hook.id,
          eventType: "test.ping",
          statusCode: res.statusCode,
          success: res.statusCode >= 200 && res.statusCode < 300,
          responseText: res.text.slice(0, 500),
        });
        await db.update(webhooks).set({ lastStatus: res.statusCode, lastTriggeredAt: new Date() }).where(eq(webhooks.id, hook.id));
        return { ok: res.statusCode >= 200 && res.statusCode < 300, statusCode: res.statusCode, message: res.text.slice(0, 300) };
      } catch (e) {
        const msg = e instanceof Error ? e.message : "خطا";
        await db.insert(webhookDeliveries).values({
          orgId: tctx.org.id,
          webhookId: hook.id,
          eventType: "test.ping",
          statusCode: 0,
          success: false,
          responseText: msg.slice(0, 500),
        });
        return { ok: false, statusCode: 0, message: msg };
      }
    },
  ),

  logs: tenantQuery(z.object({ ...tenantInputBase, provider: z.string().optional() }), "integrations.manage", async ({ input, tctx }) => {
    const db = getDb();
    const conds = [eq(integrationLogs.orgId, tctx.org.id)];
    if (input.provider) conds.push(eq(integrationLogs.provider, input.provider));
    return db
      .select()
      .from(integrationLogs)
      .where(and(...conds))
      .orderBy(desc(integrationLogs.id))
      .limit(100);
  }),

  communicationLogs: tenantQuery(z.object({ ...tenantInputBase, channel: z.string().optional() }), "crm.view", async ({ input, tctx }) => {
    const db = getDb();
    const conds = [eq(communicationLogs.orgId, tctx.org.id)];
    if (input.channel) conds.push(eq(communicationLogs.channel, input.channel));
    return db
      .select()
      .from(communicationLogs)
      .where(and(...conds))
      .orderBy(desc(communicationLogs.id))
      .limit(100);
  }),

  sendTestMessage: tenantMutation(
    z.object({
      ...tenantInputBase,
      channel: z.enum(["sms", "telegram", "email", "internal"]),
      recipient: z.string().min(2).max(200),
      message: z.string().min(2).max(1000),
    }),
    "integrations.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      return sendChannelMessage(tctx.org.id, input.channel, input.recipient, input.message, tctx.member.id);
    },
  ),

  subscribePush: tenantMutation(
    z.object({ ...tenantInputBase, endpoint: z.string().url(), keys: z.record(z.string(), z.string()) }),
    undefined,
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "integrations");
      const db = getDb();
      const existing = await db
        .select()
        .from(pushSubscriptions)
        .where(and(eq(pushSubscriptions.orgId, tctx.org.id), eq(pushSubscriptions.endpoint, input.endpoint)))
        .limit(1);
      if (existing[0]) {
        await db
          .update(pushSubscriptions)
          .set({ keys: input.keys, memberId: tctx.member.id })
          .where(and(eq(pushSubscriptions.id, existing[0].id), eq(pushSubscriptions.orgId, tctx.org.id)));
      } else {
        await db.insert(pushSubscriptions).values({
          orgId: tctx.org.id,
          memberId: tctx.member.id,
          endpoint: input.endpoint,
          keys: input.keys,
        });
      }
      return { ok: true };
    },
  ),
});
