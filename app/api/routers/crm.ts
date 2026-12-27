import { createRouter } from "../middleware";
import { and, desc, eq, gte, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { CustomFieldDef } from "@contracts/domain";
import { getDb } from "../queries/connection";
import { activities, bookings, contracts, customers, deals, feedback, loyaltyTransactions, orders, tasks, taskComments } from "@db/schema";
import { tenantInputBase, tenantMutation, tenantQuery, audit, hasPerm, requirePerm } from "../lib-local/tenant";
import { normalizeIranPhone, sha256, randomToken, isDuplicateKeyError } from "../lib-local/security";
import { emitBusinessEvent } from "../lib-local/gamification";
import { tehranDateKey, tehranDateTimeFromLocal, addDays } from "../lib-local/time";
import { persianMatch, normalizeDateKey } from "../lib-local/persian";
import { toEnglishDigits } from "../lib-local/security";
import { toGregorian } from "jalaali-js";

export const MEDICAL_NOTE_TYPE = "medical_care_note";

function validateCustomFields(org: { customFields: CustomFieldDef[] | unknown }, entity: string, customData: Record<string, unknown>) {
  const fields = ((org.customFields as CustomFieldDef[]) ?? []).filter((f) => f.entity === entity);
  for (const f of fields) {
    const v = customData[f.key];
    if (f.required && (v === undefined || v === null || String(v).trim() === "")) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `فیلد اختصاصی «${f.label}» الزامی است.` });
    }
    if (v === undefined || v === null || v === "") continue;
    if (f.type === "number" && Number.isNaN(Number(v))) throw new TRPCError({ code: "BAD_REQUEST", message: `مقدار فیلد «${f.label}» باید عدد باشد.` });
    if ((f.type === "select" || f.type === "multiselect") && f.options?.length) {
      const values = f.type === "multiselect" && Array.isArray(v) ? v : [v];
      for (const val of values) {
        if (!f.options.includes(String(val))) throw new TRPCError({ code: "BAD_REQUEST", message: `مقدار «${val}» برای فیلد «${f.label}» در گزینه‌های مجاز نیست.` });
      }
    }
    if (f.type === "phone" && f.required) {
      const p = normalizeIranPhone(String(v));
      if (!p) throw new TRPCError({ code: "BAD_REQUEST", message: `شماره تلفن در فیلد «${f.label}» معتبر نیست.` });
    }
  }
}

function normalizeTags(tags?: string[]): string[] {
  if (!tags) return [];
  return Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean))).slice(0, 20);
}

