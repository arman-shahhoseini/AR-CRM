import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { createRouter, publicQuery } from "../middleware";
import { getDb } from "../queries/connection";
import { blogPosts, cmsPages, contactMessages, faqs, supportTickets } from "@db/schema";
import { checkRateLimit, getClientIp, normalizeEmail, normalizeIranPhone } from "../lib-local/security";

export const cmsRouter = createRouter({
  blogList: publicQuery.input(z.object({ category: z.string().optional() }).optional()).query(async ({ input }) => {
    const db = getDb();
    const conds = [eq(blogPosts.status, "published")];
    if (input?.category) conds.push(eq(blogPosts.category, input.category));
    return db
      .select({
        id: blogPosts.id,
        slug: blogPosts.slug,
        title: blogPosts.title,
        excerpt: blogPosts.excerpt,
        category: blogPosts.category,
        tags: blogPosts.tags,
        coverAccent: blogPosts.coverAccent,
        authorName: blogPosts.authorName,
        readingMinutes: blogPosts.readingMinutes,
        publishedAt: blogPosts.publishedAt,
      })
      .from(blogPosts)
      .where(and(...conds))
      .orderBy(desc(blogPosts.publishedAt), desc(blogPosts.id));
  }),

  blogBySlug: publicQuery.input(z.object({ slug: z.string().min(2).max(200) })).query(async ({ input }) => {
    const row = (
      await getDb()
        .select()
        .from(blogPosts)
        .where(and(eq(blogPosts.slug, input.slug), eq(blogPosts.status, "published")))
        .limit(1)
    )[0];
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "مقاله مورد نظر یافت نشد یا منتشر نشده است." });
    return row;
  }),

  faqs: publicQuery.query(async () => {
    return getDb()
      .select()
      .from(faqs)
      .where(eq(faqs.isPublished, true))
      .orderBy(asc(faqs.sortOrder), asc(faqs.id));
  }),

  pageSeo: publicQuery.input(z.object({ pageKey: z.string().min(1).max(120) })).query(async ({ input }) => {
    const row = (
      await getDb().select().from(cmsPages).where(eq(cmsPages.pageKey, input.pageKey)).limit(1)
    )[0];
    return row ?? null;
  }),

  submitContact: publicQuery
    .input(
      z.object({
        name: z.string().min(2).max(120),
        phone: z.string().min(8).max(30),
        email: z.string().email().optional().or(z.literal("")),
        businessName: z.string().max(160).optional(),
        industry: z.string().max(60).optional(),
        message: z.string().min(5).max(3000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const ip = getClientIp(ctx.req.headers);
      const rl = checkRateLimit(`contact:${ip}`, 8, 15 * 60 * 1000);
      if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: `تعداد درخواست‌ها زیاد است. ${rl.retryAfterSec} ثانیه دیگر تلاش کنید.` });
      const phone = normalizeIranPhone(input.phone);
      if (!phone) throw new TRPCError({ code: "BAD_REQUEST", message: "شماره موبایل معتبر ایرانی وارد کنید (مثلاً 09123456789)." });
      await getDb().insert(contactMessages).values({
        name: input.name.trim(),
        phone,
        email: input.email ? normalizeEmail(input.email) : null,
        businessName: input.businessName?.trim() || null,
        industry: input.industry || null,
        message: input.message.trim(),
        kind: "contact",
        status: "new",
      });
      return { ok: true, message: "پیام شما در سامانه پشتیبانی پارامیس ثبت شد و در پنل مدیریت قابل پیگیری است." };
    }),

  submitTicket: publicQuery
    .input(
      z.object({
        name: z.string().min(2).max(120),
        email: z.string().email(),
        subject: z.string().min(3).max(200),
        body: z.string().min(10).max(4000),
        priority: z.enum(["low", "normal", "high"]).default("normal"),
        orgId: z.number().int().positive().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const ip = getClientIp(ctx.req.headers);
      const rl = checkRateLimit(`ticket:${ip}`, 10, 15 * 60 * 1000);
      if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "لطفاً کمی بعد دوباره تلاش کنید." });
      const user = ctx.user;
      await getDb().insert(supportTickets).values({
        orgId: input.orgId ?? null,
        userId: user?.id ?? null,
        name: input.name.trim(),
        email: normalizeEmail(input.email),
        subject: input.subject.trim(),
        body: input.body.trim(),
        priority: input.priority,
        status: "open",
      });
      return { ok: true, message: "تیکت پشتیبانی ثبت شد. پاسخ کارشناسان در همین بخش و از طریق مدیر سیستم قابل مشاهده است." };
    }),
});
