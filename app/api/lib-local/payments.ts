import { and, eq, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "../queries/connection";
import { coupons, organizations, paymentTransactions, plans, subscriptions } from "@db/schema";
import { randomToken, sha256 } from "./security";
import { auditRaw } from "./tenant";
import { addDays } from "./time";

export type GatewayId = "sandbox" | "zarinpal" | "idpay";

export interface GatewayStatus {
  id: GatewayId;
  labelFa: string;
  configured: boolean;
  mode: "live" | "sandbox";
  note: string;
}

export function getGatewayStatuses(): GatewayStatus[] {
  const zp = Boolean(process.env.ZARINPAL_MERCHANT_ID);
  const idp = Boolean(process.env.IDPAY_API_KEY);
  return [
    {
      id: "zarinpal",
      labelFa: "زرین‌پال",
      configured: zp,
      mode: zp ? "live" : "sandbox",
      note: zp ? "درگاه واقعی متصل است؛ تسویه در کیف پول پذیرنده انجام می‌شود." : "کد پذیرنده (Merchant ID) در متغیرهای محیطی سرور تنظیم نشده است.",
    },
    {
      id: "idpay",
      labelFa: "آیدی‌پی (IDPay)",
      configured: idp,
      mode: idp && !process.env.IDPAY_SANDBOX ? "live" : "sandbox",
      note: idp ? (process.env.IDPAY_SANDBOX ? "درگاه آیدی‌پی در حالت Sandbox آزمایشی فعال است." : "درگاه واقعی متصل است.") : "کلید API آیدی‌پی در متغیرهای محیطی سرور تنظیم نشده است.",
    },
    {
      id: "sandbox",
      labelFa: "درگاه آزمایشی پارامیس (Sandbox)",
      configured: true,
      mode: "sandbox",
      note: "محیط شبیه‌سازی کامل درگاه بانکی با تأیید سمت سرور — هیچ وجهی جابه‌جا نمی‌شود.",
    },
  ];
}

export interface CheckoutInput {
  orgId: number;
  planId: number;
  billingCycle: "monthly" | "yearly";
  gateway: GatewayId;
  couponCode?: string;
  origin: string;
  actorMemberId?: number;
  actorUserId?: number | null;
  actorName?: string;
}

export async function validateCouponInternal(code: string | undefined, baseAmount: number): Promise<{ code?: string; percentOff: number; amount: number; couponId?: number; error?: string }> {
  if (!code || !code.trim()) return { percentOff: 0, amount: baseAmount };
  const clean = code.trim().toUpperCase();
  const rows = await getDb().select().from(coupons).where(eq(coupons.code, clean)).limit(1);
  const c = rows[0];
  if (!c || !c.isActive) return { percentOff: 0, amount: baseAmount, error: "کد تخفیف معتبر نیست یا غیرفعال شده است." };
  if (c.validUntil && c.validUntil < new Date()) return { percentOff: 0, amount: baseAmount, error: "مهلت استفاده از این کد تخفیف به پایان رسیده است." };
  if (c.maxUses > 0 && c.usedCount >= c.maxUses) return { percentOff: 0, amount: baseAmount, error: "ظرفیت استفاده از این کد تخفیف تکمیل شده است." };
  const amount = Math.max(0, Math.round((baseAmount * (100 - c.percentOff)) / 100));
  return { code: clean, percentOff: c.percentOff, amount, couponId: c.id };
}

export async function createCheckout(input: CheckoutInput): Promise<{ authority: string; paymentUrl: string; gateway: GatewayId; amountToman: number; discountPercent: number }> {
  const db = getDb();
  const plan = (await db.select().from(plans).where(eq(plans.id, input.planId)).limit(1))[0];
  if (!plan || !plan.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "طرح اشتراک انتخاب‌شده معتبر نیست." });

  const base = input.billingCycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
  if (base <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "برای فعال‌سازی طرح رایگان نیازی به پرداخت نیست؛ از دکمه انتخاب طرح استفاده کنید." });
  const coupon = await validateCouponInternal(input.couponCode, base);
  if (coupon.error) throw new TRPCError({ code: "BAD_REQUEST", message: coupon.error });

  const amountToman = coupon.amount;
  const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
  const authority = `paramis_${randomToken(12)}`;
  const description = `اشتراک پارامیس — طرح ${plan.nameFa} (${input.billingCycle === "yearly" ? "سالانه" : "ماهانه"})`;

  // Find or create a pending subscription record
  let sub = (await db.select().from(subscriptions).where(eq(subscriptions.orgId, input.orgId)).limit(1))[0];
  if (!sub) {
    const res = await db.insert(subscriptions).values({
      orgId: input.orgId,
      planId: input.planId,
      status: "pending_payment",
      billingCycle: input.billingCycle,
      currentPeriodEnd: addDays(new Date(), 30),
      discountPercent: coupon.percentOff,
      couponCode: coupon.code ?? null,
    });
    const subId = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    sub = (await db.select().from(subscriptions).where(eq(subscriptions.id, subId)).limit(1))[0];
  }

  await db.insert(paymentTransactions).values({
    orgId: input.orgId,
    subscriptionId: sub?.id ?? null,
    planId: plan.id,
    gateway: input.gateway,
    authority,
    amountToman,
    status: "pending",
    description,
    invoiceNumber,
    rawResponse: { billingCycle: input.billingCycle, couponCode: coupon.code ?? null, couponId: coupon.couponId ?? null, discountPercent: coupon.percentOff },
  });

  if (input.gateway === "sandbox") {
    return { authority, paymentUrl: `/pay/sandbox/${authority}`, gateway: "sandbox", amountToman, discountPercent: coupon.percentOff };
  }

  const callbackUrl = `${input.origin}/api/billing/gateway-callback/${input.gateway}?Authority=${encodeURIComponent(authority)}&transaction=${encodeURIComponent(authority)}`;

  if (input.gateway === "zarinpal") {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID || "";
    if (!merchantId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "کد پذیرنده زرین‌پال تنظیم نشده است. لطفاً از درگاه آزمایشی استفاده کنید." });
    const res = await fetch("https://api.zarinpal.com/pg/v4/payment/request.json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ merchant_id: merchantId, amount: amountToman * 10, currency: "IRR", description, callback_url: callbackUrl, metadata: {} }),
      signal: AbortSignal.timeout(15000),
    });
    const body = (await res.json().catch(() => ({}))) as { data?: { authority?: string; code?: number }; errors?: { message?: string } };
    const zpAuthority = body.data?.authority;
    if (!zpAuthority) {
      await db.update(paymentTransactions).set({ status: "failed", callbackStatus: "request_failed", rawResponse: { error: body } }).where(eq(paymentTransactions.authority, authority));
      throw new TRPCError({ code: "BAD_GATEWAY", message: body.errors?.message || "اتصال به درگاه زرین‌پال ناموفق بود. مبلغی از حساب شما کسر نشده است." });
    }
    await db.update(paymentTransactions).set({ rawResponse: { gatewayAuthority: zpAuthority, billingCycle: input.billingCycle, couponCode: coupon.code ?? null, couponId: coupon.couponId ?? null } }).where(eq(paymentTransactions.authority, authority));
    return { authority, paymentUrl: `https://www.zarinpal.com/pg/StartPay/${zpAuthority}`, gateway: "zarinpal", amountToman, discountPercent: coupon.percentOff };
  }

  // IDPay
  const apiKey = process.env.IDPAY_API_KEY || "";
  if (!apiKey) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "کلید API آیدی‌پی تنظیم نشده است. لطفاً از درگاه آزمایشی استفاده کنید." });
  const res = await fetch("https://api.idpay.ir/v1.1/payment", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-KEY": apiKey, "X-SANDBOX": process.env.IDPAY_SANDBOX ? "1" : "0" },
    body: JSON.stringify({ order_id: authority.slice(-24), amount: amountToman * 10, desc: description, callback: callbackUrl }),
    signal: AbortSignal.timeout(15000),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; link?: string; error_message?: string };
  if (!res.ok || !body.id || !body.link) {
    await db.update(paymentTransactions).set({ status: "failed", callbackStatus: "request_failed" }).where(eq(paymentTransactions.authority, authority));
    throw new TRPCError({ code: "BAD_GATEWAY", message: body.error_message || "اتصال به درگاه آیدی‌پی ناموفق بود." });
  }
  await db.update(paymentTransactions).set({ rawResponse: { gatewayAuthority: body.id, billingCycle: input.billingCycle, couponCode: coupon.code ?? null, couponId: coupon.couponId ?? null } }).where(eq(paymentTransactions.authority, authority));
  return { authority, paymentUrl: body.link, gateway: "idpay", amountToman, discountPercent: coupon.percentOff };
}

