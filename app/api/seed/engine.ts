import { and, eq, inArray, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type { IndustryTemplate } from "@contracts/domain";
import { getLevelInfo } from "@contracts/constants";
import { getTemplate, TEMPLATES, FLAGSHIP_KEYS } from "@contracts/templates";
import { BASE_ACHIEVEMENTS, BASE_AUTOMATIONS, BASE_MISSIONS, BASE_XP_RULES } from "@contracts/templates-core";
import { getDb } from "../queries/connection";
import {
  achievements,
  activities,
  bookings,
  branches,
  catalogItems,
  contracts,
  customRoles,
  customers,
  deals,
  feedback,
  inventoryMovements,
  loyaltyTransactions,
  memberAchievements,
  memberMissions,
  memberships,
  missions,
  notifications,
  orders,
  organizations,
  plans,
  properties,
  redemptions,
  rewards,
  shifts,
  subscriptions,
  suppliers,
  tasks,
  teamBattles,
  teams,
  users,
  workflowRuns,
  workflows,
  xpRules,
  xpTransactions,
  businessEvents,
  aiConversations,
  aiMessages,
  aiBriefs,
  aiUsageLogs,
  integrations,
  auditLogs,
  savedReports,
  promotions,
  projects,
} from "@db/schema";
import { hashPassword } from "../lib-local/security";
import { addDays, addMinutes, tehranDateKey, tehranDayStart, tehranMonthRange, tehranWeekStart } from "../lib-local/time";

const PALETTE = ["#6334EB", "#0E7C86", "#2538E8", "#C77414", "#129B78", "#B03A8C", "#4F46E5", "#C2410C"];
export const DEMO_PASSWORD = "Paramis@1405";

export const DEMO_OWNER_EMAILS: Record<string, string> = {
  cafe: "demo.cafe@paramis.ir",
  "real-estate": "demo.realestate@paramis.ir",
  beauty: "demo.beauty@paramis.ir",
  clinic: "demo.clinic@paramis.ir",
  "digital-agency": "demo.agency@paramis.ir",
  retail: "demo.retail@paramis.ir",
  education: "demo.education@paramis.ir",
};

export const DEMO_BUSINESS_NAMES: Record<string, string> = {
  cafe: "کافه رستوران نارنجستان",
  "real-estate": "املاک برجامران سعادت‌آباد",
  beauty: "سالن زیبایی رز و باغ",
  clinic: "کلینیک تخصصی مهرگان",
  "digital-agency": "آژانس خلاقیت پارسیان دیجیتال",
  retail: "هایپرمارکت و فروشگاه زنجیره‌ای بهار",
  education: "آموزشگاه زبان و مهارت‌های دانش‌نو",
  construction: "گروه ساختمانی آرمان عمران",
  automotive: "نمایشگاه و خدمات خودروی آفتاب",
  insurance: "بیمه پارسیان نمایندگی مرکزی",
  travel: "آژانس هواپیمایی و گردشگری سفر نو",
  legal: "موسسه حقوقی و امور ملکی عدالت نو",
  wholesale: "بازرگانی و پخش عمده شکوفه",
  consulting: "شرکت مشاوره مدیریت راهکار برتر",
  logistics: "شرکت حمل و نقل و باربری سریع‌بر",
  "beauty-education": "آکادمی آموزش هنرهای زیبایی آوا",
  fitness: "باشگاه ورزشی و کلاب سلامت پالس",
  events: "برگزاری رویداد و همایش استار گروپ",
};

/** Industry-specific catalog libraries (name, price Toman, cost Toman, duration minutes, stock) */
const CATALOG_LIBRARY: Record<string, Array<[string, string, number, number, number, number?]>> = {
  cafe: [
    ["اسپرسو تک‌خانه", "نوشیدنی گرم", 85000, 26000, 4],
    ["لاته کارامل", "نوشیدنی گرم", 125000, 38000, 6],
    ["کافه موکا", "نوشیدنی گرم", 135000, 42000, 6],
    ["چای لاهیجان سماور", "نوشیدنی گرم", 95000, 22000, 5],
    ["آیس کافی کرم‌دار", "نوشیدنی سرد", 145000, 45000, 5],
    ["کرواسان کره‌ای", "شیرینی و صبحانه", 98000, 34000, 2],
    ["پنینی مرغ و پستو", "صبحانه و میان‌وعده", 225000, 105000, 10],
    ["پیتزا پپرونی دست‌ساز", "غذای اصلی", 390000, 175000, 16],
    ["استیک مرغ با سبزیجات", "غذای اصلی", 460000, 215000, 20],
    ["کیک شکلاتی لایه‌ای", "دسر", 115000, 40000, 3],
    ["سالاد سزار مرغ", "سالاد", 245000, 98000, 9],
    ["اسموتی انبه و توت‌فرنگی", "نوشیدنی سرد", 155000, 56000, 5],
  ],
  "real-estate": [
    ["مشاوره اولیه خرید ملکی", "مشاوره", 0, 0, 45],
    ["بازدید ویژه با کارشناس ارشد", "بازدید", 0, 0, 60],
    ["استعلام قیمت و کارشناسی منطقه", "کارشناسی", 1500000, 300000, 120],
    ["خدمات قرارداد و تنظیم سند", "قرارداد", 8500000, 1500000, 90],
    ["خرید آپارتمان ۱۲۵ متری سعادت‌آباد", "فروش ملکی", 18500000000, 0, 60],
    ["رهن و اجاره واحد ۹۰ متری ونک", "رهن و اجاره", 420000000, 0, 45],
  ],
  beauty: [
    ["کوتاهی و فرم‌دهی ژورنالی", "موی سر", 450000, 90000, 45],
    ["رنگ و مش تکنیکی فول", "رنگ و مش", 2800000, 850000, 150],
    ["کراتینه و احیا مو", "مراقبت مو", 3600000, 1100000, 120],
    ["مانیکور و ژلیش ناخن", "ناخن", 650000, 140000, 60],
    ["پدیکور و ماساژ پا", "ناخن", 720000, 160000, 60],
    ["پاکسازی و آبرسانی صورت", "پوست", 1250000, 380000, 75],
    ["میکاپ مجلسی و عروس", "آرایش", 3200000, 700000, 90],
    ["اپیلاسیون کل بدن", "اپیلاسیون", 1400000, 350000, 60],
  ],
  clinic: [
    ["ویزیت مشاوره پزشک عمومی", "پذیرش و مشاوره", 550000, 0, 20],
    ["مشاوره تخصصی داخلی", "پذیرش و مشاوره", 950000, 0, 30],
    ["معاینه قلب و سیستم عروقی", "مشاوره قلب", 1200000, 0, 30],
    ["پاکسازی و کربن-پیکیل صورت پوستی", "خدمات پوست", 1400000, 250000, 45],
    ["پکیج معاینه و غربالگری سلامت", "غربالگری", 2400000, 450000, 60],
    ["خدمات پانسمان و مراقبت پس از مراجعه", "مراقبت پس از مراجعه", 380000, 80000, 15],
  ],
  retail: [
    ["برنج هندی دانه‌بلند ۱۰ کیلو", "خواربار", 1850000, 1520000, 2, 120],
    ["روغن آفتابگردان ۱.۵ لیتری", "روغن و چربی", 420000, 345000, 2, 80],
    ["پنیر تبریز ۴۰۰ گرمی", "لبنیات", 295000, 225000, 2, 8],
    ["شیر کم‌چرب ۱ لیتری", "لبنیات", 72000, 56000, 2, 200],
    ["عسل طبیعی کوهی ۹۰۰ گرمی", "خواربار", 890000, 680000, 2, 5],
    ["شامپو ضدریزش ۴۰۰ میلی‌لیتری", "بهداشت و آرایشی", 340000, 255000, 2, 45],
    ["دستمال کاغذی ۴۰۰ برگ", "شوینده و بهداشت", 185000, 132000, 2, 150],
    ["گوشی موبایل میان‌رده X10", "کالای دیجیتال", 18500000, 17200000, 5, 12],
    ["هدفون بی‌سیم نویزکنسلینگ", "کالای دیجیتال", 4300000, 3750000, 5, 20],
    ["ماکت ساعت دیواری چوبی", "خانه و دکوراسیون", 1150000, 780000, 5, 30],
  ],
  "digital-agency": [
    ["طراحی هویت بصری و لوگو", "برندینگ", 28000000, 12000000, 120],
    ["توسعه وب‌سایت فروشگاهی اختصاصی", "توسعه وب", 95000000, 42000000, 480],
    ["پکیج مدیریت شبکه‌های اجتماعی (ماهانه)", "دیجیتال مارکتینگ", 24000000, 9500000, 60],
    ["کمپین تبلیغات کلیکی گوگل و اینستاگرام", "تبلیغات", 32000000, 18000000, 90],
    ["سئو تکنیکال و بهینه‌سازی سرعت", "سئو", 42000000, 19000000, 240],
    ["تولید محتوای ویدیویی موشن‌گرافیک", "تولید محتوا", 18000000, 8500000, 180],
  ],
  education: [
    ["دوره جامع زبان انگلیسی سطح A1", "زبان خارجی", 6800000, 2800000, 90],
    ["دوره تقویتی کنکور تجربی", "کنکور", 12500000, 5200000, 120],
    ["کلاس تربیت مدرس ICDL", "مهارت‌های دیجیتال", 3900000, 1400000, 60],
    ["کارگاه برنامه‌نویسی پایتون مقدماتی", "برنامه‌نویسی", 7900000, 3100000, 90],
    ["مشاوره تحصیلی و انتخاب رشته", "مشاوره", 1500000, 400000, 45],
    ["دوره نگهداری و مدیریت کلاس آنلاین", "مهارت‌های دیجیتال", 4500000, 1600000, 60],
  ],
  construction: [
    ["پروژه اسکلت فلزی مسکونی", "سازه", 240000000, 185000000, 120],
    ["اجرای تأسیسات مکانیکی و برقی", "تأسیسات", 95000000, 68000000, 90],
    ["دیوارچینی و سفال‌کاری سازه", "مصالح ساختمانی", 35000000, 24000000, 90],
    ["نظارت و بازرسی کیفیت بتن", "نظارت فنی", 18000000, 9000000, 60],
    ["نقاشی و رنگ‌آمیزی نمای ساختمان", "نما و دکوراسیون", 48000000, 31000000, 120],
  ],
  automotive: [
    ["تعویض روغن موتور و فیلتر کامل", "سرویس دوره‌ای", 2800000, 1950000, 45, 40],
    ["تعمیر و سرویس گیربکس اتوماتیک", "تعمیرات سنگین", 24000000, 17000000, 240, 6],
    ["نصب لنت ترمز جلو اورجینال", "قطعات یدکی", 4600000, 3300000, 60, 18],
    ["باتری ۶۰ آمپر سیلور کلسيمی", "قطعات برقی", 5600000, 4600000, 30, 15],
    ["معاینه فنی کامل خودرو پیش از خرید", "تشخیص فنی", 1800000, 700000, 45],
    ["شستشوی موتور و صفرشویی بدنه", "دیتیلینگ", 950000, 280000, 60],
  ],
  insurance: [
    ["بیمه شخص ثالث خودرو", "بیمه خودرو", 9800000, 9400000, 30],
    ["بیمه بدنه کامل خودرو", "بیمه خودرو", 18500000, 17200000, 45],
    ["بیمه تکمیلی درمان خانواده", "بیمه درمان", 14500000, 13500000, 40],
    ["بیمه عمر و سرمایه‌گذاری", "بیمه زندگی", 6800000, 6400000, 45],
    ["بیمه آتش‌سوزی منازل و مغازه‌ها", "بیمه مالی", 4200000, 3900000, 35],
  ],
  travel: [
    ["تور ۵ روزه استانبول اقامت ۴ ستاره", "تور خارجی", 38500000, 34000000, 60],
    ["تور کویر مرنجاب و کاشان", "تور داخلی", 6900000, 5200000, 60],
    ["بلیت چارتر تهران — کیش", "پرواز داخلی", 8400000, 7600000, 20],
    ["رزرو هتل ۵ ستاره کیش ۳ شب", "اقامت", 19500000, 17500000, 30],
    ["خدمات اخذ ویزای شنگن", "ویزا", 12500000, 8500000, 45],
  ],
  legal: [
    ["مشاوره حقوقی حضوری (یک ساعت)", "مشاوره حقوقی", 3500000, 0, 60],
    ["تنظیم قرارداد خرید و فروش ملکی", "تنظیم قرارداد", 12000000, 1500000, 120],
    ["دفاعیه و پیگیری پرونده کیفری", "وکالت", 85000000, 0, 180],
    ["پیگیری مطالبه مطالبات و چک", "حقوقی", 25000000, 0, 120],
    ["ثبت شرکت و تغییرات اساسنامه", "امور شرکتی", 18000000, 4500000, 90],
  ],
  wholesale: [
    ["پالت مواد شوینده عمده", "پخش عمده", 48000000, 41500000, 30, 60],
    ["کارتن کنسرو لوبیا ۲۴ عددی", "مواد غذایی عمده", 7200000, 6100000, 20, 140],
    ["بسته ۱۲ تایی نوشیدنی انرژی‌زا", "نوشیدنی عمده", 5400000, 4700000, 20, 200],
    ["پالت رب گوجه‌فرنگی صنعتی", "مواد غذایی عمده", 38000000, 34000000, 30, 25],
  ],
  consulting: [
    ["مشاوره استراتژی و بازار هدف", "مشاوره مدیریت", 28000000, 9000000, 120],
    ["پیاده‌سازی سیستم مالی و بودجه‌بندی", "مالی و حسابداری", 65000000, 28000000, 240],
    ["آموزش تیم فروش و مذاکره", "تربیت نیروی انسانی", 35000000, 1400000, 180],
    ["بازطراحی فرآیندهای سازمانی (BPM)", "فرآیند و عملیات", 78000000, 3100000, 360],
  ],
  logistics: [
    ["حمل بار سنگین تهران به شیراز", "باربری بین‌شهری", 28500000, 22000000, 60],
    ["پیک ویژه اسنپ‌باکس بیمه‌دار", "پیک شهری", 450000, 260000, 30],
    ["انبارداری و توزیع روزانه", "انبار و توزیع", 19000000, 13500000, 60],
    ["حمل کالای یخچالی و فود", "سردخانه‌ای", 36000000, 28500000, 90],
  ],
  "beauty-education": [
    ["دوره جامع آرایشگری موی سر", "آرایش مو", 24500000, 6500000, 240],
    ["دوره تخصصی کاشت ناخن پیشرفته", "آموزش ناخن", 15800000, 4200000, 180],
    ["ورکشاپ رنگ و ترکیب‌بندی پیشرفته", "رنگ مو", 8900000, 2400000, 180],
    ["دوره میکاپ حرفه‌ای عروس", "آرایش صورت", 19200000, 5100000, 240],
  ],
  fitness: [
    ["عضویت ماهانه باشگاه + برنامه تمرینی", "عضویت", 2200000, 650000, 60],
    ["جلسه تمرین خصوصی با مربی شخصی", "تمرین خصوصی", 850000, 420000, 60],
    ["پکیج ۱۰ جلسه تمرین تی‌آر‌ایکس", "کلاس گروهی", 5800000, 2100000, 60],
    ["آزمایش ترکیب بدنی و برنامه تغذیه", "سلامت و تغذیه", 1450000, 380000, 40],
  ],
  events: [
    ["برگزاری همایش مدیریتی ۲۰۰ نفره", "همایش", 240000000, 175000000, 360],
    ["اجرای مراسم جشن افتتاحیه", "مراسم", 135000000, 98000000, 300],
    ["پکیج غذایی و پذیرایی VIP", "پذیرایی", 8500000, 5200000, 120],
    ["تجهیزات صوت، تصویر و نورپردازی", "تجهیزات رویداد", 65000000, 42000000, 180],
  ],
};

const EXTRA_CATALOG: Record<string, string> = {
  construction: "تأسیسات بهداشتی و نصب لوله‌کشی",
  automotive: "هواگرمکن و تنظیم موتور پیشرفته",
  insurance: "بیمه مسئولیت مدنی کارفرما",
  travel: "بیمه مسافرتی بین‌المللی",
  legal: "تجدید و ثبت علامت تجاری (برند)",
  wholesale: "بسته ۲۴ عددی آب معدنی",
  consulting: "تحلیل و بهینه‌سازی بازار رقابتی",
  logistics: "پالت‌بندی و بسته‌بندی صادراتی",
  "beauty-education": "کلاس خصوصی کارآموز پیشرفته",
  fitness: "جلسه ارزیابی قدرتی و درگیری عضلات",
  events: "گل‌آرایی و دکور اختصاصی سالن",
};

export function defaultCatalogForTemplate(t: IndustryTemplate) {
  const base = CATALOG_LIBRARY[t.key] ?? (CATALOG_LIBRARY["cafe"] as Array<[string, string, number, number, number, number?]>);
  const items = base.map(([name, category, price, cost, durationMinutes, stockQty]) => ({
    name,
    category,
    price,
    cost,
    durationMinutes,
    stockQty: stockQty ?? 100,
    reorderPoint: stockQty ? Math.max(5, Math.round(stockQty * 0.15)) : 5,
    kind: t.catalogKind,
    unit: t.catalogKind === "product" ? "عدد" : t.catalogKind === "course" ? "دوره" : "خدمت",
  }));
  if (EXTRA_CATALOG[t.key]) {
    items.push({
      name: EXTRA_CATALOG[t.key],
      category: items[0]?.category ?? "عمومی",
      price: Math.round((items[0]?.price || 1500000) * 0.75),
      cost: Math.round((items[0]?.cost || 600000) * 0.7),
      durationMinutes: 45,
      stockQty: 30,
      reorderPoint: 5,
      kind: t.catalogKind,
      unit: "عدد",
    });
  }
  return items;
}

export function periodForKind(kind: string): { start: Date; end: Date } {
  const now = new Date();
  if (kind === "daily") {
    const s = tehranDayStart(now);
    return { start: s, end: addDays(s, 1) };
  }
  if (kind === "monthly") {
    return tehranMonthRange(now);
  }
  const s = tehranWeekStart(now);
  return { start: s, end: addDays(s, 7) };
}

/** Idempotent template installer. Never overwrites customer customizations or data. */
export async function installTemplateForOrg(orgId: number, templateKey: string, options?: { fullReplaceModules?: boolean }) {
  const db = getDb();
  const t = getTemplate(templateKey);
  const orgRows = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
  const org = orgRows[0];
  if (!org) throw new TRPCError({ code: "NOT_FOUND", message: "سازمان یافت نشد." });

  const templateDefaultModules = t.modules.filter((m) => m.defaultEnabled).map((m) => m.key);
  const currentEnabled = (org.enabledModules ?? []) as string[];
  const enabledModules = options?.fullReplaceModules
    ? Array.from(new Set([...templateDefaultModules]))
    : Array.from(new Set([...currentEnabled, ...templateDefaultModules]));

  const prevSettings = (org.settings && typeof org.settings === "object" ? org.settings : {}) as Record<string, unknown>;
  const prevMerged = Array.isArray(prevSettings.mergedTemplateKeys)
    ? prevSettings.mergedTemplateKeys.filter((x): x is string => typeof x === "string")
    : [];
  const mergedTemplateKeys = Array.from(
    new Set([...prevMerged, org.industry, t.key].map((k) => (k === "restaurant" ? "cafe" : k))),
  );

  await db
    .update(organizations)
    .set({
      // Merge keeps the organization's primary industry/template; only full installs/resets switch it.
      industry: options?.fullReplaceModules || !org.industry ? t.key : org.industry,
      templateVersion: options?.fullReplaceModules || !org.industry ? t.version : org.templateVersion,
      enabledModules,
      settings: { ...prevSettings, mergedTemplateKeys },
      pipelineStages: org.pipelineStages?.length ? org.pipelineStages : t.pipelineStages,
      accentColor: org.accentColor || t.accent,
      dashboardWidgets: org.dashboardWidgets?.length
        ? org.dashboardWidgets
        : ["kpi_row", "daily_brief", "my_tasks", "revenue_chart", "missions", "leaderboard", "today_bookings"],
      xpRulesEnabled: (org.xpRulesEnabled && !Array.isArray(org.xpRulesEnabled) ? org.xpRulesEnabled : {}) as Record<string, boolean>,
      updatedAt: new Date(),
    })
    .where(eq(organizations.id, orgId));

  // XP rules — insert only missing ruleKey
  const ruleDefs = [...BASE_XP_RULES, ...t.xpRules];
  const seenRules = new Set<string>();
  const existingRules = await db.select({ ruleKey: xpRules.ruleKey }).from(xpRules).where(eq(xpRules.orgId, orgId));
  const existingRuleKeys = new Set(existingRules.map((r) => r.ruleKey));
  for (const r of ruleDefs) {
    if (seenRules.has(r.ruleKey) || existingRuleKeys.has(r.ruleKey)) continue;
    seenRules.add(r.ruleKey);
    await db.insert(xpRules).values({
      orgId,
      ruleKey: r.ruleKey,
      label: r.label,
      metric: r.metric,
      xpAmount: r.xpAmount,
      coinAmount: r.coinAmount ?? 0,
      dailyCap: r.dailyCap,
      isEnabled: true,
      requiresApproval: Boolean(r.requiresApproval),
    });
  }

  // Achievements — insert only missing key
  const achDefs = [...BASE_ACHIEVEMENTS, ...t.achievements];
  const seenAch = new Set<string>();
  const existingAch = await db.select({ key: achievements.key }).from(achievements).where(eq(achievements.orgId, orgId));
  const existingAchKeys = new Set(existingAch.map((a) => a.key));
  for (const a of achDefs) {
    if (seenAch.has(a.key) || existingAchKeys.has(a.key)) continue;
    seenAch.add(a.key);
    await db.insert(achievements).values({
      orgId,
      key: a.key,
      title: a.title,
      description: a.description,
      icon: a.icon,
      category: a.category,
      xpReward: a.xpReward,
      coinReward: a.coinReward,
      conditionType: a.conditionType,
      conditionThreshold: a.conditionThreshold,
      isActive: true,
    });
  }

  // Missions — insert only missing title
  const existingMissions = await db.select({ title: missions.title }).from(missions).where(eq(missions.orgId, orgId));
  const existingM = new Set(existingMissions.map((m) => m.title));
  const activeMembers = await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.status, "active")));
  for (const m of [...t.missions, ...BASE_MISSIONS]) {
    if (existingM.has(m.title)) continue;
    if (t.prohibitedMetrics?.includes(m.metric)) continue;
    const { start, end } = periodForKind(m.kind);
    const res = await db.insert(missions).values({
      orgId,
      title: m.title,
      description: m.description,
      kind: m.kind,
      metric: m.metric,
      targetValue: m.targetValue,
      xpReward: m.xpReward,
      coinReward: m.coinReward,
      unitLabel: m.unitLabel,
      status: "active",
      periodStart: start,
      periodEnd: end,
      isSample: org.isDemo,
    });
    const mid = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    if (mid) {
      for (const am of activeMembers.slice(0, 50)) {
        await db.insert(memberMissions).values({ orgId, missionId: mid, memberId: am.id, currentValue: 0, status: "in_progress" });
      }
    }
  }

  // Automation workflows — install template workflows if not already present (match by name)
  const existingWfs = await db.select({ name: workflows.name }).from(workflows).where(eq(workflows.orgId, orgId));
  const existingWfNames = new Set(existingWfs.map((w) => w.name));
  const wfDefs = [...t.automationTemplates, ...BASE_AUTOMATIONS];
  let idx = 0;
  const ownerMember = (await db.select().from(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.jobRole, "owner"))).limit(1))[0] ?? activeMembers[0];
  const ownerMemberId = ownerMember && "displayName" in ownerMember ? ownerMember.id : (ownerMember as { id: number } | undefined)?.id ?? null;
  for (const w of wfDefs) {
    const key = `${w.key}:${w.name}`;
    if (existingWfNames.has(w.name) || idx > 5) {
      idx++;
      continue;
    }
    await db.insert(workflows).values({
      orgId,
      name: w.name,
      description: w.description,
      isActive: idx < 3,
      triggerType: w.triggerType,
      nodes: w.nodes,
      edges: w.edges,
      version: 1,
      runCount: 0,
      isTemplateInstalled: true,
      createdByMemberId: ownerMemberId,
    });
    idx++;
    void key;
  }

  // Rewards — only if none exist
  const existingRewards = await db.select({ id: rewards.id }).from(rewards).where(eq(rewards.orgId, orgId)).limit(1);
  if (!existingRewards.length) {
    const defaults = [
      { title: "کارت هدیه خرید ۱,۰۰۰,۰۰۰ تومانی", description: "قابل استفاده در خرید شخصی یا هدیه به خانواده", costCoins: 350, category: "gift", stock: 20 },
      { title: "مرخصی تشویقی نیمی از روز", description: "با هماهنگی قبلی مدیر مستقیم در روزهای غیر از پیک", costCoins: 800, category: "time_off", stock: -1 },
      { title: "ناهار تیمی ویژه به انتخاب برنده", description: "یک ناهار سالم تیمی با هماهنگی سرپرست", costCoins: 260, category: "experience", stock: -1 },
      { title: "تقدیرنامه ویژه و ساعت تشویق در جلسه تیم", description: "حضور قهرمان هفته در جلسه عمومی کسب‌وکار", costCoins: 120, category: "recognition", stock: -1 },
    ];
    for (const r of defaults) {
      await db.insert(rewards).values({ orgId, title: r.title, description: r.description, costCoins: r.costCoins, category: r.category, stock: r.stock, isActive: true });
    }
  }

  // Custom roles — insert missing by name
  const existingRoles = await db.select({ name: customRoles.name }).from(customRoles).where(eq(customRoles.orgId, orgId));
  const roleNames = new Set(existingRoles.map((r) => r.name));
  for (const r of t.roles) {
    if (roleNames.has(r.labelFa)) continue;
    await db.insert(customRoles).values({ orgId, name: r.labelFa, permissions: r.permissions, isSystem: true });
  }

  // Main branch — only if no branches exist
  const existingBranches = await db.select({ id: branches.id }).from(branches).where(eq(branches.orgId, orgId)).limit(1);
  if (!existingBranches.length) {
    await db.insert(branches).values({ orgId, name: "شعبه مرکزی", city: org.city || "تهران", address: org.address || "دفتر مرکزی", isMain: true });
  }

  return { ok: true, templateKey: t.key, installedModules: enabledModules.length };
}

