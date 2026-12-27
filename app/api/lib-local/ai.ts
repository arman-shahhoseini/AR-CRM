import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { generateObject, generateText } from "ai";
import { z } from "zod";
import type { ProposedAiAction } from "@contracts/domain";
import { METRIC_LABELS } from "@contracts/constants";
import { getDb } from "../queries/connection";
import {
  aiBriefs,
  aiConversations,
  aiMessages,
  aiUsageLogs,
  bookings,
  catalogItems,
  contracts,
  customers,
  deals,
  feedback,
  memberships,
  plans,
  tasks,
} from "@db/schema";
import { hasPerm, type TenantCtx } from "./tenant";
import { getDefaultModelId, getGatewayEnvPresentSafe, kimiGw } from "./ai-helpers";
import { classifyAiError, AiInvalidRequest, AiMisconfigured, AiTransient, AiUnavailable, ContentRejected } from "../ai/ai-client";
import { tehranDateKey, tehranDayStart, tehranParts, toFaDigits } from "./time";
import { normalizeIranPhone } from "./security";

export interface AiDegradation {
  ok: false;
  degraded: true;
  code: "quota_exhausted" | "misconfigured" | "plan_limit" | "rate_limited" | "content_rejected" | "transient" | "invalid_request";
  titleFa: string;
  messageFa: string;
  hintFa: string;
  retryable: boolean;
  adminMessage?: string;
}

export function mapAiDegradation(err: unknown): AiDegradation {
  const pre = err as { code?: string; type?: string; error?: { type?: string } } | null;
  const preType = pre?.error?.type ?? pre?.code ?? pre?.type ?? "";
  const mapped = preType === "access_terminated_error" ? new AiUnavailable("额度耗尽，此功能不可用") : classifyAiError(err);
  if (mapped instanceof AiUnavailable) {
    return {
      ok: false,
      degraded: true,
      code: "quota_exhausted",
      titleFa: "اعتبار سرویس هوش مصنوعی به پایان رسیده است",
      messageFa: "اعتبار کیف پول هوش مصنوعی حساب مدیر سایت به پایان رسیده یا اشتراک آن فعال نیست. سایر بخش‌های پارامیس بدون هیچ محدودیتی کار می‌کنند.",
      hintFa: "مدیر سایت می‌تواند از طریق پنل مدیریت حساب Kimi نسبت به شارژ اعتبار اقدام کند. داده‌های واقعی کسب‌وکار شما همچنان در داشبورد و گزارش‌ها در دسترس است.",
      retryable: false,
      adminMessage: "额度耗尽，此功能不可用，请管理员在 kimi 充值",
    };
  }
  if (mapped instanceof AiMisconfigured) {
    return {
      ok: false,
      degraded: true,
      code: "misconfigured",
      titleFa: "سرویس هوش مصنوعی هنوز پیکربندی نشده است",
      messageFa: "کلید دسترسی هوش مصنوعی روی سرور این سایت هنوز تزریق نشده است (سایت باید یک‌بار منتشر یا مجدداً باز شود تا متغیرهای محیطی فعال شوند).",
      hintFa: "پس از انتشار مجدد سایت، این بخش به‌صورت خودکار فعال می‌شود.",
      retryable: false,
    };
  }
  if (mapped instanceof ContentRejected) {
    return {
      ok: false,
      degraded: true,
      code: "content_rejected",
      titleFa: "امکان پردازش این متن وجود ندارد",
      messageFa: "درخواست شما با فیلترهای ایمنی محتوا هم‌خوانی ندارد. لطفاً موضوع را با عبارت‌بندی دیگر مطرح کنید.",
      hintFa: "از پرسیدن موضوعات حساس یا تولید محتوای نامتناسب خودداری کنید.",
      retryable: false,
    };
  }
  if (mapped instanceof AiTransient) {
    return {
      ok: false,
      degraded: true,
      code: "rate_limited",
      titleFa: "سرویس هوش مصنوعی موقتاً شلوغ است",
      messageFa: "سرور مدل زبان در حال حاضر پاسخ‌گویی کند دارد یا محدودیت نرخ درخواست اعمال شده است.",
      hintFa: "چند لحظه دیگر دوباره تلاش کنید. برای جلوگیری از شارژ مضاعف، ارسال مجدد به‌صورت خودکار انجام نشد.",
      retryable: true,
    };
  }
  if (mapped instanceof AiInvalidRequest) {
    return {
      ok: false,
      degraded: true,
      code: "invalid_request",
      titleFa: "درخواست ارسالی به مدل معتبر نبود",
      messageFa: mapped.message || "ساختار درخواست ارسالی قابل پردازش نبود.",
      hintFa: "متن درخواست را کوتاه‌تر و شفاف‌تر بنویسید.",
      retryable: false,
    };
  }
  return {
    ok: false,
    degraded: true,
    code: "transient",
    titleFa: "خطا در ارتباط با موتور هوش مصنوعی",
    messageFa: mapped.message || "ارتباط با سرویس هوش مصنوعی برقرار نشد.",
    hintFa: "لطفاً دوباره تلاش کنید.",
    retryable: true,
  };
}

