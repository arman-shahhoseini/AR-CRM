import { createRouter } from "../middleware";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { ALL_PERMISSIONS } from "@contracts/constants";
import { getDb } from "../queries/connection";
import { branches, customRoles, invitations, memberships, organizations, plans, teams } from "@db/schema";
import { tenantInputBase, tenantMutation, tenantQuery, audit, guardPublicDemoMutation, computeMemberPermissions } from "../lib-local/tenant";
import { normalizeIranPhone, randomToken } from "../lib-local/security";
import { addDays, toFaDigits } from "../lib-local/time";
import { sendSms } from "../lib-local/messaging";

const validPermSet = new Set(ALL_PERMISSIONS.map((p) => p.key));
function cleanPermissions(perms: string[]): import("@contracts/domain").PermissionKey[] {
  return Array.from(new Set(perms.filter((p) => validPermSet.has(p as never)))) as import("@contracts/domain").PermissionKey[];
}

async function ensureInviteSlotAvailable(orgId: number, planId: number | null) {
  let limit = 1000;
  if (planId) {
    const p = (await getDb().select().from(plans).where(eq(plans.id, planId)).limit(1))[0];
    if (p) limit = p.limits.users;
  }
  const [{ c }] = await getDb()
    .select({ c: sql<number>`COUNT(*)` })
    .from(memberships)
    .where(and(eq(memberships.orgId, orgId), inArray(memberships.status, ["active", "invited"])));
  if (Number(c) >= limit) {
    throw new TRPCError({ code: "FORBIDDEN", message: `تعداد اعضای فعال و دعوت‌شده به سقف طرح فعلی (${toFaDigits(limit)} عضو) رسیده است. لطفاً طرح اشتراک را ارتقا دهید.` });
  }
}

