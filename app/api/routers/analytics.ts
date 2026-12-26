import { createRouter } from "../middleware";
import { and, desc, eq, gte, isNull, lte, ne, sql, type SQL } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { toGregorian } from "jalaali-js";
import { normalizeDateKey } from "../lib-local/persian";
import { z } from "zod";
import { getDb } from "../queries/connection";
import {
  bookings,
  catalogItems,
  contracts,
  customers,
  financeTransactions,
  deals,
  feedback,
  memberships,
  orders,
  properties,
  projects,
  savedReports,
  tasks,
  xpTransactions,
} from "@db/schema";
import { tenantInputBase, tenantMutation, tenantQuery, hasPerm, requirePerm, audit } from "../lib-local/tenant";
import { addDays, tehranDateKey, tehranDayStart, tehranMonthRange, toFaDigits } from "../lib-local/time";

export const analyticsRouter = createRouter({
  dashboard: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    const db = getDb();
    const orgId = tctx.org.id;
    const now = new Date();
    const todayStart = tehranDayStart(now);
    const todayEnd = new Date(todayStart.getTime() + 86400000);
    const d30 = addDays(now, -30);
    const mStart = tehranMonthRange(now).start;
    const perms = tctx.permissions;

    const canOrders = perms.includes("orders.view");
    const canFinance = perms.includes("finance.view");
    const canDeals = perms.includes("deals.view");
    const canBookings = perms.includes("bookings.view");
    const canProps = perms.includes("properties.view");
    const canContracts = perms.includes("contracts.view");
    const canInv = perms.includes("inventory.view");
    const canProjects = perms.includes("projects.view") && (!tctx.template.medicalPrivacy || perms.includes("medical.view"));

    const orderRev30 = canOrders
      ? (await db.select({ s: sql<number>`COALESCE(SUM(${orders.total}), 0)`, c: sql<number>`COUNT(*)` }).from(orders).where(and(eq(orders.orgId, orgId), eq(orders.status, "completed"), gte(orders.createdAt, d30))))[0]
      : { s: 0, c: 0 };
    const ordersToday = canOrders
      ? (await db.select({ c: sql<number>`COUNT(*)` }).from(orders).where(and(eq(orders.orgId, orgId), ne(orders.status, "cancelled"), gte(orders.createdAt, todayStart), lte(orders.createdAt, todayEnd))))[0]
      : { c: 0 };
    const openTableOrders = canOrders ? await db.select({ tableLabel: orders.tableLabel }).from(orders).where(and(eq(orders.orgId, orgId), sql`${orders.status} IN ('pending','preparing','served')`, sql`${orders.tableLabel} IS NOT NULL`)) : [];
    const openDealRows = canDeals ? await db.select({ value: deals.value }).from(deals).where(and(eq(deals.orgId, orgId), sql`${deals.stage} NOT IN ('won','lost')`)) : [];
    const wonDeals = canDeals ? (await db.select({ c: sql<number>`COUNT(*)` }).from(deals).where(and(eq(deals.orgId, orgId), eq(deals.stage, "won"))))[0] : { c: 0 };
    const lostDeals = canDeals ? (await db.select({ c: sql<number>`COUNT(*)` }).from(deals).where(and(eq(deals.orgId, orgId), eq(deals.stage, "lost"))))[0] : { c: 0 };
    const availProps = canProps ? (await db.select({ c: sql<number>`COUNT(*)` }).from(properties).where(and(eq(properties.orgId, orgId), eq(properties.status, "available"))))[0] : { c: 0 };
    const visitsWeek = canBookings ? (await db.select({ c: sql<number>`COUNT(*)` }).from(bookings).where(and(eq(bookings.orgId, orgId), ne(bookings.status, "cancelled"), gte(bookings.scheduledAt, now), lte(bookings.scheduledAt, addDays(now, 7)))))[0] : { c: 0 };
    const commSum = canContracts ? (await db.select({ s: sql<number>`COALESCE(SUM(${contracts.commissionAmount}), 0)` }).from(contracts).where(and(eq(contracts.orgId, orgId), eq(contracts.status, "active"))))[0] : { s: 0 };
    const apptToday = canBookings ? (await db.select({ c: sql<number>`COUNT(*)` }).from(bookings).where(and(eq(bookings.orgId, orgId), ne(bookings.status, "cancelled"), gte(bookings.scheduledAt, todayStart), lte(bookings.scheduledAt, todayEnd))))[0] : { c: 0 };
    const bookDone30 = canBookings ? (await db.select({ c: sql<number>`COUNT(*)` }).from(bookings).where(and(eq(bookings.orgId, orgId), eq(bookings.status, "completed"), gte(bookings.scheduledAt, d30))))[0] : { c: 0 };
    const fbAvg = (await db.select({ a: sql<number>`COALESCE(AVG(${feedback.rating}), 0)`, c: sql<number>`COUNT(*)` }).from(feedback).where(eq(feedback.orgId, orgId)))[0];
    const lowStock = canInv ? (await db.select({ c: sql<number>`COUNT(*)` }).from(catalogItems).where(and(eq(catalogItems.orgId, orgId), eq(catalogItems.isAvailable, true), sql`${catalogItems.stockQty} <= ${catalogItems.reorderPoint}`)))[0] : { c: 0 };
    const overdueTasks = (await db.select({ c: sql<number>`COUNT(*)` }).from(tasks).where(and(eq(tasks.orgId, orgId), ne(tasks.status, "done"), lte(tasks.dueAt, now))))[0];
    const custMonth = (await db.select({ c: sql<number>`COUNT(*)` }).from(customers).where(and(eq(customers.orgId, orgId), isNull(customers.deletedAt), gte(customers.createdAt, mStart))))[0];
    const activeProjects = canProjects ? (await db.select({ c: sql<number>`COUNT(*)` }).from(projects).where(and(eq(projects.orgId, orgId), isNull(projects.completedAt))))[0] : { c: 0 };

    // Non-order paid income (bookings, contracts, manual finance receipts) never overlaps with orders revenue
    const finIncome30 = canFinance
      ? (await db.select({ s: sql<number>`COALESCE(SUM(${financeTransactions.amount}), 0)` }).from(financeTransactions).where(and(eq(financeTransactions.orgId, orgId), eq(financeTransactions.type, "income"), eq(financeTransactions.status, "paid"), gte(financeTransactions.occurredAt, d30))))[0]
      : { s: 0 };
    const finExpense30 = canFinance
      ? (await db.select({ s: sql<number>`COALESCE(SUM(${financeTransactions.amount}), 0)` }).from(financeTransactions).where(and(eq(financeTransactions.orgId, orgId), eq(financeTransactions.type, "expense"), eq(financeTransactions.status, "paid"), gte(financeTransactions.occurredAt, d30))))[0]
      : { s: 0 };
    const finIncome30Val = Number(finIncome30?.s ?? 0);
    const finExpense30Val = Number(finExpense30?.s ?? 0);
    const orderRev30Val = Number(orderRev30?.s ?? 0);
    const rev30Val = (canOrders ? orderRev30Val : 0) + finIncome30Val;
    const ordCount30 = Number(orderRev30?.c ?? 0);
    const wonCount = Number(wonDeals?.c ?? 0);
    const lostCount = Number(lostDeals?.c ?? 0);

    const kpiMap: Record<string, number> = {
      revenue_30: rev30Val,
      orders_today: Number(ordersToday?.c ?? 0),
      avg_order: canOrders && ordCount30 > 0 ? Math.round(orderRev30Val / ordCount30) : 0,
      active_tables: new Set(openTableOrders.map((o) => o.tableLabel)).size,
      pipeline_value: openDealRows.reduce((s, d) => s + d.value, 0),
      available_properties: Number(availProps?.c ?? 0),
      visits_week: Number(visitsWeek?.c ?? 0),
      commission_total: Number(commSum?.s ?? 0),
      appointments_today: Number(apptToday?.c ?? 0),
      bookings_completed: Number(bookDone30?.c ?? 0),
      satisfaction: Math.round(Number(fbAvg?.a ?? 0) * 10) / 10,
      low_stock: Number(lowStock?.c ?? 0),
      overdue_tasks: Number(overdueTasks?.c ?? 0),
      deals_won_total: wonCount,
      customers_added_month: Number(custMonth?.c ?? 0),
      conversion_rate: wonCount + lostCount > 0 ? Math.round((wonCount / (wonCount + lostCount)) * 100) : 0,
      active_projects: Number(activeProjects?.c ?? 0),
    };

    const kpis = tctx.template.kpis.map((k) => {
      let allowed = true;
      if (k.key === "revenue_30" && !canOrders && !canFinance) allowed = false;
      if (k.key === "avg_order" && !canOrders) allowed = false;
      if (k.key === "pipeline_value" && !canDeals) allowed = false;
      if ((k.key === "orders_today" || k.key === "active_tables") && !canOrders) allowed = false;
      if (k.key === "available_properties" && !canProps) allowed = false;
      if ((k.key === "visits_week" || k.key === "appointments_today" || k.key === "bookings_completed") && !canBookings) allowed = false;
      if (k.key === "commission_total" && !canContracts) allowed = false;
      if (k.key === "low_stock" && !canInv) allowed = false;
      if (k.key === "active_projects" && !canProjects) allowed = false;
      return { ...k, value: kpiMap[k.key] ?? 0, masked: !allowed };
    });

    // 14-day revenue trend (or bookings trend if no orders permission)
    const series: Array<{ dateKey: string; revenue: number; expense: number; count: number }> = [];
    if (canOrders || canFinance) {
      for (let d = 13; d >= 0; d--) {
        const dayStart = new Date(todayStart.getTime() - d * 86400000);
        const dayEnd = new Date(dayStart.getTime() + 86400000);
        const dayEndIncl = new Date(dayEnd.getTime() - 1);
        let rev = 0;
        let exp = 0;
        let cnt = 0;
        if (canOrders) {
          const row = await db.select({ s: sql<number>`COALESCE(SUM(${orders.total}), 0)`, c: sql<number>`COUNT(*)` }).from(orders).where(and(eq(orders.orgId, orgId), eq(orders.status, "completed"), gte(orders.createdAt, dayStart), lte(orders.createdAt, dayEndIncl)));
          rev += Number(row[0]?.s ?? 0);
          cnt = Number(row[0]?.c ?? 0);
        }
        if (canFinance) {
          const finRows = await db.select({ type: financeTransactions.type, s: sql<number>`COALESCE(SUM(${financeTransactions.amount}), 0)` }).from(financeTransactions).where(and(eq(financeTransactions.orgId, orgId), eq(financeTransactions.status, "paid"), gte(financeTransactions.occurredAt, dayStart), lte(financeTransactions.occurredAt, dayEndIncl))).groupBy(financeTransactions.type);
          for (const fr of finRows) {
            if (fr.type === "income") rev += Number(fr.s ?? 0);
            if (fr.type === "expense") exp += Number(fr.s ?? 0);
          }
        }
        series.push({ dateKey: tehranDateKey(dayStart), revenue: rev, expense: exp, count: cnt });
      }
    }

    // Funnel by stage
    const funnel = canDeals
      ? await Promise.all(
          (tctx.org.pipelineStages ?? tctx.template.pipelineStages).map(async (st) => {
            const r = await db.select({ c: sql<number>`COUNT(*)`, s: sql<number>`COALESCE(SUM(${deals.value}), 0)` }).from(deals).where(and(eq(deals.orgId, orgId), eq(deals.stage, st.key)));
            return { stage: st.key, label: st.label, color: st.color, count: Number(r[0]?.c ?? 0), value: Number(r[0]?.s ?? 0) };
          }),
        )
      : [];

    // Category revenue breakdown
    let categorySales: Array<{ name: string; value: number }> = [];
    if (canOrders) {
      const recentOrders = await db.select({ items: orders.items }).from(orders).where(and(eq(orders.orgId, orgId), eq(orders.status, "completed"), gte(orders.createdAt, d30))).limit(500);
      const catItems = await db.select({ id: catalogItems.id, category: catalogItems.category }).from(catalogItems).where(eq(catalogItems.orgId, orgId));
      const catMap = new Map(catItems.map((c) => [c.id, c.category || "سایر"]));
      const agg = new Map<string, number>();
      for (const o of recentOrders) {
        for (const line of (o.items ?? []) as Array<{ catalogItemId?: number; qty: number; unitPrice: number }>) {
          const cat = line.catalogItemId ? catMap.get(line.catalogItemId) ?? "سایر" : "سایر";
          agg.set(cat, (agg.get(cat) ?? 0) + line.qty * line.unitPrice);
        }
      }
      categorySales = Array.from(agg.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 7);
    }

    // Tasks & bookings for current persona
    const myTasks = (await db.select().from(tasks).where(and(eq(tasks.orgId, orgId), eq(tasks.assignedToMemberId, tctx.member.id), ne(tasks.status, "done"))).orderBy(tasks.dueAt).limit(8));
    const doneTodayCount = (await db.select({ c: sql<number>`COUNT(*)` }).from(tasks).where(and(eq(tasks.orgId, orgId), eq(tasks.status, "done"), gte(tasks.completedAt, todayStart))))[0];
    const todayBookings = canBookings
      ? (await db.select().from(bookings).where(and(eq(bookings.orgId, orgId), ne(bookings.status, "cancelled"), gte(bookings.scheduledAt, todayStart), lte(bookings.scheduledAt, todayEnd))).orderBy(bookings.scheduledAt).limit(12))
      : [];

    // Weekly XP earned from ledger (consistent across roles)
    const weekStart = new Date(todayStart.getTime() - ((new Date(todayStart.getTime() + 3.5 * 3600000).getUTCDay() + 1) % 7) * 86400000);
    const weeklyXpRows = await db.select({ memberId: xpTransactions.memberId, s: sql<number>`COALESCE(SUM(${xpTransactions.xpDelta}), 0)` }).from(xpTransactions).where(and(eq(xpTransactions.orgId, orgId), eq(xpTransactions.status, "applied"), gte(xpTransactions.createdAt, weekStart))).groupBy(xpTransactions.memberId);
    const allMembers = await db.select().from(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.status, "active")));
    const topPerformers = weeklyXpRows
      .map((r) => {
        const m = allMembers.find((x) => x.id === r.memberId);
        return { memberId: r.memberId, name: m?.displayName ?? "عضو", jobRoleLabel: m?.jobRoleLabel ?? "", xp: Number(r.s), avatarColor: m?.avatarColor ?? "#6334EB" };
      })
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 5);

    const sampleCustomersCount = (await db.select({ c: sql<number>`COUNT(*)` }).from(customers).where(and(eq(customers.orgId, orgId), eq(customers.isSample, true))))[0];

    const checklist = [
      { key: "profile", label: "تکمیل مشخصات کسب‌وکار و شهر", done: Boolean(tctx.org.city && tctx.org.name), href: "settings" },
      { key: "customer", label: "ثبت اولین مشتری واقعی", done: Number(custMonth?.c ?? 0) > 0, href: "customers" },
      { key: "task", label: "ساخت یا تکمیل وظایف تیم", done: Number(doneTodayCount?.c ?? 0) > 0, href: "tasks" },
      { key: "team", label: "افزودن حداقل یک عضو تیم دیگر", done: allMembers.length > 1, href: "team" },
      { key: "custom", label: "مرور استودیو سفارشی‌سازی", done: (tctx.org.customFields?.length ?? 0) > 0 || (tctx.org.hiddenModules?.length ?? 0) > 0, href: "settings" },
    ];

    return {
      kpis,
      series14d: series,
      financeSummary: {
        revenue30: rev30Val,
        income30: rev30Val,
        orderRevenue30: canOrders ? orderRev30Val : 0,
        nonOrderIncome30: canFinance ? finIncome30Val : 0,
        expense30: canFinance ? finExpense30Val : 0,
        net30: rev30Val - (canFinance ? finExpense30Val : 0),
        masked: !canFinance && !canOrders,
      },
      funnel,
      categorySales,
      myTasks,
      todayBookings,
      doneTodayCount: Number(doneTodayCount?.c ?? 0),
      overdueTasksCount: Number(overdueTasks?.c ?? 0),
      topPerformers,
      checklist,
      hasSampleData: Number(sampleCustomersCount?.c ?? 0) > 0,
      currency: tctx.org.currency,
      tomanFormatSample: toFaDigits(rev30Val),
    };
  }),

  reports: tenantQuery(
    z.object({
      ...tenantInputBase,
      reportType: z.enum(["sales", "customers", "deals", "bookings", "staff", "inventory", "commissions", "xp", "finance"]),
      from: z.string().min(8).optional(),
      to: z.string().min(8).optional(),
    }),
    "reports.view",
    async ({ input, tctx }) => {
      const db = getDb();
      const orgId = tctx.org.id;
      const fromKey = (input.from && normalizeDateKey(input.from, toGregorian)) || tehranDateKey(new Date(Date.now() - 29 * 86400000));
      const toKey = (input.to && normalizeDateKey(input.to, toGregorian)) || tehranDateKey(new Date());
      const fromD = new Date(`${fromKey}T00:00:00+03:30`);
      const toD = new Date(new Date(`${toKey}T00:00:00+03:30`).getTime() + 86399999);
      if (Number.isNaN(fromD.getTime()) || Number.isNaN(toD.getTime())) throw new TRPCError({ code: "BAD_REQUEST", message: "بازه تاریخ نامعتبر است." });

      type Row = Record<string, string | number>;
      let title = "";
      let columns: Array<{ key: string; label: string }> = [];
      let rows: Row[] = [];
      let summaryCards: Array<{ label: string; value: string; format?: string }> = [];

      if (input.reportType === "sales") {
        requirePerm(tctx, "orders.view");
        title = "گزارش فروش و سفارش‌ها";
        const list = await db.select().from(orders).where(and(eq(orders.orgId, orgId), gte(orders.createdAt, fromD), lte(orders.createdAt, toD))).orderBy(desc(orders.id)).limit(2000);
        const completed = list.filter((o) => o.status === "completed");
        const totalRev = completed.reduce((s, o) => s + o.total, 0);
        const totalProfit = completed.reduce((s, o) => s + (o.total - o.costTotal), 0);
        columns = [
          { key: "orderNumber", label: "شماره سفارش" },
          { key: "customerName", label: "مشتری" },
          { key: "date", label: "تاریخ (شمسی)" },
          { key: "status", label: "وضعیت" },
          { key: "total", label: "مبلغ کل (تومان)" },
          { key: "profit", label: "حاشیه سود (تومان)" },
        ];
        const stMap: Record<string, string> = { completed: "تکمیل‌شده", pending: "در انتظار", preparing: "در حال آماده‌سازی", served: "سرو شده", cancelled: "لغو شده" };
        rows = list.map((o) => ({ orderNumber: o.orderNumber, customerName: o.customerName || "مشتری ناشناس", date: tehranDateKey(o.createdAt), status: stMap[o.status] || o.status, total: o.status === "cancelled" ? 0 : o.total, profit: o.status === "completed" ? o.total - o.costTotal : 0 }));
        summaryCards = [
          { label: "تعداد سفارش‌ها", value: toFaDigits(list.length) },
          { label: "سفارش‌های تکمیل‌شده", value: toFaDigits(completed.length) },
          { label: "درآمد تکمیل‌شده (تومان)", value: toFaDigits(totalRev) },
          { label: "حاشیه سود ناخالص (تومان)", value: toFaDigits(totalProfit) },
        ];
      } else if (input.reportType === "customers") {
        requirePerm(tctx, "crm.view");
        title = "گزارش رشد و ترکیب مشتریان";
        const list = await db.select().from(customers).where(and(eq(customers.orgId, orgId), isNull(customers.deletedAt), gte(customers.createdAt, fromD), lte(customers.createdAt, toD))).limit(2000);
        columns = [
          { key: "name", label: "نام مشتری" },
          { key: "phone", label: "موبایل" },
          { key: "segment", label: "بخش" },
          { key: "city", label: "شهر" },
          { key: "visitCount", label: "تعداد مراجعه" },
          { key: "totalSpend", label: "مجموع خرید (تومان)" },
          { key: "created", label: "تاریخ ثبت" },
        ];
        const segFa: Record<string, string> = { vip: "ویژه (VIP)", loyal: "وفادار", new: "جدید", at_risk: "در معرض ریزش", lead: "سرنخ" };
        rows = list.map((c) => ({ name: c.name, phone: c.phone, segment: segFa[c.segment] || c.segment, city: c.city || "-", visitCount: c.visitCount, totalSpend: hasPerm(tctx, "orders.view") ? c.totalSpend : 0, created: tehranDateKey(c.createdAt) }));
        summaryCards = [
          { label: "مشتریان جدید در بازه", value: toFaDigits(list.length) },
          { label: "مشتریان وفادار/VIP", value: toFaDigits(list.filter((c) => c.segment === "vip" || c.segment === "loyal").length) },
          { label: "نیازمند پیگیری (ریزش)", value: toFaDigits(list.filter((c) => c.segment === "at_risk").length) },
        ];
      } else if (input.reportType === "deals") {
        requirePerm(tctx, "deals.view");
        title = "گزارش عملکرد قیف فروش";
        const list = await db.select().from(deals).where(and(eq(deals.orgId, orgId), gte(deals.createdAt, fromD), lte(deals.createdAt, toD))).limit(2000);
        columns = [
          { key: "title", label: "عنوان معامله" },
          { key: "stage", label: "مرحله" },
          { key: "value", label: "ارزش (تومان)" },
          { key: "probability", label: "احتمال بستن (%)" },
          { key: "created", label: "تاریخ ایجاد" },
        ];
        rows = list.map((d) => ({ title: d.title, stage: d.stage, value: d.value, probability: d.probability, created: tehranDateKey(d.createdAt) }));
        summaryCards = [
          { label: "تعداد فرصت‌ها", value: toFaDigits(list.length) },
          { label: "ارزش کل قیف (تومان)", value: toFaDigits(list.reduce((s, d) => s + d.value, 0)) },
          { label: "معاملات برده‌شده", value: toFaDigits(list.filter((d) => d.stage === "won").length) },
        ];
      } else if (input.reportType === "bookings") {
        requirePerm(tctx, "bookings.view");
        title = "گزارش نوبت‌ها و مراجعات";
        const list = await db.select().from(bookings).where(and(eq(bookings.orgId, orgId), gte(bookings.scheduledAt, fromD), lte(bookings.scheduledAt, toD))).orderBy(desc(bookings.scheduledAt)).limit(2000);
        columns = [
          { key: "customerName", label: "مراجع / مشتری" },
          { key: "date", label: "تاریخ" },
          { key: "time", label: "ساعت" },
          { key: "status", label: "وضعیت" },
          { key: "amount", label: "مبلغ (تومان)" },
        ];
        const stFa: Record<string, string> = { scheduled: "ثبت‌شده", confirmed: "تأییدشده", completed: "انجام‌شده", cancelled: "لغوشده", no_show: "عدم حضور" };
        rows = list.map((b) => ({ customerName: b.customerName, date: tehranDateKey(b.scheduledAt), time: new Date(b.scheduledAt.getTime() + 3.5 * 3600000).toISOString().slice(11, 16), status: stFa[b.status] || b.status, amount: b.amount }));
        summaryCards = [
          { label: "کل نوبت‌ها", value: toFaDigits(list.length) },
          { label: "انجام‌شده", value: toFaDigits(list.filter((b) => b.status === "completed").length) },
          { label: "لغو / عدم حضور", value: toFaDigits(list.filter((b) => b.status === "cancelled" || b.status === "no_show").length) },
        ];
      } else if (input.reportType === "staff") {
        requirePerm(tctx, "team.view");
        title = "گزارش عملکرد و مشارکت تیم";
        const members = await db.select().from(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.status, "active")));
        const xpRows = await db.select({ memberId: xpTransactions.memberId, s: sql<number>`COALESCE(SUM(${xpTransactions.xpDelta}), 0)` }).from(xpTransactions).where(and(eq(xpTransactions.orgId, orgId), eq(xpTransactions.status, "applied"), gte(xpTransactions.createdAt, fromD), lte(xpTransactions.createdAt, toD))).groupBy(xpTransactions.memberId);
        const xpMap = new Map(xpRows.map((r) => [r.memberId, Number(r.s)]));
        const tasksList = await db.select().from(tasks).where(and(eq(tasks.orgId, orgId), eq(tasks.status, "done"), gte(tasks.completedAt, fromD), lte(tasks.completedAt, toD)));
        columns = [
          { key: "name", label: "نام عضو تیم" },
          { key: "role", label: "نقش" },
          { key: "team", label: "تیم" },
          { key: "tasksDone", label: "وظایف تکمیل‌شده" },
          { key: "xpEarned", label: "XP کسب‌شده در بازه" },
          { key: "streak", label: "پیوستگی (روز)" },
        ];
        rows = members.map((m) => ({ name: m.displayName, role: m.jobRoleLabel || m.jobRole, team: m.teamName || "-", tasksDone: tasksList.filter((t) => (t.completedByMemberId ?? t.assignedToMemberId) === m.id).length, xpEarned: xpMap.get(m.id) ?? 0, streak: m.streak })).sort((a, b) => Number(b.xpEarned) - Number(a.xpEarned));
        summaryCards = [
          { label: "اعضای فعال", value: toFaDigits(members.length) },
          { label: "مجموع XP بازه", value: toFaDigits(rows.reduce((s, r) => s + Number(r.xpEarned), 0)) },
          { label: "وظایف تکمیل‌شده", value: toFaDigits(tasksList.length) },
        ];
      } else if (input.reportType === "inventory") {
        requirePerm(tctx, "inventory.view");
        title = "گزارش وضعیت موجودی و ارزش انبار";
        const list = await db.select().from(catalogItems).where(eq(catalogItems.orgId, orgId));
        columns = [
          { key: "name", label: "نام کالا/خدمت" },
          { key: "category", label: "دسته‌بندی" },
          { key: "stockQty", label: "موجودی فعلی" },
          { key: "reorderPoint", label: "نقطه سفارش" },
          { key: "price", label: "قیمت فروش (تومان)" },
          { key: "stockValue", label: "ارزش موجودی (تومان)" },
        ];
        rows = list.map((c) => ({ name: c.name, category: c.category || "-", stockQty: c.stockQty ?? 0, reorderPoint: c.reorderPoint ?? 0, price: c.price, stockValue: c.price * Math.max(0, c.stockQty ?? 0) }));
        summaryCards = [
          { label: "اقلام فعال", value: toFaDigits(list.length) },
          { label: "کالاهای زیر نقطه سفارش", value: toFaDigits(list.filter((c) => (c.stockQty ?? 0) <= (c.reorderPoint ?? 0)).length) },
        ];
      } else if (input.reportType === "commissions") {
        requirePerm(tctx, "contracts.view");
        title = "گزارش قراردادها و کمیسیون‌ها";
        const list = await db.select().from(contracts).where(and(eq(contracts.orgId, orgId), gte(contracts.createdAt, fromD), lte(contracts.createdAt, toD))).limit(1000);
        const ms = await db.select({ id: memberships.id, name: memberships.displayName }).from(memberships).where(eq(memberships.orgId, orgId));
        const mMap = new Map(ms.map((m) => [m.id, m.name]));
        columns = [
          { key: "contractNumber", label: "شماره قرارداد" },
          { key: "title", label: "عنوان" },
          { key: "agent", label: "کارشناس" },
          { key: "value", label: "ارزش قرارداد (تومان)" },
          { key: "commission", label: "کمیسیون (تومان)" },
        ];
        rows = list.map((c) => ({ contractNumber: c.contractNumber, title: c.title, agent: c.agentMemberId ? mMap.get(c.agentMemberId) ?? "-" : "-", value: c.value, commission: c.commissionAmount }));
        summaryCards = [
          { label: "تعداد قراردادها", value: toFaDigits(list.length) },
          { label: "مجموع کمیسیون‌ها (تومان)", value: toFaDigits(list.reduce((s, c) => s + c.commissionAmount, 0)) },
        ];
      } else if (input.reportType === "finance") {
        requirePerm(tctx, "finance.view");
        title = "گزارش درآمد، هزینه و جریان نقدی";
        const conds: SQL[] = [eq(financeTransactions.orgId, orgId), ne(financeTransactions.status, "cancelled"), gte(financeTransactions.occurredAt, fromD), lte(financeTransactions.occurredAt, toD)];
        const list = await db.select().from(financeTransactions).where(and(...conds)).orderBy(desc(financeTransactions.occurredAt)).limit(2000);
        const paidInc = list.filter((r) => r.type === "income" && r.status === "paid").reduce((s, r) => s + r.amount, 0);
        const paidExp = list.filter((r) => r.type === "expense" && r.status === "paid").reduce((s, r) => s + r.amount, 0);
        const stMapFin: Record<string, string> = { paid: "تسویه‌شده", pending: "در انتظار", refunded: "مرجوع‌شده", cancelled: "لغوشده" };
        columns = [
          { key: "invoiceNumber", label: "شماره سند" },
          { key: "title", label: "شرح تراکنش" },
          { key: "type", label: "نوع" },
          { key: "category", label: "دسته‌بندی" },
          { key: "status", label: "وضعیت" },
          { key: "amount", label: "مبلغ (تومان)" },
          { key: "date", label: "تاریخ" },
        ];
        rows = list.map((r) => ({ invoiceNumber: r.invoiceNumber || "-", title: r.title, type: r.type === "income" ? "درآمد" : "هزینه", category: r.category, status: stMapFin[r.status] || r.status, amount: r.amount, date: tehranDateKey(r.occurredAt) }));
        summaryCards = [
          { label: "درآمد تسویه‌شده این سندها (تومان)", value: toFaDigits(paidInc) },
          { label: "هزینه تسویه‌شده (تومان)", value: toFaDigits(paidExp) },
          { label: "خالص سندها (تومان)", value: toFaDigits(paidInc - paidExp) },
        ];
      } else {
        requirePerm(tctx, "gamification.manage");
        title = "گزارش دفتر کل امتیازات XP و سکه";
        const list = await db.select().from(xpTransactions).where(and(eq(xpTransactions.orgId, orgId), gte(xpTransactions.createdAt, fromD), lte(xpTransactions.createdAt, toD))).orderBy(desc(xpTransactions.id)).limit(2000);
        columns = [
          { key: "id", label: "شناسه" },
          { key: "reason", label: "شرح تراکنش" },
          { key: "xpDelta", label: "تغییر XP" },
          { key: "coinsDelta", label: "تغییر سکه" },
          { key: "status", label: "وضعیت" },
          { key: "date", label: "تاریخ" },
        ];
        rows = list.map((r) => ({ id: r.id, reason: r.reason || "-", xpDelta: r.xpDelta, coinsDelta: r.coinsDelta, status: r.status, date: tehranDateKey(r.createdAt) }));
        summaryCards = [
          { label: "تعداد تراکنش‌ها", value: toFaDigits(list.length) },
          { label: "XP خالص دوره", value: toFaDigits(list.filter((r) => r.status === "applied").reduce((s, r) => s + r.xpDelta, 0)) },
        ];
      }

      return { title, reportType: input.reportType, from: fromKey, to: toKey, columns, rows, summaryCards, generatedAt: new Date().toISOString(), orgName: tctx.org.name };
    },
  ),

  savedReports: tenantQuery(z.object({ ...tenantInputBase }), "reports.view", async ({ tctx }) => {
    return getDb().select().from(savedReports).where(eq(savedReports.orgId, tctx.org.id)).orderBy(desc(savedReports.id));
  }),

  saveReport: tenantMutation(z.object({ ...tenantInputBase, name: z.string().min(2).max(120), reportType: z.string(), filters: z.record(z.string(), z.unknown()).default({}) }), "reports.view", async ({ input, tctx }) => {
    await getDb().insert(savedReports).values({ orgId: tctx.org.id, name: input.name, reportType: input.reportType, filters: input.filters, createdByMemberId: tctx.member.id });
    await audit(tctx, "report.save", "saved_report", input.name, `ذخیره گزارش «${input.name}»`);
    return { ok: true as const };
  }),

  deleteSavedReport: tenantMutation(z.object({ ...tenantInputBase, id: z.number().int().positive() }), "reports.view", async ({ input, tctx }) => {
    await getDb().delete(savedReports).where(and(eq(savedReports.id, input.id), eq(savedReports.orgId, tctx.org.id)));
    return { ok: true as const };
  }),
});
