import * as cookie from "cookie";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { Session } from "@contracts/constants";
import { getTemplate } from "@contracts/templates";
import { getSessionCookieOptions } from "./lib/cookies";
import { createRouter, publicQuery, authedQuery } from "./middleware";
import { signSessionToken } from "./kimi/session";
import { env } from "./lib/env";
import { getDb } from "./queries/connection";
import { invitations, memberships, organizations, users } from "@db/schema";
import { checkRateLimit, getClientIp, hashPassword, normalizeEmail, normalizeIranPhone, passwordStrengthError, randomToken, toEnglishDigits, verifyPassword, isDuplicateKeyError } from "./lib-local/security";
import { auditRaw } from "./lib-local/tenant";
import { ensureDatabase } from "./lib-local/bootstrap";
import { getPlatformFlags } from "./lib-local/platform-flags";

export function publicUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    avatar: u.avatar,
    emailVerified: u.emailVerified,
    preferredLocale: u.preferredLocale,
    createdAt: u.createdAt,
  };
}

async function issueSessionCookie(ctx: { req: Request; resHeaders: Headers }, unionId: string, remember = true) {
  const token = await signSessionToken({ unionId, clientId: env.appId });
  const opts = getSessionCookieOptions(ctx.req.headers);
  ctx.resHeaders.append(
    "set-cookie",
    cookie.serialize(Session.cookieName, token, {
      httpOnly: opts.httpOnly,
      path: opts.path,
      sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
      secure: opts.secure,
      ...(remember ? { maxAge: Session.maxAgeMs / 1000 } : {}),
    }),
  );
}