/** Simulated bank server authorization — ONLY called from the sandbox gateway page (server side). */
export async function sandboxBankAuthorize(authority: string, decision: "OK" | "NOK") {
  const db = getDb();
  const tx = (await db.select().from(paymentTransactions).where(and(eq(paymentTransactions.authority, authority), eq(paymentTransactions.gateway, "sandbox"))).limit(1))[0];
  if (!tx) throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش آزمایشی یافت نشد." });
  if (tx.status === "paid") throw new TRPCError({ code: "BAD_REQUEST", message: "این تراکنش قبلاً پرداخت و تأیید شده است." });
  const raw = (tx.rawResponse ?? {}) as Record<string, unknown>;
  const bankToken = sha256(`sandbox-ok:${authority}:${randomToken(6)}`);
  await db
    .update(paymentTransactions)
    .set({
      status: decision === "OK" ? "bank_approved" : "failed",
      callbackStatus: decision === "OK" ? "bank_approved" : "bank_rejected",
      rawResponse: { ...raw, sandboxBankApproved: decision === "OK", sandboxBankToken: decision === "OK" ? bankToken : null, sandboxDecidedAt: new Date().toISOString() },
      updatedAt: new Date(),
    })
    .where(eq(paymentTransactions.id, tx.id));
  // Return a signed verification token so browser URL alone cannot forge success
  return { authority, decision, verifyToken: decision === "OK" ? sha256(`verify:${authority}:${bankToken}`) : "" };
}