export async function checkAiQuota(tctx: TenantCtx, feature: string): Promise<AiDegradation | null> {
  const db = getDb();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  // Global rate limit per org for public demo abuse protection
  if (tctx.isPublicDemo) {
    const dayStart = tehranDayStart();
    const demoRows = await db
      .select({ c: sql<number>`COUNT(*)` })
      .from(aiUsageLogs)
      .where(and(eq(aiUsageLogs.orgId, tctx.org.id), eq(aiUsageLogs.isPublicDemo, true), gte(aiUsageLogs.createdAt, dayStart)));
    if (Number(demoRows[0]?.c ?? 0) >= 150) {
      return {
        ok: false,
        degraded: true,
        code: "plan_limit",
        titleFa: "سقف روزانه استفاده نسخه نمایشی تکمیل شد",
        messageFa: "برای حفظ کیفیت سرویس و مدیریت منابع، سقف درخواست‌های هوش مصنوعی نسخه نمایشی عمومی در امروز تکمیل شده است.",
        hintFa: "فضای کاری اختصاصی خودتان را بسازید تا از سقف کامل طرح خود استفاده کنید، یا فردا دوباره امتحان نمایید.",
        retryable: true,
      };
    }
  }

  let limit = 100;
  if (tctx.org.aiQuotaOverride !== null && tctx.org.aiQuotaOverride !== undefined) {
    limit = tctx.org.aiQuotaOverride;
  } else if (tctx.org.planId) {
    const p = (await db.select().from(plans).where(eq(plans.id, tctx.org.planId)).limit(1))[0];
    if (p?.limits?.aiCalls) limit = p.limits.aiCalls;
  }
  const used = await db
    .select({ c: sql<number>`COUNT(*)` })
    .from(aiUsageLogs)
    .where(and(eq(aiUsageLogs.orgId, tctx.org.id), eq(aiUsageLogs.status, "success"), gte(aiUsageLogs.createdAt, monthStart)));

  if (Number(used[0]?.c ?? 0) >= limit) {
    return {
      ok: false,
      degraded: true,
      code: "plan_limit",
      titleFa: "سقف استفاده ماهانه هوش مصنوعی طرح شما تکمیل شده است",
      messageFa: `در این دوره ${toFaDigits(limit)} درخواست هوش مصنوعی استفاده کرده‌اید که معادل سقف طرح فعلی است.`,
      hintFa: "برای افزایش سقف، طرح اشتراک خود را ارتقا دهید یا از امکانات تحلیلی غیر AI داشبورد استفاده کنید.",
      retryable: false,
    };
  }
  void feature;
  return null;
}

export async function getAiUsageSummary(orgId: number) {
  const db = getDb();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const rows = await db
    .select({ status: aiUsageLogs.status, feature: aiUsageLogs.feature, c: sql<number>`COUNT(*)`, tin: sql<number>`COALESCE(SUM(${aiUsageLogs.inputTokens}), 0)`, tout: sql<number>`COALESCE(SUM(${aiUsageLogs.outputTokens}), 0)` })
    .from(aiUsageLogs)
    .where(and(eq(aiUsageLogs.orgId, orgId), gte(aiUsageLogs.createdAt, monthStart)))
    .groupBy(aiUsageLogs.status, aiUsageLogs.feature);

  const totalSuccess = rows.filter((r) => r.status === "success").reduce((s, r) => s + Number(r.c), 0);
  const totalErrors = rows.filter((r) => r.status !== "success").reduce((s, r) => s + Number(r.c), 0);
  const inputTokens = rows.reduce((s, r) => s + Number(r.tin), 0);
  const outputTokens = rows.reduce((s, r) => s + Number(r.tout), 0);

  let limit = 100;
  let planName = "پایه";
  const orgRows = await db.select().from(plans).limit(100);
  void orgRows;
  const org = (await db.select().from((await import("@db/schema")).organizations).where(eq((await import("@db/schema")).organizations.id, orgId)).limit(1))[0];
  if (org?.aiQuotaOverride !== null && org?.aiQuotaOverride !== undefined) limit = org.aiQuotaOverride;
  else if (org?.planId) {
    const p = orgRows.find((x) => x.id === org.planId);
    if (p) {
      limit = p.limits?.aiCalls ?? 100;
      planName = p.nameFa;
    }
  }
  return { limit, used: totalSuccess, remaining: Math.max(0, limit - totalSuccess), totalErrors, inputTokens, outputTokens, planName, byFeature: rows.map((r) => ({ feature: r.feature, status: r.status, count: Number(r.c) })) };
}

export async function logAiUsage(orgId: number, memberId: number, feature: string, model: string, status: string, latencyMs: number, tin = 0, tout = 0, errorType?: string, isPublicDemo = false) {
  await getDb().insert(aiUsageLogs).values({
    orgId,
    memberId,
    feature: feature.slice(0, 38),
    model: model.slice(0, 62),
    inputTokens: Math.round(tin),
    outputTokens: Math.round(tout),
    latencyMs: Math.round(latencyMs),
    status,
    errorType: errorType ?? null,
    isPublicDemo,
  });
}

