import { TRPCError } from "@trpc/server";
import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../queries/connection";
import { getPlatformFlags } from "./platform-flags";
import {
  auditLogs,
  memberships,
  organizations,
  type Membership,
  type Organization,
  type User,
} from "@db/schema";
import { getTemplate } from "@contracts/templates";
import type { IndustryTemplate, PermissionKey } from "@contracts/domain";
import { PERMISSION_LABELS } from "@contracts/constants";
import { publicQuery } from "../middleware";
import { ensureDatabase } from "./bootstrap";
import { getClientIp } from "./security";

export type TenantCtx = {
  org: Organization;
  member: Membership; // effective actor (may be role-preview target)
  realMember: Membership; // actual signed-in member
  user?: User;
  permissions: string[];
  isPublicDemo: boolean;
  template: IndustryTemplate;
  ip: string;
};

export type TenantInput = {
  orgId: number;
  asMemberId?: number;
};

export const tenantInputBase = {
  orgId: z.number().int().positive(),
  asMemberId: z.number().int().positive().optional(),
};

export async function resolveTenant(
  user: User | undefined,
  input: TenantInput,
  headers: Headers,
): Promise<TenantCtx> {
  await ensureDatabase();
  const db = getDb();
  const org = await db.query.organizations.findFirst({ where: eq(organizations.id, input.orgId) });
  if (!org) throw new TRPCError({ code: "NOT_FOUND", message: "فضای کاری مورد نظر یافت نشد" });
  if (org.suspendedAt && user?.role !== "admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "این فضای کاری توسط مدیر پلتفرم تعلیق شده است. لطفاً با پشتیبانی پارامیس تماس بگیرید.",
    });
  }

  const ip = getClientIp(headers);
  const template = getTemplate(org.industry);

  if (user) {
    if (user.suspendedAt) {
      throw new TRPCError({ code: "FORBIDDEN", message: "دسترسی این حساب کاربری به حالت تعلیق درآمده است" });
    }
    const emailLower = user.email?.toLowerCase();
    const rows = await db
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.orgId, org.id),
          or(eq(memberships.status, "active"), eq(memberships.status, "invited")),
        ),
      );
    let realMember = rows.find(
      (m) =>
        m.userId === user.id ||
        (emailLower && m.email && m.email.toLowerCase() === emailLower) ||
        (m.phone && user.phone && m.phone === user.phone),
    );
    if (!realMember) {
      // Claim invited membership matching email if not yet linked
      const invited = rows.find((m) => m.status === "invited" && m.email && emailLower && m.email.toLowerCase() === emailLower);
      if (invited) {
        await db.update(memberships).set({ userId: user.id, status: "active" }).where(and(eq(memberships.id, invited.id), eq(memberships.orgId, org.id)));
        realMember = { ...invited, userId: user.id, status: "active" };
      }
    }
    if (!realMember) {
      if (user.role === "admin") {
        // Platform admin support access — audited, never granted to normal users
        const ownerMem = rows.find((m) => m.jobRole === "owner") ?? rows[0];
        if (!ownerMem) throw new TRPCError({ code: "NOT_FOUND", message: "عضویت در این فضای کاری یافت نشد" });
        await auditRaw(org.id, user.id, ownerMem.id, user.name ?? "مدیر پلتفرم", "platform.support_access", "organization", String(org.id), "دسترسی پشتیبانی مدیر پلتفرم به فضای کاری", undefined, ip);
        const perms = org.industry ? getTemplate(org.industry).roles[0].permissions : [];
        return { org, member: ownerMem, realMember: ownerMem, user, permissions: perms as string[], isPublicDemo: false, template, ip };
      }
      throw new TRPCError({ code: "FORBIDDEN", message: "شما عضو این فضای کاری نیستید یا دعوت‌نامه شما لغو شده است" });
    }

    let effective = realMember;
    if (input.asMemberId && input.asMemberId !== realMember.id) {
      const canPreview =
        org.isDemo ||
        realMember.jobRole === "owner" ||
        realMember.permissions.includes("team.manage");
      if (!canPreview) {
        throw new TRPCError({ code: "FORBIDDEN", message: "مجوز پیش‌نمایش نقش دیگر را ندارید" });
      }
      const target = rows.find((m) => m.id === input.asMemberId);
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "عضو مورد نظر در این سازمان یافت نشد" });
      effective = target;
    }

    const perms = computeMemberPermissions(org, effective, template);
    return { org, member: effective, realMember, user, permissions: perms, isPublicDemo: false, template, ip };
  }

  // Unauthenticated visitors: STRICTLY public demo tenants only.
  if (!org.isDemo) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "برای دسترسی به این فضای کاری لطفاً وارد حساب کاربری خود شوید" });
  }
  const rows = await db
    .select()
    .from(memberships)
    .where(and(eq(memberships.orgId, org.id), eq(memberships.status, "active")));
  if (!rows.length) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "اعضای فضای دمو در دسترس نیست" });
  const target =
    (input.asMemberId ? rows.find((m) => m.id === input.asMemberId) : undefined) ??
    rows.find((m) => m.jobRole === "owner") ??
    rows[0];
  const perms = computeMemberPermissions(org, target, template);
  return {
    org,
    member: target,
    realMember: target,
    permissions: perms,
    isPublicDemo: true,
    template,
    ip,
  };
}