export const teamRouter = createRouter({
  listMembers: tenantQuery(z.object({ ...tenantInputBase }), "team.view", async ({ tctx }) => {
    const rows = await getDb().select().from(memberships).where(and(eq(memberships.orgId, tctx.org.id), inArray(memberships.status, ["active", "invited", "suspended"]))).orderBy(memberships.id);
    return rows.map((m) => ({
      ...m,
      effectivePermissions: computeMemberPermissions(tctx.org, m, tctx.template),
      hasLogin: Boolean(m.userId),
    }));
  }),

  listInvitations: tenantQuery(z.object({ ...tenantInputBase }), "team.manage", async ({ tctx }) => {
    return getDb().select().from(invitations).where(eq(invitations.orgId, tctx.org.id)).orderBy(invitations.id);
  }),

  inviteMember: tenantMutation(
    z.object({
      ...tenantInputBase,
      email: z.string().email().optional().or(z.literal("")),
      phone: z.string().optional(),
      displayName: z.string().min(2).max(120),
      jobRole: z.string().min(2),
      jobRoleLabel: z.string().optional(),
      permissions: z.array(z.string()).optional(),
    }),
    "team.manage",
    async ({ ctx, input, tctx }) => {
      guardPublicDemoMutation(tctx, "invites");
      if (!input.email && !input.phone) throw new TRPCError({ code: "BAD_REQUEST", message: "برای دعوت همکار، وارد کردن ایمیل یا شماره موبایل الزامی است." });
      const email = input.email ? input.email.trim().toLowerCase() : null;
      let phone: string | null = null;
      if (input.phone) {
        phone = normalizeIranPhone(input.phone);
        if (!phone) throw new TRPCError({ code: "BAD_REQUEST", message: "شماره موبایل همکار معتبر نیست (باید ۰۹... باشد)." });
      }

      await ensureInviteSlotAvailable(tctx.org.id, tctx.org.planId);
      const db = getDb();

      const existingRows = await db.select().from(memberships).where(and(eq(memberships.orgId, tctx.org.id), inArray(memberships.status, ["active", "invited"])));
      if (email && existingRows.some((m) => m.email?.toLowerCase() === email)) throw new TRPCError({ code: "CONFLICT", message: "این ایمیل قبلاً عضو این فضای کاری است یا دعوت‌نامه فعال دارد." });
      if (phone && existingRows.some((m) => m.phone === phone)) throw new TRPCError({ code: "CONFLICT", message: "این شماره موبایل قبلاً در این سازمان ثبت شده است." });

      const roleDef = tctx.template.roles.find((r) => r.key === input.jobRole);
      const perms = cleanPermissions(input.permissions?.length ? input.permissions : roleDef?.permissions ?? ["crm.view", "tasks.view", "tasks.manage"]);
      const label = input.jobRoleLabel || roleDef?.labelFa || "عضو تیم";
      const token = randomToken(24);

      const invIns = await db.insert(invitations).values({
        orgId: tctx.org.id,
        email,
        phone,
        displayName: input.displayName.trim(),
        jobRole: input.jobRole,
        jobRoleLabel: label,
        permissions: perms,
        token,
        status: "pending",
        invitedByMemberId: tctx.member.id,
        expiresAt: addDays(new Date(), 14),
      });
      const invId = Number((invIns as unknown as [{ insertId: number }])[0]?.insertId ?? 0);

      await db.insert(memberships).values({
        orgId: tctx.org.id,
        userId: null,
        displayName: input.displayName.trim(),
        email,
        phone,
        jobRole: input.jobRole,
        jobRoleLabel: label,
        permissions: (perms as import("@contracts/domain").PermissionKey[]),
        status: "invited",
        xp: 0,
        coins: 0,
        level: 1,
        avatarColor: tctx.template.accent,
      });

      let smsStatus = "not_attempted";
      if (phone) {
        const smsRes = await sendSms(tctx.org.id, phone, `دعوت همکاری به فضای کاری «${tctx.org.name}» در پارامیس. لینک عضویت را از مدیر خود دریافت کنید (کد دعوت: ${token.slice(0, 8)}).`, tctx.member.id);
        smsStatus = smsRes.status;
      }

      await audit(tctx, "team.invite", "invitation", invId, `دعوت همکار «${input.displayName}» با نقش ${label}`);

      const host = ctx.req.headers.get("host") || "localhost:3000";
      const proto = ctx.req.headers.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
      return {
        ok: true as const,
        token,
        invitePath: `/invite/${token}`,
        inviteUrl: `${proto}://${host}/invite/${token}`,
        smsStatus,
        message: smsStatus === "sent" ? "دعوت‌نامه ایجاد شد و پیامک ارسال گردید." : "دعوت‌نامه ساخته شد. لینک اختصاصی زیر را کپی کنید و برای همکار خود بفرستید (بدون پیکربندی پیامک، ارسال پیامک صورت نگرفته است).",
      };
    },
  ),

  revokeInvitation: tenantMutation(z.object({ ...tenantInputBase, invitationId: z.number().int().positive() }), "team.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "invites");
    const db = getDb();
    const inv = (await db.select().from(invitations).where(and(eq(invitations.id, input.invitationId), eq(invitations.orgId, tctx.org.id))).limit(1))[0];
    if (!inv) throw new TRPCError({ code: "NOT_FOUND", message: "دعوت‌نامه یافت نشد." });
    await db.update(invitations).set({ status: "revoked" }).where(eq(invitations.id, inv.id));
    await db.update(memberships).set({ status: "revoked" }).where(and(eq(memberships.orgId, tctx.org.id), eq(memberships.status, "invited"), eq(memberships.email, inv.email ?? "")));
    return { ok: true as const };
  }),

  updateMember: tenantMutation(
    z.object({
      ...tenantInputBase,
      memberId: z.number().int().positive(),
      jobRole: z.string().min(2).optional(),
      jobRoleLabel: z.string().max(120).optional(),
      permissions: z.array(z.string()).optional(),
      teamName: z.string().max(128).optional(),
      branchName: z.string().max(128).optional(),
      status: z.enum(["active", "suspended"]).optional(),
      customRoleId: z.number().int().positive().nullable().optional(),
    }),
    "team.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "security");
      const db = getDb();
      const target = (await db.select().from(memberships).where(and(eq(memberships.id, input.memberId), eq(memberships.orgId, tctx.org.id))).limit(1))[0];
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "عضو تیم یافت نشد." });
      if (target.jobRole === "owner" && tctx.realMember.jobRole !== "owner" && !tctx.org.isDemo) {
        throw new TRPCError({ code: "FORBIDDEN", message: "فقط مالک اصلی سازمان می‌تواند سطح دسترسی مالک را تغییر دهد." });
      }
      const patch: Partial<typeof memberships.$inferInsert> = { updatedAt: new Date() };
      if (input.jobRole) {
        patch.jobRole = input.jobRole;
        const rDef = tctx.template.roles.find((r) => r.key === input.jobRole);
        patch.jobRoleLabel = input.jobRoleLabel || rDef?.labelFa || target.jobRoleLabel;
        if (!input.permissions) patch.permissions = cleanPermissions(rDef?.permissions ?? target.permissions);
      }
      if (input.permissions) patch.permissions = cleanPermissions(input.permissions);
      if (input.jobRoleLabel && !input.jobRole) patch.jobRoleLabel = input.jobRoleLabel;
      if (input.teamName !== undefined) patch.teamName = input.teamName || null;
      if (input.branchName !== undefined) patch.branchName = input.branchName || null;
      if (input.status) {
        if (target.jobRole === "owner" && input.status !== "active") throw new TRPCError({ code: "BAD_REQUEST", message: "امکان تعلیق حساب مالک اصلی سازمان وجود ندارد." });
        patch.status = input.status;
      }
      if (input.customRoleId !== undefined) patch.customRoleId = input.customRoleId;

      await db.update(memberships).set(patch).where(and(eq(memberships.id, target.id), eq(memberships.orgId, tctx.org.id)));
      await audit(tctx, "team.member_update", "member", target.id, `بروزرسانی دسترسی/نقش عضو «${target.displayName}»`);
      return { ok: true as const };
    },
  ),

  // Custom roles
  listCustomRoles: tenantQuery(z.object({ ...tenantInputBase }), "team.view", async ({ tctx }) => {
    return getDb().select().from(customRoles).where(eq(customRoles.orgId, tctx.org.id));
  }),

  saveCustomRole: tenantMutation(z.object({ ...tenantInputBase, id: z.number().int().positive().optional(), name: z.string().min(2).max(120), permissions: z.array(z.string()).min(1) }), "team.manage", async ({ input, tctx }) => {
    const db = getDb();
    const perms = cleanPermissions(input.permissions);
    if (input.id) {
      await db.update(customRoles).set({ name: input.name, permissions: perms }).where(and(eq(customRoles.id, input.id), eq(customRoles.orgId, tctx.org.id)));
    } else {
      await db.insert(customRoles).values({ orgId: tctx.org.id, name: input.name, permissions: perms, isSystem: false });
    }
    await audit(tctx, "role.save", "custom_role", input.id ?? "new", `ذخیره نقش سفارشی «${input.name}»`);
    return { ok: true as const };
  }),

  deleteCustomRole: tenantMutation(z.object({ ...tenantInputBase, id: z.number().int().positive() }), "team.manage", async ({ input, tctx }) => {
    const db = getDb();
    const row = (await db.select().from(customRoles).where(and(eq(customRoles.id, input.id), eq(customRoles.orgId, tctx.org.id))).limit(1))[0];
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "نقش سفارشی یافت نشد." });
    if (row.isSystem) throw new TRPCError({ code: "BAD_REQUEST", message: "نقش سیستمی قابل حذف نیست." });
    await db.update(memberships).set({ customRoleId: null }).where(and(eq(memberships.orgId, tctx.org.id), eq(memberships.customRoleId, row.id)));
    await db.delete(customRoles).where(and(eq(customRoles.id, row.id), eq(customRoles.orgId, tctx.org.id)));
    await audit(tctx, "team.delete_custom_role", "custom_role", row.id, `حذف نقش سفارشی «${row.name}»`);
    return { ok: true as const };
  }),

  // Branches & teams
  listBranches: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    return getDb().select().from(branches).where(eq(branches.orgId, tctx.org.id));
  }),

  createBranch: tenantMutation(z.object({ ...tenantInputBase, name: z.string().min(2), city: z.string().optional(), address: z.string().optional(), phone: z.string().optional(), managerName: z.string().optional() }), "team.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    const db = getDb();
    let limit = 10;
    if (tctx.org.planId) {
      const p = (await db.select().from(plans).where(eq(plans.id, tctx.org.planId)).limit(1))[0];
      if (p) limit = p.limits.branches;
    }
    const [{ c }] = await db.select({ c: sql<number>`COUNT(*)` }).from(branches).where(eq(branches.orgId, tctx.org.id));
    if (Number(c) >= limit) throw new TRPCError({ code: "FORBIDDEN", message: `سقف تعداد شعب در طرح فعلی ${toFaDigits(limit)} شعبه است.` });
    await db.insert(branches).values({ orgId: tctx.org.id, name: input.name, city: input.city || null, address: input.address || null, phone: input.phone || null, managerName: input.managerName || null, isMain: false });
    const currentCount = Number(c) + 1;
    await db.update(organizations).set({ branchesCount: currentCount }).where(eq(organizations.id, tctx.org.id));
    return { ok: true as const };
  }),

  updateBranch: tenantMutation(
    z.object({ ...tenantInputBase, branchId: z.number().int().positive(), name: z.string().min(2).max(128).optional(), city: z.string().max(64).optional(), address: z.string().max(500).optional(), phone: z.string().max(32).optional(), managerName: z.string().max(128).optional() }),
    "team.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
      const db = getDb();
      const b = (await db.select().from(branches).where(and(eq(branches.id, input.branchId), eq(branches.orgId, tctx.org.id))).limit(1))[0];
      if (!b) throw new TRPCError({ code: "NOT_FOUND", message: "شعبه موردنظر در این سازمان یافت نشد." });
      await db
        .update(branches)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.managerName !== undefined ? { managerName: input.managerName } : {}),
        })
        .where(and(eq(branches.id, b.id), eq(branches.orgId, tctx.org.id)));
      await audit(tctx, "branch.update", "branch", b.id, `ویرایش شعبه «${b.name}»`);
      return { ok: true as const };
    },
  ),

  deleteBranch: tenantMutation(z.object({ ...tenantInputBase, branchId: z.number().int().positive() }), "team.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    const db = getDb();
    const b = (await db.select().from(branches).where(and(eq(branches.id, input.branchId), eq(branches.orgId, tctx.org.id))).limit(1))[0];
    if (!b) throw new TRPCError({ code: "NOT_FOUND", message: "شعبه موردنظر یافت نشد." });
    if (b.isMain) throw new TRPCError({ code: "BAD_REQUEST", message: "شعبه مرکزی قابل حذف نیست." });
    const [{ c }] = await db.select({ c: sql<number>`COUNT(*)` }).from(branches).where(eq(branches.orgId, tctx.org.id));
    if (Number(c) <= 1) throw new TRPCError({ code: "BAD_REQUEST", message: "حداقل یک شعبه باید در سازمان باقی بماند." });
    await db.delete(branches).where(and(eq(branches.id, b.id), eq(branches.orgId, tctx.org.id)));
    await db.update(organizations).set({ branchesCount: Number(c) - 1 }).where(eq(organizations.id, tctx.org.id));
    await audit(tctx, "branch.delete", "branch", b.id, `حذف شعبه «${b.name}»`);
    return { ok: true as const };
  }),

  listTeams: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    return getDb().select().from(teams).where(eq(teams.orgId, tctx.org.id));
  }),

  saveTeam: tenantMutation(z.object({ ...tenantInputBase, name: z.string().min(2), color: z.string().default("#AD3926") }), "team.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    await getDb().insert(teams).values({ orgId: tctx.org.id, name: input.name, color: input.color });
    return { ok: true as const };
  })

});