/** Builds a strictly permission-filtered, real SQL snapshot. Never leaks medical notes or cross-tenant rows. */
export async function buildBusinessSnapshot(tctx: TenantCtx): Promise<Record<string, unknown>> {
  const db = getDb();
  const orgId = tctx.org.id;
  const now = new Date();
  const todayStart = tehranDayStart(now);
  const todayEnd = new Date(todayStart.getTime() + 86400000);
  const d30 = new Date(now.getTime() - 30 * 86400000);
  const d7Next = new Date(now.getTime() + 7 * 86400000);

  const includedSections: string[] = ["اطلاعات پایه کسب‌وکار"];
  const snapshot: Record<string, unknown> = {
    businessName: tctx.org.name,
    industryFa: tctx.template.nameFa,
    currency: tctx.org.currency === "IRR" ? "ریال" : "تومان",
    asOfTehran: tehranDateKey(now),
    dataScopeNote: "فقط داده‌های واقعی و مجاز برای نقش کاربر در این سازمان محاسبه شده‌اند. هیچ عددی فرضی نیست.",
  };

  // Base operational counts (non-medical)
  const [custCount] = await db.select({ c: sql<number>`COUNT(*)` }).from(customers).where(and(eq(customers.orgId, orgId), isNull(customers.deletedAt)));
  snapshot.customerCount = Number(custCount?.c ?? 0);
  includedSections.push("تعداد کل مشتریان");

  if (hasPerm(tctx, "orders.view")) {
    const rev = await db
      .select({
        c: sql<number>`COUNT(*)`,
        sum: sql<number>`COALESCE(SUM(${ordersTable().total}), 0)`,
      })
      .from(ordersTable())
      .where(and(eq(ordersTable().orgId, orgId), gte(ordersTable().createdAt, d30), sql`${ordersTable().status} != 'cancelled'`));
    const todayOrd = await db
      .select({ c: sql<number>`COUNT(*)`, sum: sql<number>`COALESCE(SUM(${ordersTable().total}), 0)` })
      .from(ordersTable())
      .where(and(eq(ordersTable().orgId, orgId), gte(ordersTable().createdAt, todayStart), sql`${ordersTable().createdAt} < ${todayEnd}`, sql`${ordersTable().status} != 'cancelled'`));
    snapshot.orders30d = { count: Number(rev[0]?.c ?? 0), totalToman: Number(rev[0]?.sum ?? 0), avgToman: Number(rev[0]?.c ?? 0) > 0 ? Math.round(Number(rev[0]?.sum ?? 0) / Number(rev[0].c)) : 0 };
    snapshot.ordersToday = { count: Number(todayOrd[0]?.c ?? 0), totalToman: Number(todayOrd[0]?.sum ?? 0) };
    includedSections.push("فروش و سفارش‌های ۳۰ روز و امروز");
  }

  if (hasPerm(tctx, "deals.view")) {
    const openDeals = await db
      .select({ c: sql<number>`COUNT(*)`, sum: sql<number>`COALESCE(SUM(${deals.value}), 0)` })
      .from(deals)
      .where(and(eq(deals.orgId, orgId), sql`${deals.stage} NOT IN ('won', 'lost', 'closed_won', 'closed_lost')`));
    const wonDeals = await db
      .select({ c: sql<number>`COUNT(*)`, sum: sql<number>`COALESCE(SUM(${deals.value}), 0)` })
      .from(deals)
      .where(and(eq(deals.orgId, orgId), sql`${deals.stage} IN ('won', 'closed_won')`, gte(deals.updatedAt ?? deals.createdAt, d30)));
    const byStage = await db
      .select({ stage: deals.stage, c: sql<number>`COUNT(*)`, sum: sql<number>`COALESCE(SUM(${deals.value}), 0)` })
      .from(deals)
      .where(eq(deals.orgId, orgId))
      .groupBy(deals.stage);
    snapshot.deals = { openCount: Number(openDeals[0]?.c ?? 0), openValueToman: Number(openDeals[0]?.sum ?? 0), wonCount30d: Number(wonDeals[0]?.c ?? 0), wonValue30dToman: Number(wonDeals[0]?.sum ?? 0), byStage: byStage.map((s) => ({ stage: s.stage, count: Number(s.c), value: Number(s.sum) })) };
    includedSections.push("قیف فروش و معاملات");
  }

  if (hasPerm(tctx, "bookings.view")) {
    const bToday = await db.select({ c: sql<number>`COUNT(*)` }).from(bookings).where(and(eq(bookings.orgId, orgId), gte(bookings.scheduledAt, todayStart), sql`${bookings.scheduledAt} < ${todayEnd}`, sql`${bookings.status} != 'cancelled'`));
    const bWeek = await db.select({ c: sql<number>`COUNT(*)` }).from(bookings).where(and(eq(bookings.orgId, orgId), gte(bookings.scheduledAt, now), lte(bookings.scheduledAt, d7Next), sql`${bookings.status} != 'cancelled'`));
    const bDone = await db.select({ c: sql<number>`COUNT(*)` }).from(bookings).where(and(eq(bookings.orgId, orgId), eq(bookings.status, "completed"), gte(bookings.scheduledAt, d30)));
    snapshot.bookings = { todayCount: Number(bToday[0]?.c ?? 0), next7DaysCount: Number(bWeek[0]?.c ?? 0), completed30d: Number(bDone[0]?.c ?? 0) };
    includedSections.push("نوبت‌ها و رزروهای عملیاتی (فقط تعداد و زمان، بدون جزئیات بالینی)");
  }

  // Feedback satisfaction — aggregate only
  const fb = await db.select({ avgR: sql<number>`COALESCE(AVG(${feedback.rating}), 0)`, c: sql<number>`COUNT(*)` }).from(feedback).where(eq(feedback.orgId, orgId));
  snapshot.satisfaction = { average: Math.round(Number(fb[0]?.avgR ?? 0) * 10) / 10, totalFeedback: Number(fb[0]?.c ?? 0) };
  includedSections.push("میانگین رضایت کلی");

  if (hasPerm(tctx, "tasks.view")) {
    const openTasks = await db
      .select({ id: tasks.id, title: tasks.title, priority: tasks.priority, dueAt: tasks.dueAt, assignedToMemberId: tasks.assignedToMemberId })
      .from(tasks)
      .where(and(eq(tasks.orgId, orgId), sql`${tasks.status} != 'done'`))
      .orderBy(tasks.dueAt)
      .limit(10);
    const overdue = await db.select({ c: sql<number>`COUNT(*)` }).from(tasks).where(and(eq(tasks.orgId, orgId), sql`${tasks.status} != 'done'`, sql`${tasks.dueAt} < ${now}`));
    const membersList = await db.select({ id: memberships.id, name: memberships.displayName }).from(memberships).where(eq(memberships.orgId, orgId));
    const mMap = new Map(membersList.map((m) => [m.id, m.name]));
    snapshot.tasks = {
      overdueCount: Number(overdue[0]?.c ?? 0),
      upcoming: openTasks.map((t) => ({ title: t.title, priority: t.priority, dueDate: t.dueAt ? tehranDateKey(t.dueAt) : null, assignee: t.assignedToMemberId ? mMap.get(t.assignedToMemberId) ?? null : null })),
    };
    includedSections.push("وظایف باز و سررسید گذشته");
  }

  if (hasPerm(tctx, "crm.view")) {
    const segs = await db.select({ segment: customers.segment, c: sql<number>`COUNT(*)` }).from(customers).where(and(eq(customers.orgId, orgId), isNull(customers.deletedAt))).groupBy(customers.segment);
    const topCustomers = await db
      .select({ name: customers.name, segment: customers.segment, totalSpend: customers.totalSpend, visitCount: customers.visitCount, lastVisitAt: customers.lastVisitAt })
      .from(customers)
      .where(and(eq(customers.orgId, orgId), isNull(customers.deletedAt)))
      .orderBy(desc(customers.totalSpend))
      .limit(8);
    const inactive = await db
      .select({ c: sql<number>`COUNT(*)` })
      .from(customers)
      .where(and(eq(customers.orgId, orgId), isNull(customers.deletedAt), sql`(${customers.lastVisitAt} IS NULL OR ${customers.lastVisitAt} < ${new Date(now.getTime() - 30 * 86400000)})`));
    snapshot.segments = segs.map((s) => ({ segment: s.segment, count: Number(s.c) }));
    snapshot.inactiveCustomers30d = Number(inactive[0]?.c ?? 0);
    snapshot.topCustomersBySpend = topCustomers.map((c) => ({ name: c.name, segment: c.segment, totalSpendToman: c.totalSpend, visits: c.visitCount, lastVisitDate: c.lastVisitAt ? tehranDateKey(c.lastVisitAt) : null }));
    includedSections.push("سگمنت‌بندی مشتریان و پرارزش‌ترین مشتریان");
  }

  if (hasPerm(tctx, "inventory.view")) {
    const low = await db.select({ name: catalogItems.name, stockQty: catalogItems.stockQty, reorderPoint: catalogItems.reorderPoint }).from(catalogItems).where(and(eq(catalogItems.orgId, orgId), eq(catalogItems.isAvailable, true), sql`${catalogItems.stockQty} <= ${catalogItems.reorderPoint}`)).limit(10);
    snapshot.lowStockItems = low;
    includedSections.push("هشدار موجودی انبار");
  }

  if (hasPerm(tctx, "contracts.view")) {
    const exp = await db.select({ title: contracts.title, endsAt: contracts.endsAt, value: contracts.value }).from(contracts).where(and(eq(contracts.orgId, orgId), sql`${contracts.endsAt} IS NOT NULL`, gte(contracts.endsAt, now), lte(contracts.endsAt, new Date(now.getTime() + 30 * 86400000)))).limit(10);
    snapshot.expiringContracts30d = exp.map((c) => ({ title: c.title, endsAt: c.endsAt ? tehranDateKey(c.endsAt) : null, valueToman: c.value }));
    includedSections.push("قراردادهای نزدیک به انقضا");
  }

  snapshot.includedSections = includedSections;
  if (tctx.template.medicalPrivacy) {
    snapshot.privacyNote = "به دلیل حریم خصوصی درمانی، هیچ اطلاعات تشخیصی، نسخه، سابقه بیماری یا جزئیات بالینی مراجعان در اختیار دستیار هوش مصنوعی قرار نمی‌گیرد.";
  }
  return snapshot;
}