/** Deterministic PRNG so demo resets restore identical, clean datasets. */
function createRng(seed: number) {
  let s = seed >>> 0;
  return {
    next(): number {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min: number, max: number): number {
      return Math.floor(this.next() * (max - min + 1)) + min;
    },
    pick<T>(arr: readonly T[]): T {
      return arr[Math.floor(this.next() * arr.length)];
    },
  };
}

const FIRST_NAMES = ["علی", "رضا", "محمد", "سارا", "مریم", "زهرا", "حسین", "فاطمه", "امیر", "نرگس", "مهدی", "الهام", "پویا", "شیما", "بابک", "لیلا", "کیوان", "سهیلا", "فرهاد", "مهسا", "بهنام", "پریسا", "سینا", "ترانه", "اردلان", "شهرام", "نازنین", "کامران", "یاسمن", "مانا"];
const LAST_NAMES = ["محمدی", "رضایی", "حسینی", "کریمی", "احمدی", "موسوی", "جعفری", "مرادی", "رحیمی", "زارعی", "صادقی", "عباسی", "نعمتی", "طاهری", "شریفی", "قاسمی", "فلاح", "اکبری", "یوسفی", "سلطانی", "درویش", "بهرامی", "سلیمانی", "افشار", "نادری", "پورمحمدی", "کاظمی", "مظاهری"];

