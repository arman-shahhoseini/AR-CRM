import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getDb } from "../queries/connection";
import { aiUsageLogs, branches, integrations, memberships, organizations, paymentTransactions, plans, savedReports, subscriptions, workflows, customers, orders, activities, tasks } from "@db/schema";
import { publicQuery, createRouter } from "../middleware";
import { tenantInputBase, tenantMutation, tenantQuery, audit, guardPublicDemoMutation, resolveTenant } from "../lib-local/tenant";
import { createCheckout, getGatewayStatuses, sandboxBankAuthorize, validateCouponInternal, verifyPaymentServerSide } from "../lib-local/payments";
import { toFaDigits } from "../lib-local/time";

function originFromHeaders(headers: Headers) {
  const host = headers.get("host") || "localhost:3000";
  const proto = headers.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export const billingRouter = createRouter({
  plans: publicQuery.query(async () => {
    return getDb().select().from(plans).where(eq(plans.isActive, true)).orderBy(plans.sortOrder);
  }),

  gateways: tenantQuery(z.object({ ...tenantInputBase }), "settings.manage", async () => getGatewayStatuses()),

  current: tenantQuery(z.object({ ...tenantInputBase }), "settings.manage", async ({ tctx }) => {
    const db = getDb();
    const orgId = tctx.org.id;
    const sub = (await db.select().from(subscriptions).where(eq(subscriptions.orgId, orgId)).limit(1))[0] ?? null;
    const planId = sub?.planId ?? tctx.org.planId;
    const plan = planId ? (await db.select().from(plans).where(eq(plans.id, planId)).limit(1))[0] ?? null : null;

    // Real usage metering
    const [usersC] = await db.select({ c: sql<number>`COUNT(*)` }).from(memberships).where(and(eq(memberships.orgId, orgId), sql`${memberships.status} IN ('active','invited')`));
    const [branchesC] = await db.select({ c: sql<number>`COUNT(*)` }).from(branches).where(eq(branches.orgId, orgId));
    const [autoC] = await db.select({ c: sql<number>`COUNT(*)` }).from(workflows).where(and(eq(workflows.orgId, orgId), eq(workflows.isActive, true)));
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const [aiC] = await db.select({ c: sql<number>`COUNT(*)` }).from(aiUsageLogs).where(and(eq(aiUsageLogs.orgId, orgId), eq(aiUsageLogs.status, "success"), sql`${aiUsageLogs.createdAt} >= ${monthStart}`));
    const [intC] = await db.select({ c: sql<number>`COUNT(*)` }).from(integrations).where(and(eq(integrations.orgId, orgId), eq(integrations.status, "connected")));
    const [savedC] = await db.select({ c: sql<number>`COUNT(*)` }).from(savedReports).where(eq(savedReports.orgId, orgId));
    const [bCust] = await db.select({ bytes: sql<number>`COALESCE(SUM(LENGTH(CONCAT(COALESCE(name,''), COALESCE(phone,''), COALESCE(notes,'')))), 0)` }).from(customers).where(eq(customers.orgId, orgId));
    const [bOrd] = await db.select({ bytes: sql<number>`COALESCE(SUM(LENGTH(CONCAT(COALESCE(customerName,''), COALESCE(notes,''), COALESCE(items,'')))), 0)` }).from(orders).where(eq(orders.orgId, orgId));
    const [bAct] = await db.select({ bytes: sql<number>`COALESCE(SUM(LENGTH(CONCAT(COALESCE(title,''), COALESCE(body,'')))), 0)` }).from(activities).where(eq(activities.orgId, orgId));
    const [bTask] = await db.select({ bytes: sql<number>`COALESCE(SUM(LENGTH(CONCAT(COALESCE(title,''), COALESCE(description,'')))), 0)` }).from(tasks).where(eq(tasks.orgId, orgId));
    const storageMbUsed = Number((((Number(bCust?.bytes ?? 0) + Number(bOrd?.bytes ?? 0) + Number(bAct?.bytes ?? 0) + Number(bTask?.bytes ?? 0)) / (1024 * 1024)) * 100).toFixed(2)) / 100;

    const limits = plan?.limits ?? { users: 5, branches: 1, storageMb: 2000, aiCalls: 150, automations: 10, customFields: 20, reports: 10, integrations: 2 };
    const usage = {
      users: { used: Number(usersC?.c ?? 0), limit: limits.users },
      branches: { used: Number(branchesC?.c ?? 0), limit: limits.branches },
      automations: { used: Number(autoC?.c ?? 0), limit: limits.automations },
      aiCalls: { used: Number(aiC?.c ?? 0), limit: limits.aiCalls },
      customFields: { used: (tctx.org.customFields ?? []).length, limit: limits.customFields },
      integrations: { used: Number(intC?.c ?? 0), limit: limits.integrations },
      storageMb: { used: storageMbUsed, limit: limits.storageMb },
      reports: { used: Number(savedC?.c ?? 0), limit: limits.reports },
    };

    return {
      plan,
      subscription: sub,
      orgStatus: tctx.org.subscriptionStatus,
      trialEndsAt: tctx.org.trialEndsAt,
      currentPeriodEnd: sub?.currentPeriodEnd ?? tctx.org.currentPeriodEnd,
      usage,
      gateways: getGatewayStatuses(),
      isDemo: tctx.org.isDemo,
      isPublicDemo: tctx.isPublicDemo,
    };
  }),

  validateCoupon: tenantQuery(z.object({ ...tenantInputBase, code: z.string(), planId: z.number().int().positive(), billingCycle: z.enum(["monthly", "yearly"]).default("monthly") }), "settings.manage", async ({ input }) => {
    const plan = (await getDb().select().from(plans).where(eq(plans.id, input.planId)).limit(1))[0];
    if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "طرح یافت نشد." });
    const base = input.billingCycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
    const res = await validateCouponInternal(input.code, base);
    return { ...res, baseAmount: base };
  }),

  checkout: tenantMutation(
    z.object({
      ...tenantInputBase,
      planId: z.number().int().positive(),
      billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
      gateway: z.enum(["sandbox", "zarinpal", "idpay"]).default("sandbox"),
      couponCode: z.string().optional(),
    }),
    "settings.manage",
    async ({ ctx, input, tctx }) => {
      guardPublicDemoMutation(tctx, "billing");
      const res = await createCheckout({
        orgId: tctx.org.id,
        planId: input.planId,
        billingCycle: input.billingCycle,
        gateway: input.gateway,
        couponCode: input.couponCode,
        origin: originFromHeaders(ctx.req.headers),
        actorMemberId: tctx.member.id,
        actorUserId: tctx.user?.id ?? null,
        actorName: tctx.member.displayName,
      });
      await audit(tctx, "billing.checkout_started", "payment", res.authority, `شروع فرآیند پرداخت برای ارتقای اشتراک از طریق ${input.gateway} به مبلغ ${res.amountToman} تومان`);
      return res;
    },
  ),

  sandboxAuthorize: publicQuery.input(z.object({ authority: z.string(), decision: z.enum(["OK", "NOK"]) })).mutation(async ({ ctx, input }) => {
    const rlMod = await import("../lib-local/security");
    const ip = rlMod.getClientIp(ctx.req.headers);
    const rl = rlMod.checkRateLimit(`sandbox-auth:${ip}`, 40, 10 * 60 * 1000);
    if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "تعداد تلاش‌های زیاد است؛ کمی بعد دوباره امتحان کنید." });
    return sandboxBankAuthorize(input.authority, input.decision);
  }),

  sandboxInvoiceInfo: publicQuery.input(z.object({ authority: z.string() })).query(async ({ input }) => {
    const tx = (await getDb().select().from(paymentTransactions).where(eq(paymentTransactions.authority, input.authority)).limit(1))[0];
    if (!tx || tx.gateway !== "sandbox") throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش آزمایشی یافت نشد." });
    const plan = tx.planId ? (await getDb().select({ nameFa: plans.nameFa }).from(plans).where(eq(plans.id, tx.planId)).limit(1))[0] : null;
    return {
      authority: tx.authority,
      amountToman: tx.amountToman,
      description: tx.description,
      planNameFa: plan?.nameFa ?? "اشتراک پارامیس",
      status: tx.status,
      invoiceNumber: tx.invoiceNumber,
      createdAt: tx.createdAt,
    };
  }),

  verifyCallback: publicQuery
    .input(z.object({ authority: z.string(), gatewayStatus: z.string().optional(), gatewayAuthorityParam: z.string().optional(), verifyToken: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const tx = (await getDb().select().from(paymentTransactions).where(eq(paymentTransactions.authority, input.authority)).limit(1))[0];
      if (!tx) throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش مالی یافت نشد." });

      // Security: the requester must belong to the org that owns this payment (or be platform admin)
      await resolveTenant(ctx.user, { orgId: tx.orgId }, ctx.req.headers).catch((err) => {
        if (ctx.user?.role === "admin") return null;
        throw err;
      });

      const res = await verifyPaymentServerSide({
        internalAuthority: input.authority,
        gatewayStatus: input.gatewayStatus,
        gatewayAuthorityParam: input.gatewayAuthorityParam,
        verifyToken: input.verifyToken,
      });
      const org = (await getDb().select({ slug: organizations.slug }).from(organizations).where(eq(organizations.id, tx.orgId)).limit(1))[0];
      return { ...res, slug: org?.slug ?? "", isSandbox: tx.gateway === "sandbox", gateway: tx.gateway, tomanFormatted: toFaDigits(res.amountToman) };
    }),

  cancelSubscription: tenantMutation(z.object({ ...tenantInputBase }), "settings.manage", async ({ tctx }) => {
    guardPublicDemoMutation(tctx, "billing");
    const db = getDb();
    await db.update(subscriptions).set({ status: "cancelled", cancelledAt: new Date(), autoRenew: false, updatedAt: new Date() }).where(eq(subscriptions.orgId, tctx.org.id));
    await db.update(organizations).set({ subscriptionStatus: "cancelled", updatedAt: new Date() }).where(eq(organizations.id, tctx.org.id));
    await audit(tctx, "billing.cancel_subscription", "subscription", tctx.org.id, "لغو اشتراک (دسترسی تا پایان دوره پرداخت‌شده حفظ می‌شود)");
    return { ok: true as const, message: "اشتراک لغو شد. دسترسی شما تا پایان دوره فعلی فعال باقی می‌ماند و تمدید خودکار غیرفعال شد." };
  }),

  transactions: tenantQuery(z.object({ ...tenantInputBase }), "settings.manage", async ({ tctx }) => {
    const rows = await getDb().select().from(paymentTransactions).where(eq(paymentTransactions.orgId, tctx.org.id)).orderBy(desc(paymentTransactions.id)).limit(100);
    const planIds = Array.from(new Set(rows.map((r) => r.planId).filter(Boolean))) as number[];
    const pl = planIds.length ? await getDb().select().from(plans).where(sql`${plans.id} IN (${sql.join(planIds.map((id) => sql`${id}`), sql`, `)})`) : [];
    const pMap = new Map(pl.map((p) => [p.id, p.nameFa]));
    return rows.map((r) => ({
      id: r.id,
      planId: r.planId,
      planName: r.planId ? pMap.get(r.planId) || "اشتراک" : "اشتراک",
      gateway: r.gateway,
      amountToman: r.amountToman,
      status: r.status,
      invoiceNumber: r.invoiceNumber,
      refId: r.refId,
      description: r.description,
      paidAt: r.paidAt,
      createdAt: r.createdAt,
    }));
  }),

});