function ordersTable() {
  // Lazy import to keep top import list tidy
  return ordersRef;
}
import { orders as ordersRef } from "@db/schema";

export async function runAiText(params: {
  tctx: TenantCtx;
  feature: string;
  system: string;
  prompt: string;
  maxTokens?: number;
}): Promise<{ ok: true; text: string; model: string } | AiDegradation> {
  const { tctx } = params;
  const quotaBlock = await checkAiQuota(tctx, params.feature);
  if (quotaBlock) return quotaBlock;

  let modelId = "unknown";
  const started = Date.now();
  try {
    modelId = await getDefaultModelId();
    const result = await generateText({
      model: kimiGw(modelId),
      system: params.system,
      prompt: params.prompt,
      maxOutputTokens: params.maxTokens ?? 1600,
      maxRetries: 0,
    });
    const latency = Date.now() - started;
    const usage = result.usage as { inputTokens?: number; outputTokens?: number } | undefined;
    await logAiUsage(tctx.org.id, tctx.member.id, params.feature, modelId, "success", latency, usage?.inputTokens ?? 0, usage?.outputTokens ?? 0, undefined, tctx.isPublicDemo);
    return { ok: true, text: result.text, model: modelId };
  } catch (err) {
    const latency = Date.now() - started;
    const degraded = mapAiDegradation(err);
    await logAiUsage(tctx.org.id, tctx.member.id, params.feature, modelId, "error", latency, 0, 0, degraded.code, tctx.isPublicDemo).catch(() => undefined);
    return degraded;
  }
}

async function runAiStructured<T extends z.ZodTypeAny>(params: {
  tctx: TenantCtx;
  feature: string;
  system: string;
  prompt: string;
  schema: T;
}): Promise<{ ok: true; data: z.infer<T>; model: string } | AiDegradation> {
  const { tctx } = params;
  const quotaBlock = await checkAiQuota(tctx, params.feature);
  if (quotaBlock) return quotaBlock;

  let modelId = "unknown";
  const started = Date.now();
  try {
    modelId = await getDefaultModelId();
    try {
      const result = await generateObject({
        model: kimiGw(modelId),
        system: params.system,
        prompt: params.prompt,
        schema: params.schema,
        maxRetries: 0,
      });
      const latency = Date.now() - started;
      const usage = result.usage as { inputTokens?: number; outputTokens?: number } | undefined;
      await logAiUsage(tctx.org.id, tctx.member.id, params.feature, modelId, "success", latency, usage?.inputTokens ?? 0, usage?.outputTokens ?? 0, undefined, tctx.isPublicDemo);
      return { ok: true, data: result.object as z.infer<T>, model: modelId };
    } catch (innerErr) {
      const mapped = classifyAiError(innerErr);
      if (mapped instanceof AiInvalidRequest) {
        // Fallback: plain text + strict JSON extraction
        const txt = await generateText({
          model: kimiGw(modelId),
          system: `${params.system}\nفقط یک شیء JSON معتبر و بدون Markdown تولید کن که دقیقاً با ساختار خواسته‌شده مطابقت داشته باشد.`,
          prompt: params.prompt,
          maxRetries: 0,
          maxOutputTokens: 1800,
        });
        const raw = txt.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
        const startIdx = raw.indexOf("{");
        const endIdx = raw.lastIndexOf("}");
        const jsonStr = startIdx >= 0 && endIdx > startIdx ? raw.slice(startIdx, endIdx + 1) : raw;
        const parsed = params.schema.safeParse(JSON.parse(jsonStr));
        if (!parsed.success) throw innerErr;
        const latency = Date.now() - started;
        await logAiUsage(tctx.org.id, tctx.member.id, params.feature, modelId, "success", latency, 0, 0, undefined, tctx.isPublicDemo);
        return { ok: true, data: parsed.data as z.infer<T>, model: modelId };
      }
      throw innerErr;
    }
  } catch (err) {
    const latency = Date.now() - started;
    const degraded = mapAiDegradation(err);
    await logAiUsage(tctx.org.id, tctx.member.id, params.feature, modelId, "error", latency, 0, 0, degraded.code, tctx.isPublicDemo).catch(() => undefined);
    return degraded;
  }
}