function faName(rng: ReturnType<typeof createRng>) {
  return `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
}

export const STAFF_NAMES: Record<string, string[]> = {
  cafe: ["سارا محمدی", "امیرحسین رضایی", "رضا کریمی", "مریم حسینی", "کیوان احمدی", "نرگس موسوی", "پویا جعفری"],
  "real-estate": ["بهنام صادقی", "مهسا طاهری", "کامران شریفی", "شیما قاسمی", "فرهاد فلاح", "لیلا عباسی", "اردلان نادری"],
  beauty: ["نازنین رحیمی", "پریسا زارعی", "یاسمن نعمتی", "ترانه شریفی", "سهیلا اکبری", "مهسا یوسفی"],
  clinic: ["دکتر مهسا صادقی", "دکتر فرهاد کاظمی", "سهیلا درویش", "نرگس بهرامی", "مریم سلیمانی", "لیلا افشار"],
  retail: ["رضا قاسمی", "بابک فلاح", "الهام اکبری", "کامران یوسفی", "شیما سلطانی", "پویا درویش"],
  "digital-agency": ["سینا نادری", "ترانه مظاهری", "امیر پورمحمدی", "مهسا کاظمی", "کیوان مظاهری", "نرگس رضایی"],
};

function staffName(templateKey: string, i: number, fallback: string): string {
  const list = STAFF_NAMES[templateKey];
  if (list && list[i]) return list[i];
  const defaults = ["سارا رضایی", "علی محمدی", "مریم حسینی", "رضا کریمی", "امیر صادقی", "نرگس احمدی", "پویا موسوی"];
  return defaults[i % defaults.length] || fallback;
}

/** Clears ONLY the data of a demo organization (never touches real tenants). */
export async function wipeDemoOrgData(orgId: number) {
  const db = getDb();
  const org = (await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1))[0];
  if (!org || !org.isDemo) {
    throw new TRPCError({ code: "FORBIDDEN", message: "بازنشانی داده‌ها فقط برای فضای کاری نسخه نمایشی مجاز است." });
  }

  // Unlink non-owner demo memberships' userId links if they are not demo login accounts? Keep owner userId intact.
  const tables = [
    xpTransactions,
    memberMissions,
    memberAchievements,
    redemptions,
    loyaltyTransactions,
    inventoryMovements,
    activities,
    feedback,
    notifications,
    workflowRuns,
    workflows,
    missions,
    achievements,
    xpRules,
    rewards,
    teamBattles,
    tasks,
    bookings,
    orders,
    deals,
    shifts,
    contracts,
    properties,
    projects,
    promotions,
    customers,
    catalogItems,
    suppliers,
    teams,
    branches,
    customRoles,
    aiMessages,
    aiConversations,
    aiBriefs,
    aiUsageLogs,
    savedReports,
    integrations,
    auditLogs,
    businessEvents,
  ] as const;

  for (const t of tables) {
    await db.delete(t).where(eq((t as unknown as { orgId: import("drizzle-orm").SQL }).orgId, orgId));
  }
  await db.delete(memberships).where(eq(memberships.orgId, orgId));
}


/** Seeds rich, internally consistent demo operational + gamification data into an existing demo org. */
export async function seedDemoData(orgId: number, ownerUserId: number | null) {
  const db = getDb();
  const org = (await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1))[0];
  if (!org) throw new Error("Org not found");
  const t = getTemplate(org.industry);
  const rng = createRng(orgId * 7919 + t.key.length * 131);

  const planBusiness = (await db.select().from(plans).where(eq(plans.code, "business")).limit(1))[0];
  if (planBusiness && org.planId !== planBusiness.id) {
    await db.update(organizations).set({ planId: planBusiness.id, subscriptionStatus: "active" }).where(eq(organizations.id, orgId));
  }

  // Branch & teams
  await db.insert(branches).values([
    { orgId, name: "شعبه مرکزی", city: org.city || "تهران", address: "بلوار اصلی، پلاک ۱۲۴", isMain: true, managerName: staffName(t.key, 0, "مدیر شعبه") },
    { orgId, name: "شعبه فرعی نیاوران", city: org.city || "تهران", address: "خیابان نیاوران، کوچه سرو", isMain: false, managerName: staffName(t.key, 1, "سرپرست شعبه") },
  ]);
  const teamNames = ["تیم ستارگان", "تیم رشد", "تیم عملیات"];
  await db.insert(teams).values(teamNames.map((n, i) => ({ orgId, name: n, color: PALETTE[i], leadMemberId: null })));

  // Personas
  const roleDefs = t.roles;
  const memberRows: Array<typeof memberships.$inferInsert> = [];
  const ownerRole = roleDefs[0] ?? { key: "owner", labelFa: "مدیر مجموعه", permissions: [] };
  const ownerName = t.key === "clinic" ? "دکتر ناصر محمدی" : t.key === "cafe" ? "آرش نارنجستانی" : t.key === "real-estate" ? "مهندس داریوش کاظمی" : t.key === "beauty" ? "سمیه رزاقی" : t.key === "digital-agency" ? "سینا فرهمند" : "بهرام بهاری";
  const ownerEmail = DEMO_OWNER_EMAILS[t.key] ?? `demo.${t.key}@paramis.ir`;

  memberRows.push({
    orgId,
    userId: ownerUserId,
    displayName: ownerName,
    email: ownerEmail,
    phone: "09121112233",
    jobRole: ownerRole.key,
    jobRoleLabel: ownerRole.labelFa,
    permissions: ownerRole.permissions,
    branchName: "شعبه مرکزی",
    teamName: "تیم ستارگان",
    department: "مدیریت",
    status: "active",
    xp: 2850,
    coins: 740,
    level: getLevelInfo(2850).level,
    streak: 14,
    lastActiveDate: tehranDateKey(),
    avatarColor: t.accent,
    isDemoPersona: false,
  });

  // 7 more personas mapped to template roles (never giving non-clinical staff medical.manage)
  for (let i = 0; i < 7; i++) {
    const rDef = roleDefs[(i + 1) % roleDefs.length] ?? roleDefs[0];
    let perms = [...(rDef.permissions ?? [])];
    if (t.medicalPrivacy && !perms.includes("medical.view")) perms = perms.filter((p) => p !== "medical.manage");
    const xp = [340, 960, 1480, 620, 2180, 790, 1240][i];
    memberRows.push({
      orgId,
      userId: null,
      displayName: staffName(t.key, i, faName(rng)),
      email: `${t.key}.staff${i + 1}@demo.paramis.ir`,
      phone: `0912${String(3300000 + orgId * 13 + i * 101).slice(0, 7)}`,
      jobRole: rDef.key,
      jobRoleLabel: rDef.labelFa,
      permissions: perms,
      branchName: i % 3 === 2 ? "شعبه فرعی نیاوران" : "شعبه مرکزی",
      teamName: teamNames[i % teamNames.length],
      department: rDef.labelFa,
      status: "active",
      xp,
      coins: Math.round(xp * 0.24),
      level: getLevelInfo(xp).level,
      streak: [4, 8, 12, 3, 18, 6, 9][i],
      lastActiveDate: tehranDateKey(),
      avatarColor: PALETTE[i % PALETTE.length],
      isDemoPersona: true,
    });
  }

  const insertedMembers: Array<typeof memberships.$inferSelect> = [];
  for (const m of memberRows) {
    const res = await db.insert(memberships).values(m);
    const id = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    const fetched = (await db.select().from(memberships).where(eq(memberships.id, id)).limit(1))[0];
    if (fetched) insertedMembers.push(fetched);
  }
  const ownerMember = insertedMembers[0];

  // Ledger + businessEvents consistent with XP totals
  for (const m of insertedMembers) {
    let remaining = m.xp;
    let dayOffset = 1;
    let batch = 0;
    while (remaining > 0) {
      const chunk = Math.min(remaining, [120, 180, 95, 240][batch % 4]);
      const ts = new Date(tehranDayStart().getTime() - dayOffset * 86400000 + rng.int(540, 1080) * 60000);
      await db.insert(xpTransactions).values({
        orgId,
        memberId: m.id,
        eventKey: `seed:${m.id}:${batch}`,
        sourceType: "seed",
        ruleKey: "task_completed",
        xpDelta: chunk,
        coinsDelta: Math.round(chunk / 5),
        reason: "فعالیت ثبت‌شده در کارنامه",
        status: "applied",
        createdAt: ts,
      });
      remaining -= chunk;
      dayOffset = (dayOffset % 22) + 1;
      batch++;
    }
    // Business events history so achievements and metric counts line up
    const evCounts: Array<[string, number]> = [
      ["task_completed", Math.round(m.xp / 45)],
      ["activity_logged", Math.round(m.xp / 30)],
      ["order_completed", Math.round(m.xp / 70)],
      ["booking_completed", Math.round(m.xp / 90)],
    ];
    for (const [ev, count] of evCounts) {
      for (let k = 0; k < Math.min(count, 45); k++) {
        await db.insert(businessEvents).values({
          orgId,
          eventKey: `seed-ev:${m.id}:${ev}:${k}`,
          eventType: ev,
          memberId: m.id,
          value: 0,
          payload: { seeded: true },
          createdAt: new Date(Date.now() - rng.int(1, 20) * 86400000),
        });
      }
    }
  }

  // Catalog items
  const catalogLib = defaultCatalogForTemplate(t);
  const catInserted: Array<typeof catalogItems.$inferSelect> = [];
  const supNames = ["تأمین پارت آریان", "بازرگانی کیمیا تجارت", "تولیدی سبز پارس", "توزیع بهینه صنعت"];
  const supIds: number[] = [];
  for (const sn of supNames) {
    const r = await db.insert(suppliers).values({ orgId, name: sn, phone: `02188${rng.int(100000, 999999)}`, contactName: faName(rng), category: t.nameFa, leadTimeDays: rng.int(2, 7), notes: "تأمین‌کننده تأییدشده با سابقه همکاری منظم" });
    supIds.push(Number((r as unknown as [{ insertId: number }])[0]?.insertId ?? 0));
  }
  for (let i = 0; i < catalogLib.length; i++) {
    const c = catalogLib[i];
    const r = await db.insert(catalogItems).values({
      orgId,
      sku: `${t.key.slice(0, 3).toUpperCase()}-${String(101 + i)}`,
      name: c.name,
      category: c.category,
      kind: c.kind,
      price: c.price,
      cost: c.cost,
      durationMinutes: c.durationMinutes,
      stockQty: c.stockQty,
      reorderPoint: c.reorderPoint,
      supplierId: supIds[i % supIds.length] ?? supIds[0] ?? 1,
      unit: c.unit,
      isAvailable: true,
      popularity: rng.int(20, 100),
      addons: t.key === "cafe" ? [{ name: "شیر اضافی", price: 25000 }, { name: "سیروپ وانیل", price: 20000 }] : [],
      variants: [],
      isSample: true,
    });
    const cid = Number((r as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    const row = (await db.select().from(catalogItems).where(eq(catalogItems.id, cid)).limit(1))[0];
    if (row) catInserted.push(row);
    await db.insert(inventoryMovements).values({ orgId, catalogItemId: cid, delta: c.stockQty, reason: "موجودی اولیه انبار", balanceAfter: c.stockQty, createdByMemberId: ownerMember.id });
  }

  // Customers (some at_risk with last visit >30d)
  const cities = ["تهران", "اصفهان", "شیراز", "مشهد", "کرج", "تبریز"];
  const districts = ["سعادت‌آباد", "نیاوران", "سنایی", "ونک", "جردن", "پاسداران", "جنت‌آباد", "ولنجک"];
  const segmentPool = ["new", "loyal", "vip", "at_risk", "lead", "loyal", "new", "loyal", "at_risk", "vip", "lead", "loyal"];
  const custInserted: Array<typeof customers.$inferSelect> = [];
  for (let i = 0; i < 48; i++) {
    const seg = segmentPool[i % segmentPool.length];
    const nm = faName(rng);
    const phone = `0912${String(1000000 + ((orgId * 977 + i * 3137) % 8999999)).slice(0, 7)}`;
    const lastVisit =
      seg === "at_risk"
        ? new Date(Date.now() - rng.int(35, 68) * 86400000)
        : seg === "lead"
          ? null
          : new Date(Date.now() - rng.int(0, 24) * 86400000);
    const nextFollow = new Date(Date.now() + rng.int(-3, 8) * 86400000 + 3600000 * 10);
    const tags = seg === "vip" ? ["مشتری طلایی", "خرید مکرر"] : seg === "at_risk" ? ["نیازمند پیگیری"] : ["باشگاه مشتریان"];
    const customData: Record<string, unknown> = t.hasProperties ? { budgetMin: 6000000000, budgetMax: 22000000000, preferredDistrict: districts[i % districts.length], minArea: 80 + (i % 6) * 15, rooms: 2 + (i % 2) } : {};
    const r = await db.insert(customers).values({
      orgId,
      code: `C-${String(1001 + i)}`,
      name: nm,
      phone,
      email: `customer${i + 1}@example.ir`,
      company: t.key === "digital-agency" || t.key === "retail" ? `برند ${LAST_NAMES[i % LAST_NAMES.length]}` : null,
      city: cities[i % cities.length],
      province: "تهران",
      address: `خیابان ولیعصر، کوچه ${i + 10}`,
      segment: seg,
      source: ["اینستاگرام", "معرفی دوستان", "جستجوی وب", "ورود حضوری", "کمپین تبلیغاتی"][i % 5],
      tags,
      notes: t.medicalPrivacy ? "مراجع پیگیری‌شده پذیرش؛ یادآوری نوبت بعدی از طریق پیامک." : `مشتری ${seg === "vip" ? "وفادار و پرخرید" : "فعال"} — تماس تلفنی ترجیح دارد.`,
      loyaltyPoints: seg === "vip" ? rng.int(800, 3200) : rng.int(40, 600),
      totalSpend: 0,
      visitCount: 0,
      lastVisitAt: lastVisit,
      nextFollowUpAt: nextFollow,
      assignedToMemberId: insertedMembers[1 + (i % (insertedMembers.length - 1))].id,
      customData,
      aiScore: rng.int(35, 96),
      isSample: true,
    });
    const cid = Number((r as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    const row = (await db.select().from(customers).where(eq(customers.id, cid)).limit(1))[0];
    if (row) custInserted.push(row);
  }

  // Orders across last 30 days + rich today volume (internal consistency: customer totals derived from orders!)
  const orderAgg = new Map<number, { total: number; count: number; lastVisit: Date | null }>();
  const orderCount = t.hasProperties ? 65 : 170;
  let orderSeq = 1;
  for (let i = 0; i < orderCount; i++) {
    const isToday = i < (t.hasProperties ? 4 : 16);
    const daysAgo = isToday ? 0 : rng.int(1, 29);
    const createdAt = isToday
      ? new Date(tehranDayStart().getTime() + rng.int(420, 760) * 60000)
      : new Date(tehranDayStart().getTime() - daysAgo * 86400000 + rng.int(540, 1260) * 60000);
    const cust = custInserted[i % custInserted.length];
    const linesCount = t.hasProperties ? 1 : rng.int(1, 4);
    const items: Array<{ catalogItemId?: number; name: string; qty: number; unitPrice: number; unitCost?: number }> = [];
    let subtotal = 0;
    let costTotal = 0;
    for (let k = 0; k < linesCount; k++) {
      const it = catInserted[rng.int(0, Math.max(0, catInserted.length - (t.hasProperties ? 1 : 0)) - 1)];
      const qty = t.hasProperties ? 1 : rng.int(1, 2);
      items.push({ catalogItemId: it.id, name: it.name, qty, unitPrice: it.price, unitCost: it.cost ?? 0 });
      subtotal += it.price * qty;
      costTotal += (it.cost ?? 0) * qty;
    }
    const discount = rng.next() < 0.2 ? Math.round(subtotal * 0.05) : 0;
    const total = Math.max(0, subtotal - discount);
    const isCompleted = isToday ? rng.next() < 0.7 : rng.next() < 0.9;
    const status = isCompleted ? "completed" : isToday && rng.next() < 0.5 ? "preparing" : "pending";
    const assigned = insertedMembers[rng.int(0, insertedMembers.length - 1)];
    await db.insert(orders).values({
      orgId,
      orderNumber: `ORD-${1000 + orderSeq++}`,
      kind: t.key === "cafe" || t.key === "retail" ? (rng.next() < 0.65 ? "dinein" : rng.next() < 0.5 ? "takeaway" : "delivery") : "service",
      status,
      paymentStatus: isCompleted ? "paid" : "unpaid",
      customerId: cust.id,
      customerName: cust.name,
      assignedToMemberId: assigned.id,
      tableLabel: t.hasTables ? `میز ${(i % 12) + 1}` : null,
      subtotal,
      discount,
      total,
      costTotal,
      notes: null,
      items,
      paidAt: isCompleted ? createdAt : null,
      completedAt: isCompleted ? new Date(createdAt.getTime() + 15 * 60000) : null,
      source: "pos",
      isSample: true,
      createdAt,
      updatedAt: createdAt,
    });
    if (isCompleted && cust.segment !== "lead") {
      const agg = orderAgg.get(cust.id) ?? { total: 0, count: 0, lastVisit: null };
      agg.total += total;
      agg.count += 1;
      if (!agg.lastVisit || createdAt > agg.lastVisit) agg.lastVisit = createdAt;
      orderAgg.set(cust.id, agg);
    }
  }
  for (const c of custInserted) {
    const agg = orderAgg.get(c.id);
    if (!agg) continue;
    const keepLastVisit = c.segment === "at_risk" ? c.lastVisitAt : agg.lastVisit ?? c.lastVisitAt;
    await db
      .update(customers)
      .set({ totalSpend: agg.total, visitCount: agg.count, lastVisitAt: keepLastVisit, loyaltyPoints: c.loyaltyPoints + agg.count * 12, updatedAt: new Date() })
      .where(eq(customers.id, c.id));
    if (agg.count > 0) {
      await db.insert(loyaltyTransactions).values({ orgId, customerId: c.id, pointsDelta: agg.count * 12, balanceAfter: c.loyaltyPoints + agg.count * 12, reason: "امتیاز خرید و مراجعه", createdByMemberId: ownerMember.id, createdAt: agg.lastVisit ?? new Date() });
    }
  }

  // Deals across pipeline stages
  const stages = org.pipelineStages?.length ? org.pipelineStages : t.pipelineStages;
  const nonWonStages = stages.filter((s) => s.key !== "won" && s.key !== "lost");
  for (let i = 0; i < 32; i++) {
    const cust = custInserted[(i * 3) % custInserted.length];
    let stage = i < 4 ? stages.find((s) => s.key === "won") ?? nonWonStages[0] : i < 6 ? stages.find((s) => s.key === "lost") ?? nonWonStages[nonWonStages.length - 1] : nonWonStages[i % nonWonStages.length];
    if (!stage) stage = stages[0];
    const value = t.hasProperties ? rng.int(80, 900) * 10000000 : rng.int(15, 260) * 100000;
    const assignee = insertedMembers[1 + (i % (insertedMembers.length - 1))];
    await db.insert(deals).values({
      orgId,
      title: t.hasProperties ? `معامله ملکی ${cust.name}` : `پیشنهاد همکاری ${cust.company || cust.name}`,
      customerId: cust.id,
      value,
      stage: stage.key,
      probability: stage.probability,
      expectedCloseAt: addDays(new Date(), rng.int(3, 35)),
      closedAt: stage.key === "won" ? new Date(Date.now() - rng.int(1, 20) * 86400000) : stage.key === "lost" ? new Date(Date.now() - rng.int(2, 18) * 86400000) : null,
      lostReason: stage.key === "lost" ? "عدم توافق بر سر زمان‌بندی تحویل" : null,
      assignedToMemberId: assignee.id,
      source: cust.source,
      notes: "پیگیری مرحله جاری از طریق تماس تلفنی و جلسه حضوری",
      commissionAmount: t.hasProperties ? Math.round(value * 0.025) : 0,
      isSample: true,
      createdAt: new Date(Date.now() - rng.int(5, 45) * 86400000),
      updatedAt: new Date(Date.now() - rng.int(0, 5) * 86400000),
    });
  }

  // Activities timeline
  for (let i = 0; i < 40; i++) {
    const cust = custInserted[i % custInserted.length];
    const m = insertedMembers[1 + (i % (insertedMembers.length - 1))];
    await db.insert(activities).values({
      orgId,
      customerId: cust.id,
      dealId: null,
      type: ["call", "meeting", "note", "whatsapp"][i % 4],
      title: ["تماس پیگیری پیشنهاد", "جلسه مشاوره حضوری", "یادداشت پیگیری بازخورد", "ارسال کاتالوگ و معرفی خدمات"][i % 4],
      body: `پیگیری با ${cust.name} انجام شد و نتیجه اولیه مثبت بود. ادامه پیگیری طی روزهای آینده در دستور کار قرار گرفت.`,
      outcome: "علاقه‌مند به ادامه گفتگو",
      createdByMemberId: m.id,
      createdByName: m.displayName,
      createdAt: new Date(Date.now() - rng.int(0, 15) * 86400000 - rng.int(0, 8) * 3600000),
    });
  }

  // Tasks — mix of assigned to owner and other personas, some overdue, some done
  const taskTitles = [
    `تماس پیگیری با مشتریان بخش VIP`,
    `بررسی و تسویه صورت‌حساب‌های باز`,
    `ارسال پیشنهاد تجدید همکاری ماه آینده`,
    `بازنگری موارد باقی‌مانده از جلسه صبح`,
    `ثبت گزارش عملکرد روزانه واحد`,
    `پیگیری بازخورد مشتریان جدید هفته`,
    `هماهنگی برنامه شیفت‌های هفته آینده`,
    `بررسی ظرفیت و زمان‌بندی خدمات فردا`,
  ];
  for (let i = 0; i < 34; i++) {
    const isDone = i >= 26;
    const assigned = i < 8 ? ownerMember : insertedMembers[1 + (i % (insertedMembers.length - 1))];
    const due = isDone ? new Date(Date.now() - rng.int(1, 6) * 86400000) : i % 4 === 0 ? new Date(Date.now() - rng.int(1, 3) * 86400000) : new Date(Date.now() + rng.int(1, 6) * 86400000 + 3600000 * 10);
    await db.insert(tasks).values({
      orgId,
      title: `${taskTitles[i % taskTitles.length]} #${i + 1}`,
      description: "شرح جزئیات و پیگیری نتیجه در پروفایل یکپارچه مشتری ثبت شود.",
      status: isDone ? "done" : "todo",
      priority: i % 3 === 0 ? "high" : i % 3 === 1 ? "medium" : "low",
      dueAt: due,
      assignedToMemberId: assigned.id,
      createdByMemberId: ownerMember.id,
      customerId: custInserted[i % custInserted.length].id,
      relatedType: "customer",
      relatedId: custInserted[i % custInserted.length].id,
      source: "manual",
      xpReward: 25,
      completedAt: isDone ? due : null,
      completedByMemberId: isDone ? assigned.id : null,
      idempotencyKey: `seed-task:${orgId}:${i}`,
      isSample: true,
      createdAt: new Date(Date.now() - 10 * 86400000),
    });
  }

  // Non-overlapping bookings today and upcoming 7 days
  const intervalsByStaff = new Map<number, Array<[number, number]>>();
  const canBook = (staffId: number, startMs: number, endMs: number) => {
    const list = intervalsByStaff.get(staffId) ?? [];
    for (const [a, b] of list) {
      if (startMs < b && endMs > a) return false;
    }
    return true;
  };
  const addInterval = (staffId: number, startMs: number, endMs: number) => {
    const list = intervalsByStaff.get(staffId) ?? [];
    list.push([startMs, endMs]);
    intervalsByStaff.set(staffId, list);
  };

  const todayBase = tehranDayStart().getTime();
  let bookingCount = 0;
  for (let day = 0; day < 8; day++) {
    const perDay = day === 0 ? 14 : day === 1 ? 9 : rng.int(3, 7);
    for (let k = 0; k < perDay; k++) {
      const staff = insertedMembers[(k + day) % insertedMembers.length];
      const dur = catInserted[k % Math.min(6, catInserted.length)]?.durationMinutes || 45;
      const duration = Math.max(20, Math.min(120, dur));
      let placed = false;
      for (let attempt = 0; attempt < 40 && !placed; attempt++) {
        const startMin = 540 + ((k * 53 + day * 17 + attempt * 31) % 540); // 09:00 to 18:00
        const startMs = todayBase + day * 86400000 + startMin * 60000;
        const endMs = startMs + duration * 60000;
        if (canBook(staff.id, startMs, endMs)) {
          const cust = custInserted[(bookingCount * 5) % custInserted.length];
          const item = catInserted[k % catInserted.length];
          const sched = new Date(startMs);
          await db.insert(bookings).values({
            orgId,
            kind: t.bookingKind,
            customerId: cust.id,
            customerName: cust.name,
            customerPhone: cust.phone,
            staffMemberId: staff.id,
            propertyId: null,
            catalogItemId: item.id,
            resourceLabel: t.hasTables ? `میز ${(bookingCount % 12) + 1}` : `واحد ${(bookingCount % 5) + 1}`,
            scheduledAt: sched,
            endAt: new Date(endMs),
            durationMinutes: duration,
            partySize: t.hasTables ? 2 + (bookingCount % 4) : 1,
            status: day === 0 && startMs < Date.now() ? (bookingCount % 3 === 0 ? "scheduled" : "completed") : bookingCount % 5 === 0 ? "confirmed" : "scheduled",
            notes: "نوبت ثبت‌شده در سیستم — یادآوری خودکار فعال",
            amount: item.price,
            isSample: true,
            createdAt: addDays(sched, -2),
            updatedAt: new Date(),
          });
          addInterval(staff.id, startMs, endMs);
          placed = true;
          bookingCount++;
        }
      }
    }
  }

  // Properties for real estate
  if (t.hasProperties) {
    const propDistricts = ["سعادت‌آباد", "نیاوران", "سنایی", "پاسداران", "جردن", "ولنجک", "جنت‌آباد", "ونک", "فرمانیه"];
    for (let i = 0; i < 16; i++) {
      const area = 85 + (i % 8) * 18;
      const rentType = i % 3 === 2 ? "rent" : "sale";
      const price = rentType === "sale" ? area * (125 + (i % 4) * 12) * 1000000 : 0;
      const deposit = rentType === "rent" ? (i % 2 === 0 ? 1200000000 : 600000000) : 0;
      const rent = rentType === "rent" ? (i % 2 === 0 ? 38000000 : 24000000) : 0;
      await db.insert(properties).values({
        orgId,
        code: `FL-${200 + i}`,
        title: `${rentType === "sale" ? "فروش" : "رهن و اجاره"} آپارتمان ${area} متری در ${propDistricts[i % propDistricts.length]}`,
        propertyType: i % 5 === 4 ? "office" : "apartment",
        transactionType: rentType,
        status: i % 5 === 0 ? "reserved" : "available",
        city: "تهران",
        district: propDistricts[i % propDistricts.length],
        address: `بلوار دانشجو، خیابان ${i + 12}، پلاک ${20 + i}`,
        areaSqm: area,
        rooms: area < 100 ? 2 : 3,
        yearBuilt: 1396 + (i % 9),
        floor: (i % 9) + 1,
        price,
        deposit,
        rent,
        amenities: ["آسانسور", "پارکینگ", "انباری", "لابی‌من", "بالکن بزرگ"].slice(0, 3 + (i % 3)),
        features: {},
        ownerCustomerId: custInserted[i % custInserted.length].id,
        assignedAgentMemberId: insertedMembers[1 + (i % (insertedMembers.length - 1))].id,
        description: "ساختمان خوش‌ساخت در کوچه خلوت و پرامن، دسترسی عالی به مترو و بزرگراه‌ها.",
        views: rng.int(40, 520),
        isSample: true,
      });
    }
    // Link property visits to real properties
    const propRows = await db.select().from(properties).where(eq(properties.orgId, orgId));
    for (let i = 0; i < Math.min(8, propRows.length); i++) {
      const p = propRows[i];
      const agent = insertedMembers[1 + (i % 4)];
      const start = new Date(tehranDayStart().getTime() + 86400000 + (10 + i) * 3600000);
      await db.insert(bookings).values({
        orgId,
        kind: "property_visit",
        customerId: custInserted[i * 2].id,
        customerName: custInserted[i * 2].name,
        customerPhone: custInserted[i * 2].phone,
        staffMemberId: agent.id,
        propertyId: p.id,
        resourceLabel: p.code,
        scheduledAt: start,
        endAt: addMinutes(start, 45),
        durationMinutes: 45,
        partySize: 2,
        status: "scheduled",
        notes: "بازدید میدانی فایل با هماهنگی مالک",
        amount: 0,
        isSample: true,
      });
    }
  }

  // Contracts + commissions
  for (let i = 0; i < 14; i++) {
    const cust = custInserted[(i * 3) % custInserted.length];
    const agent = insertedMembers[1 + (i % (insertedMembers.length - 1))];
    const value = t.hasProperties ? rng.int(100, 600) * 10000000 : rng.int(40, 220) * 1000000;
    const rate = t.hasProperties ? 250 : 500; // basis points: 2.5% or 5%
    const commissionAmount = Math.round((value * rate) / 10000);
    const daysUntilEnd = i < 4 ? rng.int(4, 14) : rng.int(30, 240);
    const startsAt = new Date(Date.now() - rng.int(10, 200) * 86400000);
    await db.insert(contracts).values({
      orgId,
      contractNumber: `CT-${1404}${String(100 + i)}`,
      kind: t.hasProperties ? (i % 2 === 0 ? "sale" : "rent") : "service",
      title: t.hasProperties ? `قرارداد معامله ملکی ${cust.name}` : `قرارداد همکاری خدماتی ${cust.company || cust.name}`,
      customerId: cust.id,
      propertyId: null,
      dealId: null,
      agentMemberId: agent.id,
      value,
      commissionRate: rate,
      commissionAmount,
      status: i === 13 ? "expired" : "active",
      startsAt,
      endsAt: addDays(new Date(), daysUntilEnd),
      signedAt: startsAt,
      notes: "شرایط پرداخت و تسویه کمیسیون در پیوست قرارداد آمده است.",
      isSample: true,
    });
  }

  // Projects / engagements (non-clinic medical projects only use admin/ops project labels)
  const pStatuses = t.projectStatuses.map((s) => s.key);
  for (let i = 0; i < 12; i++) {
    const status = pStatuses[i % pStatuses.length];
    const isLastStage = status === pStatuses[pStatuses.length - 1];
    const cust = custInserted[i % custInserted.length];
    const attrs: Record<string, unknown> = {};
    for (const f of t.projectFields ?? []) {
      if (f.type === "number") attrs[f.key] = rng.int(10, 250);
      else if (f.type === "select") attrs[f.key] = f.options?.[i % (f.options?.length || 1)] ?? "";
      else if (f.type === "date") attrs[f.key] = tehranDateKey(addDays(new Date(), i * 5));
      else attrs[f.key] = "برنامه‌ریزی‌شده مطابق شرایط اولیه";
    }
    await db.insert(projects).values({
      orgId,
      code: `PRJ-${300 + i}`,
      kind: t.projectKind,
      title: `${t.projectNoun} ${cust.name} — فاز ${i + 1}`,
      customerId: cust.id,
      customerName: cust.name,
      ownerMemberId: insertedMembers[1 + (i % (insertedMembers.length - 1))].id,
      status: isLastStage && i < pStatuses.length ? pStatuses[Math.max(0, pStatuses.length - 2)] : status,
      priority: i % 3 === 0 ? "high" : "medium",
      budget: rng.int(50, 500) * 1000000,
      cost: rng.int(20, 200) * 1000000,
      progress: isLastStage ? 100 : rng.int(15, 85),
      startsAt: addDays(new Date(), -rng.int(5, 30)),
      dueAt: addDays(new Date(), rng.int(5, 45)),
      completedAt: isLastStage ? addDays(new Date(), -2) : null,
      attrs,
      tags: [t.nameFa],
      isSample: true,
    });
  }

  // Feedback + promotions + shifts
  for (let i = 0; i < 22; i++) {
    const cust = custInserted[i % custInserted.length];
    await db.insert(feedback).values({
      orgId,
      customerId: cust.id,
      customerName: cust.name,
      rating: i % 7 === 0 ? 3 : i % 3 === 0 ? 4 : 5,
      channel: i % 2 === 0 ? "sms" : "in_person",
      comment: i % 7 === 0 ? "زمان انتظار کمی بیشتر از حد انتظار بود؛ لطفاً شیفت اوج را تقویت کنید." : "کیفیت خدمات و برخورد پرسنل عالی بود. ممنون از پیگیری دقیق.",
      response: i % 4 === 0 ? "ممنون از بازخورد ارزشمند شما؛ نظرات شما برای بهبود خدمات ثبت شد." : null,
      status: i % 4 === 0 ? "answered" : "new",
      relatedType: "booking",
      createdByMemberId: null,
      isSample: true,
      createdAt: new Date(Date.now() - rng.int(0, 14) * 86400000),
    });
  }
  await db.insert(promotions).values([
    { orgId, title: "جشنواره خرید پاییزی", code: "AUTUMN20", kind: "percent", discountPercent: 20, discountAmount: 0, usedCount: 18, maxUses: 100, minOrderAmount: 500000, startsAt: addDays(new Date(), -10), endsAt: addDays(new Date(), 20), isActive: true },
    { orgId, title: "خوش‌آمدگویی مشتری جدید", code: "WELCOME10", kind: "percent", discountPercent: 10, discountAmount: 0, usedCount: 42, maxUses: 300, minOrderAmount: 0, startsAt: addDays(new Date(), -30), endsAt: addDays(new Date(), 60), isActive: true },
  ]);
  for (let i = 0; i < insertedMembers.length; i++) {
    const m = insertedMembers[i];
    for (let d = 0; d < 5; d++) {
      const dateKey = tehranDateKey(addDays(new Date(), d));
      await db.insert(shifts).values({
        orgId,
        memberId: m.id,
        branchName: m.branchName || "شعبه مرکزی",
        date: dateKey,
        startTime: i % 2 === 0 ? "08:00" : "14:00",
        endTime: i % 2 === 0 ? "16:00" : "22:00",
        roleLabel: m.jobRoleLabel || m.jobRole,
        status: "scheduled",
        notes: "",
      });
    }
  }

  // Gamification: missions progress, achievements, redemptions, battle
  const orgMissions = await db.select().from(missions).where(eq(missions.orgId, orgId));
  for (const ms of orgMissions) {
    for (const m of insertedMembers) {
      const prog = rng.int(0, Math.max(1, Math.round(ms.targetValue * 0.8)));
      const done = prog >= ms.targetValue;
      await db.insert(memberMissions).values({
        orgId,
        missionId: ms.id,
        memberId: m.id,
        currentValue: done ? ms.targetValue : prog,
        status: done ? "completed" : "in_progress",
        claimedAt: done ? addDays(new Date(), -1) : null,
      });
    }
  }

  const orgAch = await db.select().from(achievements).where(eq(achievements.orgId, orgId));
  for (const m of insertedMembers) {
    for (const a of orgAch.slice(0, m.xp > 1200 ? 6 : m.xp > 700 ? 4 : 2)) {
      await db.insert(memberAchievements).values({ orgId, memberId: m.id, achievementId: a.id, unlockedAt: addDays(new Date(), -rng.int(1, 12)) });
    }
  }

  const orgRewards = await db.select().from(rewards).where(eq(rewards.orgId, orgId));
  if (orgRewards.length > 1) {
    await db.insert(redemptions).values([
      { orgId, memberId: insertedMembers[2].id, rewardId: orgRewards[0].id, rewardTitle: orgRewards[0].title, costCoins: orgRewards[0].costCoins, status: "pending" },
      { orgId, memberId: insertedMembers[4].id, rewardId: orgRewards[3 % orgRewards.length].id, rewardTitle: orgRewards[3 % orgRewards.length].title, costCoins: orgRewards[3 % orgRewards.length].costCoins, status: "approved", reviewedByMemberId: ownerMember.id, reviewedAt: addDays(new Date(), -2) },
    ]);
  }
  await db.insert(teamBattles).values({
    orgId,
    title: "چالش جذابیت «تیم ستارگان» در برابر «تیم رشد»",
    metric: "tasks_completed",
    teamAName: "تیم ستارگان",
    teamBName: "تیم رشد",
    startsAt: tehranWeekStart(),
    endsAt: addDays(tehranWeekStart(), 7),
    status: "active",
    xpReward: 500,
  });

  // Sample completed workflow runs so execution history is immediately explorable
  const orgWfs = await db.select().from(workflows).where(eq(workflows.orgId, orgId));
  for (const [i, wf] of orgWfs.slice(0, 4).entries()) {
    await db.insert(workflowRuns).values({
      orgId,
      workflowId: wf.id,
      workflowName: wf.name,
      triggerEventId: `demo-seed-run:${orgId}:${wf.id}`,
      triggerType: wf.triggerType,
      status: "completed",
      stepsLog: (wf.nodes as Array<{ id: string; type: string; label: string }>).map((n) => ({
        nodeId: n.id,
        type: n.type,
        label: n.label,
        status: "ok",
        detail: n.type === "trigger" ? "رویداد واقعی دریافت شد." : n.type === "condition" ? "شرط ارزیابی شد: برقرار (True)" : "مرحله با موفقیت اجرا و ثبت شد.",
        at: new Date(Date.now() - (i + 2) * 3600000).toISOString(),
      })),
      stateSnapshot: { demo: true },
      durationMs: rng.int(35, 240),
      isTest: true,
      triggeredByMemberId: ownerMember.id,
      createdAt: new Date(Date.now() - (i + 2) * 3600000),
      updatedAt: new Date(Date.now() - (i + 2) * 3600000),
    });
    await db.update(workflows).set({ runCount: i + 3, lastRunAt: new Date(Date.now() - (i + 2) * 3600000) }).where(eq(workflows.id, wf.id));
  }

  // Sample AI brief (honest pre-computed from demo data, labeled as demo baseline brief)
  const todayKey = tehranDateKey();
  await db.insert(aiBriefs).values({
    orgId,
    memberId: ownerMember.id,
    dateKey: todayKey,
    content: {
      greeting: `صبح بخیر، ${ownerName}`,
      headline: "نبض امروز کسب‌وکار شما بر اساس داده‌های ثبت‌شده",
      topPriorities: [
        { title: "پیگیری ۴ وظیفه با اولویت بالا", reason: "مهلت برخی از وظایف امروز به پایان می‌رسد", priority: "high" },
        { title: "پیگیری مشتریان بخش at_risk", reason: "شماری از مشتریان بیش از ۳۰ روز مراجعه نداشته‌اند", priority: "medium" },
      ],
      risks: [{ title: "چند مورد موجودی انبار نزدیک به نقطه سفارش است", detail: "بخش مدیریت موجودی را برای تامین به‌موقع بررسی کنید." }],
      opportunities: [{ title: "تبدیل پیشنهادهای مرحله مذاکره", reason: "معاملات قیف فروش آماده پیگیری نهایی هستند." }],
      nextBestAction: { title: "مرور سریع ماموریت‌های فعال تیم", why: "بررسی پیشرفت هفتگی کمک می‌کند انرژی تیم را به مسیر درست هدایت کنید." },
      suggestedQuestions: ["وضعیت فروش امروز چطور است؟", "کدام مشتریان نیاز به پیگیری فوری دارند؟"],
      demoNote: "این بریف آماده نسخه نمایشی است؛ با زدن دکمه بروزرسانی، بریف زنده با مدل زبانی روی داده‌های واقعی ساخته می‌شود.",
    },
  });

  await db.insert(notifications).values([
    { orgId, memberId: ownerMember.id, category: "task", title: "وظایف اولویت امروز آماده بررسی است", body: "وظایف محوله امروز را در بخش وظایف مشاهده و تکمیل کنید تا XP دریافت کنید.", href: "/app/tasks" },
    { orgId, memberId: ownerMember.id, category: "gamification", title: "درخواست استفاده از جوایز در انتظار تأیید", body: `${insertedMembers[2].displayName} برای «${orgRewards[0]?.title ?? "جایزه"}» درخواست ثبت کرده است.`, href: "/app/rewards" },
    { orgId, memberId: ownerMember.id, category: "automation", title: "اتوماسیون‌های قالب فعال شدند", body: `${orgWfs.filter((w) => w.isActive).length} گردش‌کار هوشمند در پس‌زمینه فعال است.`, href: "/app/automation" },
  ]);

  return { ok: true, members: insertedMembers.length, customers: custInserted.length, catalog: catInserted.length };
}

