import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { CustomFieldDef, PipelineStage, SavedView } from "@contracts/domain";
import { getDb } from "../queries/connection";
import {
  branches,
  cmsPages,
  customRoles,
  customers,
  deals,
  invitations,
  memberships,
  organizations,
  orders,
  plans,
  subscriptions,
  tasks,
  templateRegistry,
  users,
  xpRules,
  bookings,
  catalogItems,
  contracts,
  properties,
  projects,
  feedback,
  onboardingDrafts,
} from "@db/schema";
import { TEMPLATE_LIST, FLAGSHIP_KEYS, getSolutionPage, getTemplate } from "@contracts/templates";
import { ALL_PERMISSIONS } from "@contracts/constants";
import { createRouter, publicQuery, authedQuery } from "../middleware";
import { tenantInputBase, tenantMutation, tenantQuery, audit, guardPublicDemoMutation } from "../lib-local/tenant";
import { checkRateLimit, getClientIp, randomToken } from "../lib-local/security";
import { addDays } from "../lib-local/time";
import { ensureDatabase } from "../lib-local/bootstrap";
import { installTemplateForOrg, resetDemoTenant, ensureDemoTenant, defaultCatalogForTemplate } from "../seed/engine";
import { TEMPLATES } from "@contracts/templates";
import { getEffectiveTemplateModules } from "../lib-local/template-modules";
import { persianMatch } from "../lib-local/persian";
import { normalizeIranContactPhone } from "../lib-local/security";
import { emitBusinessEvent } from "../lib-local/gamification";
import { getPlatformFlags } from "../lib-local/platform-flags";

async function mergedTemplates() {
  const regs = await getDb().select().from(templateRegistry);
  const regMap = new Map(regs.map((r) => [r.templateKey, r]));
  return TEMPLATE_LIST.map((t) => {
    const r = regMap.get(t.key);
    const ov = (r?.overrides ?? {}) as Record<string, unknown>;
    const status = r?.status ?? "published";
    return {
      ...t,
      registryVersion: r?.version ?? t.version,
      registryStatus: status,
      nameFa: (ov.nameFa as string) || t.nameFa,
      taglineFa: (ov.taglineFa as string) || t.taglineFa,
      accent: (ov.accent as string) || t.accent,
    };
  });
}