function systemBase(tctx: TenantCtx): string {
  return [
    "تو دستیار هوشمند پارامیس (PARAMIS) هستی. پارامیس یک سیستم‌عامل کسب‌وکار هوشمند (Business Operating System — BOS) برای هر کسب‌وکار است، نه CMS یا سیستم مدیریت محتوا. هنگام معرفی پارامیس همیشه مفهوم سیستم‌عامل کسب‌وکار هوشمند را برجسته کن.",
    `صنعت کسب‌وکار: ${tctx.template.nameFa} — نقش کاربر فعلی: ${tctx.member.jobRoleLabel || tctx.member.jobRole}.`,
    tctx.template.aiInstructions,
    "قوانین قطعی و غیرقابل مذاکره:",
    "۱) فقط و فقط از داده‌های واقعی موجود در «عکس‌العمل داده‌های سازمان» (JSON snapshot) استفاده کن. هرگز آمار، درصد، مبلغ، نام مشتری یا روندی که در داده‌ها نیست بساز یا حدس نزن.",
    "۲) اگر داده کافی برای پاسخ به بخشی از سؤال نیست یا دسترسی نقش کاربر به آن ماژول محدود است، صریح و صادقانه بگو چه داده‌ای در دسترس نیست.",
    "۳) پیش‌بینی‌ها و پیشنهادها را به‌عنوان «تخمین یا پیشنهاد تحلیلی» برچسب بزن و منطق استنتاج را کوتاه توضیح بده.",
    "۴) پاسخ‌ها به زبان فارسی روان، حرفه‌ای و کاربردی باشد. از اعداد فارسی یا ارقام خوانا استفاده کن. هرگز از ایموجی به‌عنوان آیکون استفاده نکن.",
    "۵) حریم خصوصی مشتریان و مراجعان حفظ شود؛ هیچ اطلاعات پزشکی محرمانه‌ای حتی اگر کاربر بپرسد حدس نزن یا تولید نکن.",
  ].join("\n");
}

export async function chatWithAssistant(tctx: TenantCtx, message: string, conversationId?: number) {
  const db = getDb();
  const snapshot = await buildBusinessSnapshot(tctx);

  let convId = conversationId ?? 0;
  let history: Array<{ role: string; content: string }> = [];
  if (convId) {
    const conv = (await db.select().from(aiConversations).where(and(eq(aiConversations.id, convId), eq(aiConversations.orgId, tctx.org.id), eq(aiConversations.memberId, tctx.member.id))).limit(1))[0];
    if (!conv) convId = 0;
    else {
      const msgs = await db.select().from(aiMessages).where(eq(aiMessages.conversationId, convId)).orderBy(aiMessages.id);
      history = msgs.slice(-10).map((m) => ({ role: m.role, content: m.content }));
    }
  }
  if (!convId) {
    const res = await db.insert(aiConversations).values({ orgId: tctx.org.id, memberId: tctx.member.id, title: message.slice(0, 60) });
    convId = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
  }

  const actionSchema = z.array(
    z.object({
      kind: z.enum(["create_task", "create_mission", "create_workflow", "send_reminder"]),
      title: z.string(),
      summary: z.string(),
      taskTitle: z.string().optional(),
      taskPriority: z.string().optional(),
      missionTitle: z.string().optional(),
      missionMetric: z.string().optional(),
      missionTarget: z.number().optional(),
      missionReward: z.number().optional(),
      workflowName: z.string().optional(),
      triggerType: z.string().optional(),
      reminderMessage: z.string().optional(),
    }),
  );

  const res = await runAiStructured({
    tctx,
    feature: "chat",
    system: `${systemBase(tctx)}
پاسخ خود را به صورت یک شیء JSON معتبر با دو کلید بده:
- reply: متن پاسخ فارسی به کاربر (می‌توانید برای خوانایی از بولت و عناوین ساده استفاده کنی، بدون کد HTML).
- proposedActions: آرایه‌ای از اقدامات پیشنهادی عملیاتی (حداکثر ۳ مورد) که کاربر بتواند با کلیک دکمه تأیید آن‌ها را اجرا کند. اگر اقدام خاصی لازم نیست، آرایه خالی [] برگردان.
فرمت اقدامات:
create_task: {kind, title, summary, taskTitle, taskPriority ("low"|"medium"|"high")}
create_mission: {kind, title, summary, missionTitle, missionMetric (یکی از: tasks_completed, activities_logged, customers_added, orders_completed, bookings_completed, deals_won), missionTarget (عدد), missionReward (عدد ۵۰ تا ۱۰۰۰)}
send_reminder: {kind, title, summary, reminderMessage}
توجه: در صنایع دارای محدودیت اخلاقی (مانند کلینیک)، هرگز ماموریت بر اساس حجم درمان یا نسخه پیشنهاد نده.`,
    prompt: `عکس داده‌های واقعی سازمان (JSON):\n${JSON.stringify(snapshot)}\n\nتاریخچه کوتاه گفتگو:\n${history.map((h) => `${h.role === "user" ? "کاربر" : "دستیار"}: ${h.content}`).join("\n")}\n\nپیام فعلی کاربر: ${message}`,
    schema: z.object({ reply: z.string(), proposedActions: actionSchema }),
  });

  if (!res.ok) return res;

  const proposedActions: ProposedAiAction[] = (res.data.proposedActions ?? []).slice(0, 3).map((a, idx) => ({
    id: `pa_${Date.now()}_${idx}`,
    kind: a.kind,
    title: a.title,
    summary: a.summary,
    payload: a as unknown as Record<string, unknown>,
    executed: false,
  }));

  const now = new Date();
  await db.insert(aiMessages).values({ orgId: tctx.org.id, conversationId: convId, role: "user", content: message, proposedActions: [] });
  const ins = await db.insert(aiMessages).values({ orgId: tctx.org.id, conversationId: convId, role: "assistant", content: res.data.reply, proposedActions, model: res.model });
  const messageId = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
  await db.update(aiConversations).set({ updatedAt: now }).where(eq(aiConversations.id, convId));

  return { ok: true as const, degraded: false as const, conversationId: convId, messageId, reply: res.data.reply, proposedActions, model: res.model };
}