export function computeMemberPermissions(
  _org: Organization,
  member: Membership,
  template: IndustryTemplate,
): string[] {
  if (member.jobRole === "owner") {
    const roleDef = template.roles.find((r) => r.key === "owner") ?? template.roles[0];
    return [...new Set<string>([...(roleDef?.permissions ?? []), ...member.permissions])];
  }
  const roleDef = template.roles.find((r) => r.key === member.jobRole);
  const base = member.permissions.length ? member.permissions : roleDef?.permissions ?? [];
  // Clinic strict medical isolation: unless explicitly granted medical.view, never include it.
  const set = new Set<string>(base);
  if (template.medicalPrivacy && !set.has("medical.view")) {
    set.delete("medical.manage");
  }
  return [...set];
}

export function hasPerm(tctx: TenantCtx, perm?: PermissionKey | string): boolean {
  if (!perm) return true;
  return tctx.permissions.includes(perm);
}

export function requirePerm(tctx: TenantCtx, perm: PermissionKey | string): void {
  if (!hasPerm(tctx, perm)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `مجوز «${PERMISSION_LABELS[perm] ?? perm}» برای نقش فعلی شما (${tctx.member.jobRoleLabel}) تعریف نشده است.`,
    });
  }
}

export function guardPublicDemoMutation(tctx: TenantCtx, scope: "billing" | "integrations" | "invites" | "security" | "org_settings"): void {
  if (!tctx.isPublicDemo) return;
  const messages: Record<string, string> = {
    billing: "در نسخه نمایشی عمومی پرداخت و تغییر اشتراک غیرفعال است. برای تست فرایند خرید، فضای کاری رایگان خودتان را بسازید.",
    integrations: "ثبت کلیدهای واقعی اتصال در دموی عمومی محافظت‌شده است. در فضای کاری اختصاصی خودتان این بخش فعال است.",
    invites: "ارسال دعوت‌نامه خارجی در دموی عمومی محدود شده است. برای دعوت تیم خود، فضای کاری رایگان بسازید.",
    security: "این تنظیم امنیتی در دموی عمومی فقط خواندنی است.",
    org_settings: "تغییرات کلی تنظیمات سازمان در دموی عمومی محافظت‌شده است. ماژول‌های عملیاتی را آزادانه امتحان کنید!",
  };
  throw new TRPCError({ code: "FORBIDDEN", message: messages[scope] });
}

export function tenantQuery<S extends z.ZodTypeAny, T>(
  schema: S,
  permission: PermissionKey | string | undefined,
  handler: (args: { ctx: { req: Request; user?: User }; input: z.infer<S>; tctx: TenantCtx }) => Promise<T>,
) {
  return publicQuery.input(schema).query(async ({ ctx, input }) => {
    const tctx = await resolveTenant(ctx.user, input as TenantInput, ctx.req.headers);
    if (ctx.user?.role !== "admin") {
      const pflags = await getPlatformFlags();
      if (pflags.maintenanceMode) {
        throw new TRPCError({ code: "FORBIDDEN", message: "سامانه در حالت تعمیر و نگهداری موقت قرار دارد. داده‌های شما حفظ شده است؛ لطفاً چند دقیقه دیگر دوباره تلاش کنید." });
      }
    }
    if (permission) requirePerm(tctx, permission);
    return handler({ ctx, input: input as z.infer<S>, tctx });
  });
}

export function tenantMutation<S extends z.ZodTypeAny, T>(
  schema: S,
  permission: PermissionKey | string | undefined,
  handler: (args: { ctx: { req: Request; user?: User }; input: z.infer<S>; tctx: TenantCtx }) => Promise<T>,
) {
  return publicQuery.input(schema).mutation(async ({ ctx, input }) => {
    const tctx = await resolveTenant(ctx.user, input as TenantInput, ctx.req.headers);
    if (permission) requirePerm(tctx, permission);
    return handler({ ctx, input: input as z.infer<S>, tctx });
  });
}

export async function audit(
  tctx: TenantCtx,
  action: string,
  entityType: string,
  entityId: string | number,
  summary: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await auditRaw(tctx.org.id, tctx.user?.id ?? null, tctx.member.id, tctx.member.displayName, action, entityType, String(entityId), summary, metadata, tctx.ip);
}

export async function auditRaw(
  orgId: number | null,
  actorUserId: number | null,
  actorMemberId: number | null,
  actorName: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  metadata?: Record<string, unknown>,
  ip?: string,
): Promise<void> {
  await getDb().insert(auditLogs).values({
    orgId,
    actorUserId,
    actorMemberId,
    actorName,
    action,
    entityType,
    entityId,
    summary,
    metadata: metadata ?? {},
    ip: ip ?? "system",
  });
}

export function notDeleted() {
  return isNull(organizations.suspendedAt);
}
