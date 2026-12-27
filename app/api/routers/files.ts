import { createRouter } from "../middleware";
import { and, desc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getDb } from "../queries/connection";
import { customers, files, projects, tasks } from "@db/schema";
import { tenantInputBase, tenantMutation, tenantQuery, audit, hasPerm, requirePerm } from "../lib-local/tenant";
import { storage, StorageError } from "../lib/storage";
import { checkRateLimit } from "../lib-local/security";

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB per file
const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "text/csv": ".csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/zip": ".zip",
};

function safeBaseName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/]/g, "_")
    .replace(/[^\p{L}\p{N}._-]/gu, "_")
    .replace(/^\.+/, "")
    .slice(0, 140);
  return cleaned || "file";
}

function storageErrorMessage(err: unknown): string {
  if (err instanceof StorageError) {
    const map: Record<string, string> = {
      STORAGE_NOT_PROVISIONED: "سرویس فایل در این محیط هنوز فعال نشده است. یک بار سایت را منتشر یا باز کنید و دوباره تلاش کنید.",
      STORAGE_QUOTA_EXCEEDED: "سقف فضای ذخیره‌سازی فایل تکمیل شده است. فایل‌های قدیمی را حذف کنید یا فضا را ارتقا دهید.",
      STORAGE_REVIEW_REJECTED: "محتوای فایل توسط سرویس بررسی امنیتی پذیرفته نشد.",
      STORAGE_FILE_TOO_LARGE: "حجم فایل بیشتر از حد مجاز است.",
      STORAGE_RATE_LIMITED: "تعداد درخواست‌های فایل زیاد است؛ کمی بعد دوباره امتحان کنید.",
    };
    return map[err.code] ?? `خطا در سرویس فایل (${err.code}).`;
  }
  return "آپلود فایل انجام نشد. اتصال اینترنت یا سرویس فایل را بررسی کنید.";
}

async function assertParentInOrg(tctx: { org: { id: number }; permissions: string[]; template?: { medicalPrivacy?: boolean } }, parent: { taskId?: number | null; customerId?: number | null; projectId?: number | null }) {
  const db = getDb();
  const orgId = tctx.org.id;
  if (parent.taskId) {
    requirePerm(tctx as never, "tasks.view");
    const t = (await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, parent.taskId), eq(tasks.orgId, orgId))).limit(1))[0];
    if (!t) throw new TRPCError({ code: "NOT_FOUND", message: "وظیفه موردنظر در این سازمان یافت نشد." });
  }
  if (parent.customerId) {
    requirePerm(tctx as never, "crm.view");
    const c = (await db.select({ id: customers.id }).from(customers).where(and(eq(customers.id, parent.customerId), eq(customers.orgId, orgId))).limit(1))[0];
    if (!c) throw new TRPCError({ code: "NOT_FOUND", message: "مشتری موردنظر در این سازمان یافت نشد." });
  }
  if (parent.projectId) {
    if (tctx.template?.medicalPrivacy) requirePerm(tctx as never, "medical.view");
    if (tctx.permissions.includes("projects.view") || tctx.permissions.includes("medical.view")) {
      const p = (await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, parent.projectId), eq(projects.orgId, orgId))).limit(1))[0];
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "پرونده موردنظر در این سازمان یافت نشد." });
    } else {
      throw new TRPCError({ code: "FORBIDDEN", message: "دسترسی به فایل‌های این بخش برای نقش شما مجاز نیست." });
    }
  }
}