export async function getOrCreateDailyBrief(tctx: TenantCtx, forceRefresh = false) {
  const db = getDb();
  const dateKey = tehranDateKey();
  if (!forceRefresh) {
    const cached = (await db.select().from(aiBriefs).where(and(eq(aiBriefs.memberId, tctx.member.id), eq(aiBriefs.dateKey, dateKey))).limit(1))[0];
    if (cached) return { ok: true as const, degraded: false as const, brief: cached.content, cached: true, dateKey };
  }

  const snapshot = await buildBusinessSnapshot(tctx);
  const schema = z.object({
    greeting: z.string(),
    headline: z.string(),
    topPriorities: z.array(z.object({ title: z.string(), reason: z.string(), priority: z.string() })),
    risks: z.array(z.object({ title: z.string(), detail: z.string() })),
    opportunities: z.array(z.object({ title: z.string(), detail: z.string() })),
    nextBestAction: z.object({ title: z.string(), why: z.string() }),
    suggestedQuestions: z.array(z.string()),
  });

  const res = await runAiStructured({
    tctx,
    feature: "daily_brief",
    system: `${systemBase(tctx)}
بریف روزانه («مرکز فرماندهی امروز») متناسب با نقش کاربر بساز. به سؤالات زیر پاسخ بده: امروز چه کارهایی اولویت دارند؟ چه چیزهایی نیاز به توجه فوری دارند؟ عملکرد اخیر چطور بود؟ بهترین اقدام بعدی چیست؟
اعداد را دقیقاً از snapshot بردار. فقط JSON معتبر مطابق schema تولید کن.`,
    prompt: `داده‌های واقعی امروز (${dateKey}):\n${JSON.stringify(snapshot)}`,
    schema,
  });

  if (!res.ok) return res;

  await db.delete(aiBriefs).where(and(eq(aiBriefs.memberId, tctx.member.id), eq(aiBriefs.dateKey, dateKey)));
  await db.insert(aiBriefs).values({ orgId: tctx.org.id, memberId: tctx.member.id, dateKey, content: res.data });
  return { ok: true as const, degraded: false as const, brief: res.data, cached: false, dateKey };
}

const missionCandidateSchema = z.object({
  missions: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      kind: z.enum(["daily", "weekly", "monthly", "team", "personal", "industry"]),
      metric: z.string(),
      targetValue: z.number(),
      xpReward: z.number(),
      coinReward: z.number(),
      unitLabel: z.string(),
      rationale: z.string(),
    }),
  ),
});

export type MissionCandidate = z.infer<typeof missionCandidateSchema>["missions"][number];

export async function generateAiMissions(tctx: TenantCtx, goalText?: string) {
  const snapshot = await buildBusinessSnapshot(tctx);
  const prohibited = tctx.template.prohibitedMetrics ?? [];
  const allowedMetrics = Object.keys(METRIC_LABELS).filter((m) => !prohibited.includes(m) && m !== "manual");

  const res = await runAiStructured({
    tctx,
    feature: "mission_gen",
    system: `${systemBase(tctx)}
ماموریت‌های گیمفیکیشن سالم، انگیزشی و قابل سنجش بر اساس داده‌های واقعی پیشنهاد بده.
محدودیت‌های سخت‌گیرانه:
- metric فقط یکی از این مقادیر مجاز باشد: ${allowedMetrics.join(", ")} (بقیه مقادیر پذیرفته نمی‌شوند).
- مقادیر متریک ممنوعه این صنعت (${prohibited.join(", ") || "ندارد"}) و هر شاخصی که به فشار کاری ناسالم، اضافه‌کاری اجباری یا افزایش مصرف/درمان غیرضروری منجر شود اکیداً ممنوع است.
- اهداف (targetValue) باید متناسب با ظرفیت واقعی تیم از روی snapshot باشند، نه بیش از حد غیرواقعی.
- پاداش XP بین ۵۰ تا ۶۰۰ و سکه بین ۱۰ تا ۱۵۰ باشد.
فقط JSON معتبر تولید کن.`,
    prompt: `هدف کسب‌وکار برای دوره آینده: ${goalText || "بهبود پیگیری مشتریان، تکمیل به‌موقع وظایف و افزایش رضایت"}\nداده‌های واقعی فعلی:\n${JSON.stringify(snapshot)}`,
    schema: missionCandidateSchema,
  });

  if (!res.ok) return res;
  const clean = res.data.missions
    .filter((m) => allowedMetrics.includes(m.metric) && !prohibited.includes(m.metric) && m.targetValue >= 1 && m.targetValue <= 500)
    .slice(0, 5)
    .map((m) => ({
      ...m,
      xpReward: Math.min(600, Math.max(50, Math.round(m.xpReward))),
      coinReward: Math.min(150, Math.max(10, Math.round(m.coinReward))),
      isProhibitedFiltered: false,
    }));

  if (!clean.length) {
    return {
      ok: false as const,
      degraded: true as const,
      code: "content_rejected" as const,
      titleFa: "پیشنهادهای تولیدشده با قواعد ایمنی سازگار نبودند",
      messageFa: "ماموریت‌های پیشنهادی به دلیل مغایرت با معیارهای مجاز گیمفیکیشن سالم کنار گذاشته شدند. لطفاً هدف خود را با تمرکز روی کیفیت پیگیری یا رضایت مشتری مطرح کنید.",
      hintFa: "",
      retryable: true,
    };
  }
  return { ok: true as const, degraded: false as const, missions: clean };
}