function getOrigin(headers: Headers): string {
  const proto = headers.get("x-forwarded-proto") || "http";
  const host = headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export const authRouter = createRouter({
  me: publicQuery.query((opts) => (opts.ctx.user ? publicUser(opts.ctx.user) : null)),

  logout: publicQuery.mutation(async ({ ctx }) => {
    const opts = getSessionCookieOptions(ctx.req.headers);
    ctx.resHeaders.append(
      "set-cookie",
      cookie.serialize(Session.cookieName, "", {
        httpOnly: opts.httpOnly,
        path: opts.path,
        sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
        secure: opts.secure,
        maxAge: 0,
      }),
    );
    return { success: true };
  }),

  loginEmail: publicQuery
    .input(z.object({ identifier: z.string().min(3), password: z.string().min(1), remember: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      await ensureDatabase();
      const ip = getClientIp(ctx.req.headers);
      const rl = checkRateLimit(`login:${ip}`, 20, 10 * 60 * 1000);
      if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: `تعداد تلاش‌های ورود بیش از حد مجاز است. ${rl.retryAfterSec} ثانیه دیگر تلاش کنید.` });

      const id = toEnglishDigits(input.identifier.trim());
      const email = id.includes("@") ? normalizeEmail(id) : null;
      const phone = !email ? normalizeIranPhone(id) : null;
      const conditions = email ? eq(users.email, email) : phone ? eq(users.phone, phone) : eq(users.unionId, id);
      const rows = await getDb().select().from(users).where(conditions).limit(1);
      const user = rows[0];
      if (!user || !user.passwordHash || !verifyPassword(input.password, user.passwordHash)) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "ایمیل/موبایل یا رمز عبور اشتباه است." });
      }
      if (user.suspendedAt) {
        throw new TRPCError({ code: "FORBIDDEN", message: "حساب کاربری شما توسط مدیر پلتفرم تعلیق شده است. لطفاً با پشتیبانی تماس بگیرید." });
      }
      await getDb().update(users).set({ lastSignInAt: new Date() }).where(eq(users.id, user.id));
      await issueSessionCookie(ctx, user.unionId, input.remember ?? true);
      await auditRaw(null, user.id, null, user.name || user.email || "کاربر", "auth.login", "user", String(user.id), "ورود موفق به حساب کاربری", undefined, ip);
      return { ok: true as const, user: publicUser(user) };
    }),

  register: publicQuery
    .input(
      z.object({
        name: z.string().trim().min(2, "نام و نام خانوادگی باید حداقل ۲ حرف باشد.").max(120),
        email: z.string().email("فرمت ایمیل معتبر نیست."),
        password: z.string().min(8),
        phone: z.string().optional(),
        inviteToken: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await ensureDatabase();
      const ip = getClientIp(ctx.req.headers);
      const rl = checkRateLimit(`register:${ip}`, 15, 30 * 60 * 1000);
      if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "ثبت‌نام از این آدرس بیش از حد مجاز است. کمی بعد دوباره تلاش کنید." });

      const pflags = await getPlatformFlags();
      if (!pflags.registrationEnabled && !input.inviteToken) {
        throw new TRPCError({ code: "FORBIDDEN", message: "ثبت‌نام عمومی جدید موقتاً توسط مدیر پلتفرم غیرفعال شده است. در صورت داشتن دعوت‌نامه می‌توانید با کد دعوت ادامه دهید." });
      }

      const pwErr = passwordStrengthError(input.password);
      if (pwErr) throw new TRPCError({ code: "BAD_REQUEST", message: pwErr });

      const email = normalizeEmail(input.email);
      const existing = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (existing[0]) throw new TRPCError({ code: "CONFLICT", message: "این ایمیل قبلاً ثبت شده است. می‌توانید وارد حساب کاربری خود شوید." });

      let phone: string | null = null;
      if (input.phone && input.phone.trim()) {
        phone = normalizeIranPhone(input.phone);
        if (!phone) throw new TRPCError({ code: "BAD_REQUEST", message: "شماره موبایل معتبر نیست؛ شماره باید ۱۱ رقمی با پیش‌شماره ۰۹ باشد." });
      }

      const verifyToken = randomToken(24);
      const db = getDb();
      let ins: unknown;
      try {
        ins = await db.insert(users).values({
        unionId: `email:${email}`,
        name: input.name.trim(),
        email,
        phone,
        role: "user",
        passwordHash: hashPassword(input.password),
        emailVerified: false,
        emailVerifyToken: verifyToken,
        lastSignInAt: new Date(),
        });
      } catch (err) {
        if (isDuplicateKeyError(err)) throw new TRPCError({ code: "CONFLICT", message: "این ایمیل قبلاً ثبت شده است. می‌توانید وارد حساب کاربری خود شوید." });
        throw err;
      }
      const uid = Number((ins as [{ insertId: number }])[0]?.insertId ?? 0);
      const user = (await db.select().from(users).where(eq(users.id, uid)).limit(1))[0];

      let inviteAccepted = false;
      if (input.inviteToken) {
        try {
          await acceptInviteInternal(input.inviteToken, user);
          inviteAccepted = true;
        } catch {
          inviteAccepted = false;
        }
      }

      await issueSessionCookie(ctx, user.unionId);
      await auditRaw(null, user.id, null, user.name || email, "auth.register", "user", String(user.id), "ثبت‌نام حساب جدید با ایمیل", undefined, ip);

      const origin = getOrigin(ctx.req.headers);
      return {
        ok: true as const,
        user: publicUser(user),
        inviteAccepted,
        verificationPreviewUrl: `${origin}/verify?token=${verifyToken}`,
        emailDeliveryNote: "سرویس ایمیل (SMTP) روی سرور پیکربندی نشده است؛ لینک تأیید ایمیل برای ادامه تست در همین صفحه نمایش داده شده است و هیچ ایمیلی ارسال شده تلقی نمی‌شود.",
      };
    }),

  verifyEmail: publicQuery.input(z.object({ token: z.string().min(10) })).mutation(async ({ input }) => {
    await ensureDatabase();
    const db = getDb();
    const u = (await db.select().from(users).where(eq(users.emailVerifyToken, input.token)).limit(1))[0];
    if (!u) throw new TRPCError({ code: "BAD_REQUEST", message: "لینک تأیید ایمیل نامعتبر یا منقضی شده است." });
    await db.update(users).set({ emailVerified: true, emailVerifyToken: null }).where(eq(users.id, u.id));
    return { ok: true as const, message: "ایمیل شما با موفقیت تأیید شد." };
  }),

  resendVerification: authedQuery.mutation(async ({ ctx }) => {
    const db = getDb();
    const token = randomToken(24);
    await db.update(users).set({ emailVerifyToken: token }).where(eq(users.id, ctx.user.id));
    const origin = getOrigin(ctx.req.headers);
    return {
      ok: true as const,
      verificationPreviewUrl: `${origin}/verify?token=${token}`,
      emailDeliveryNote: "ارسال ایمیل واقعی نیازمند تنظیم SMTP است؛ لینک تأیید مستقیماً برای شما ایجاد شد.",
    };
  }),

  forgotPassword: publicQuery.input(z.object({ email: z.string().email() })).mutation(async ({ ctx, input }) => {
    await ensureDatabase();
    const ip = getClientIp(ctx.req.headers);
    const rl = checkRateLimit(`forgot:${ip}`, 8, 30 * 60 * 1000);
    if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "تعداد درخواست‌های بازیابی رمز زیاد است؛ لطفاً ۳۰ دقیقه دیگر تلاش کنید." });
    const email = normalizeEmail(input.email);
    const db = getDb();
    const u = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
    let resetPreviewUrl: string | null = null;
    if (u) {
      const token = randomToken(24);
      await db.update(users).set({ resetToken: token, resetTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000) }).where(eq(users.id, u.id));
      resetPreviewUrl = `${getOrigin(ctx.req.headers)}/reset-password?token=${token}`;
    }
    // Always generic message to prevent user enumeration, plus honest sandbox link if user exists and SMTP not configured
    return {
      ok: true as const,
      message: "اگر این ایمیل در سامانه ثبت شده باشد، دستورالعمل بازیابی رمز برای آن آماده می‌شود.",
      resetPreviewUrl,
      deliveryMode: "preview_not_sent" as const,
    };
  }),

  resetPassword: publicQuery.input(z.object({ token: z.string().min(10), password: z.string().min(8) })).mutation(async ({ ctx, input }) => {
    await ensureDatabase();
    const pwErr = passwordStrengthError(input.password);
    if (pwErr) throw new TRPCError({ code: "BAD_REQUEST", message: pwErr });
    const db = getDb();
    const u = (await db.select().from(users).where(eq(users.resetToken, input.token)).limit(1))[0];
    if (!u || !u.resetTokenExpiresAt || u.resetTokenExpiresAt < new Date()) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "لینک بازیابی رمز منقضی شده یا نامعتبر است. لطفاً دوباره درخواست بازیابی بدهید." });
    }
    await db.update(users).set({ passwordHash: hashPassword(input.password), resetToken: null, resetTokenExpiresAt: null }).where(eq(users.id, u.id));
    await issueSessionCookie(ctx, u.unionId);
    await auditRaw(null, u.id, null, u.name || "کاربر", "auth.password_reset", "user", String(u.id), "بازیابی رمز عبور انجام شد", undefined, getClientIp(ctx.req.headers));
    return { ok: true as const, message: "رمز عبور جدید با موفقیت ثبت شد." };
  }),

  demoLoginAccounts: publicQuery.query(async () => {
    await ensureDatabase();
    const { DEMO_PASSWORD, DEMO_OWNER_EMAILS } = await import("./seed/engine");
    const { FLAGSHIP_KEYS } = await import("@contracts/templates");
    const accounts = Object.entries(DEMO_OWNER_EMAILS)
      .filter(([k]) => (FLAGSHIP_KEYS as readonly string[]).includes(k))
      .map(([industryKey, email]) => ({
        industryKey,
        email,
        label: getDbLabel(industryKey),
      }));
    return { password: DEMO_PASSWORD, accounts };
  }),

  quickDemoLogin: publicQuery.input(z.object({ industryKey: z.string().min(2) })).mutation(async ({ ctx, input }) => {
    await ensureDatabase();
    const { ensureDemoTenant, DEMO_OWNER_EMAILS, DEMO_PASSWORD } = await import("./seed/engine");
    const { getTemplate } = await import("@contracts/templates");
    const { getTemplate: getTpl } = await import("@contracts/templates");
    const tKey = input.industryKey === "restaurant" ? "cafe" : input.industryKey;
    await ensureDemoTenant(tKey);
    const email = DEMO_OWNER_EMAILS[tKey] ?? `demo.${tKey.replace(/[^a-z0-9]/g, "")}@paramis.ir`;
    const db = getDb();
    const u = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
    if (!u) throw new TRPCError({ code: "NOT_FOUND", message: "حساب نمایشی این صنعت یافت نشد." });
    void getTpl;
    if (!verifyPassword(DEMO_PASSWORD, u.passwordHash || "")) {
      await db.update(users).set({ passwordHash: hashPassword(DEMO_PASSWORD) }).where(eq(users.id, u.id));
    }
    // Ensure tenant exists so redirected workspace loads
    const demoSlug = getTemplate(input.industryKey).demoSlug;
    await ensureDemoTenant(input.industryKey);
    await issueSessionCookie(ctx, u.unionId);
    await auditRaw(null, u.id, null, u.name || "دمو", "auth.demo_login", "user", String(u.id), "ورود به حساب مدیر نسخه نمایشی", undefined, getClientIp(ctx.req.headers));
    return { ok: true as const, slug: demoSlug, user: publicUser(u) };
  }),

  claimInvitation: authedQuery.input(z.object({ token: z.string().min(8) })).mutation(async ({ ctx, input }) => {
    await ensureDatabase();
    const membershipId = await acceptInviteInternal(input.token, ctx.user);
    const m = (await getDb().select().from(memberships).where(eq(memberships.id, membershipId)).limit(1))[0];
    return { ok: true as const, orgId: m.orgId, message: "به تیم خوش آمدید! دعوت‌نامه با موفقیت پذیرفته شد." };
  }),
});