export const orgsRouter = createRouter({
  listTemplates: publicQuery.query(async () => {
    await ensureDatabase();
    return mergedTemplates();
  }),

  solutionPage: publicQuery.input(z.object({ slug: z.string() })).query(async ({ input }) => {
    await ensureDatabase();
    const info = getSolutionPage(input.slug);
    if (!info) throw new TRPCError({ code: "NOT_FOUND", message: "صفحه صنعت یافت نشد." });
    const cms = (await getDb().select().from(cmsPages).where(eq(cmsPages.pageKey, `solution:${input.slug}`)).limit(1))[0] ?? null;
    return { ...info, cms };
  }),

  publicStats: publicQuery.query(async () => {
    await ensureDatabase();
    const db = getDb();
    const [orgC] = await db.select({ c: sql<number>`COUNT(*)` }).from(organizations).where(eq(organizations.isDemo, false));
    const [demoC] = await db.select({ c: sql<number>`COUNT(*)` }).from(organizations).where(eq(organizations.isDemo, true));
    const [userC] = await db.select({ c: sql<number>`COUNT(*)` }).from(users);
    return {
      organizations: Number(orgC?.c ?? 0),
      demoWorkspaces: Number(demoC?.c ?? 0),
      users: Number(userC?.c ?? 0),
      templatesCount: TEMPLATE_LIST.length,
      flagshipDemos: FLAGSHIP_KEYS.length,
    };
  }),

  demoHub: publicQuery.query(async () => {
    await ensureDatabase();
    const db = getDb();
    // Ensure flagship 6 exist
    for (const k of FLAGSHIP_KEYS) await ensureDemoTenant(k);
    const demos = await db.select().from(organizations).where(eq(organizations.isDemo, true)).orderBy(organizations.id);
    const out = [];
    for (const d of demos) {
      const t = getTemplate(d.industry);
      const [mc] = await db.select({ c: sql<number>`COUNT(*)` }).from(memberships).where(eq(memberships.orgId, d.id));
      const [cc] = await db.select({ c: sql<number>`COUNT(*)` }).from(customers).where(and(eq(customers.orgId, d.id), isNull(customers.deletedAt)));
      const [oc] = await db.select({ c: sql<number>`COUNT(*)` }).from(orders).where(eq(orders.orgId, d.id));
      const [rev] = await db.select({ s: sql<number>`COALESCE(SUM(${orders.total}), 0)` }).from(orders).where(and(eq(orders.orgId, d.id), eq(orders.status, "completed")));
      out.push({
        orgId: d.id,
        slug: d.slug,
        demoKey: d.demoKey || d.industry,
        name: d.name,
        templateNameFa: t.nameFa,
        accent: t.accent,
        icon: t.icon,
        tagline: t.taglineFa,
        isFlagship: (FLAGSHIP_KEYS as readonly string[]).includes(d.demoKey || d.industry),
        membersCount: Number(mc?.c ?? 0),
        customersCount: Number(cc?.c ?? 0),
        ordersCount: Number(oc?.c ?? 0),
        revenue30: Number(rev?.s ?? 0),
        enabledModulesCount: (d.enabledModules ?? []).length,
      });
    }
    const templates = await mergedTemplates();
    return { demos: out, templates };
  }),

  enterDemo: publicQuery.input(z.object({ slug: z.string().min(2) })).mutation(async ({ ctx, input }) => {
    await ensureDatabase();
    const pflags = await getPlatformFlags();
    if (!pflags.publicDemoEnabled) throw new TRPCError({ code: "FORBIDDEN", message: "ورود به فضاهای نمایشی عمومی موقتاً توسط مدیر پلتفرم غیرفعال شده است." });
    const ip = getClientIp(ctx.req.headers);
    const rl = checkRateLimit(`enter-demo:${ip}`, 30, 10 * 60 * 1000);
    if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "لطفاً چند دقیقه دیگر دوباره تلاش کنید." });
    const res = await ensureDemoTenant(input.slug);
    return { ok: true as const, orgId: res.orgId, slug: res.slug, path: `/demo/${input.slug}` };
  }),

  resetDemo: tenantMutation(z.object({ ...tenantInputBase }).merge(z.object({})), undefined, async ({ input, tctx }) => {
    if (!tctx.org.isDemo) throw new TRPCError({ code: "FORBIDDEN", message: "فقط فضای کاری نمایشی قابل بازنشانی است." });
    if (!tctx.isPublicDemo && tctx.realMember.jobRole !== "owner") {
      throw new TRPCError({ code: "FORBIDDEN", message: "فقط مدیر می‌تواند داده‌های نمایشی را بازنشانی کند." });
    }
    const rl = checkRateLimit(`reset-demo:${tctx.org.id}`, 6, 15 * 60 * 1000);
    if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: `امکان بازنشانی هر ۱۵ دقیقه یک‌بار فراهم است. ${rl.retryAfterSec} ثانیه دیگر تلاش کنید.` });
    return resetDemoTenant(input.orgId);
  }),

  personas: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    const rows = await getDb().select().from(memberships).where(and(eq(memberships.orgId, tctx.org.id), eq(memberships.status, "active"))).orderBy(memberships.id);
    return rows.map((m) => ({
      id: m.id,
      displayName: m.displayName,
      jobRole: m.jobRole,
      jobRoleLabel: m.jobRoleLabel,
      avatarColor: m.avatarColor,
      teamName: m.teamName,
      permissions: m.jobRole === "owner" ? tctx.template.roles[0]?.permissions ?? m.permissions : m.permissions,
      isCurrentRealUser: tctx.user?.id != null && m.userId === tctx.user.id,
    }));
  }),

  context: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    const db = getDb();
    const org = tctx.org;
    const template = tctx.template;
    const roles = await db.select().from(customRoles).where(eq(customRoles.orgId, org.id));
    let plan = null;
    if (org.planId) plan = (await db.select().from(plans).where(eq(plans.id, org.planId)).limit(1))[0] ?? null;
    const allMembers = await db.select({ id: memberships.id, displayName: memberships.displayName, jobRole: memberships.jobRole, jobRoleLabel: memberships.jobRoleLabel, avatarColor: memberships.avatarColor }).from(memberships).where(and(eq(memberships.orgId, org.id), eq(memberships.status, "active")));
    return {
      org,
      member: { ...tctx.member, permissions: tctx.permissions },
      realMember: tctx.realMember,
      permissions: tctx.permissions,
      isPublicDemo: tctx.isPublicDemo,
      template: { ...template, nameFa: template.nameFa, modules: getEffectiveTemplateModules(org, template) },
      roles,
      plan,
      membersDirectory: allMembers,
      allPermissions: ALL_PERMISSIONS,
    };
  }),

  myOrgs: authedQuery.query(async ({ ctx }) => {
    await ensureDatabase();
    const db = getDb();
    const ms = await db.select().from(memberships).where(and(eq(memberships.userId, ctx.user.id), inArray(memberships.status, ["active", "invited"])));
    const out = [];
    for (const m of ms) {
      const o = (await db.select().from(organizations).where(eq(organizations.id, m.orgId)).limit(1))[0];
      if (!o || o.isDemo) continue;
      out.push({ orgId: o.id, name: o.name, slug: o.slug, industry: o.industry, accentColor: o.accentColor, memberId: m.id, jobRoleLabel: m.jobRoleLabel || m.jobRole, subscriptionStatus: o.subscriptionStatus });
    }
    return out;
  }),

  getOnboardingDraft: authedQuery.query(async ({ ctx }) => {
    await ensureDatabase();
    const rows = await getDb().select().from(onboardingDrafts).where(eq(onboardingDrafts.userId, ctx.user.id)).limit(1);
    return rows[0] ?? null;
  }),

  saveOnboardingDraft: authedQuery.input(z.object({ currentStep: z.number().int().min(0).max(12), data: z.record(z.string(), z.unknown()) })).mutation(async ({ ctx, input }) => {
    await ensureDatabase();
    const db = getDb();
    const existing = await db.select({ id: onboardingDrafts.id }).from(onboardingDrafts).where(eq(onboardingDrafts.userId, ctx.user.id)).limit(1);
    if (existing[0]) {
      await db.update(onboardingDrafts).set({ currentStep: input.currentStep, data: input.data, updatedAt: new Date() }).where(eq(onboardingDrafts.id, existing[0].id));
    } else {
      await db.insert(onboardingDrafts).values({ userId: ctx.user.id, currentStep: input.currentStep, data: input.data });
    }
    return { ok: true as const, savedAt: new Date() };
  }),

  createOrganization: authedQuery
    .input(
      z.object({
        name: z.string().trim().min(2).max(150),
        industryKey: z.string().min(2),
        size: z.string().default("small"),
        employeeCount: z.number().int().min(1).max(10000).default(5),
        province: z.string().default("تهران"),
        city: z.string().default("تهران"),
        address: z.string().default(""),
        phone: z.string().optional(),
        currency: z.enum(["IRT", "IRR"]).default("IRT"),
        calendar: z.enum(["jalali", "gregorian"]).default("jalali"),
        accentColor: z.string().default("#AD3926"),
        extraBranches: z.array(z.object({ name: z.string().min(2).max(128), city: z.string().max(64).optional(), address: z.string().max(300).optional() })).max(20).optional(),
        modules: z.array(z.string()).optional(),
        pipelineStages: z.array(z.custom<PipelineStage>()).optional(),
        customFields: z.array(z.custom<CustomFieldDef>()).optional(),
        rolesToActivate: z.array(z.string()).optional(),
        inviteEmails: z.array(z.string().email()).max(30).default([]),
        planCode: z.string().default("professional"),
        sampleData: z.boolean().default(false),
        businessGoal: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await ensureDatabase();
      const db = getDb();
      const normalizedKey = input.industryKey === "restaurant" ? "cafe" : input.industryKey;
      if (!TEMPLATES[normalizedKey]) throw new TRPCError({ code: "BAD_REQUEST", message: "صنعت انتخاب‌شده معتبر نیست. لطفاً یکی از ۱۸ صنعت موجود را انتخاب کنید." });
      const t = getTemplate(normalizedKey);
      if (input.phone && input.phone.trim() && !normalizeIranContactPhone(input.phone)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "شماره تماس سازمان معتبر نیست؛ شماره موبایل ۱۱ رقمی با ۰۹ یا شماره ثابت معتبر وارد کنید." });
      }

      const myOwned = await db.select({ c: sql<number>`COUNT(*)` }).from(memberships).where(and(eq(memberships.userId, ctx.user.id), eq(memberships.jobRole, "owner")));
      if (Number(myOwned[0]?.c ?? 0) >= 10) throw new TRPCError({ code: "FORBIDDEN", message: "سقف تعداد فضاهای کاری ایجادشده برای این حساب تکمیل شده است." });

      const plan = (await db.select().from(plans).where(eq(plans.code, input.planCode)).limit(1))[0] ?? (await db.select().from(plans).where(eq(plans.code, "professional")).limit(1))[0];
      const baseSlug = `biz-${randomToken(4)}`;

      const ins = await db.insert(organizations).values({
        name: input.name.trim(),
        slug: baseSlug,
        industry: t.key,
        templateVersion: t.version,
        size: input.size,
        employeeCount: input.employeeCount,
        province: input.province,
        city: input.city,
        address: input.address,
        timezone: "Asia/Tehran",
        currency: input.currency,
        calendar: input.calendar,
        locale: "fa",
        accentColor: input.accentColor || t.accent,
        enabledModules: input.modules?.length ? input.modules : t.modules.filter((m) => m.defaultEnabled).map((m) => m.key),
        pipelineStages: input.pipelineStages?.length ? input.pipelineStages : t.pipelineStages,
        customFields: input.customFields ?? [],
        planId: plan?.id ?? null,
        subscriptionStatus: plan && plan.monthlyPrice === 0 ? "active" : "trialing",
        trialEndsAt: plan && plan.monthlyPrice === 0 ? null : addDays(new Date(), 14),
        isDemo: false,
        isSampleAllowed: input.sampleData,
        settings: { businessGoal: input.businessGoal ?? "", rolesToActivate: input.rolesToActivate ?? [] },
      });
      const orgId = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);

      await installTemplateForOrg(orgId, t.key, { fullReplaceModules: false });
      if (input.modules?.length) {
        await db.update(organizations).set({ enabledModules: Array.from(new Set([...input.modules, "dashboard"])) }).where(eq(organizations.id, orgId));
      }

      const ownerPerms = t.roles[0]?.permissions ?? ["crm.view", "crm.manage", "deals.view", "deals.manage"];
      const mIns = await db.insert(memberships).values({
        orgId,
        userId: ctx.user.id,
        displayName: ctx.user.name || input.name,
        email: ctx.user.email,
        phone: input.phone && input.phone.trim() ? input.phone.trim() : ctx.user.phone,
        jobRole: "owner",
        jobRoleLabel: t.roles[0]?.labelFa || "مدیر مجموعه",
        permissions: ownerPerms,
        branchName: "شعبه مرکزی",
        teamName: "مدیریت",
        status: "active",
        xp: 0,
        coins: 0,
        level: 1,
        avatarColor: t.accent,
        isDemoPersona: false,
      });
      const memberId = Number((mIns as unknown as [{ insertId: number }])[0]?.insertId ?? 0);

      if (plan) {
        await db.insert(subscriptions).values({
          orgId,
          planId: plan.id,
          status: plan.monthlyPrice === 0 ? "active" : "trialing",
          billingCycle: "monthly",
          trialEndsAt: plan.monthlyPrice === 0 ? null : addDays(new Date(), 14),
          currentPeriodEnd: addDays(new Date(), 14),
        });
      }

      // Branch from input city
      const brRows = await db.select().from(branches).where(eq(branches.orgId, orgId));
      if (brRows[0] && input.city) {
        await db.update(branches).set({ city: input.city, address: input.address || brRows[0].address }).where(eq(branches.id, brRows[0].id));
      }

      // Additional branches from onboarding step 6 (clamped to plan branch limit and reported honestly)
      const maxBranches = plan?.limits?.branches ?? 1;
      const extraBranchesCreated: string[] = [];
      for (const eb of (input.extraBranches ?? []).slice(0, Math.max(0, maxBranches - 1))) {
        await db.insert(branches).values({ orgId, name: eb.name.trim(), city: eb.city || input.city, address: eb.address || null, isMain: false });
        extraBranchesCreated.push(eb.name.trim());
      }
      const totalBranchesCreated = 1 + extraBranchesCreated.length;
      if (totalBranchesCreated !== 1) {
        await db.update(organizations).set({ branchesCount: totalBranchesCreated }).where(eq(organizations.id, orgId));
      }

      // Invitations (token links)
      const createdInvites: Array<{ email: string; token: string }> = [];
      const now = new Date();
      for (const rawEmail of input.inviteEmails.slice(0, 30)) {
        const email = rawEmail.trim().toLowerCase();
        if (!email) continue;
        const token = randomToken(20);
        const defaultRole = t.roles[1] ?? t.roles[0];
        await db.insert(invitations).values({
          orgId,
          email,
          displayName: email.split("@")[0],
          jobRole: defaultRole.key,
          jobRoleLabel: defaultRole.labelFa,
          permissions: defaultRole.permissions,
          token,
          status: "pending",
          invitedByMemberId: memberId,
          expiresAt: addDays(now, 14),
        });
        createdInvites.push({ email, token });
      }

      // Optional clearly-marked starter sample data (removable in 1 click via removeSampleData)
      if (input.sampleData) {
        const lib = defaultCatalogForTemplate(t);
        for (const c of lib.slice(0, 6)) {
          await db.insert(catalogItems).values({
            orgId, sku: `S-${randomToken(3)}`, name: c.name, category: c.category, kind: c.kind, price: c.price, cost: c.cost, durationMinutes: c.durationMinutes, stockQty: c.stockQty, reorderPoint: c.reorderPoint, unit: c.unit, isAvailable: true, isSample: true,
          });
        }
        for (let i = 0; i < 6; i++) {
          await db.insert(customers).values({
            orgId,
            code: `C-${i + 1}`,
            name: ["مشتری نمونه سارا احمدی", "مشتری نمونه علی رضایی", "مشتری نمونه مریم کریمی", "مشتری نمونه رضا موسوی", "مشتری نمونه نرگس صادقی", "مشتری نمونه امیر تهرانی"][i],
            phone: `09120000${String(100 + i)}`,
            segment: i % 2 === 0 ? "lead" : "new",
            source: "داده نمونه اولیه",
            tags: ["نمونه"],
            loyaltyPoints: 50,
            aiScore: 70,
            assignedToMemberId: memberId,
            isSample: true,
          });
        }
        await db.insert(tasks).values({
          orgId,
          title: "مشاهده و تکمیل اولین وظیفه برای دریافت XP (داده نمونه)",
          description: "با کلیک روی دکمه تکمیل، سیستم XP واقعی به شما تعلق می‌گیرد.",
          status: "todo",
          priority: "high",
          dueAt: addDays(new Date(), 1),
          assignedToMemberId: memberId,
          createdByMemberId: memberId,
          xpReward: 25,
          isSample: true,
        });
      }

      // Welcome onboarding XP event (idempotent)
      await emitBusinessEvent(
        {
          org: (await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1))[0],
          member: (await db.select().from(memberships).where(eq(memberships.id, memberId)).limit(1))[0],
          realMember: (await db.select().from(memberships).where(eq(memberships.id, memberId)).limit(1))[0],
          user: ctx.user,
          permissions: ownerPerms,
          isPublicDemo: false,
          template: t,
          ip: getClientIp(ctx.req.headers),
        },
        { eventType: "onboarding_completed", eventKey: `onboarding:${orgId}`, memberId, skipWorkflows: true, reasonLabel: "راه‌اندازی اولیه فضای کاری" },
      );

      // Remove draft after successful install
      await db.delete(onboardingDrafts).where(eq(onboardingDrafts.userId, ctx.user.id));

      await audit(
        {
          org: (await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1))[0],
          member: (await db.select().from(memberships).where(eq(memberships.id, memberId)).limit(1))[0],
          realMember: (await db.select().from(memberships).where(eq(memberships.id, memberId)).limit(1))[0],
          user: ctx.user,
          permissions: ownerPerms,
          isPublicDemo: false,
          template: t,
          ip: getClientIp(ctx.req.headers),
        },
        "org.created",
        "organization",
        orgId,
        `ایجاد سازمان «${input.name}» با قالب ${t.nameFa}`,
      );

      return { ok: true as const, orgId, slug: baseSlug, inviteTokens: createdInvites, branchesCreated: totalBranchesCreated, extraBranchesCreated };
    }),

  updateSettings: tenantMutation(
    z.object({
      ...tenantInputBase,
      name: z.string().min(2).max(150).optional(),
      city: z.string().max(64).optional(),
      province: z.string().max(64).optional(),
      address: z.string().max(500).optional(),
      currency: z.enum(["IRT", "IRR"]).optional(),
      calendar: z.enum(["jalali", "gregorian"]).optional(),
      accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      logoText: z.string().max(60).optional(),
    }),
    "settings.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
      const patch: Partial<typeof organizations.$inferInsert> = { updatedAt: new Date() };
      if (input.name) patch.name = input.name.trim();
      if (input.city !== undefined) patch.city = input.city;
      if (input.province !== undefined) patch.province = input.province;
      if (input.address !== undefined) patch.address = input.address;
      if (input.currency) patch.currency = input.currency;
      if (input.calendar) patch.calendar = input.calendar;
      if (input.accentColor) patch.accentColor = input.accentColor;
      if (input.logoText !== undefined) patch.settings = { ...((tctx.org.settings ?? {}) as Record<string, unknown>), logoText: input.logoText };
      await getDb().update(organizations).set(patch).where(eq(organizations.id, tctx.org.id));
      await audit(tctx, "org.update_settings", "organization", tctx.org.id, "بروزرسانی تنظیمات کلی سازمان");
      return { ok: true as const };
    },
  ),

  saveCustomization: tenantMutation(
    z.object({
      ...tenantInputBase,
      customFields: z.array(z.custom<CustomFieldDef>()).optional(),
      pipelineStages: z.array(z.custom<PipelineStage>()).optional(),
      hiddenModules: z.array(z.string()).optional(),
      navOrder: z.array(z.string()).optional(),
      dashboardWidgets: z.array(z.string()).optional(),
      customViews: z.array(z.custom<SavedView>()).optional(),
      xpRulesEnabled: z.record(z.string(), z.boolean()).optional(),
      xpRulesOverrides: z.record(z.string(), z.number()).optional(),
      enabledModules: z.array(z.string()).optional(),
    }),
    "settings.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
      const db = getDb();
      if (input.customFields) {
        let limit = 1000;
        if (tctx.org.planId) {
          const p = (await db.select().from(plans).where(eq(plans.id, tctx.org.planId)).limit(1))[0];
          if (p) limit = p.limits.customFields;
        }
        if (input.customFields.length > limit) {
          throw new TRPCError({ code: "FORBIDDEN", message: `تعداد فیلدهای سفارشی بیشتر از سقف طرح فعلی (${limit} فیلد) است. لطفاً طرح خود را ارتقا دهید یا فیلد کمتر استفاده کنید.` });
        }
      }
      if (input.pipelineStages && input.pipelineStages.length < 2) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "قیف فروش باید حداقل دو مرحله داشته باشد." });
      }
      const patch: Partial<typeof organizations.$inferInsert> = { updatedAt: new Date() };
      if (input.customFields) patch.customFields = input.customFields;
      if (input.pipelineStages) patch.pipelineStages = input.pipelineStages;
      if (input.hiddenModules) patch.hiddenModules = input.hiddenModules;
      if (input.navOrder) patch.navOrder = input.navOrder;
      if (input.dashboardWidgets) patch.dashboardWidgets = input.dashboardWidgets;
      if (input.customViews) patch.customViews = input.customViews as typeof organizations.$inferInsert["customViews"];
      if (input.xpRulesEnabled !== undefined) patch.xpRulesEnabled = input.xpRulesEnabled;
      if (input.xpRulesOverrides) patch.xpRulesOverrides = input.xpRulesOverrides as typeof organizations.$inferInsert["xpRulesOverrides"];
      if (input.enabledModules) {
        patch.enabledModules = Array.from(new Set(["dashboard", ...input.enabledModules]));
      }
      await db.update(organizations).set(patch).where(eq(organizations.id, tctx.org.id));
      await audit(tctx, "customization.save", "organization", tctx.org.id, "ذخیره تغییرات استودیو سفارشی‌سازی");
      return { ok: true as const };
    },
  ),

  installTemplate: tenantMutation(z.object({ ...tenantInputBase, templateKey: z.string() }), "settings.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    const normKey = input.templateKey === "restaurant" ? "cafe" : input.templateKey;
    if (!TEMPLATES[normKey]) throw new TRPCError({ code: "BAD_REQUEST", message: "قالب صنعتی انتخاب‌شده معتبر نیست." });
    const res = await installTemplateForOrg(tctx.org.id, normKey, { fullReplaceModules: false });
    await audit(tctx, "template.install", "organization", tctx.org.id, `نصب/تکمیل قالب صنعتی ${input.templateKey} (بدون بازنویسی سفارشی‌سازی‌ها)`);
    return res;
  }),

  removeSampleData: tenantMutation(z.object({ ...tenantInputBase }), "settings.manage", async ({ tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    const db = getDb();
    const id = tctx.org.id;
    await db.delete(tasks).where(and(eq(tasks.orgId, id), eq(tasks.isSample, true)));
    await db.delete(orders).where(and(eq(orders.orgId, id), eq(orders.isSample, true)));
    await db.delete(deals).where(and(eq(deals.orgId, id), eq(deals.isSample, true)));
    await db.delete(bookings).where(and(eq(bookings.orgId, id), eq(bookings.isSample, true)));
    await db.delete(properties).where(and(eq(properties.orgId, id), eq(properties.isSample, true)));
    await db.delete(contracts).where(and(eq(contracts.orgId, id), eq(contracts.isSample, true)));
    await db.delete(projects).where(and(eq(projects.orgId, id), eq(projects.isSample, true)));
    await db.delete(feedback).where(and(eq(feedback.orgId, id), eq(feedback.isSample, true)));
    await db.delete(customers).where(and(eq(customers.orgId, id), eq(customers.isSample, true)));
    await db.delete(catalogItems).where(and(eq(catalogItems.orgId, id), eq(catalogItems.isSample, true)));
    await db.update(organizations).set({ isSampleAllowed: false, updatedAt: new Date() }).where(eq(organizations.id, id));
    await audit(tctx, "sample_data.remove", "organization", id, "حذف کامل داده‌های نمونه برچسب‌خورده توسط مدیر");
    return { ok: true as const };
  }),

  globalSearch: tenantQuery(z.object({ ...tenantInputBase, q: z.string().min(1).max(80) }), undefined, async ({ input, tctx }) => {
    const db = getDb();
    const id = tctx.org.id;
    const q = input.q.trim();
    const out: Array<{ group: string; id: number; title: string; subtitle: string; hrefPath: string }> = [];
    const searchModules = getEffectiveTemplateModules(tctx.org, tctx.template);
    const modPath = (view: string, fallback: string) => (searchModules.find((m) => m.view === view)?.path || fallback).replace(/^\/app\/?/, "");
    if (tctx.permissions.includes("crm.view")) {
      const cs = await db.select().from(customers).where(and(eq(customers.orgId, id), isNull(customers.deletedAt), or(persianMatch(customers.name, q), sql`${customers.phone} LIKE ${`%${q.replace(/[%_]/g, "")}%`}`))).limit(6);
      for (const c of cs) out.push({ group: tctx.template.audienceLabel || "مشتریان", id: c.id, title: c.name, subtitle: c.phone, hrefPath: `${modPath("customers", "customers")}?open=${c.id}` });
    }
    if (tctx.permissions.includes("deals.view")) {
      const ds = await db.select().from(deals).where(and(eq(deals.orgId, id), persianMatch(deals.title, q))).limit(5);
      for (const d of ds) out.push({ group: "معاملات", id: d.id, title: d.title, subtitle: `مرحله ${d.stage}`, hrefPath: modPath("deals", "deals") });
    }
    if (tctx.permissions.includes("tasks.view")) {
      const ts = await db.select().from(tasks).where(and(eq(tasks.orgId, id), persianMatch(tasks.title, q))).limit(5);
      for (const tk of ts) out.push({ group: "وظایف", id: tk.id, title: tk.title, subtitle: tk.status === "done" ? "تکمیل‌شده" : "در حال انجام", hrefPath: modPath("tasks", "tasks") });
    }
    if (tctx.permissions.includes("catalog.view")) {
      const items = await db.select().from(catalogItems).where(and(eq(catalogItems.orgId, id), or(persianMatch(catalogItems.name, q), sql`COALESCE(${catalogItems.sku}, '') LIKE ${`%${q.replace(/[%_]/g, "")}%`}`))).limit(5);
      for (const ci of items) out.push({ group: tctx.template.catalogNoun, id: ci.id, title: ci.name, subtitle: ci.category, hrefPath: modPath("catalog", "catalog") });
    }
    if (tctx.permissions.includes("properties.view")) {
      const ps = await db.select().from(properties).where(and(eq(properties.orgId, id), or(persianMatch(properties.title, q), sql`${properties.code} LIKE ${`%${q.replace(/[%_]/g, "")}%`}`))).limit(4);
      for (const pr of ps) out.push({ group: "فایل‌های ملکی", id: pr.id, title: pr.title, subtitle: `${pr.code} • ${pr.district}`, hrefPath: modPath("properties", "properties") });
    }
    return out;
  }),

  auditLogs: tenantQuery(z.object({ ...tenantInputBase, limit: z.number().int().min(5).max(200).default(80) }), "settings.manage", async ({ input, tctx }) => {
    const rows = await getDb().select().from((await import("@db/schema")).auditLogs).where(eq((await import("@db/schema")).auditLogs.orgId, tctx.org.id)).orderBy(desc((await import("@db/schema")).auditLogs.id)).limit(input.limit);
    return rows;
  }),

  xpRulesList: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    return getDb().select().from(xpRules).where(eq(xpRules.orgId, tctx.org.id)).orderBy(xpRules.id);
  }),


  resolveSlug: publicQuery.input(z.object({ slug: z.string().min(2).max(160) })).query(async ({ input }) => {
    const row = (await getDb().select({ id: organizations.id, name: organizations.name, slug: organizations.slug, industry: organizations.industry, isDemo: organizations.isDemo }).from(organizations).where(eq(organizations.slug, input.slug)).limit(1))[0];
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "فضای کاری با این نشانی یافت نشد." });
    return row;
  }),

  listPublicInvitesLookup: publicQuery.input(z.object({ token: z.string() })).query(async ({ input }) => {
    const { lookupPublicInvite } = await import("../auth-router");
    return lookupPublicInvite(input.token);
  })

});

