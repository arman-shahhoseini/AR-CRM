import { createRouter } from "../middleware";
import { and, desc, eq, gte, isNull, lte, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getDb } from "../queries/connection";
import { customers, financeTransactions } from "@db/schema";
import { tenantInputBase, tenantMutation, tenantQuery, audit, guardPublicDemoMutation, hasPerm } from "../lib-local/tenant";
import { persianMatch } from "../lib-local/persian";
import { toEnglishDigits, isDuplicateKeyError } from "../lib-local/security";

export const INCOME_CATEGORIES = ["فروش خدمات", "درآمد نوبت‌ها", "دریافت شهریه", "دریافت قرارداد", "حق‌الزحمه و کمیسیون", "درآمد سایر"];
export const EXPENSE_CATEGORIES = ["حقوق و دستمزد", "اجاره و ساختمان", "خرید مواد اولیه", "خرید کالا و موجودی", "قبوض و انرژی", "بازاریابی و تبلیغات", "هزینه خدمات و پشتیبانی", "مالیات و بیمه", "سایر هزینه‌ها"];
export const PAYMENT_METHODS: Record<string, string> = { cash: "نقدی", card: "کارتخوان", bank: "انتقال بانکی", online: "پرداخت آنلاین", wallet: "کیف پول" };

function toDate(v: string | undefined, endOfDay = false): Date | null {
  if (!v) return null;
  const raw = toEnglishDigits(v).slice(0, 10);
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const iso = `${m[1]}-${m[2]}-${m[3]}T${endOfDay ? "23:59:59" : "00:00:00"}+03:30`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const financeRouter = createRouter({
  list: tenantQuery(
    z.object({
      ...tenantInputBase,
      type: z.enum(["income", "expense", "all"]).default("all"),
      status: z.string().optional(),
      category: z.string().optional(),
      originType: z.string().optional(),
      from: z.string().optional(),
      to: z.string().optional(),
      q: z.string().optional(),
      limit: z.number().int().min(1).max(200).default(100),
      offset: z.number().int().min(0).default(0),
    }),
    "finance.view",
    async ({ input, tctx }) => {
      const db = getDb();
      const conds: SQL[] = [eq(financeTransactions.orgId, tctx.org.id), ne(financeTransactions.status, "cancelled")];
      if (input.type !== "all") conds.push(eq(financeTransactions.type, input.type));
      if (input.status && input.status !== "all") conds.push(eq(financeTransactions.status, input.status));
      if (input.category && input.category !== "all") conds.push(eq(financeTransactions.category, input.category));
      if (input.originType && input.originType !== "all") conds.push(eq(financeTransactions.originType, input.originType));
      const fromD = toDate(input.from, false);
      const toD = toDate(input.to, true);
      if (fromD) conds.push(gte(financeTransactions.occurredAt, fromD));
      if (toD) conds.push(lte(financeTransactions.occurredAt, toD));
      if (input.q && input.q.trim()) conds.push(persianMatch(financeTransactions.title, input.q));

      const [rows, totals, agg] = await Promise.all([
        db.select().from(financeTransactions).where(and(...conds)).orderBy(desc(financeTransactions.occurredAt), desc(financeTransactions.id)).limit(input.limit).offset(input.offset),
        db.select({ c: sql<number>`COUNT(*)` }).from(financeTransactions).where(and(...conds)),
        db
          .select({
            type: financeTransactions.type,
            s: sql<number>`COALESCE(SUM(${financeTransactions.amount}), 0)`,
          })
          .from(financeTransactions)
          .where(and(eq(financeTransactions.orgId, tctx.org.id), eq(financeTransactions.status, "paid")))
          .groupBy(financeTransactions.type),
      ]);

      const cIds = Array.from(new Set(rows.map((r) => r.customerId).filter(Boolean))) as number[];
      let cNames = new Map<number, string>();
      if (cIds.length && hasPerm(tctx, "crm.view")) {
        const cs = await db.select({ id: customers.id, name: customers.name }).from(customers).where(and(eq(customers.orgId, tctx.org.id), sql`${customers.id} IN (${sql.join(cIds.map((id) => sql`${id}`), sql`, `)})`));
        cNames = new Map(cs.map((c) => [c.id, c.name]));
      }

      return {
        rows: rows.map((r) => ({ ...r, customerName: r.customerId ? cNames.get(r.customerId) ?? null : null })),
        total: Number(totals[0]?.c ?? 0),
        totals: {
          paidIncome: Number(agg.find((a) => a.type === "income")?.s ?? 0),
          paidExpense: Number(agg.find((a) => a.type === "expense")?.s ?? 0),
        },
        categories: { income: INCOME_CATEGORIES, expense: EXPENSE_CATEGORIES },
        paymentMethods: PAYMENT_METHODS,
      };
    },
  ),

  create: tenantMutation(
    z.object({
      ...tenantInputBase,
      type: z.enum(["income", "expense"]),
      title: z.string().trim().min(2).max(255),
      amount: z.number().int().min(1000).max(1_000_000_000_000),
      category: z.string().trim().min(1).max(80).default("عمومی"),
      paymentMethod: z.enum(["cash", "card", "bank", "online", "wallet"]).default("cash"),
      status: z.enum(["paid", "pending"]).default("paid"),
      customerId: z.number().int().positive().optional().nullable(),
      occurredAt: z.string().optional(),
      notes: z.string().max(1000).optional(),
      idempotencyKey: z.string().max(120).optional(),
    }),
    "finance.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
      const db = getDb();
      if (input.customerId) {
        const c = (await db.select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
        if (!c) throw new TRPCError({ code: "BAD_REQUEST", message: "مشتری انتخاب‌شده در این سازمان یافت نشد." });
      }
      const when = toDate(input.occurredAt, false) ?? new Date();
      const invNo = `FIN-${Date.now().toString().slice(-7)}`;
      const idem = input.idempotencyKey?.trim() || null;
      if (idem) {
        const prior = (await db.select().from(financeTransactions).where(and(eq(financeTransactions.orgId, tctx.org.id), eq(financeTransactions.idempotencyKey, idem))).limit(1))[0];
        if (prior) return { ok: true as const, id: prior.id, invoiceNumber: prior.invoiceNumber || invNo, duplicate: true as const };
      }
      try {
        const ins = await db.insert(financeTransactions).values({
          orgId: tctx.org.id,
          type: input.type,
          title: input.title,
          amount: input.amount,
          category: input.category,
          paymentMethod: input.paymentMethod,
          status: input.status,
          invoiceNumber: invNo,
          customerId: input.customerId ?? null,
          originType: "manual",
          notes: input.notes || null,
          occurredAt: when,
          createdByMemberId: tctx.member.id,
          idempotencyKey: idem,
        });
        const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
        await audit(tctx, "finance.create", "finance_transaction", id, `ثبت ${input.type === "income" ? "دریافت" : "پرداخت/هزینه"} «${input.title}» به مبلغ ${input.amount.toLocaleString("en-US")} تومان`);
        return { ok: true as const, id, invoiceNumber: invNo };
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          const existing = idem
            ? (await db.select().from(financeTransactions).where(and(eq(financeTransactions.orgId, tctx.org.id), eq(financeTransactions.idempotencyKey, idem))).limit(1))[0]
            : null;
          if (existing) return { ok: true as const, id: existing.id, invoiceNumber: existing.invoiceNumber || invNo, duplicate: true };
          throw new TRPCError({ code: "CONFLICT", message: "تراکنش تکراری است؛ قبلاً ثبت شده است." });
        }
        throw err;
      }
    },
  ),

  updateStatus: tenantMutation(
    z.object({ ...tenantInputBase, id: z.number().int().positive(), status: z.enum(["paid", "pending", "cancelled", "refunded"]) }),
    "finance.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
      const db = getDb();
      const row = (await db.select().from(financeTransactions).where(and(eq(financeTransactions.id, input.id), eq(financeTransactions.orgId, tctx.org.id))).limit(1))[0];
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش مالی یافت نشد." });
      if (row.originType === "booking" && (input.status === "refunded" || input.status === "cancelled")) {
        await db.update(bookingsRef()).set({ paymentStatus: input.status === "refunded" ? "refunded" : "unpaid", paidAt: null, updatedAt: new Date() }).where(and(eq(bookingsRef().orgId, tctx.org.id), eq(bookingsRef().id, row.originId ?? 0)));
      }
      await db.update(financeTransactions).set({ status: input.status, updatedAt: new Date() }).where(and(eq(financeTransactions.id, row.id), eq(financeTransactions.orgId, tctx.org.id)));
      await audit(tctx, "finance.status", "finance_transaction", row.id, `تغییر وضعیت تراکنش «${row.title}» به ${input.status}`);
      return { ok: true as const };
    },
  ),

  delete: tenantMutation(z.object({ ...tenantInputBase, id: z.number().int().positive() }), "finance.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    const db = getDb();
    const row = (await db.select().from(financeTransactions).where(and(eq(financeTransactions.id, input.id), eq(financeTransactions.orgId, tctx.org.id))).limit(1))[0];
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش مالی یافت نشد." });
    await db.delete(financeTransactions).where(and(eq(financeTransactions.id, row.id), eq(financeTransactions.orgId, tctx.org.id)));
    await audit(tctx, "finance.delete", "finance_transaction", row.id, `حذف تراکنش مالی «${row.title}»`);
    return { ok: true as const };
  }),
});

import { bookings } from "@db/schema";
function bookingsRef() {
  return bookings;
}