function getDbLabel(key: string): string {
  return getTemplate(key).nameFa;
}

export async function acceptInviteInternal(token: string, user: typeof users.$inferSelect): Promise<number> {
  const db = getDb();
  const inv = (await db.select().from(invitations).where(eq(invitations.token, token)).limit(1))[0];
  if (!inv || inv.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "دعوت‌نامه معتبر نیست یا قبلاً استفاده/ابطال شده است." });
  if (inv.expiresAt && inv.expiresAt < new Date()) throw new TRPCError({ code: "BAD_REQUEST", message: "مهلت این دعوت‌نامه به پایان رسیده است." });

  const existingMemberships = await db.select().from(memberships).where(eq(memberships.orgId, inv.orgId));
  const match = existingMemberships.find((m) => (inv.email && m.email?.toLowerCase() === inv.email.toLowerCase()) || (m.userId === user.id));

  let memberId: number;
  if (match) {
    await db.update(memberships).set({ userId: user.id, status: "active", displayName: match.displayName || user.name || inv.displayName || "عضو تیم", permissions: (inv.permissions?.length ? inv.permissions : match.permissions) as import("@contracts/domain").PermissionKey[], updatedAt: new Date() }).where(eq(memberships.id, match.id));
    memberId = match.id;
  } else {
    const ins = await db.insert(memberships).values({
      orgId: inv.orgId,
      userId: user.id,
      displayName: user.name || inv.displayName || "عضو تیم",
      email: user.email || inv.email,
      phone: user.phone || inv.phone,
      jobRole: inv.jobRole || "member",
      jobRoleLabel: inv.jobRoleLabel || "عضو تیم",
      permissions: ((inv.permissions ?? []) as import("@contracts/domain").PermissionKey[]),
      status: "active",
      xp: 0,
      coins: 0,
      level: 1,
      avatarColor: "#6334EB",
    });
    memberId = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
  }

  await db.update(invitations).set({ status: "accepted", acceptedByUserId: user.id }).where(eq(invitations.id, inv.id));
  return memberId;
}

export async function lookupPublicInvite(token: string) {
  const db = getDb();
  const inv = (await db.select().from(invitations).where(eq(invitations.token, token)).limit(1))[0];
  if (!inv) return null;
  const org = (await db.select({ name: organizations.name, industry: organizations.industry }).from(organizations).where(eq(organizations.id, inv.orgId)).limit(1))[0];
  return {
    email: inv.email,
    phone: inv.phone,
    displayName: inv.displayName,
    jobRoleLabel: inv.jobRoleLabel,
    status: inv.status,
    expired: inv.expiresAt ? inv.expiresAt < new Date() : false,
    orgName: org?.name ?? "سازمان",
    industry: org?.industry ?? "",
  };
}
