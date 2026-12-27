import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { createRouter, adminQuery } from "../middleware";
import { getDb } from "../queries/connection";
import {
  aiUsageLogs,
  auditLogs,
  blogPosts,
  cmsPages,
  contactMessages,
  coupons,
  customers,
  faqs,
  integrations,
  memberships,
  orders,
  organizations,
  paymentTransactions,
  plans,
  subscriptions,
  supportTickets,
  tasks,
  templateRegistry,
  users,
  workflows,
} from "@db/schema";
import { auditRaw } from "../lib-local/tenant";
import { getAvailableModels, getDefaultModelId, isGatewayEnvPresent } from "../lib-local/ai-helpers";
import { addDays } from "../lib-local/time";
import { TEMPLATE_LIST } from "@contracts/templates";
import { normalizeEmail } from "../lib-local/security";

function slugify(input: string) {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 160) || `post-${Date.now()}`
  );
}

async function adminAudit(ctxUser: { id: number; name: string | null }, action: string, entityType: string, entityId: string, summary: string, metadata?: Record<string, unknown>) {
  await auditRaw(null, ctxUser.id, null, ctxUser.name ?? "مدیر پلتفرم", action, entityType, entityId, summary, metadata);
}

export const adminRouter = createRouter({
  overview: adminQuery.query(async () => {
    const db = getDb();
    const [orgsTotal] = await db.select({ n: sql<number>`COUNT(*)` }).from(organizations).where(eq(organizations.isDemo, false));
    const [orgsDemo] = await db.select({ n: sql<number>`COUNT(*)` }).from(organizations).where(eq(organizations.isDemo, true));
    const [activeOrgs] = await db.select({ n: sql<number>`COUNT(*)` }).from(organizations).where(and(eq(organizations.isDemo, false), eq(organizations.subscriptionStatus, "active")));
    const [trialOrgs] = await db.select({ n: sql<number>`COUNT(*)` }).from(organizations).where(and(eq(organizations.isDemo, false), eq(organizations.subscriptionStatus, "trialing")));
    const [usersTotal] = await db.select({ n: sql<number>`COUNT(*)` }).from(users);
    const [membersTotal] = await db.select({ n: sql<number>`COUNT(*)` }).from(memberships);
    const [ordersTotal] = await db.select({ n: sql<number>`COUNT(*)` }).from(orders);
    const [customersTotal] = await db.select({ n: sql<number>`COUNT(*)` }).from(customers);
    const [paidRevenue] = await db
      .select({ sum: sql<number>`COALESCE(SUM(${paymentTransactions.amountToman}), 0)` })
      .from(paymentTransactions)
      .where(eq(paymentTransactions.status, "paid"));

    const activeSubs = await db
      .select({ sub: subscriptions, plan: plans })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(eq(subscriptions.status, "active"));
    let mrr = 0;
    for (const row of activeSubs) {
      mrr += row.sub.billingCycle === "yearly" ? Math.round(row.plan.yearlyPrice / 12) : row.plan.monthlyPrice;
    }

    const since30 = addDays(new Date(), -30);
    const [aiCalls30] = await db
      .select({
        n: sql<number>`COUNT(*)`,
        tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.inputTokens} + ${aiUsageLogs.outputTokens}), 0)`,
        errors: sql<number>`SUM(CASE WHEN ${aiUsageLogs.status} != 'success' THEN 1 ELSE 0 END)`,
      })
      .from(aiUsageLogs)
      .where(gte(aiUsageLogs.createdAt, since30));

    const statusRows = await db
      .select({ status: organizations.subscriptionStatus, n: sql<number>`COUNT(*)` })
      .from(organizations)
      .where(eq(organizations.isDemo, false))
      .groupBy(organizations.subscriptionStatus);

    const templateCounts = await db
      .select({ industry: organizations.industry, n: sql<number>`COUNT(*)` })
      .from(organizations)
      .where(eq(organizations.isDemo, false))
      .groupBy(organizations.industry);

    const recentOrgs = await db.select().from(organizations).where(eq(organizations.isDemo, false)).orderBy(desc(organizations.id)).limit(8);
    const recentPayments = await db.select().from(paymentTransactions).orderBy(desc(paymentTransactions.id)).limit(8);

    return {
      kpis: {
        tenantsTotal: Number(orgsTotal?.n ?? 0),
        tenantsActive: Number(activeOrgs?.n ?? 0),
        tenantsTrialing: Number(trialOrgs?.n ?? 0),
        demoTenants: Number(orgsDemo?.n ?? 0),
        usersTotal: Number(usersTotal?.n ?? 0),
        membershipsTotal: Number(membersTotal?.n ?? 0),
        ordersTotal: Number(ordersTotal?.n ?? 0),
        customersTotal: Number(customersTotal?.n ?? 0),
        mrrToman: mrr,
        paidVolumeToman: Number(paidRevenue?.sum ?? 0),
        aiCalls30d: Number(aiCalls30?.n ?? 0),
        aiTokens30d: Number(aiCalls30?.tokens ?? 0),
        aiErrors30d: Number(aiCalls30?.errors ?? 0),
      },
      subscriptionStatusBreakdown: statusRows.map((r) => ({ name: r.status, value: Number(r.n) })),
      templateDistribution: templateCounts
        .map((r) => ({ key: r.industry, name: TEMPLATE_LIST.find((t) => t.key === r.industry)?.nameFa ?? r.industry, value: Number(r.n) }))
        .sort((a, b) => b.value - a.value),
      recentOrgs,
      recentPayments,
    };
  }),

  tenants: adminQuery.input(z.object({ q: z.string().optional() }).optional()).query(async ({ input }) => {
    const db = getDb();
    const orgs = await db.select().from(organizations).orderBy(desc(organizations.id)).limit(300);
    const allPlans = await db.select().from(plans);
    const counts = await db
      .select({ orgId: memberships.orgId, n: sql<number>`COUNT(*)` })
      .from(memberships)
      .groupBy(memberships.orgId);
    const q = input?.q?.trim().toLowerCase();
    return orgs
      .filter((o) => !q || o.name.toLowerCase().includes(q) || o.slug.toLowerCase().includes(q) || o.industry.toLowerCase().includes(q))
      .map((o) => ({
        ...o,
        plan: allPlans.find((p) => p.id === o.planId) ?? null,
        memberCount: Number(counts.find((c) => c.orgId === o.id)?.n ?? 0),
      }));
  }),

  setTenantSuspended: adminQuery
    .input(z.object({ orgId: z.number().int().positive(), suspend: z.boolean(), reason: z.string().max(300).optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const org = (await db.select().from(organizations).where(eq(organizations.id, input.orgId)).limit(1))[0];
      if (!org) throw new TRPCError({ code: "NOT_FOUND", message: "فضای کاری یافت نشد" });
      await db
        .update(organizations)
        .set({ suspendedAt: input.suspend ? new Date() : null })
        .where(eq(organizations.id, input.orgId));
      await adminAudit(ctx.user, input.suspend ? "admin.tenant_suspended" : "admin.tenant_reactivated", "organization", String(org.id), `${input.suspend ? "تعلیق" : "فعال‌سازی"} فضای کاری «${org.name}»`, { reason: input.reason });
      return { ok: true };
    }),

  changeTenantPlan: adminQuery
    .input(
      z.object({
        orgId: z.number().int().positive(),
        planId: z.number().int().positive(),
        billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
        status: z.enum(["active", "trialing", "cancelled"]).default("active"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const plan = (await db.select().from(plans).where(eq(plans.id, input.planId)).limit(1))[0];
      if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "پلن یافت نشد" });
      const now = new Date();
      const end = addDays(now, input.billingCycle === "yearly" ? 365 : 30);
      await db.update(organizations).set({ planId: plan.id, subscriptionStatus: input.status, currentPeriodEnd: end }).where(eq(organizations.id, input.orgId));
      const existingSub = (await db.select().from(subscriptions).where(eq(subscriptions.orgId, input.orgId)).limit(1))[0];
      if (existingSub) {
        await db
          .update(subscriptions)
          .set({ planId: plan.id, status: input.status, billingCycle: input.billingCycle, currentPeriodEnd: end, cancelledAt: input.status === "cancelled" ? now : null })
          .where(eq(subscriptions.id, existingSub.id));
      } else {
        await db.insert(subscriptions).values({ orgId: input.orgId, planId: plan.id, status: input.status, billingCycle: input.billingCycle, startedAt: now, currentPeriodEnd: end });
      }
      await adminAudit(ctx.user, "admin.tenant_plan_changed", "organization", String(input.orgId), `تغییر پلن فضای کاری #${input.orgId} به ${plan.nameFa}`);
      return { ok: true };
    }),

  users: adminQuery.input(z.object({ q: z.string().optional() }).optional()).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select().from(users).orderBy(desc(users.id)).limit(400);
    const q = input?.q?.trim().toLowerCase();
    return rows
      .filter((u) => !q || (u.name ?? "").toLowerCase().includes(q) || (u.email ?? "").toLowerCase().includes(q))
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        emailVerified: u.emailVerified,
        suspendedAt: u.suspendedAt,
        lastSignInAt: u.lastSignInAt,
        createdAt: u.createdAt,
      }));
  }),

  setUserRole: adminQuery
    .input(z.object({ userId: z.number().int().positive(), role: z.enum(["user", "admin"]) }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      if (input.userId === ctx.user.id && input.role !== "admin") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "نمی‌توانید نقش مدیر حساب فعلی خودتان را حذف کنید." });
      }
      if (input.role !== "admin") {
        const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
        if (admins.length <= 1) throw new TRPCError({ code: "BAD_REQUEST", message: "حداقل یک مدیر پلتفرم باید باقی بماند." });
      }
      await db.update(users).set({ role: input.role }).where(eq(users.id, input.userId));
      await adminAudit(ctx.user, "admin.user_role_changed", "user", String(input.userId), `تغییر نقش کاربر #${input.userId} به ${input.role}`);
      return { ok: true };
    }),

  setUserSuspended: adminQuery
    .input(z.object({ userId: z.number().int().positive(), suspend: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      if (input.userId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "نمی‌توانید حساب کاربری فعلی خودتان را تعلیق کنید." });
      await getDb()
        .update(users)
        .set({ suspendedAt: input.suspend ? new Date() : null })
        .where(eq(users.id, input.userId));
      await adminAudit(ctx.user, input.suspend ? "admin.user_suspended" : "admin.user_reactivated", "user", String(input.userId), `${input.suspend ? "تعلیق" : "رفع تعلیق"} حساب کاربری #${input.userId}`);
      return { ok: true };
    }),

  templates: adminQuery.query(async () => {
    const db = getDb();
    const reg = await db.select().from(templateRegistry);
    return TEMPLATE_LIST.map((t) => {
      const r = reg.find((x) => x.templateKey === t.key);
      return {
        key: t.key,
        nameFa: r?.nameFa ?? t.nameFa,
        defaultNameFa: t.nameFa,
        taglineFa: t.taglineFa,
        nameEn: r?.nameEn ?? t.nameEn,
        category: t.category,
        accent: (r?.overrides?.accent as string) || t.accent,
        defaultAccent: t.accent,
        icon: t.icon,
        version: r?.version ?? t.version,
        status: r?.status ?? "published",
        modulesCount: t.modules.length,
        updatedAt: r?.updatedAt ?? null,
      };
    });
  }),

  updateTemplate: adminQuery
    .input(z.object({ templateKey: z.string(), nameFa: z.string().min(2).max(120), taglineFa: z.string().max(300).optional(), accent: z.string().max(20).optional() }))
    .mutation(async ({ ctx, input }) => {
      const t = TEMPLATE_LIST.find((x) => x.key === input.templateKey);
      if (!t) throw new TRPCError({ code: "NOT_FOUND", message: "قالب یافت نشد" });
      const db = getDb();
      const existing = (await db.select().from(templateRegistry).where(eq(templateRegistry.templateKey, input.templateKey)).limit(1))[0];
      const overrides = { ...(existing?.overrides ?? {}), nameFa: input.nameFa, taglineFa: input.taglineFa, accent: input.accent || t.accent };
      if (existing) {
        await db
          .update(templateRegistry)
          .set({ nameFa: input.nameFa, overrides, version: existing.version + 1, updatedByUserId: ctx.user.id })
          .where(eq(templateRegistry.id, existing.id));
      } else {
        await db.insert(templateRegistry).values({
          templateKey: t.key,
          nameFa: input.nameFa,
          nameEn: t.nameEn,
          version: t.version + 1,
          status: "published",
          overrides,
          updatedByUserId: ctx.user.id,
        });
      }
      await adminAudit(ctx.user, "admin.template_updated", "template", t.key, `ویرایش متادیتای قالب ${t.nameFa}`);
      return { ok: true };
    }),

  setTemplateStatus: adminQuery
    .input(z.object({ templateKey: z.string(), status: z.enum(["published", "deprecated", "draft"]) }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const existing = (await db.select().from(templateRegistry).where(eq(templateRegistry.templateKey, input.templateKey)).limit(1))[0];
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "قالب در رجیستری یافت نشد" });
      await db.update(templateRegistry).set({ status: input.status, updatedByUserId: ctx.user.id }).where(eq(templateRegistry.id, existing.id));
      await adminAudit(ctx.user, "admin.template_status", "template", input.templateKey, `تغییر وضعیت قالب به ${input.status}`);
      return { ok: true };
    }),

  plans: adminQuery.query(async () => {
    return getDb().select().from(plans).orderBy(asc(plans.sortOrder));
  }),

  updatePlan: adminQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        nameFa: z.string().min(2).max(80),
        tagline: z.string().max(200),
        monthlyPrice: z.number().int().min(0),
        yearlyPrice: z.number().int().min(0),
        limits: z.object({
          users: z.number().int().min(1),
          branches: z.number().int().min(1),
          storageMb: z.number().int().min(100),
          aiCalls: z.number().int().min(0),
          automations: z.number().int().min(0),
          customFields: z.number().int().min(0),
          reports: z.number().int().min(0),
          integrations: z.number().int().min(0),
        }),
        features: z.array(z.string()).max(30),
        isActive: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      await db
        .update(plans)
        .set({
          nameFa: input.nameFa,
          tagline: input.tagline,
          monthlyPrice: input.monthlyPrice,
          yearlyPrice: input.yearlyPrice,
          limits: input.limits,
          features: input.features,
          isActive: input.isActive,
        })
        .where(eq(plans.id, input.id));
      await adminAudit(ctx.user, "admin.plan_updated", "plan", String(input.id), `به‌روزرسانی پلن ${input.nameFa}`);
      return { ok: true };
    }),

  subscriptions: adminQuery.query(async () => {
    const db = getDb();
    const subs = await db.select().from(subscriptions).orderBy(desc(subscriptions.id)).limit(300);
    const orgs = await db.select({ id: organizations.id, name: organizations.name }).from(organizations);
    const pl = await db.select().from(plans);
    return subs.map((s) => ({
      ...s,
      orgName: orgs.find((o) => o.id === s.orgId)?.name ?? `#${s.orgId}`,
      planName: pl.find((p) => p.id === s.planId)?.nameFa ?? "",
    }));
  }),

  updateSubscription: adminQuery
    .input(z.object({ id: z.number().int().positive(), status: z.enum(["active", "trialing", "past_due", "cancelled", "expired"]), currentPeriodEnd: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const sub = (await db.select().from(subscriptions).where(eq(subscriptions.id, input.id)).limit(1))[0];
      if (!sub) throw new TRPCError({ code: "NOT_FOUND", message: "اشتراک یافت نشد" });
      const end = input.currentPeriodEnd && !Number.isNaN(Date.parse(input.currentPeriodEnd)) ? new Date(input.currentPeriodEnd) : sub.currentPeriodEnd;
      await db
        .update(subscriptions)
        .set({ status: input.status, currentPeriodEnd: end, cancelledAt: input.status === "cancelled" ? new Date() : null })
        .where(eq(subscriptions.id, sub.id));
      await db.update(organizations).set({ subscriptionStatus: input.status, currentPeriodEnd: end }).where(eq(organizations.id, sub.orgId));
      await adminAudit(ctx.user, "admin.subscription_updated", "subscription", String(sub.id), `ویرایش وضعیت اشتراک #${sub.id}`);
      return { ok: true };
    }),

  payments: adminQuery.query(async () => {
    const db = getDb();
    const rows = await db.select().from(paymentTransactions).orderBy(desc(paymentTransactions.id)).limit(300);
    const orgs = await db.select({ id: organizations.id, name: organizations.name }).from(organizations);
    return rows.map((r) => ({
      ...r,
      rawResponse: undefined,
      orgName: orgs.find((o) => o.id === r.orgId)?.name ?? `#${r.orgId}`,
    }));
  }),

  refundPayment: adminQuery
    .input(z.object({ id: z.number().int().positive(), note: z.string().max(300).optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const tx = (await db.select().from(paymentTransactions).where(eq(paymentTransactions.id, input.id)).limit(1))[0];
      if (!tx) throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش یافت نشد" });
      if (tx.status !== "paid") throw new TRPCError({ code: "BAD_REQUEST", message: "فقط تراکنش‌های پرداخت‌شده قابل برگشت هستند." });
      if (tx.gateway === "sandbox") {
        await db.update(paymentTransactions).set({ status: "refunded", description: `${tx.description ?? ""} — استرداد Sandbox`.trim() }).where(eq(paymentTransactions.id, tx.id));
        await adminAudit(ctx.user, "admin.payment_refunded_sandbox", "payment", String(tx.id), `ثبت استرداد تراکنش آزمایشی ${tx.authority}`);
        return { ok: true, mode: "sandbox", message: "وضعیت تراکنش آزمایشی به «مسترد شده» تغییر یافت." };
      }
      // Real gateways: never fake a refund — record manual-required state honestly and log it.
      await adminAudit(ctx.user, "admin.payment_refund_manual_required", "payment", String(tx.id), `درخواست استرداد تراکنش واقعی ${tx.authority} — نیازمند استرداد از پنل درگاه`);
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message:
          "این تراکنش از طریق درگاه واقعی پرداخت شده است. برای جلوگیری از مغایرت مالی، استرداد باید از پنل کاربری همان درگاه انجام شود؛ این درخواست در لاگ حسابرسی ثبت شد.",
      });
    }),

  coupons: adminQuery.query(async () => {
    return getDb().select().from(coupons).orderBy(desc(coupons.id));
  }),

  saveCoupon: adminQuery
    .input(
      z.object({
        id: z.number().int().positive().optional(),
        code: z.string().min(2).max(40),
        percentOff: z.number().int().min(1).max(100),
        maxUses: z.number().int().min(0).default(0),
        validUntil: z.string().optional().nullable(),
        isActive: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const code = input.code.trim().toUpperCase();
      const validUntil = input.validUntil && !Number.isNaN(Date.parse(input.validUntil)) ? new Date(input.validUntil) : null;
      const dup = (await db.select().from(coupons).where(eq(coupons.code, code)).limit(1))[0];
      if (dup && dup.id !== input.id) throw new TRPCError({ code: "CONFLICT", message: "این کد تخفیف قبلاً ثبت شده است." });
      if (input.id) {
        await db.update(coupons).set({ code, percentOff: input.percentOff, maxUses: input.maxUses, validUntil, isActive: input.isActive }).where(eq(coupons.id, input.id));
      } else {
        await db.insert(coupons).values({ code, percentOff: input.percentOff, maxUses: input.maxUses, validUntil, isActive: input.isActive });
      }
      await adminAudit(ctx.user, "admin.coupon_saved", "coupon", code, `ذخیره کد تخفیف ${code}`);
      return { ok: true };
    }),

  deleteCoupon: adminQuery.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    await getDb().delete(coupons).where(eq(coupons.id, input.id));
    await adminAudit(ctx.user, "admin.coupon_deleted", "coupon", String(input.id), "حذف کد تخفیف");
    return { ok: true };
  }),

  ai: adminQuery.query(async () => {
    let models: { id: string; displayName?: string; contextLength?: number; supportsReasoning?: boolean }[] = [];
    let modelError: string | null = null;
    try {
      const res = await getAvailableModels(true);
      models = (res.models ?? []).map((m) => ({
        id: m.id,
        displayName: (m as { displayName?: string }).displayName,
        contextLength: (m as { contextLength?: number }).contextLength,
        supportsReasoning: (m as { supportsReasoning?: boolean }).supportsReasoning,
      }));
    } catch (e) {
      modelError = e instanceof Error ? e.message : "خطا در دریافت مدل‌ها";
    }
    const defaultModelId = await getDefaultModelId().catch(() => null);
    const db = getDb();
    const byStatus = await db
      .select({
        status: aiUsageLogs.status,
        errorType: aiUsageLogs.errorType,
        n: sql<number>`COUNT(*)`,
        tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.inputTokens} + ${aiUsageLogs.outputTokens}), 0)`,
        avgLatency: sql<number>`COALESCE(AVG(${aiUsageLogs.latencyMs}), 0)`,
      })
      .from(aiUsageLogs)
      .groupBy(aiUsageLogs.status, aiUsageLogs.errorType);
    const byFeature = await db
      .select({ feature: aiUsageLogs.feature, n: sql<number>`COUNT(*)` })
      .from(aiUsageLogs)
      .groupBy(aiUsageLogs.feature);
    const recent = await db
      .select({
        id: aiUsageLogs.id,
        orgId: aiUsageLogs.orgId,
        feature: aiUsageLogs.feature,
        model: aiUsageLogs.model,
        inputTokens: aiUsageLogs.inputTokens,
        outputTokens: aiUsageLogs.outputTokens,
        latencyMs: aiUsageLogs.latencyMs,
        status: aiUsageLogs.status,
        errorType: aiUsageLogs.errorType,
        createdAt: aiUsageLogs.createdAt,
      })
      .from(aiUsageLogs)
      .orderBy(desc(aiUsageLogs.id))
      .limit(60);
    const orgs = await db.select({ id: organizations.id, name: organizations.name, aiQuotaOverride: organizations.aiQuotaOverride }).from(organizations).orderBy(desc(organizations.id)).limit(200);
    return {
      envPresent: isGatewayEnvPresent(),
      defaultModelId,
      models,
      modelError,
      byStatus,
      byFeature,
      recent,
      orgs: orgs.map((o) => ({ ...o, name: o.name })),
    };
  }),

  setOrgAiQuota: adminQuery
    .input(z.object({ orgId: z.number().int().positive(), aiQuotaOverride: z.number().int().min(0).nullable() }))
    .mutation(async ({ ctx, input }) => {
      await getDb().update(organizations).set({ aiQuotaOverride: input.aiQuotaOverride }).where(eq(organizations.id, input.orgId));
      await adminAudit(ctx.user, "admin.ai_quota_set", "organization", String(input.orgId), `تنظیم سقف سفارشی AI: ${input.aiQuotaOverride ?? "پیش‌فرض پلن"}`);
      return { ok: true };
    }),

  analytics: adminQuery.query(async () => {
    const db = getDb();
    const orgs = await db.select().from(organizations).where(eq(organizations.isDemo, false));
    const [wfCount] = await db.select({ n: sql<number>`COUNT(*)` }).from(workflows);
    const [taskCount] = await db.select({ n: sql<number>`COUNT(*)` }).from(tasks);
    const [orderCount] = await db.select({ n: sql<number>`COUNT(*)` }).from(orders);
    const [custCount] = await db.select({ n: sql<number>`COUNT(*)` }).from(customers);
    const [intCount] = await db.select({ n: sql<number>`COUNT(*)` }).from(integrations);

    // Monthly org creation cohort for last 6 months
    const months: { label: string; count: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const r = await db
        .select({ n: sql<number>`COUNT(*)` })
        .from(organizations)
        .where(and(eq(organizations.isDemo, false), gte(organizations.createdAt, start), sql`${organizations.createdAt} < ${end}`));
      months.push({ label: `${start.getFullYear()}/${String(start.getMonth() + 1).padStart(2, "0")}`, count: Number(r[0]?.n ?? 0) });
    }

    return {
      adoption: [
        { name: "مشتریان CRM", count: Number(custCount?.n ?? 0) },
        { name: "سفارش‌ها", count: Number(orderCount?.n ?? 0) },
        { name: "وظایف", count: Number(taskCount?.n ?? 0) },
        { name: "اتوماسیون‌ها", count: Number(wfCount?.n ?? 0) },
        { name: "اتصال‌های ثبت‌شده", count: Number(intCount?.n ?? 0) },
      ],
      orgsCreatedMonthly: months,
      templateDistribution: TEMPLATE_LIST.map((t) => ({
        name: t.nameFa,
        value: orgs.filter((o) => o.industry === t.key).length,
      }))
        .filter((x) => x.value > 0)
        .sort((a, b) => b.value - a.value),
    };
  }),

  content: adminQuery.query(async () => {
    const db = getDb();
    return {
      blog: await db.select().from(blogPosts).orderBy(desc(blogPosts.id)),
      faqs: await db.select().from(faqs).orderBy(asc(faqs.sortOrder)),
      pages: await db.select().from(cmsPages).orderBy(asc(cmsPages.id)),
      contacts: await db.select().from(contactMessages).orderBy(desc(contactMessages.id)).limit(150),
      tickets: await db.select().from(supportTickets).orderBy(desc(supportTickets.id)).limit(150),
    };
  }),

  saveBlog: adminQuery
    .input(
      z.object({
        id: z.number().int().positive().optional(),
        slug: z.string().min(2).max(180),
        title: z.string().min(4).max(200),
        excerpt: z.string().max(500),
        content: z.string().min(50),
        category: z.string().min(2).max(60),
        tags: z.array(z.string()).max(10),
        coverAccent: z.string().max(20).default("#6334EB"),
        authorName: z.string().max(100).default("تیم پارامیس"),
        seoTitle: z.string().max(200).optional(),
        seoDescription: z.string().max(320).optional(),
        status: z.enum(["draft", "published"]),
        readingMinutes: z.number().int().min(1).max(60).default(5),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const slug = slugify(input.slug);
      const dup = (await db.select().from(blogPosts).where(eq(blogPosts.slug, slug)).limit(1))[0];
      if (dup && dup.id !== input.id) throw new TRPCError({ code: "CONFLICT", message: "این slug قبلاً برای مقاله دیگری استفاده شده است." });
      const values = {
        slug,
        title: input.title,
        excerpt: input.excerpt,
        content: input.content,
        category: input.category,
        tags: input.tags,
        coverAccent: input.coverAccent,
        authorName: input.authorName,
        seoTitle: input.seoTitle || `${input.title} | وبلاگ پارامیس`,
        seoDescription: input.seoDescription || input.excerpt.slice(0, 155),
        status: input.status,
        publishedAt: input.status === "published" ? new Date() : null,
        readingMinutes: input.readingMinutes,
      };
      if (input.id) {
        const prev = (await db.select().from(blogPosts).where(eq(blogPosts.id, input.id)).limit(1))[0];
        await db
          .update(blogPosts)
          .set({ ...values, publishedAt: input.status === "published" ? prev?.publishedAt ?? new Date() : null })
          .where(eq(blogPosts.id, input.id));
      } else {
        await db.insert(blogPosts).values(values);
      }
      await adminAudit(ctx.user, "admin.blog_saved", "blog", slug, `ذخیره مقاله «${input.title}»`);
      return { ok: true, slug };
    }),

  deleteBlog: adminQuery.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    await getDb().delete(blogPosts).where(eq(blogPosts.id, input.id));
    await adminAudit(ctx.user, "admin.blog_deleted", "blog", String(input.id), "حذف مقاله وبلاگ");
    return { ok: true };
  }),

  saveFaq: adminQuery
    .input(z.object({ id: z.number().int().positive().optional(), question: z.string().min(5).max(300), answer: z.string().min(10).max(4000), category: z.string().max(60).default("عمومی"), sortOrder: z.number().int().default(0), isPublished: z.boolean().default(true) }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      if (input.id) {
        await db.update(faqs).set({ question: input.question, answer: input.answer, category: input.category, sortOrder: input.sortOrder, isPublished: input.isPublished }).where(eq(faqs.id, input.id));
      } else {
        await db.insert(faqs).values({ question: input.question, answer: input.answer, category: input.category, sortOrder: input.sortOrder, isPublished: input.isPublished });
      }
      await adminAudit(ctx.user, "admin.faq_saved", "faq", input.question.slice(0, 40), "ذخیره سوال متداول");
      return { ok: true };
    }),

  deleteFaq: adminQuery.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    await getDb().delete(faqs).where(eq(faqs.id, input.id));
    await adminAudit(ctx.user, "admin.faq_deleted", "faq", String(input.id), "حذف سوال متداول");
    return { ok: true };
  }),

  saveCmsPage: adminQuery
    .input(
      z.object({
        pageKey: z.string().min(1).max(120),
        seoTitle: z.string().max(200).optional().nullable(),
        seoDescription: z.string().max(320).optional().nullable(),
        heroTitle: z.string().max(200).optional().nullable(),
        heroSubtitle: z.string().max(500).optional().nullable(),
        extra: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const existing = (await db.select().from(cmsPages).where(eq(cmsPages.pageKey, input.pageKey)).limit(1))[0];
      const values = {
        seoTitle: input.seoTitle ?? existing?.seoTitle ?? null,
        seoDescription: input.seoDescription ?? existing?.seoDescription ?? null,
        heroTitle: input.heroTitle ?? existing?.heroTitle ?? null,
        heroSubtitle: input.heroSubtitle ?? existing?.heroSubtitle ?? null,
        extra: input.extra ?? existing?.extra ?? {},
      };
      if (existing) {
        await db.update(cmsPages).set(values).where(eq(cmsPages.id, existing.id));
      } else {
        await db.insert(cmsPages).values({ pageKey: input.pageKey, ...values });
      }
      await adminAudit(ctx.user, "admin.cms_page_saved", "cms_page", input.pageKey, `ذخیره صفحه CMS «${input.pageKey}»`);
      return { ok: true };
    }),

  updateContactMessage: adminQuery
    .input(z.object({ id: z.number().int().positive(), status: z.enum(["new", "read", "replied", "archived"]), adminNote: z.string().max(2000).optional() }))
    .mutation(async ({ ctx, input }) => {
      await getDb().update(contactMessages).set({ status: input.status, adminNote: input.adminNote ?? null }).where(eq(contactMessages.id, input.id));
      await adminAudit(ctx.user, "admin.contact_updated", "contact", String(input.id), `بررسی پیام تماس #${input.id}`);
      return { ok: true };
    }),

  replyTicket: adminQuery
    .input(z.object({ id: z.number().int().positive(), adminReply: z.string().min(2).max(4000), status: z.enum(["open", "answered", "closed"]).default("answered") }))
    .mutation(async ({ ctx, input }) => {
      await getDb().update(supportTickets).set({ adminReply: input.adminReply, status: input.status }).where(eq(supportTickets.id, input.id));
      await adminAudit(ctx.user, "admin.ticket_replied", "ticket", String(input.id), `پاسخ به تیکت پشتیبانی #${input.id}`);
      return { ok: true };
    }),

  securityChecklist: adminQuery.query(async () => {
    const db = getDb();
    const [auditCount] = await db.select({ n: sql<number>`COUNT(*)` }).from(auditLogs);
    const items = [
      { key: "scrypt", label: "هش رمز عبور با scrypt و salt تصادفی", ok: true, detail: "پیاده‌سازی‌شده در api/lib-local/security.ts — رمزها به‌صورت متن ساده ذخیره نمی‌شوند." },
      { key: "cookie", label: "کوکی نشست HttpOnly و SameSite امن", ok: true, detail: "کوکی kimi_sid فقط در سرور قابل خواندن است؛ در تولید SameSite=None با Secure." },
      { key: "rbac", label: "کنترل نقش در سطح سرور (RBAC) برای همه روترها", ok: true, detail: "tenantQuery / tenantMutation / adminQuery در تمام اندپوینت‌های حساس فعال است." },
      { key: "tenant_iso", label: "جداسازی اجباری Tenant بر پایه orgId در تمام کوئری‌ها", ok: true, detail: "resolveTenant عضویت واقعی کاربر را در همان سازمان بررسی می‌کند." },
      { key: "medical_iso", label: "تفکیک داده‌های بالینی کلینیک از CRM و AI", ok: true, detail: "یادداشت‌های بالینی با مجوز medical.view/manage محافظت و از اسنپ‌شات AI حذف می‌شوند." },
      { key: "ai_key", label: "عدم افشای کلید و URL سرویس هوش مصنوعی به مرورگر", ok: true, detail: "فراخوانی Kimi Gateway فقط در سمت سرور با هدر X-Kimi-App-Id انجام می‌شود." },
      { key: "pay_verify", label: "تأیید تراکنش پرداخت فقط در سرور و Idempotent", ok: true, detail: "پارامترهای مرورگر اعتبار پرداخت ایجاد نمی‌کنند؛ اتمیک WHERE status != 'paid'." },
      { key: "ssrf", label: "محافظت SSRF برای وب‌هوک‌های اتوماسیون", ok: true, detail: "مسدودسازی localhost، IP خصوصی و loopback در assertSafeWebhookUrl." },
      { key: "rate_limit", label: "محدودسازی نرخ درخواست (Rate Limiting) در احراز هویت و AI و API", ok: true, detail: "فعال روی login, register, AI chat, checkout, contact و REST API." },
      { key: "audit", label: "ثبت لاگ حسابرسی عملیات حساس", ok: true, detail: `${Number(auditCount?.n ?? 0)} رکورد حسابرسی در دیتابیس ثبت شده است.`, count: Number(auditCount?.n ?? 0) },
      {
        key: "env_kimi",
        label: "متغیر محیطی سرویس هوش مصنوعی (بدون نمایش مقدار)",
        ok: isGatewayEnvPresent(),
        detail: isGatewayEnvPresent() ? "متغیر محیطی در سرور موجود است." : "متغیر محیطی در این محیط دیده نمی‌شود — قابلیت AI وارد حالت کاهش سالم می‌شود.",
      },
      {
        key: "env_zarinpal",
        label: "کلید Zarinpal در متغیرهای محیطی (بدون نمایش مقدار)",
        ok: Boolean(process.env.ZARINPAL_MERCHANT_ID),
        detail: process.env.ZARINPAL_MERCHANT_ID ? "پیکربندی شده است." : "تنظیم نشده — تا زمان تنظیم، درگاه Sandbox آزمایشی فعال است.",
      },
      {
        key: "env_idpay",
        label: "کلید IDPay در متغیرهای محیطی (بدون نمایش مقدار)",
        ok: Boolean(process.env.IDPAY_API_KEY),
        detail: process.env.IDPAY_API_KEY ? "پیکربندی شده است." : "تنظیم نشده — تا زمان تنظیم، درگاه Sandbox آزمایشی فعال است.",
      },
    ];
    return { items, generatedAt: new Date() };
  }),

  auditLogs: adminQuery.input(z.object({ limit: z.number().int().min(10).max(300).default(100) }).optional()).query(async ({ input }) => {
    return getDb().select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(input?.limit ?? 100);
  }),

  platformSettings: adminQuery.query(async () => {
    const row = (await getDb().select().from(cmsPages).where(eq(cmsPages.pageKey, "platform_settings")).limit(1))[0];
    return (row?.extra as Record<string, unknown>) ?? {};
  }),

  savePlatformSettings: adminQuery
    .input(
      z.object({
        maintenanceMode: z.boolean().default(false),
        publicDemoEnabled: z.boolean().default(true),
        registrationEnabled: z.boolean().default(true),
        supportEmail: z.string().email().optional().or(z.literal("")),
        announcementBanner: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const existing = (await db.select().from(cmsPages).where(eq(cmsPages.pageKey, "platform_settings")).limit(1))[0];
      const extra = {
        maintenanceMode: input.maintenanceMode,
        publicDemoEnabled: input.publicDemoEnabled,
        registrationEnabled: input.registrationEnabled,
        supportEmail: input.supportEmail ? normalizeEmail(input.supportEmail) : "",
        announcementBanner: input.announcementBanner ?? "",
      };
      if (existing) await db.update(cmsPages).set({ extra }).where(eq(cmsPages.id, existing.id));
      else await db.insert(cmsPages).values({ pageKey: "platform_settings", extra });
      await adminAudit(ctx.user, "admin.platform_settings_saved", "settings", "platform", "به‌روزرسانی تنظیمات کلی پلتفرم");
      return { ok: true };
    }),
});