export async function resetDemoTenant(orgId: number) {
  const db = getDb();
  const org = (await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1))[0];
  if (!org || !org.isDemo) throw new TRPCError({ code: "FORBIDDEN", message: "فقط نسخه نمایشی قابل بازنشانی است." });
  const ownerUser = org.demoKey ? (await db.select().from(users).where(eq(users.email, DEMO_OWNER_EMAILS[org.demoKey] ?? "")).limit(1))[0] : undefined;
  await wipeDemoOrgData(orgId);
  const t = getTemplate(org.industry);
  await installTemplateForOrg(orgId, t.key, { fullReplaceModules: true });
  await seedDemoData(orgId, ownerUser?.id ?? null);
  return { ok: true, message: "داده‌های نسخه نمایشی به حالت پایه بازگردانده شد." };
}

const inFlightDemo = new Map<string, Promise<{ orgId: number; slug: string }>>();

/** Lazily creates a demo org for ANY of the 18 industries (6 flagship pre-seeded at startup). */
export async function ensureDemoTenant(key: string): Promise<{ orgId: number; slug: string }> {
  const normKey = key === "restaurant" ? "cafe" : key;
  const t = TEMPLATES[normKey];
  if (!t) throw new TRPCError({ code: "NOT_FOUND", message: "صنعت موردنظر یافت نشد." });
  const db = getDb();
  const existing = await db.select({ id: organizations.id, slug: organizations.slug }).from(organizations).where(eq(organizations.slug, t.demoSlug)).limit(1);
  if (existing[0]) {
    const orgRow = (await db.select().from(organizations).where(eq(organizations.id, existing[0].id)).limit(1))[0];
    if (orgRow?.isDemo) {
      const mc = await db.select({ c: sql<number>`COUNT(*)` }).from(memberships).where(eq(memberships.orgId, orgRow.id));
      if (Number(mc[0]?.c ?? 0) === 0) {
        const u = (await db.select().from(users).where(eq(users.email, DEMO_OWNER_EMAILS[normKey] ?? `demo.${normKey}@paramis.ir`)).limit(1))[0];
        await installTemplateForOrg(orgRow.id, t.key, { fullReplaceModules: true });
        await seedDemoData(orgRow.id, u?.id ?? null);
      }
      return { orgId: orgRow.id, slug: orgRow.slug };
    }
    throw new TRPCError({ code: "CONFLICT", message: "اسلاگ این صنعت قبلاً توسط سازمان دیگری ثبت شده است." });
  }

  const pending = inFlightDemo.get(normKey);
  if (pending) return pending;

  const promise = (async () => {
    // Ensure demo login user for this industry (for flagship we have explicit email, for others a dedicated email)
    const email = DEMO_OWNER_EMAILS[normKey] ?? `demo.${normKey.replace(/[^a-z0-9]/g, "")}@paramis.ir`;
    let user = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
    if (!user) {
      const uname = `Email-${randomSuffix(8)}`;
      const r = await db.insert(users).values({
        unionId: `email:${email}`,
        name: `مدیر دمو ${t.nameFa}`,
        email,
        role: "user",
        passwordHash: hashPassword(DEMO_PASSWORD),
        emailVerified: true,
        lastSignInAt: new Date(),
      });
      const uid = Number((r as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      user = (await db.select().from(users).where(eq(users.id, uid)).limit(1))[0];
      void uname;
    }

    const freePlan = (await db.select().from(plans).where(eq(plans.code, "professional")).limit(1))[0];
    const name = DEMO_BUSINESS_NAMES[normKey] ?? `${t.nameFa} نمونه پارامیس`;
    const slug = t.demoSlug;
    let orgId: number;
    try {
      const r = await db.insert(organizations).values({
        name,
        slug,
        industry: t.key,
        templateVersion: t.version,
        category: t.category,
        size: "medium",
        employeeCount: 8,
        branchesCount: 1,
        province: "تهران",
        city: "تهران",
        address: "تهران، خیابان ولیعصر، بالاتر از پارک ساعی",
        timezone: "Asia/Tehran",
        currency: "IRT",
        calendar: "jalali",
        locale: "fa",
        accentColor: t.accent,
        planId: freePlan?.id ?? null,
        subscriptionStatus: "active",
        isDemo: true,
        demoKey: normKey,
        isSampleAllowed: true,
      });
      orgId = Number((r as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    } catch (err) {
      const again = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.slug, slug)).limit(1);
      if (!again[0]) throw err;
      orgId = again[0].id;
      return { orgId, slug };
    }

    await installTemplateForOrg(orgId, t.key, { fullReplaceModules: true });
    await seedDemoData(orgId, user?.id ?? null);

    // Trial/active subscription row
    if (freePlan) {
      await db.insert(subscriptions).values({
        orgId,
        planId: freePlan.id,
        status: "active",
        billingCycle: "monthly",
        currentPeriodEnd: addDays(new Date(), 25),
      });
    }
    return { orgId, slug };
  })();

  inFlightDemo.set(normKey, promise);
  try {
    return await promise;
  } finally {
    inFlightDemo.delete(normKey);
  }
}

function randomSuffix(n: number) {
  const c = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < n; i++) out += c[Math.floor(Math.random() * c.length)];
  return out;
}

void inArray;
void FLAGSHIP_KEYS;
void sql;