export const filesRouter = createRouter({
  list: tenantQuery(
    z.object({
      ...tenantInputBase,
      taskId: z.number().int().positive().optional(),
      customerId: z.number().int().positive().optional(),
      projectId: z.number().int().positive().optional(),
    }),
    undefined,
    async ({ input, tctx }) => {
      await assertParentInOrg(tctx, input);
      const conds: SQL[] = [eq(files.orgId, tctx.org.id)];
      if (input.taskId) conds.push(eq(files.taskId, input.taskId));
      if (input.customerId) conds.push(eq(files.customerId, input.customerId));
      if (input.projectId) conds.push(eq(files.projectId, input.projectId));
      else {
        // Never expose project files through an unscoped org-wide listing (protects medical records)
        conds.push(isNull(files.projectId));
        if (!tctx.permissions.includes("tasks.view") && !tctx.permissions.includes("crm.view")) {
          throw new TRPCError({ code: "FORBIDDEN", message: "دسترسی به فایل‌های عمومی سازمان برای نقش شما مجاز نیست." });
        }
      }
      const rows = await getDb().select().from(files).where(and(...conds)).orderBy(desc(files.id)).limit(50);
      const withUrls = await Promise.all(
        rows.map(async (r) => {
          try {
            const signed = await storage.getPresignedUrl({ key: r.key });
            return { ...r, url: signed.url, urlExpiresInSec: 600 };
          } catch {
            return { ...r, url: null, urlExpiresInSec: 0 };
          }
        }),
      );
      return {
        rows: withUrls.map((r) => ({
          id: r.id,
          name: r.name,
          size: r.size,
          contentType: r.contentType,
          taskId: r.taskId,
          customerId: r.customerId,
          projectId: r.projectId,
          uploadedByMemberId: r.uploadedByMemberId,
          createdAt: r.createdAt,
          url: r.url,
          canDelete: hasPerm(tctx, "settings.manage") || (Boolean(tctx.user) && r.uploadedByMemberId === tctx.member.id),
        })),
      };
    },
  ),

  upload: tenantMutation(
    z.object({
      ...tenantInputBase,
      name: z.string().min(1).max(255),
      contentBase64: z.string().min(1).max(22_000_000),
      contentType: z.string().min(3).max(120),
      taskId: z.number().int().positive().optional().nullable(),
      customerId: z.number().int().positive().optional().nullable(),
      projectId: z.number().int().positive().optional().nullable(),
    }),
    undefined,
    async ({ input, tctx }) => {
      if (!tctx.user || tctx.isPublicDemo) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "برای آپلود فایل باید با حساب کاربری خودتان وارد شوید. در نسخه دموی عمومی آپلود غیرفعال است." });
      }
      const mime = input.contentType.split(";")[0].trim().toLowerCase();
      if (!ALLOWED_MIME[mime]) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "فرمت فایل مجاز نیست. فرمت‌های مجاز: تصاویر (JPG/PNG/WebP/GIF)، PDF، TXT، CSV، Word، Excel و ZIP." });
      }
      const bytes = Buffer.from(input.contentBase64, "base64");
      if (!bytes.length || bytes.length > MAX_BYTES) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "حجم فایل باید بین ۱ بایت و ۱۵ مگابایت باشد." });
      }
      const rl = checkRateLimit(`files-upload:${tctx.org.id}:${tctx.user.id}`, 25, 10 * 60 * 1000);
      if (!rl.ok) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: `تعداد آپلودهای اخیر زیاد است؛ ${rl.retryAfterSec} ثانیه دیگر تلاش کنید.` });

      await assertParentInOrg(tctx, input);
      const db = getDb();
      const [cnt] = await db.select({ c: sql<number>`COUNT(*)` }).from(files).where(eq(files.orgId, tctx.org.id));
      if (Number(cnt?.c ?? 0) >= 1000) throw new TRPCError({ code: "FORBIDDEN", message: "سقف تعداد فایل‌های این سازمان به پایان رسیده است." });

      const safeName = safeBaseName(input.name);
      const prefix = input.taskId ? `tasks/${input.taskId}` : input.customerId ? `customers/${input.customerId}` : input.projectId ? `projects/${input.projectId}` : "general";
      const storageName = `orgs/${tctx.org.id}/${prefix}/${safeName}`;

      let saved: { key: string; size: number };
      try {
        saved = await storage.uploadFile({ fileContent: new Uint8Array(bytes), fileName: storageName, contentType: mime });
      } catch (err) {
        throw new TRPCError({ code: "BAD_REQUEST", message: storageErrorMessage(err) });
      }

      // Verify persisted in object storage before recording key in DB
      try {
        const exists = await storage.fileExists({ fileKey: saved.key });
        if (!exists) throw new Error("missing");
      } catch {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "فایل پس از آپلود در فضای ذخیره‌سازی تأیید نشد." });
      }

      const ins = await db.insert(files).values({
        orgId: tctx.org.id,
        key: saved.key,
        name: safeName,
        size: bytes.length,
        contentType: mime,
        taskId: input.taskId ?? null,
        customerId: input.customerId ?? null,
        projectId: input.projectId ?? null,
        uploadedByMemberId: tctx.member.id,
        uploadedByUserId: tctx.user.id,
      });
      const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      await audit(tctx, "file.upload", "file", id, `آپلود فایل «${safeName}» (${bytes.length} بایت)`);
      const signed = await storage.getPresignedUrl({ key: saved.key });
      return { ok: true as const, id, name: safeName, size: bytes.length, url: signed.url };
    },
  ),

  remove: tenantMutation(z.object({ ...tenantInputBase, fileId: z.number().int().positive() }), undefined, async ({ input, tctx }) => {
    if (!tctx.user || tctx.isPublicDemo) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "حذف فایل فقط برای کاربر واردشده و در فضای کاری غیرعمومی مجاز است." });
    }
    const db = getDb();
    const row = (await db.select().from(files).where(and(eq(files.id, input.fileId), eq(files.orgId, tctx.org.id))).limit(1))[0];
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "فایل یافت نشد." });
    if (row.projectId && tctx.template.medicalPrivacy) requirePerm(tctx, "medical.manage");
    if (row.uploadedByMemberId !== tctx.member.id && !hasPerm(tctx, "settings.manage")) {
      throw new TRPCError({ code: "FORBIDDEN", message: "فقط بارگذار فایل یا مدیر سیستم می‌تواند این فایل را حذف کند." });
    }
    try {
      await storage.deleteFile({ fileKey: row.key });
    } catch {
      // Object may already be absent; still remove DB reference after owner check
    }
    await db.delete(files).where(and(eq(files.id, row.id), eq(files.orgId, tctx.org.id)));
    await audit(tctx, "file.delete", "file", row.id, `حذف فایل «${row.name}»`);
    return { ok: true as const };
  }),
});