function expectedVerifyToken(authority: string, raw: Record<string, unknown>): string {
  return sha256(`verify:${authority}:${String(raw.sandboxBankToken ?? "")}`);
}

export async function verifyPaymentServerSide(params: {
  internalAuthority: string;
  gatewayStatus?: string;
  gatewayAuthorityParam?: string;
  verifyToken?: string;
  cardNumber?: string;
}): Promise<{ status: string; message: string; transactionId: number; invoiceNumber: string; refId?: string | null; amountToman: number; planId: number | null }> {
  const db = getDb();
  const tx = (await db.select().from(paymentTransactions).where(eq(paymentTransactions.authority, params.internalAuthority)).limit(1))[0];
  if (!tx) throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش مالی یافت نشد." });

  if (tx.status === "paid") {
    return { status: "paid", message: "پرداخت قبلاً با موفقیت تأیید و ثبت شده است.", transactionId: tx.id, invoiceNumber: tx.invoiceNumber, refId: tx.refId, amountToman: tx.amountToman, planId: tx.planId };
  }

  const raw = (tx.rawResponse ?? {}) as Record<string, unknown>;
  let verified = false;
  let refId: string | null = null;
  let gatewayMsg = "";

  if (tx.gateway === "sandbox") {
    // Require server-side bank approval flag + matching cryptographic verify token
    const tokenOk = Boolean(raw.sandboxBankApproved) && Boolean(params.verifyToken) && params.verifyToken === expectedVerifyToken(tx.authority, raw);
    verified = tokenOk && (params.gatewayStatus ?? "OK") === "OK";
    refId = verified ? `SBX-${Math.floor(10000000 + Math.random() * 89999999)}` : null;
    gatewayMsg = verified ? "پرداخت در محیط آزمایشی با موفقیت تأیید سمت سرور شد." : "پرداخت آزمایشی توسط بانک شبیه‌سازی‌شده تأیید نشد یا توکن اعتبارسنجی نامعتبر است.";
  } else if (tx.gateway === "zarinpal") {
    if (params.gatewayStatus === "OK") {
      const merchantId = process.env.ZARINPAL_MERCHANT_ID || "";
      const zpAuth = String(raw.gatewayAuthority || params.gatewayAuthorityParam || "");
      const vres = await fetch("https://api.zarinpal.com/pg/v4/payment/verify.json", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchant_id: merchantId, authority: zpAuth, amount: tx.amountToman * 10, currency: "IRR" }),
        signal: AbortSignal.timeout(15000),
      });
      const vbody = (await vres.json().catch(() => ({}))) as { data?: { code?: number; ref_id?: number; card_hash?: string }; errors?: { message?: string } };
      if (vbody.data?.code === 100 || vbody.data?.code === 101) {
        verified = true;
        refId = vbody.data.ref_id ? String(vbody.data.ref_id) : null;
        gatewayMsg = "تراکنش زرین‌پال از طریق وب‌سرویس رسمی تأیید شد.";
      } else {
        gatewayMsg = vbody.errors?.message || "تأیید تراکنش در وب‌سرویس زرین‌پال ناموفق بود.";
      }
      raw.verifyResponse = vbody;
    } else {
      gatewayMsg = "پرداخت توسط کاربر در درگاه لغو شد.";
    }
  } else if (tx.gateway === "idpay") {
    if (raw.gatewayAuthority || params.gatewayAuthorityParam) {
      const apiKey = process.env.IDPAY_API_KEY || "";
      const vres = await fetch("https://api.idpay.ir/v1.1/payment/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-KEY": apiKey, "X-SANDBOX": process.env.IDPAY_SANDBOX ? "1" : "0" },
        body: JSON.stringify({ id: String(raw.gatewayAuthority || params.gatewayAuthorityParam || "") }),
        signal: AbortSignal.timeout(15000),
      });
      const vbody = (await vres.json().catch(() => ({}))) as { status?: number; payment?: { track_id?: string; amount?: number } };
      if (vres.ok && (vbody.status === 100 || vbody.status === 101)) {
        verified = true;
        refId = vbody.payment?.track_id ? String(vbody.payment.track_id) : String(vbody.status);
        gatewayMsg = "تراکنش آیدی‌پی با موفقیت تأیید شد.";
      } else {
        gatewayMsg = "تأیید تراکنش در آیدی‌پی ناموفق بود.";
      }
      raw.verifyResponse = vbody;
    } else {
      gatewayMsg = "پرداخت در درگاه آیدی‌پی لغو یا ناموفق بود.";
    }
  }

  if (!verified) {
    await db
      .update(paymentTransactions)
      .set({ status: "failed", callbackStatus: "verify_failed", rawResponse: raw, updatedAt: new Date() })
      .where(and(eq(paymentTransactions.id, tx.id), sql`${paymentTransactions.status} != 'paid'`));
    return { status: "failed", message: gatewayMsg || "تراکنش ناموفق بود.", transactionId: tx.id, invoiceNumber: tx.invoiceNumber, amountToman: tx.amountToman, planId: tx.planId };
  }

  // Atomically transition from non-paid -> paid to guarantee idempotency under concurrent callbacks
  const claim = await db
    .update(paymentTransactions)
    .set({
      status: "paid",
      refId: refId ?? "UNKNOWN",
      paidAt: new Date(),
      verifiedAt: new Date(),
      callbackStatus: "verified",
      rawResponse: { ...raw, verifiedServerSide: true },
      updatedAt: new Date(),
    })
    .where(and(eq(paymentTransactions.id, tx.id), sql`${paymentTransactions.status} != 'paid'`));

  const affected = Number((claim as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);
  if (affected === 0) {
    const again = (await db.select().from(paymentTransactions).where(eq(paymentTransactions.id, tx.id)).limit(1))[0];
    return { status: "paid", message: "تراکنش قبلاً ثبت شده است.", transactionId: tx.id, invoiceNumber: tx.invoiceNumber, refId: again?.refId ?? refId, amountToman: tx.amountToman, planId: tx.planId };
  }

  // Activate subscription + org plan
  const plan = tx.planId ? (await db.select().from(plans).where(eq(plans.id, tx.planId)).limit(1))[0] : null;
  const cycle = (raw.billingCycle as string) || "monthly";
  const periodDays = cycle === "yearly" ? 365 : 30;

  const existingSub = (await db.select().from(subscriptions).where(eq(subscriptions.orgId, tx.orgId)).limit(1))[0];
  const baseDate = existingSub && existingSub.currentPeriodEnd > new Date() ? existingSub.currentPeriodEnd : new Date();
  const newEnd = addDays(baseDate, periodDays);

  if (existingSub && tx.planId) {
    await db
      .update(subscriptions)
      .set({ planId: tx.planId, status: "active", billingCycle: cycle, currentPeriodEnd: newEnd, trialEndsAt: null, cancelledAt: null, discountPercent: Number(raw.discountPercent ?? 0), couponCode: (raw.couponCode as string) ?? null, updatedAt: new Date() })
      .where(eq(subscriptions.id, existingSub.id));
  } else if (tx.planId) {
    await db.insert(subscriptions).values({
      orgId: tx.orgId,
      planId: tx.planId,
      status: "active",
      billingCycle: cycle,
      currentPeriodEnd: newEnd,
      discountPercent: Number(raw.discountPercent ?? 0),
      couponCode: (raw.couponCode as string) ?? null,
    });
  }

  if (tx.planId) {
    await db.update(organizations).set({ planId: tx.planId, subscriptionStatus: "active", currentPeriodEnd: newEnd, trialEndsAt: null, updatedAt: new Date() }).where(eq(organizations.id, tx.orgId));
  }

  if (raw.couponId) {
    await db.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, Number(raw.couponId)));
  }

  await auditRaw(tx.orgId, null, null, "درگاه پرداخت", "billing.payment_verified", "payment_transaction", String(tx.id), `پرداخت ${tx.amountToman} تومان (${plan?.nameFa || "اشتراک"}) با شماره مرجع ${refId ?? "-"} تأیید و فعال شد.`, undefined, "gateway");

  return { status: "paid", message: gatewayMsg, transactionId: tx.id, invoiceNumber: tx.invoiceNumber, refId, amountToman: tx.amountToman, planId: tx.planId };
}

export function paymentErrorForPublic(err: unknown): string {
  if (err instanceof TRPCError) return err.message;
  return "خطایی در پردازش پرداخت رخ داد. در صورت کسر وجه، تراکنش به‌صورت خودکار پیگیری و برگشت می‌خورد.";
}