export function assertMetricAllowed(tctx: TenantCtx, metric: string) {
  const prohibited = tctx.template.prohibitedMetrics ?? [];
  if (prohibited.includes(metric)) {
    const labels = (tctx.template.prohibitedMetricLabels ?? []).join("، ");
    throw new Error(`این معیار (${labels || metric}) در صنعت شما به دلیل اصول اخلاقی و ملاحظات حرفه‌ای در گیمفیکیشن ممنوع است. فقط شاخص‌های کیفیت، پیگیری و رضایت مجاز هستند.`);
  }
}

export async function buildWorkflowFromPrompt(tctx: TenantCtx, promptText: string) {
  const allowedActions = ["create_task", "notification", "send_message", "create_mission", "add_loyalty", "update_customer"];
  const schema = z.object({
    name: z.string(),
    description: z.string(),
    triggerType: z.enum(["lead_created", "order_created", "order_completed", "booking_completed", "deal_won", "customer_added", "customer_inactive", "contract_expiring", "appointment_upcoming", "task_completed", "project_completed"]),
    nodes: z.array(
      z.object({
        id: z.string(),
        type: z.enum(["trigger", "condition", "action", "delay", "branch", "approval", "notification", "webhook"]),
        label: z.string(),
        config: z.object({
          field: z.string().optional(),
          operator: z.enum(["eq", "neq", "gt", "gte", "lt", "lte", "contains"]).optional(),
          value: z.union([z.string(), z.number()]).optional(),
          actionType: z.string().optional(),
          taskTitle: z.string().optional(),
          taskPriority: z.string().optional(),
          targetSegment: z.string().optional(),
          pointsDelta: z.number().optional(),
          missionMetric: z.string().optional(),
          missionTarget: z.number().optional(),
          missionTitle: z.string().optional(),
          missionReward: z.number().optional(),
          message: z.string().optional(),
          channel: z.string().optional(),
          delayMinutes: z.number().optional(),
          trueNextId: z.string().optional(),
          falseNextId: z.string().optional(),
        }),
      }),
    ),
    edges: z.array(z.object({ id: z.string(), from: z.string(), to: z.string(), branch: z.enum(["true", "false"]).optional() })),
  });

  const res = await runAiStructured({
    tctx,
    feature: "workflow_gen",
    system: `تو طراح گردش‌کار خودکار در پارامیس هستی. متن فارسی کاربر را به یک نمودار گرهی (DAG) ساخت‌یافته تبدیل کن.
قوانین:
- triggerType باید یکی از مقادیر مجاز در enum باشد و با متن درخواست هماهنگ باشد.
- اولین گره حتماً type: "trigger" باشد.
- گره‌های شرط (condition) با field, operator, value تعریف می‌شوند و برای خروجی آن‌ها از edges با branch: "true" و branch: "false" استفاده کن (برای شاخه true هم trueNextId و هم edge با branch=true بگذار تا هر دو مکانیزم سازگار باشند).
- actionType فقط یکی از این موارد باشد: ${allowedActions.join(", ")} (هرگز وب‌هوک با آدرس حدسی نساز).
- ماموریت فقط با متریک مجاز: tasks_completed, activities_logged, customers_added, orders_completed, bookings_completed, deals_won.
- مختصات گره‌ها (position) نیازی نیست بدهی؛ سیستم خودکار چیدمان می‌کند.
فقط JSON معتبر مطابق schema تولید کن.`,
    prompt: promptText,
    schema,
  });

  if (!res.ok) {
    // Honest deterministic fallback only when AI is unavailable — clearly flagged as non-AI template matching
    return { ...res, fallback: undefined };
  }

  // Layout nodes cleanly in columns
  const layoutNodes = res.data.nodes.map((n, i) => {
    const cleanConfig: Record<string, unknown> = { ...n.config };
    if (n.type === "action" && n.config.actionType && !allowedActions.includes(n.config.actionType)) {
      cleanConfig.actionType = "create_task";
    }
    if (cleanConfig.missionMetric && (tctx.template.prohibitedMetrics ?? []).includes(String(cleanConfig.missionMetric))) {
      cleanConfig.missionMetric = "activities_logged";
    }
    return {
      id: n.id || `n${i + 1}`,
      type: n.type,
      label: n.label,
      position: { x: 60 + (i % 3) * 270, y: 40 + Math.floor(i / 3) * 150 },
      config: cleanConfig,
    };
  });

  return { ok: true as const, degraded: false as const, name: res.data.name, description: res.data.description, triggerType: res.data.triggerType, nodes: layoutNodes, edges: res.data.edges, source: "ai" as const };
}

/** Deterministic offline parser used by manual template install (NOT presented as AI). */
export function deterministicWorkflowFallback(text: string) {
  const triggerType = text.includes("نوبت") || text.includes("رزرو") ? "booking_completed" : text.includes("سفارش") ? "order_completed" : text.includes("سرنخ") ? "lead_created" : text.includes("معامله") ? "deal_won" : "customer_added";
  const nodes = [
    { id: "n1", type: "trigger" as const, label: `محرک: ${triggerType}`, position: { x: 60, y: 40 }, config: {} },
    { id: "n2", type: "condition" as const, label: "بررسی شرط ارزش بیش از ۱,۰۰۰,۰۰۰ تومان", position: { x: 60, y: 170 }, config: { field: "value", operator: "gte" as const, value: 1000000 } },
    { id: "n3", type: "action" as const, label: "ساخت وظیفه پیگیری فوری", position: { x: 20, y: 320 }, config: { actionType: "create_task", taskTitle: "پیگیری رویداد ثبت‌شده توسط اتوماسیون", taskPriority: "high" } },
    { id: "n4", type: "notification" as const, label: "اطلاع به مدیر تیم", position: { x: 330, y: 320 }, config: { message: "یک رویداد جدید در گردش‌کار ثبت شد." } },
  ];
  const edges = [
    { id: "e1", from: "n1", to: "n2" },
    { id: "e2", from: "n2", to: "n3", branch: "true" as const },
    { id: "e3", from: "n2", to: "n4", branch: "false" as const },
  ];
  return { name: "گردش‌کار پیشنهادی", description: text.slice(0, 180), triggerType, nodes, edges };
}