const customerInputFields = {
  name: z.string().trim().min(2, "نام مشتری حداقل ۲ حرف است.").max(150),
  phone: z.string().min(8),
  email: z.string().email("فرمت ایمیل معتبر نیست.").optional().or(z.literal("")),
  company: z.string().max(200).optional(),
  city: z.string().max(64).optional(),
  province: z.string().max(64).optional(),
  address: z.string().max(400).optional(),
  segment: z.enum(["all", "vip", "loyal", "new", "at_risk", "lead"]).default("new"),
  source: z.string().max(64).optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().max(2000).optional(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
  assignedToMemberId: z.number().int().positive().nullable().optional(),
  customData: z.record(z.string(), z.unknown()).optional(),
};

export const crmRouter = createRouter({
  listCustomers: tenantQuery(
    z.object({
      ...tenantInputBase,
      q: z.string().optional(),
      segment: z.string().optional(),
      tag: z.string().optional(),
      assignedToMemberId: z.number().int().optional(),
      mineOnly: z.boolean().optional(),
      sort: z.enum(["newest", "spend", "name", "followup"]).default("newest"),
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).default(0),
    }),
    "crm.view",
    async ({ input, tctx }) => {
      const db = getDb();
      const conds: SQL[] = [eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt)];
      if (input.q && input.q.trim()) {
        const phoneLike = `%${toEnglishDigits(input.q).replace(/[%_]/g, "")}%`;
        const qCond = or(persianMatch(customers.name, input.q), sql`${customers.phone} LIKE ${phoneLike}`, persianMatch(customers.company, input.q));
        if (qCond) conds.push(qCond);
      }
      if (input.segment && input.segment !== "all") conds.push(eq(customers.segment, input.segment));
      if (input.assignedToMemberId) conds.push(eq(customers.assignedToMemberId, input.assignedToMemberId));
      if (input.mineOnly) conds.push(eq(customers.assignedToMemberId, tctx.member.id));

      const where = and(...conds);
      const rows = await db.select().from(customers).where(where).orderBy(
        input.sort === "spend" ? desc(customers.totalSpend) : input.sort === "name" ? customers.name : input.sort === "followup" ? customers.nextFollowUpAt : desc(customers.id),
      ).limit(input.limit).offset(input.offset);

      let filtered = rows;
      if (input.tag) {
        filtered = rows.filter((r) => (r.tags ?? []).includes(input.tag!));
      }
      const [{ c }] = await db.select({ c: sql<number>`COUNT(*)` }).from(customers).where(where);
      const canSeeSpend = hasPerm(tctx, "orders.view");
      return {
        rows: filtered.map((r) => ({
          ...r,
          totalSpend: canSeeSpend ? r.totalSpend : 0,
          spendMasked: !canSeeSpend,
          aiScore: canSeeSpend ? r.aiScore : null,
        })),
        total: Number(c ?? 0),
      };
    },
  ),

  customer360: tenantQuery(z.object({ ...tenantInputBase, customerId: z.number().int().positive() }), "crm.view", async ({ input, tctx }) => {
    const db = getDb();
    const id = tctx.org.id;
    const c = (await db.select().from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, id), isNull(customers.deletedAt))).limit(1))[0];
    if (!c) throw new TRPCError({ code: "NOT_FOUND", message: "مشتری یافت نشد." });

    // Non-medical activities only in general CRM 360; medical notes are strictly isolated
    const allActs = await db.select().from(activities).where(and(eq(activities.orgId, id), eq(activities.customerId, c.id))).orderBy(desc(activities.createdAt)).limit(100);
    const acts = allActs.filter((a) => a.type !== MEDICAL_NOTE_TYPE || hasPerm(tctx, "medical.view"));

    const ordersList = hasPerm(tctx, "orders.view") ? await db.select().from(orders).where(and(eq(orders.orgId, id), eq(orders.customerId, c.id))).orderBy(desc(orders.createdAt)).limit(50) : [];
    const dealsList = hasPerm(tctx, "deals.view") ? await db.select().from(deals).where(and(eq(deals.orgId, id), eq(deals.customerId, c.id))).orderBy(desc(deals.id)).limit(50) : [];
    const bookingsList = hasPerm(tctx, "bookings.view") ? await db.select().from(bookings).where(and(eq(bookings.orgId, id), eq(bookings.customerId, c.id))).orderBy(desc(bookings.scheduledAt)).limit(50) : [];
    const tasksList = hasPerm(tctx, "tasks.view") ? await db.select().from(tasks).where(and(eq(tasks.orgId, id), eq(tasks.customerId, c.id))).orderBy(desc(tasks.id)).limit(50) : [];
    const loyalty = await db.select().from(loyaltyTransactions).where(and(eq(loyaltyTransactions.orgId, id), eq(loyaltyTransactions.customerId, c.id))).orderBy(desc(loyaltyTransactions.id)).limit(30);
    const fb = await db.select().from(feedback).where(and(eq(feedback.orgId, id), eq(feedback.customerId, c.id))).orderBy(desc(feedback.id)).limit(20);
    const contractsList = hasPerm(tctx, "contracts.view") ? await db.select().from(contracts).where(and(eq(contracts.orgId, id), eq(contracts.customerId, c.id))).limit(20) : [];

    return {
      customer: { ...c, totalSpend: hasPerm(tctx, "orders.view") ? c.totalSpend : 0 },
      activities: acts,
      orders: ordersList,
      deals: dealsList,
      bookings: bookingsList,
      tasks: tasksList,
      loyalty,
      feedback: fb,
      contracts: contractsList,
    };
  }),

  createCustomer: tenantMutation(z.object({ ...tenantInputBase, ...customerInputFields }), "crm.manage", async ({ input, tctx }) => {
    const phone = normalizeIranPhone(input.phone);
    if (!phone) throw new TRPCError({ code: "BAD_REQUEST", message: "شماره موبایل معتبر نیست. لطفاً شماره ۱۱ رقمی با پیش‌شماره ۰۹ وارد کنید (مثلاً ۰۹۱۲۳۴۵۶۷۸۹)." });
    const db = getDb();
    const dup = await db.select({ id: customers.id, name: customers.name }).from(customers).where(and(eq(customers.orgId, tctx.org.id), eq(customers.phone, phone), isNull(customers.deletedAt))).limit(1);
    if (dup[0]) throw new TRPCError({ code: "CONFLICT", message: `این شماره موبایل قبلاً برای «${dup[0].name}» ثبت شده است.` });

    validateCustomFields(tctx.org, "customer", input.customData ?? {});
    const ins = await db.insert(customers).values({
      orgId: tctx.org.id,
      code: `C-${randomToken(5).toUpperCase()}`,
      name: input.name,
      phone,
      email: input.email || null,
      company: input.company || null,
      city: input.city || null,
      province: input.province || null,
      address: input.address || null,
      segment: input.segment === "all" ? "new" : input.segment,
      source: input.source || "ورود دستی",
      tags: normalizeTags(input.tags),
      notes: input.notes || null,
      nextFollowUpAt: input.nextFollowUpAt ? new Date(input.nextFollowUpAt) : null,
      assignedToMemberId: input.assignedToMemberId ?? tctx.member.id,
      customData: input.customData ?? {},
      aiScore: 50,
    });
    const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    const res = await emitBusinessEvent(tctx, {
      eventType: "customer_added",
      eventKey: `customer.created:${id}`,
      memberId: tctx.member.id,
      payload: { customerId: id, customerName: input.name },
      reasonLabel: `ثبت مشتری «${input.name}»`,
    });
    await audit(tctx, "customer.create", "customer", id, `ثبت مشتری جدید «${input.name}»`);
    return { ok: true as const, id, celebrations: res.celebrations };
  }),

  updateCustomer: tenantMutation(z.object({ ...tenantInputBase, customerId: z.number().int().positive() }).merge(z.object(customerInputFields).partial()), "crm.manage", async ({ input, tctx }) => {
    const db = getDb();
    const existing = (await db.select().from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "مشتری یافت نشد." });
    const patch: Partial<typeof customers.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) patch.name = input.name;
    if (input.phone !== undefined) {
      const p = normalizeIranPhone(input.phone);
      if (!p) throw new TRPCError({ code: "BAD_REQUEST", message: "شماره موبایل معتبر نیست." });
      patch.phone = p;
    }
    if (input.email !== undefined) patch.email = input.email || null;
    if (input.company !== undefined) patch.company = input.company || null;
    if (input.city !== undefined) patch.city = input.city || null;
    if (input.province !== undefined) patch.province = input.province || null;
    if (input.address !== undefined) patch.address = input.address || null;
    if (input.segment !== undefined) patch.segment = input.segment;
    if (input.source !== undefined) patch.source = input.source || null;
    if (input.tags !== undefined) patch.tags = normalizeTags(input.tags);
    if (input.notes !== undefined) patch.notes = input.notes || null;
    if (input.nextFollowUpAt !== undefined) patch.nextFollowUpAt = input.nextFollowUpAt ? new Date(input.nextFollowUpAt) : null;
    if (input.assignedToMemberId !== undefined) patch.assignedToMemberId = input.assignedToMemberId;
    if (input.customData !== undefined) {
      validateCustomFields(tctx.org, "customer", input.customData);
      patch.customData = input.customData;
    }
    await db.update(customers).set(patch).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id)));
    await audit(tctx, "customer.update", "customer", input.customerId, `ویرایش اطلاعات مشتری «${existing.name}»`);
    return { ok: true as const };
  }),

  deleteCustomer: tenantMutation(z.object({ ...tenantInputBase, customerId: z.number().int().positive() }), "crm.manage", async ({ input, tctx }) => {
    const db = getDb();
    const existing = (await db.select({ id: customers.id, name: customers.name }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "مشتری یافت نشد یا قبلاً حذف شده است." });
    await db.update(customers).set({ deletedAt: new Date(), updatedAt: new Date() }).where(and(eq(customers.id, existing.id), eq(customers.orgId, tctx.org.id)));
    await audit(tctx, "customer.soft_delete", "customer", existing.id, `حذف نرم مشتری «${existing.name}»`);
    return { ok: true as const };
  }),

  importCsv: tenantMutation(
    z.object({
      ...tenantInputBase,
      rows: z.array(z.record(z.string(), z.unknown())).min(1).max(1000),
      mapping: z.record(z.string(), z.string()),
      updateExisting: z.boolean().default(false),
    }),
    "crm.manage",
    async ({ input, tctx }) => {
      const db = getDb();
      const errors: Array<{ row: number; reason: string }> = [];
      let inserted = 0;
      let updated = 0;
      let skipped = 0;
      const celebrationsAll = [];

      for (let i = 0; i < input.rows.length; i++) {
        const raw = input.rows[i];
        const mapped: Record<string, string> = {};
        for (const [csvCol, fieldKey] of Object.entries(input.mapping)) {
          if (fieldKey && raw[csvCol] !== undefined) mapped[fieldKey] = String(raw[csvCol] ?? "").trim();
        }
        const name = mapped.name || `${mapped.firstName ?? ""} ${mapped.lastName ?? ""}`.trim();
        const phone = normalizeIranPhone(mapped.phone || "");
        if (!name || name.length < 2) {
          errors.push({ row: i + 2, reason: "نام مشتری خالی یا خیلی کوتاه است" });
          continue;
        }
        if (!phone) {
          errors.push({ row: i + 2, reason: `شماره موبایل «${mapped.phone || "-"}» معتبر نیست` });
          continue;
        }
        const existing = (await db.select({ id: customers.id }).from(customers).where(and(eq(customers.orgId, tctx.org.id), eq(customers.phone, phone), isNull(customers.deletedAt))).limit(1))[0];
        if (existing) {
          if (input.updateExisting) {
            await db.update(customers).set({ name, email: mapped.email || undefined, company: mapped.company || undefined, city: mapped.city || undefined, notes: mapped.notes || undefined, updatedAt: new Date() }).where(and(eq(customers.id, existing.id), eq(customers.orgId, tctx.org.id)));
            updated++;
          } else {
            skipped++;
          }
          continue;
        }
        const seg = (["vip", "loyal", "new", "at_risk", "lead"] as const).includes(mapped.segment as never) ? (mapped.segment as "vip" | "loyal" | "new" | "at_risk" | "lead") : "new";
        const ins = await db.insert(customers).values({
          orgId: tctx.org.id,
          code: `C-${randomToken(5).toUpperCase()}`,
          name,
          phone,
          email: mapped.email || null,
          company: mapped.company || null,
          city: mapped.city || null,
          notes: mapped.notes || null,
          segment: seg,
          source: "ورود گروهی CSV",
          tags: mapped.tags ? mapped.tags.split(/[,،]/).map((t) => t.trim()).filter(Boolean) : [],
          assignedToMemberId: tctx.member.id,
        });
        const cid = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
        inserted++;
        // Deterministic key per file content + row -> re-importing exact same CSV never double-grants XP
        const r = await emitBusinessEvent(tctx, {
          eventType: "customer_added",
          eventKey: `csv:${tctx.org.id}:${sha256(`${name}|${phone}`).slice(0, 32)}`,
          memberId: tctx.member.id,
          payload: { customerId: cid, customerName: name },
          skipWorkflows: false,
          reasonLabel: `ورود CSV: ${name}`,
        });
        if (r.celebrations.length) celebrationsAll.push(...r.celebrations);
      }
      await audit(tctx, "customer.csv_import", "customer", "bulk", `ورود گروهی CSV: ${inserted} ایجاد، ${updated} بروزرسانی، ${skipped} تکراری`);
      return { inserted, updated, skipped, errors: errors.slice(0, 50), celebrations: celebrationsAll.slice(0, 5) };
    },
  ),

  exportCustomers: tenantQuery(z.object({ ...tenantInputBase }), "crm.view", async ({ tctx }) => {
    const rows = await getDb().select().from(customers).where(and(eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(5000);
    return rows.map((r) => ({ ...r, totalSpend: hasPerm(tctx, "orders.view") ? r.totalSpend : null }));
  }),

  // Deals & Pipeline
  listDeals: tenantQuery(z.object({ ...tenantInputBase, stage: z.string().optional(), assignedToMemberId: z.number().int().optional(), q: z.string().optional() }), "deals.view", async ({ input, tctx }) => {
    const db = getDb();
    const conds: SQL[] = [eq(deals.orgId, tctx.org.id)];
    if (input.stage) conds.push(eq(deals.stage, input.stage));
    if (input.assignedToMemberId) conds.push(eq(deals.assignedToMemberId, input.assignedToMemberId));
    if (input.q) conds.push(persianMatch(deals.title, input.q));
    const rows = await db.select().from(deals).where(and(...conds)).orderBy(desc(deals.updatedAt));
    const cs = await db.select({ id: customers.id, name: customers.name }).from(customers).where(eq(customers.orgId, tctx.org.id));
    const cMap = new Map(cs.map((c) => [c.id, c.name]));
    return rows.map((d) => ({ ...d, customerName: d.customerId ? cMap.get(d.customerId) ?? null : null }));
  }),

  createDeal: tenantMutation(
    z.object({
      ...tenantInputBase,
      title: z.string().trim().min(2).max(200),
      customerId: z.number().int().positive().optional().nullable(),
      value: z.number().int().min(0),
      stage: z.string().min(1),
      expectedCloseAt: z.string().datetime().optional().nullable(),
      assignedToMemberId: z.number().int().positive().optional(),
      source: z.string().optional(),
      notes: z.string().max(2000).optional(),
      probability: z.number().int().min(0).max(100).optional(),
    }),
    "deals.manage",
    async ({ input, tctx }) => {
      const stages = tctx.org.pipelineStages?.length ? tctx.org.pipelineStages : tctx.template.pipelineStages;
      const stageObj = stages.find((s) => s.key === input.stage) ?? stages[0];
      if (input.customerId) {
        const c = (await getDb().select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id))).limit(1))[0];
        if (!c) throw new TRPCError({ code: "BAD_REQUEST", message: "مشتری انتخاب‌شده متعلق به این سازمان نیست." });
      }
      const ins = await getDb().insert(deals).values({
        orgId: tctx.org.id,
        title: input.title,
        customerId: input.customerId ?? null,
        value: input.value,
        stage: stageObj.key,
        probability: input.probability ?? stageObj.probability,
        expectedCloseAt: input.expectedCloseAt ? new Date(input.expectedCloseAt) : null,
        assignedToMemberId: input.assignedToMemberId ?? tctx.member.id,
        source: input.source || "دستی",
        notes: input.notes || null,
        commissionAmount: 0,
      });
      const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      await audit(tctx, "deal.create", "deal", id, `ایجاد معامله «${input.title}» به ارزش ${input.value} تومان`);
      return { ok: true as const, id };
    },
  ),

  moveDeal: tenantMutation(z.object({ ...tenantInputBase, dealId: z.number().int().positive(), stage: z.string().min(1), lostReason: z.string().max(500).optional() }), "deals.manage", async ({ input, tctx }) => {
    const db = getDb();
    const d = (await db.select().from(deals).where(and(eq(deals.id, input.dealId), eq(deals.orgId, tctx.org.id))).limit(1))[0];
    if (!d) throw new TRPCError({ code: "NOT_FOUND", message: "معامله یافت نشد." });
    const stages = tctx.org.pipelineStages?.length ? tctx.org.pipelineStages : tctx.template.pipelineStages;
    const st = stages.find((s) => s.key === input.stage);
    if (!st) throw new TRPCError({ code: "BAD_REQUEST", message: "مرحله فروش انتخاب‌شده در قیف سازمان وجود ندارد." });
    const isWon = input.stage === "won" || st.probability === 100;
    const isLost = input.stage === "lost";
    await db
      .update(deals)
      .set({
        stage: input.stage,
        probability: st.probability,
        closedAt: isWon || isLost ? new Date() : null,
        lostReason: isLost ? input.lostReason || "عدم توافق" : null,
        updatedAt: new Date(),
      })
      .where(and(eq(deals.id, d.id), eq(deals.orgId, tctx.org.id)));

    await db.insert(activities).values({
      orgId: tctx.org.id,
      customerId: d.customerId,
      dealId: d.id,
      type: "stage_change",
      title: `انتقال مرحله معامله به «${st.label}»`,
      body: `مرحله قبلی: ${d.stage} → مرحله جدید: ${st.label}`,
      outcome: isWon ? "برد معامله" : isLost ? "از دست رفتن" : "در جریان",
      createdByMemberId: tctx.member.id,
      createdByName: tctx.member.displayName,
    });

    let celebrations: unknown[] = [];
    if (isWon && d.stage !== input.stage) {
      // Once-per-deal XP idempotency: toggling back and forth cannot farm XP
      const creditMemberId = d.assignedToMemberId ?? tctx.member.id;
      const r = await emitBusinessEvent(tctx, {
        eventType: "deal_won",
        eventKey: `deal.won:${d.id}`,
        memberId: creditMemberId,
        value: d.value,
        payload: { dealId: d.id, value: d.value, customerId: d.customerId },
        reasonLabel: `بستن معامله «${d.title}»`,
      });
      celebrations = r.celebrations;
      // Also trigger deal_won automation workflows directly (dispatchEvent inside emit uses trigger 'deal_won' — matches!)
    }
    await audit(tctx, "deal.move", "deal", d.id, `تغییر مرحله معامله «${d.title}» به «${st.label}»`);
    return { ok: true as const, celebrations };
  }),

  // Leads
  createLead: tenantMutation(z.object({ ...tenantInputBase, name: z.string().min(2), phone: z.string().min(8), company: z.string().optional(), estimatedValue: z.number().int().min(0).default(0), source: z.string().optional(), notes: z.string().optional() }), "crm.manage", async ({ input, tctx }) => {
    const phone = normalizeIranPhone(input.phone);
    if (!phone) throw new TRPCError({ code: "BAD_REQUEST", message: "شماره موبایل سرنخ معتبر نیست." });
    const db = getDb();
    const dup = await db.select({ id: customers.id }).from(customers).where(and(eq(customers.orgId, tctx.org.id), eq(customers.phone, phone), isNull(customers.deletedAt))).limit(1);
    if (dup[0]) throw new TRPCError({ code: "CONFLICT", message: "مشتری/سرنخی با این شماره موبایل از قبل ثبت شده است." });
    const ins = await db.insert(customers).values({
      orgId: tctx.org.id,
      code: `C-${randomToken(5).toUpperCase()}`,
      name: input.name,
      phone,
      company: input.company || null,
      segment: "lead",
      source: input.source || "سرنخ ورودی",
      notes: input.notes || null,
      tags: ["سرنخ"],
      assignedToMemberId: tctx.member.id,
      aiScore: Math.min(95, 40 + Math.round(Math.log10(Math.max(10, input.estimatedValue))) * 7),
    });
    const cid = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    const firstStage = (tctx.org.pipelineStages?.length ? tctx.org.pipelineStages : tctx.template.pipelineStages)[0];
    await db.insert(deals).values({
      orgId: tctx.org.id,
      title: `فرصت فروش: ${input.name}`,
      customerId: cid,
      value: input.estimatedValue,
      stage: firstStage.key,
      probability: firstStage.probability,
      assignedToMemberId: tctx.member.id,
      source: input.source || "سرنخ ورودی",
    });
    const ev = await emitBusinessEvent(tctx, {
      eventType: "lead_created",
      eventKey: `lead.created:${cid}`,
      memberId: tctx.member.id,
      value: input.estimatedValue,
      payload: { customerId: cid, customerName: input.name, value: input.estimatedValue, leadId: cid },
    });
    await audit(tctx, "lead.create", "customer", cid, `ثبت سرنخ جدید «${input.name}»`);
    return { ok: true as const, id: cid, celebrations: ev.celebrations };
  }),

  convertLead: tenantMutation(z.object({ ...tenantInputBase, customerId: z.number().int().positive() }), "crm.manage", async ({ input, tctx }) => {
    const db = getDb();
    const c = (await db.select().from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
    if (!c) throw new TRPCError({ code: "NOT_FOUND", message: "سرنخ یافت نشد." });
    await db.update(customers).set({ segment: "new", updatedAt: new Date() }).where(and(eq(customers.id, c.id), eq(customers.orgId, tctx.org.id)));
    const res = await emitBusinessEvent(tctx, { eventType: "customer_added", eventKey: `lead.converted:${c.id}`, memberId: tctx.member.id, payload: { customerId: c.id }, reasonLabel: "تبدیل سرنخ به مشتری" });
    return { ok: true as const, celebrations: res.celebrations };
  }),

  // Tasks
  listTasks: tenantQuery(z.object({ ...tenantInputBase, status: z.string().optional(), assignedToMemberId: z.number().int().optional(), mineOnly: z.boolean().optional() }), "tasks.view", async ({ input, tctx }) => {
    const db = getDb();
    const conds: SQL[] = [eq(tasks.orgId, tctx.org.id)];
    if (input.status && input.status !== "all") conds.push(eq(tasks.status, input.status));
    if (input.assignedToMemberId) conds.push(eq(tasks.assignedToMemberId, input.assignedToMemberId));
    if (input.mineOnly) conds.push(eq(tasks.assignedToMemberId, tctx.member.id));
    const rows = await db.select().from(tasks).where(and(...conds)).orderBy(tasks.dueAt).limit(300);
    return rows;
  }),

  createTask: tenantMutation(
    z.object({
      ...tenantInputBase,
      title: z.string().min(2).max(250),
      description: z.string().max(2000).optional(),
      priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
      dueAt: z.string().datetime(),
      assignedToMemberId: z.number().int().positive().optional(),
      customerId: z.number().int().positive().optional().nullable(),
      xpReward: z.number().int().min(0).max(200).optional(),
      idempotencyKey: z.string().max(120).optional(),
    }),
    "tasks.manage",
    async ({ input, tctx }) => {
      const db = getDb();
      const assignee = input.assignedToMemberId ?? tctx.member.id;
      const targetM = (await db.select({ id: membershipsId().id, orgId: membershipsId().orgId }).from(membershipsId()).where(and(eq(membershipsId().id, assignee), eq(membershipsId().orgId, tctx.org.id))).limit(1))[0];
      if (!targetM) throw new TRPCError({ code: "BAD_REQUEST", message: "عضو تیم انتخاب‌شده در این سازمان فعال نیست." });
      if (input.customerId) {
        const cust = (await db.select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
        if (!cust) throw new TRPCError({ code: "BAD_REQUEST", message: "مشتری انتخاب‌شده متعلق به این سازمان نیست." });
      }
      try {
        const ins = await db.insert(tasks).values({
          orgId: tctx.org.id,
          title: input.title,
          description: input.description || null,
          status: "todo",
          priority: input.priority,
          dueAt: new Date(input.dueAt),
          assignedToMemberId: assignee,
          createdByMemberId: tctx.member.id,
          customerId: input.customerId ?? null,
          source: "manual",
          xpReward: input.xpReward ?? 25,
          idempotencyKey: input.idempotencyKey || null,
        });
        const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
        const { notifications } = await import("@db/schema");
        await db.insert(notifications).values({
          orgId: tctx.org.id,
          memberId: assignee,
          category: "task",
          title: "وظیفه جدید به شما محول شد",
          body: `${input.title} — محول از ${tctx.member.displayName}`,
          href: "/app/tasks",
        });
        await audit(tctx, "task.create", "task", id, `ایجاد وظیفه «${input.title}»`);
        return { ok: true as const, id };
      } catch (err) {
        if (isDuplicateKeyError(err)) throw new TRPCError({ code: "CONFLICT", message: "این وظیفه قبلاً با همین کلید یکتا ثبت شده است." });
        throw err;
      }
    },
  ),

  completeTask: tenantMutation(z.object({ ...tenantInputBase, taskId: z.number().int().positive() }), "tasks.manage", async ({ input, tctx }) => {
    const db = getDb();
    const tk = (await db.select().from(tasks).where(and(eq(tasks.id, input.taskId), eq(tasks.orgId, tctx.org.id))).limit(1))[0];
    if (!tk) throw new TRPCError({ code: "NOT_FOUND", message: "وظیفه یافت نشد." });
    if (tk.status === "done") {
      return { ok: true as const, alreadyDone: true, celebrations: [] };
    }
    await db.update(tasks).set({ status: "done", completedAt: new Date(), completedByMemberId: tctx.member.id, updatedAt: new Date() }).where(and(eq(tasks.id, tk.id), eq(tasks.orgId, tctx.org.id)));
    const creditMember = tk.assignedToMemberId ?? tctx.member.id;
    const res = await emitBusinessEvent(tctx, {
      eventType: "task_completed",
      eventKey: `task.completed:${tk.id}`,
      memberId: creditMember,
      payload: { taskId: tk.id, taskTitle: tk.title },
      reasonLabel: `تکمیل وظیفه «${tk.title}»`,
    });
    await audit(tctx, "task.complete", "task", tk.id, `تکمیل وظیفه «${tk.title}»`);
    return { ok: true as const, alreadyDone: false, celebrations: res.celebrations, xpAwarded: res.xpAwarded };
  }),

  reopenTask: tenantMutation(z.object({ ...tenantInputBase, taskId: z.number().int().positive() }), "tasks.manage", async ({ input, tctx }) => {
    await getDb().update(tasks).set({ status: "todo", completedAt: null, updatedAt: new Date() }).where(and(eq(tasks.id, input.taskId), eq(tasks.orgId, tctx.org.id)));
    return { ok: true as const };
  }),

  updateTaskStatus: tenantMutation(z.object({ ...tenantInputBase, taskId: z.number().int().positive(), status: z.enum(["todo", "in_progress", "done"]) }), "tasks.manage", async ({ input, tctx }) => {
    if (input.status === "done") {
      const { taskId: _t, ...rest } = input;
      void _t;
      void rest;
      return await completeTaskDirect(tctx, input.taskId);
    }
    await getDb().update(tasks).set({ status: input.status, updatedAt: new Date() }).where(and(eq(tasks.id, input.taskId), eq(tasks.orgId, tctx.org.id)));
    return { ok: true as const, celebrations: [] };
  }),

  deleteTask: tenantMutation(z.object({ ...tenantInputBase, taskId: z.number().int().positive() }), "tasks.manage", async ({ input, tctx }) => {
    const db = getDb();
    const existing = (await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, input.taskId), eq(tasks.orgId, tctx.org.id))).limit(1))[0];
    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "وظیفه یافت نشد." });
    await db.delete(tasks).where(and(eq(tasks.id, existing.id), eq(tasks.orgId, tctx.org.id)));
    return { ok: true as const };
  }),

  // Activities
  listActivities: tenantQuery(z.object({ ...tenantInputBase, customerId: z.number().int().optional() }), "crm.view", async ({ input, tctx }) => {
    const conds: SQL[] = [eq(activities.orgId, tctx.org.id)];
    if (input.customerId) conds.push(eq(activities.customerId, input.customerId));
    if (!hasPerm(tctx, "medical.view")) conds.push(ne(activities.type, MEDICAL_NOTE_TYPE));
    return getDb().select().from(activities).where(and(...conds)).orderBy(desc(activities.createdAt)).limit(150);
  }),

  createActivity: tenantMutation(z.object({ ...tenantInputBase, type: z.string().min(2), title: z.string().min(2), body: z.string().max(2000).optional(), customerId: z.number().int().positive().optional().nullable(), dealId: z.number().int().positive().optional().nullable(), outcome: z.string().optional() }), "crm.manage", async ({ input, tctx }) => {
    if (input.type === MEDICAL_NOTE_TYPE) requirePerm(tctx, "medical.manage");
    const db = getDb();
    if (input.customerId) {
      const c = (await db.select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
      if (!c) throw new TRPCError({ code: "BAD_REQUEST", message: "مشتری انتخاب‌شده متعلق به این سازمان نیست." });
    }
    if (input.dealId) {
      const d = (await db.select({ id: deals.id }).from(deals).where(and(eq(deals.id, input.dealId), eq(deals.orgId, tctx.org.id))).limit(1))[0];
      if (!d) throw new TRPCError({ code: "BAD_REQUEST", message: "معامله انتخاب‌شده متعلق به این سازمان نیست." });
    }
    const ins = await db.insert(activities).values({
      orgId: tctx.org.id,
      customerId: input.customerId ?? null,
      dealId: input.dealId ?? null,
      type: input.type,
      title: input.title,
      body: input.body || null,
      outcome: input.outcome || null,
      createdByMemberId: tctx.member.id,
      createdByName: tctx.member.displayName,
    });
    const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    let celebrations: unknown[] = [];
    if (input.type !== MEDICAL_NOTE_TYPE) {
      const ev = await emitBusinessEvent(tctx, { eventType: "activity_logged", eventKey: `activity:${id}`, memberId: tctx.member.id, payload: { activityId: id, customerId: input.customerId }, reasonLabel: "ثبت پیگیری با مشتری" });
      celebrations = ev.celebrations;
    }
    return { ok: true as const, id, celebrations };
  }),

  // Calendar merged feed
  calendarEvents: tenantQuery(z.object({ ...tenantInputBase, from: z.string(), to: z.string() }), "calendar.view", async ({ input, tctx }) => {
    const db = getDb();
    const fromKey = normalizeDateKey(input.from, toGregorian) ?? tehranDateKey(new Date());
    const toKey = normalizeDateKey(input.to, toGregorian) ?? tehranDateKey(addDays(new Date(), 30));
    const fromD = tehranDateTimeFromLocal(fromKey, "00:00");
    const toD = new Date(tehranDateTimeFromLocal(toKey, "00:00").getTime() + 86399999);
    const id = tctx.org.id;
    const events: Array<{ id: string; type: "booking" | "task" | "followup" | "contract"; title: string; start: string; end: string | null; status: string; subtitle: string }> = [];

    if (hasPerm(tctx, "bookings.view")) {
      const bs = await db.select().from(bookings).where(and(eq(bookings.orgId, id), gte(bookings.scheduledAt, fromD), lte(bookings.scheduledAt, toD))).limit(300);
      for (const b of bs) {
        events.push({ id: `booking:${b.id}`, type: "booking", title: `${b.customerName} — ${tName(tctx, "booking")}`, start: b.scheduledAt.toISOString(), end: b.endAt ? b.endAt.toISOString() : null, status: b.status, subtitle: b.resourceLabel || "" });
      }
    }
    if (hasPerm(tctx, "tasks.view")) {
      const ts = await db.select().from(tasks).where(and(eq(tasks.orgId, id), gte(tasks.dueAt, fromD), lte(tasks.dueAt, toD))).limit(300);
      for (const t of ts) {
        if (!t.dueAt) continue;
        events.push({ id: `task:${t.id}`, type: "task", title: t.title, start: t.dueAt.toISOString(), end: null, status: t.status, subtitle: "وظیفه" });
      }
    }
    if (hasPerm(tctx, "crm.view")) {
      const cs = await db.select().from(customers).where(and(eq(customers.orgId, id), isNull(customers.deletedAt), gte(customers.nextFollowUpAt, fromD), lte(customers.nextFollowUpAt, toD))).limit(200);
      for (const c of cs) {
        if (!c.nextFollowUpAt) continue;
        events.push({ id: `followup:${c.id}`, type: "followup", title: `پیگیری ${c.name}`, start: c.nextFollowUpAt.toISOString(), end: null, status: "planned", subtitle: "زمان پیگیری مشتری" });
      }
    }
    if (hasPerm(tctx, "contracts.view")) {
      const cts = await db.select().from(contracts).where(and(eq(contracts.orgId, id), ne(contracts.status, "cancelled"), gte(contracts.endsAt, fromD), lte(contracts.endsAt, toD))).limit(100);
      for (const c of cts) {
        if (!c.endsAt) continue;
        events.push({ id: `contract:${c.id}`, type: "contract", title: `پایان اعتبار: ${c.title}`, start: c.endsAt.toISOString(), end: null, status: c.status, subtitle: "قرارداد" });
      }
    }
    events.sort((a, b) => a.start.localeCompare(b.start));
    return events;
  }),

  listTaskComments: tenantQuery(z.object({ ...tenantInputBase, taskId: z.number().int().positive() }), "tasks.view", async ({ input, tctx }) => {
    const db = getDb();
    const tk = (await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, input.taskId), eq(tasks.orgId, tctx.org.id))).limit(1))[0];
    if (!tk) throw new TRPCError({ code: "NOT_FOUND", message: "وظیفه یافت نشد." });
    return db.select().from(taskComments).where(and(eq(taskComments.orgId, tctx.org.id), eq(taskComments.taskId, input.taskId))).orderBy(taskComments.id);
  }),

  addTaskComment: tenantMutation(z.object({ ...tenantInputBase, taskId: z.number().int().positive(), body: z.string().trim().min(1).max(2000) }), "tasks.view", async ({ input, tctx }) => {
    const db = getDb();
    const tk = (await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, input.taskId), eq(tasks.orgId, tctx.org.id))).limit(1))[0];
    if (!tk) throw new TRPCError({ code: "NOT_FOUND", message: "وظیفه یافت نشد." });
    const ins = await db.insert(taskComments).values({ orgId: tctx.org.id, taskId: input.taskId, memberId: tctx.member.id, authorName: tctx.member.displayName, body: input.body });
    const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    await audit(tctx, "task.comment", "task", input.taskId, `ثبت یادداشت روی وظیفه #${input.taskId}`);
    return { ok: true as const, id };
  }),

  deleteTaskComment: tenantMutation(z.object({ ...tenantInputBase, commentId: z.number().int().positive() }), "tasks.view", async ({ input, tctx }) => {
    const db = getDb();
    const row = (await db.select().from(taskComments).where(and(eq(taskComments.id, input.commentId), eq(taskComments.orgId, tctx.org.id))).limit(1))[0];
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "یادداشت یافت نشد." });
    if (row.memberId !== tctx.member.id && !hasPerm(tctx, "tasks.manage")) throw new TRPCError({ code: "FORBIDDEN", message: "امکان حذف یادداشت سایر اعضا ندارید." });
    await db.delete(taskComments).where(and(eq(taskComments.id, row.id), eq(taskComments.orgId, tctx.org.id)));
    return { ok: true as const };
  }),

});

import { memberships as membershipsRef } from "@db/schema";
function membershipsId() {
  return membershipsRef;
}

async function completeTaskDirect(tctx: import("../lib-local/tenant").TenantCtx, taskId: number) {
  const db = getDb();
  const tk = (await db.select().from(tasks).where(and(eq(tasks.id, taskId), eq(tasks.orgId, tctx.org.id))).limit(1))[0];
  if (!tk || tk.status === "done") return { ok: true as const, celebrations: [] };
  await db.update(tasks).set({ status: "done", completedAt: new Date(), completedByMemberId: tctx.member.id, updatedAt: new Date() }).where(and(eq(tasks.id, taskId), eq(tasks.orgId, tctx.org.id)));
  const res = await emitBusinessEvent(tctx, { eventType: "task_completed", eventKey: `task.completed:${tk.id}`, memberId: tk.assignedToMemberId ?? tctx.member.id, payload: { taskId: tk.id, taskTitle: tk.title }, reasonLabel: `تکمیل وظیفه «${tk.title}»` });
  return { ok: true as const, celebrations: res.celebrations };
}

function tName(tctx: import("../lib-local/tenant").TenantCtx, kind: "booking") {
  return kind === "booking" ? tctx.template.bookingNoun : "رویداد";
}