export async function salesCopilotDraft(tctx: TenantCtx, customerId: number, goal?: string) {
  const db = getDb();
  const c = (await db.select().from(customers).where(and(eq(customers.id, customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
  if (!c) return { ok: false as const, degraded: true as const, code: "invalid_request" as const, titleFa: "مشتری یافت نشد", messageFa: "مشتری انتخاب‌شده در این سازمان وجود ندارد.", hintFa: "", retryable: false };

  const contextData: Record<string, unknown> = {
    customerName: c.name,
    segment: c.segment,
    totalSpendToman: hasPerm(tctx, "orders.view") ? c.totalSpend : "محدود شده برای نقش شما",
    visitCount: c.visitCount,
    lastVisitDate: c.lastVisitAt ? tehranDateKey(c.lastVisitAt) : null,
    nextFollowUpDate: c.nextFollowUpAt ? tehranDateKey(c.nextFollowUpAt) : null,
    notes: c.notes ? c.notes.slice(0, 300) : null,
    businessName: tctx.org.name,
    industry: tctx.template.nameFa,
  };
  if (hasPerm(tctx, "deals.view")) {
    const openD = await db.select({ title: deals.title, value: deals.value, stage: deals.stage }).from(deals).where(and(eq(deals.orgId, tctx.org.id), eq(deals.customerId, c.id))).limit(5);
    contextData.openDeals = openD;
  }

  const res = await runAiText({
    tctx,
    feature: "sales_copilot",
    system: systemBase(tctx) + "\nیک پیام پیگیری فروش/ارتباط با مشتری به زبان فارسی گرم، محترمانه، کوتاه و متناسب با پیام‌رسان یا پیامک بنویس. فقط از اطلاعات واقعی مشتری در متن استفاده کن و عدد یا قول تخفیف غیرواقعی اضافه نکن.",
    prompt: `مشخصات مشتری:\n${JSON.stringify(contextData)}\nهدف پیام: ${goal || "پیگیری دوستانه و پیشنهاد بازگشت"}\nخروجی فقط متن آماده ارسال پیام باشد (بدون توضیح اضافی).`,
    maxTokens: 500,
  });
  return res.ok ? { ok: true as const, degraded: false as const, draft: res.text, model: res.model, customerName: c.name, customerPhone: c.phone } : res;
}

export async function customerIntelligenceInsight(tctx: TenantCtx, customerId?: number) {
  const db = getDb();
  let focus: Record<string, unknown> = {};
  if (customerId) {
    const c = (await db.select().from(customers).where(and(eq(customers.id, customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
    if (c) {
      focus = { targetCustomer: { name: c.name, segment: c.segment, totalSpend: hasPerm(tctx, "orders.view") ? c.totalSpend : undefined, visitCount: c.visitCount, loyaltyPoints: c.loyaltyPoints, lastVisit: c.lastVisitAt ? tehranDateKey(c.lastVisitAt) : null } };
    }
  }
  const snapshot = await buildBusinessSnapshot(tctx);
  const schema = z.object({
    segmentsSummary: z.string(),
    churnRiskLevel: z.enum(["low", "medium", "high"]),
    churnReasons: z.array(z.string()),
    scoredLeadsAdvice: z.array(z.object({ segmentOrGroup: z.string(), scoreAdvice: z.string(), recommendedAction: z.string() })),
    recommendations: z.array(z.string()),
  });
  const res = await runAiStructured({
    tctx,
    feature: "customer_intel",
    system: systemBase(tctx) + "\nتحلیل هوشمند مشتریان شامل سگمنت‌بندی، ریسک ریزش (Churn) و اولویت‌بندی پیگیری سرنخ‌ها را فقط بر پایه آمار واقعی snapshot ارائه بده.",
    prompt: `snapshot کسب‌وکار:\n${JSON.stringify(snapshot)}\nتمرکز خاص:\n${JSON.stringify(focus)}`,
    schema,
  });
  return res.ok ? { ok: true as const, degraded: false as const, insight: res.data } : res;
}

export async function onboardingAiRecommendations(industryKey: string, businessName: string, goal: string, teamSize: string) {
  const t = (await import("@contracts/templates")).getTemplate(industryKey);
  // Use gateway directly with a non-org quota (still logged under usage if orgId exists later; log feature onboarding)
  const schema = z.object({
    summary: z.string(),
    recommendedModules: z.array(z.string()),
    recommendedRoles: z.array(z.object({ roleKey: z.string(), why: z.string() })),
    suggestedKpis: z.array(z.string()),
    suggestedMissions: z.array(z.string()),
    firstWeekPlan: z.array(z.string()),
  });
  const started = Date.now();
  try {
    const modelId = await getDefaultModelId();
    const res = await generateObject({
      model: kimiGw(modelId),
      system: "تو مشاور راه‌اندازی کسب‌وکار در پارامیس هستی. فقط از کلید ماژول‌ها و نقش‌هایی استفاده کن که در لیست ارائه‌شده آمده است. پاسخ JSON فارسی کاربردی بده.",
      prompt: `نام کسب‌وکار: ${businessName}\nصنعت: ${t.nameFa} (${t.key})\nاندازه تیم: ${teamSize}\nهدف اصلی: ${goal}\nماژول‌های قابل فعال‌سازی: ${t.modules.map((m) => `${m.key} (${m.labelFa})`).join("، ")}\nنقش‌های پیش‌فرض قالب: ${t.roles.map((r) => `${r.key} (${r.labelFa})`).join("، ")}`,
      schema,
    });
    await logAiUsage(0, 0, "onboarding", modelId, "success", Date.now() - started, res.usage?.inputTokens ?? 0, res.usage?.outputTokens ?? 0);
    return { ok: true as const, degraded: false as const, recommendations: res.object };
  } catch (err) {
    await logAiUsage(0, 0, "onboarding", "unknown", "error", Date.now() - started, 0, 0, "error").catch(() => undefined);
    return mapAiDegradation(err);
  }
}

void getGatewayEnvPresentSafe;
void tehranParts;
void normalizeIranPhone;
