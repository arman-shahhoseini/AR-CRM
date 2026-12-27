import { createRouter } from "../middleware";
import { and, desc, eq, gte, inArray, isNull, lte, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getDb } from "../queries/connection";
import {
  activities,
  bookings,
  catalogItems,
  contracts,
  customers,
  deals,
  feedback,
  inventoryMovements,
  loyaltyTransactions,
  orders,
  properties,
  projects,
  promotions,
  shifts,
  suppliers,
  memberships,
  financeTransactions,
} from "@db/schema";
import type { OrderLine } from "@contracts/domain";
import { tenantInputBase, tenantMutation, tenantQuery, audit, hasPerm, requirePerm } from "../lib-local/tenant";
import { isDuplicateKeyError } from "../lib-local/security";
import { emitBusinessEvent } from "../lib-local/gamification";
import { addDays, addMinutes, tehranDayStart, toFaDigits } from "../lib-local/time";
import { MEDICAL_NOTE_TYPE } from "./crm";
import { persianSearchPattern as buildPattern } from "../lib-local/persian";

function requireAnyPerm(tctx: import("../lib-local/tenant").TenantCtx, perms: string[]) {
  if (!perms.some((pm) => hasPerm(tctx, pm))) {
    throw new TRPCError({ code: "FORBIDDEN", message: "مجوز لازم برای انجام این عملیات در نقش فعلی شما تعریف نشده است." });
  }
}

function canViewProjects(tctx: import("../lib-local/tenant").TenantCtx): boolean {
  if (tctx.template.medicalPrivacy) return hasPerm(tctx, "medical.view");
  if (hasPerm(tctx, "projects.view")) return true;
  return tctx.template.modules.some((m) => m.view === "projects" && m.permission === "inventory.manage") && hasPerm(tctx, "inventory.manage");
}

function canManageProjects(tctx: import("../lib-local/tenant").TenantCtx): boolean {
  if (tctx.template.medicalPrivacy) return hasPerm(tctx, "medical.manage");
  if (hasPerm(tctx, "projects.manage")) return true;
  return tctx.template.modules.some((m) => m.view === "projects" && m.permission === "inventory.manage") && hasPerm(tctx, "inventory.manage");
}


export const industryRouter = createRouter({
  // CATALOG & INVENTORY
  listCatalog: tenantQuery(z.object({ ...tenantInputBase, kind: z.string().optional(), category: z.string().optional(), q: z.string().optional(), sku: z.string().optional(), availableOnly: z.boolean().optional() }), "catalog.view", async ({ input, tctx }) => {
    const conds: SQL[] = [eq(catalogItems.orgId, tctx.org.id)];
    if (input.kind) conds.push(eq(catalogItems.kind, input.kind));
    if (input.category && input.category !== "all") conds.push(eq(catalogItems.category, input.category));
    if (input.availableOnly) conds.push(eq(catalogItems.isAvailable, true));
    if (input.sku) conds.push(eq(catalogItems.sku, input.sku));
    if (input.q) {
      const qOr = input.q.trim();
      const pat = persianSearchPatternStr(qOr);
      const skuLike = `%${qOr.replace(/[%_]/g, "")}%`;
      conds.push(sql`(${catalogItems.name} REGEXP ${pat} OR ${catalogItems.category} REGEXP ${pat} OR COALESCE(${catalogItems.sku}, '') LIKE ${skuLike})`);
    }
    const rows = await getDb().select().from(catalogItems).where(and(...conds)).orderBy(catalogItems.id);
    const canSeeCost = hasPerm(tctx, "finance.view") || hasPerm(tctx, "catalog.manage");
    return rows.map((r) => ({ ...r, cost: canSeeCost ? r.cost : null, costMasked: !canSeeCost }));
  }),

  createCatalogItem: tenantMutation(
    z.object({
      ...tenantInputBase,
      name: z.string().min(2).max(200),
      sku: z.string().max(64).optional(),
      category: z.string().max(120).default("عمومی"),
      kind: z.string().optional(),
      price: z.number().int().min(0),
      cost: z.number().int().min(0).default(0),
      durationMinutes: z.number().int().min(0).max(3000).default(0),
      stockQty: z.number().int().min(0).default(0),
      reorderPoint: z.number().int().min(0).default(0),
      unit: z.string().max(24).optional(),
      supplierId: z.number().int().positive().optional().nullable(),
    }),
    "catalog.manage",
    async ({ input, tctx }) => {
      if (input.supplierId) {
        const sup = (await getDb().select({ id: suppliers.id }).from(suppliers).where(and(eq(suppliers.id, input.supplierId), eq(suppliers.orgId, tctx.org.id))).limit(1))[0];
        if (!sup) throw new TRPCError({ code: "BAD_REQUEST", message: "تأمین‌کننده انتخاب‌شده متعلق به این سازمان نیست." });
      }
      const res = await getDb().insert(catalogItems).values({
        orgId: tctx.org.id,
        sku: input.sku?.trim() || null,
        name: input.name,
        category: input.category,
        kind: input.kind || tctx.template.catalogKind,
        price: input.price,
        cost: input.cost,
        durationMinutes: input.durationMinutes,
        stockQty: input.stockQty,
        reorderPoint: input.reorderPoint,
        unit: input.unit || (tctx.template.catalogKind === "product" ? "عدد" : "خدمت"),
        supplierId: input.supplierId ?? null,
        isAvailable: true,
      });
      const id = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      await audit(tctx, "catalog.create", "catalog", id, `افزودن مورد جدید به ${tctx.template.catalogNoun}: «${input.name}»`);
      return { ok: true as const, id };
    },
  ),

  updateCatalogItem: tenantMutation(
    z.object({
      ...tenantInputBase,
      id: z.number().int().positive(),
      name: z.string().min(2).max(200).optional(),
      sku: z.string().max(64).optional(),
      category: z.string().optional(),
      price: z.number().int().min(0).optional(),
      cost: z.number().int().min(0).optional(),
      durationMinutes: z.number().int().min(0).optional(),
      reorderPoint: z.number().int().min(0).optional(),
      isAvailable: z.boolean().optional(),
      popularity: z.number().int().optional(),
    }),
    "catalog.manage",
    async ({ input, tctx }) => {
      const patch: Partial<typeof catalogItems.$inferInsert> = { updatedAt: new Date() };
      if (input.name !== undefined) patch.name = input.name;
      if (input.sku !== undefined) patch.sku = input.sku.trim() || null;
      if (input.category !== undefined) patch.category = input.category;
      if (input.price !== undefined) patch.price = input.price;
      if (input.cost !== undefined) patch.cost = input.cost;
      if (input.durationMinutes !== undefined) patch.durationMinutes = input.durationMinutes;
      if (input.reorderPoint !== undefined) patch.reorderPoint = input.reorderPoint;
      if (input.isAvailable !== undefined) patch.isAvailable = input.isAvailable;
      if (input.popularity !== undefined) patch.popularity = input.popularity;
      await getDb().update(catalogItems).set(patch).where(and(eq(catalogItems.id, input.id), eq(catalogItems.orgId, tctx.org.id)));
      return { ok: true as const };
    },
  ),

  listInventory: tenantQuery(z.object({ ...tenantInputBase }), "inventory.view", async ({ tctx }) => {
    const db = getDb();
    const items = await db.select().from(catalogItems).where(eq(catalogItems.orgId, tctx.org.id)).orderBy(catalogItems.stockQty);
    const sups = await db.select().from(suppliers).where(eq(suppliers.orgId, tctx.org.id));
    const movs = await db.select().from(inventoryMovements).where(eq(inventoryMovements.orgId, tctx.org.id)).orderBy(desc(inventoryMovements.id)).limit(100);
    return { items, suppliers: sups, movements: movs };
  }),

  adjustInventory: tenantMutation(z.object({ ...tenantInputBase, catalogItemId: z.number().int().positive(), delta: z.number().int(), reason: z.string().min(2).max(200) }), "inventory.manage", async ({ input, tctx }) => {
    const db = getDb();
    const item = (await db.select().from(catalogItems).where(and(eq(catalogItems.id, input.catalogItemId), eq(catalogItems.orgId, tctx.org.id))).limit(1))[0];
    if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "کالا یافت نشد." });
    const curQty = item.stockQty ?? 0;
    const newQty = curQty + input.delta;
    if (newQty < 0) throw new TRPCError({ code: "BAD_REQUEST", message: `موجودی انبار کافی نیست؛ موجودی فعلی «${item.name}» ${toFaDigits(curQty)} عدد است و امکان خروج بیشتر وجود ندارد.` });
    await db.update(catalogItems).set({ stockQty: newQty, updatedAt: new Date() }).where(eq(catalogItems.id, item.id));
    await db.insert(inventoryMovements).values({ orgId: tctx.org.id, catalogItemId: item.id, delta: input.delta, reason: input.reason, balanceAfter: newQty, createdByMemberId: tctx.member.id });
    await audit(tctx, "inventory.adjust", "catalog", item.id, `تغییر موجودی «${item.name}» به مقدار ${input.delta} (${input.reason})`);
    return { ok: true as const, balanceAfter: newQty };
  }),

  createSupplier: tenantMutation(z.object({ ...tenantInputBase, name: z.string().min(2), phone: z.string().min(8), contactName: z.string().optional(), category: z.string().optional(), leadTimeDays: z.number().int().min(0).default(3) }), "inventory.manage", async ({ input, tctx }) => {
    await getDb().insert(suppliers).values({ orgId: tctx.org.id, name: input.name, phone: input.phone, contactName: input.contactName || null, category: input.category || null, leadTimeDays: input.leadTimeDays });
    return { ok: true as const };
  }),

  // ORDERS (prices always looked up server-side)
  listOrders: tenantQuery(z.object({ ...tenantInputBase, status: z.string().optional(), kind: z.string().optional(), q: z.string().optional(), from: z.string().optional(), to: z.string().optional(), limit: z.number().int().min(1).max(500).default(150) }), "orders.view", async ({ input, tctx }) => {
    const conds: SQL[] = [eq(orders.orgId, tctx.org.id)];
    if (input.status && input.status !== "all") conds.push(eq(orders.status, input.status));
    if (input.kind && input.kind !== "all") conds.push(eq(orders.kind, input.kind));
    if (input.q && input.q.trim()) {
      const pat = persianSearchPatternStr(input.q);
      conds.push(sql`(${orders.orderNumber} REGEXP ${pat} OR COALESCE(${orders.customerName}, '') REGEXP ${pat} OR COALESCE(${orders.tableLabel}, '') REGEXP ${pat})`);
    }
    if (input.from) conds.push(gte(orders.createdAt, new Date(input.from)));
    if (input.to) conds.push(lte(orders.createdAt, new Date(input.to)));
    return getDb().select().from(orders).where(and(...conds)).orderBy(desc(orders.id)).limit(input.limit);
  }),

  createOrder: tenantMutation(
    z.object({
      ...tenantInputBase,
      customerId: z.number().int().positive().optional().nullable(),
      items: z.array(z.object({ catalogItemId: z.number().int().positive(), qty: z.number().int().min(1).max(500), addonText: z.string().optional() })).min(1),
      discount: z.number().int().min(0).default(0),
      tableLabel: z.string().max(64).optional(),
      kind: z.string().default("dinein"),
      paymentMethod: z.string().default("cash"),
      notes: z.string().max(500).optional(),
      completeImmediately: z.boolean().default(false),
    }),
    "orders.manage",
    async ({ input, tctx }) => {
      const db = getDb();
      const ids = input.items.map((i) => i.catalogItemId);
      const dbItems = await db.select().from(catalogItems).where(and(eq(catalogItems.orgId, tctx.org.id), inArray(catalogItems.id, ids)));
      const itemMap = new Map(dbItems.map((d) => [d.id, d]));
      for (const line of input.items) {
        const found = itemMap.get(line.catalogItemId);
        if (!found) throw new TRPCError({ code: "BAD_REQUEST", message: "یکی از اقلام سفارش در این کسب‌وکار وجود ندارد." });
        if (!found.isAvailable) throw new TRPCError({ code: "BAD_REQUEST", message: `مورد «${found.name}» موقتاً غیرفعال است و قابل سفارش نیست.` });
      }
      let customerName: string | null = null;
      if (input.customerId) {
        const c = (await db.select().from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
        if (!c) throw new TRPCError({ code: "BAD_REQUEST", message: "مشتری انتخاب‌شده در این سازمان ثبت نشده است." });
        customerName = c.name;
      }

      const lines: OrderLine[] = input.items.map((i) => {
        const d = itemMap.get(i.catalogItemId)!;
        return { catalogItemId: d.id, name: d.name, qty: i.qty, unitPrice: d.price, unitCost: d.cost ?? 0, addonText: i.addonText };
      });
      const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
      if (input.discount >= subtotal) throw new TRPCError({ code: "BAD_REQUEST", message: "مبلغ تخفیف نمی‌تواند بیشتر یا مساوی جمع کل سفارش باشد." });
      const total = subtotal - input.discount;
      const costTotal = lines.reduce((s, l) => s + l.qty * (l.unitCost ?? 0), 0);
      const orderNumber = `ORD-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 9)}`;

      const ins = await db.insert(orders).values({
        orgId: tctx.org.id,
        orderNumber,
        kind: input.kind,
        status: "pending",
        paymentStatus: "unpaid",
        customerId: input.customerId ?? null,
        customerName: customerName ?? "مشتری حضوری",
        assignedToMemberId: tctx.member.id,
        tableLabel: input.tableLabel || null,
        subtotal,
        discount: input.discount,
        total,
        costTotal,
        notes: input.notes || null,
        items: lines,
        paidAt: null,
        completedAt: null,
        source: "manual",
      });
      const orderId = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);

      let celebrations: unknown[] = [];
      if (input.completeImmediately) {
        celebrations = await finalizeOrderCompletion(tctx, orderId);
      }
      await audit(tctx, "order.create", "order", orderId, `ثبت سفارش ${orderNumber} به مبلغ ${toFaDigits(total)} تومان`);
      return { ok: true as const, id: orderId, orderNumber, total, celebrations };
    },
  ),

  updateOrderStatus: tenantMutation(z.object({ ...tenantInputBase, orderId: z.number().int().positive(), status: z.enum(["pending", "preparing", "served", "completed", "cancelled", "refunded"]) }), "orders.manage", async ({ input, tctx }) => {
    const db = getDb();
    const o = (await db.select().from(orders).where(and(eq(orders.id, input.orderId), eq(orders.orgId, tctx.org.id))).limit(1))[0];
    if (!o) throw new TRPCError({ code: "NOT_FOUND", message: "سفارش یافت نشد." });
    let celebrations: unknown[] = [];
    if (input.status === "completed" && o.status !== "completed") {
      celebrations = await finalizeOrderCompletion(tctx, o.id);
    } else if (input.status === "refunded") {
      if (o.status !== "completed") throw new TRPCError({ code: "BAD_REQUEST", message: "فقط سفارش‌های تکمیل‌شده قابل مرجوع کردن هستند." });
      await db.update(orders).set({ status: "refunded", paymentStatus: "refunded", updatedAt: new Date() }).where(and(eq(orders.id, o.id), eq(orders.orgId, tctx.org.id), eq(orders.status, "completed")));
      for (const line of (o.items ?? []) as OrderLine[]) {
        if (!line.catalogItemId) continue;
        const it = (await db.select().from(catalogItems).where(and(eq(catalogItems.id, line.catalogItemId), eq(catalogItems.orgId, tctx.org.id))).limit(1))[0];
        if (!it || it.kind !== "product") continue;
        await db.update(catalogItems).set({ stockQty: sql`${catalogItems.stockQty} + ${line.qty}`, updatedAt: new Date() }).where(and(eq(catalogItems.id, it.id), eq(catalogItems.orgId, tctx.org.id)));
        await db.insert(inventoryMovements).values({ orgId: tctx.org.id, catalogItemId: it.id, delta: line.qty, reason: `مرجوعی سفارش ${o.orderNumber}`, balanceAfter: (it.stockQty ?? 0) + line.qty, createdByMemberId: tctx.member.id });
      }
      await audit(tctx, "order.refund", "order", o.id, `مرجوعی سفارش ${o.orderNumber} و بازگشت موجودی به انبار`);
    } else if (input.status === "cancelled") {
      await db.update(orders).set({ status: "cancelled", paymentStatus: "cancelled", updatedAt: new Date() }).where(and(eq(orders.id, o.id), eq(orders.orgId, tctx.org.id)));
    } else {
      await db.update(orders).set({ status: input.status, updatedAt: new Date() }).where(and(eq(orders.id, o.id), eq(orders.orgId, tctx.org.id)));
    }
    return { ok: true as const, celebrations };
  }),

  closeTableOrder: tenantMutation(z.object({ ...tenantInputBase, tableLabel: z.string().min(1) }), "orders.manage", async ({ input, tctx }) => {
    const db = getDb();
    const openOrders = await db.select().from(orders).where(and(eq(orders.orgId, tctx.org.id), eq(orders.tableLabel, input.tableLabel), inArray(orders.status, ["pending", "preparing", "served"])));
    const celebrationsAll: unknown[] = [];
    for (const o of openOrders) {
      const c = await finalizeOrderCompletion(tctx, o.id);
      celebrationsAll.push(...c);
    }
    return { ok: true as const, closedCount: openOrders.length, celebrations: celebrationsAll };
  }),

  tablesState: tenantQuery(z.object({ ...tenantInputBase }), "orders.view", async ({ tctx }) => {
    const db = getDb();
    const totalTables = 12;
    const openOrders = await db.select().from(orders).where(and(eq(orders.orgId, tctx.org.id), inArray(orders.status, ["pending", "preparing", "served"]), sql`${orders.tableLabel} IS NOT NULL`));
    const resBookings = await db.select().from(bookings).where(and(eq(bookings.orgId, tctx.org.id), gte(bookings.scheduledAt, tehranDayStart()), lte(bookings.scheduledAt, new Date(tehranDayStart().getTime() + 86400000)), eq(bookings.status, "scheduled")));
    const tables = [];
    for (let n = 1; n <= totalTables; n++) {
      const label = `میز ${toFaDigits(n)}`;
      const related = openOrders.filter((o) => o.tableLabel === label || o.tableLabel === `میز ${n}`);
      const todayRes = resBookings.filter((b) => b.resourceLabel === label || b.resourceLabel === `میز ${n}`);
      const state = related.length > 0 ? "occupied" : todayRes.length > 0 ? "reserved" : "available";
      tables.push({
        label,
        state,
        openOrders: related,
        openTotal: related.reduce((s, o) => s + o.total, 0),
        reservations: todayRes.map((b) => ({ id: b.id, customerName: b.customerName, time: b.scheduledAt, partySize: b.partySize })),
        capacity: n % 3 === 0 ? 6 : n % 2 === 0 ? 4 : 2,
      });
    }
    return tables;
  }),

  // BOOKINGS (with server-side overlap protection)
  listBookings: tenantQuery(z.object({ ...tenantInputBase, from: z.string().optional(), to: z.string().optional(), staffMemberId: z.number().int().optional(), status: z.string().optional(), kind: z.string().optional() }), "bookings.view", async ({ input, tctx }) => {
    const conds: SQL[] = [eq(bookings.orgId, tctx.org.id)];
    if (input.from) conds.push(gte(bookings.scheduledAt, new Date(input.from)));
    if (input.to) conds.push(lte(bookings.scheduledAt, new Date(input.to)));
    if (input.staffMemberId) conds.push(eq(bookings.staffMemberId, input.staffMemberId));
    if (input.status && input.status !== "all") conds.push(eq(bookings.status, input.status));
    if (input.kind) conds.push(eq(bookings.kind, input.kind));
    return getDb().select().from(bookings).where(and(...conds)).orderBy(bookings.scheduledAt).limit(300);
  }),

  createBooking: tenantMutation(
    z.object({
      ...tenantInputBase,
      customerId: z.number().int().positive().optional().nullable(),
      customerName: z.string().min(2).optional(),
      customerPhone: z.string().optional(),
      staffMemberId: z.number().int().positive(),
      catalogItemId: z.number().int().positive().optional().nullable(),
      propertyId: z.number().int().positive().optional().nullable(),
      scheduledAt: z.string().datetime(),
      durationMinutes: z.number().int().min(10).max(720).optional(),
      partySize: z.number().int().min(1).max(50).default(1),
      resourceLabel: z.string().max(64).optional(),
      amount: z.number().int().min(0).optional(),
      notes: z.string().max(500).optional(),
    }),
    "bookings.manage",
    async ({ input, tctx }) => {
      const { id } = await insertBookingChecked(tctx, input);
      return { ok: true as const, id };
    },
  ),

  updateBookingStatus: tenantMutation(z.object({ ...tenantInputBase, bookingId: z.number().int().positive(), status: z.enum(["scheduled", "confirmed", "completed", "cancelled", "no_show"]), recordPayment: z.boolean().optional(), paymentMethod: z.string().optional() }), "bookings.manage", async ({ input, tctx }) => {
    const db = getDb();
    const b = (await db.select().from(bookings).where(and(eq(bookings.id, input.bookingId), eq(bookings.orgId, tctx.org.id))).limit(1))[0];
    if (!b) throw new TRPCError({ code: "NOT_FOUND", message: "نوبت/رزرو یافت نشد." });
    await db.update(bookings).set({ status: input.status, updatedAt: new Date() }).where(and(eq(bookings.id, b.id), eq(bookings.orgId, tctx.org.id)));
    let celebrations: unknown[] = [];
    if (input.status === "completed" && b.status !== "completed") {
      const mId = b.staffMemberId ?? tctx.member.id;
      const r = await emitBusinessEvent(tctx, { eventType: "booking_completed", eventKey: `booking.completed:${b.id}`, memberId: mId, payload: { bookingId: b.id, customerId: b.customerId, customerName: b.customerName }, reasonLabel: `تکمیل نوبت «${b.customerName}»` });
      celebrations = r.celebrations;
      if (b.customerId) {
        await db.update(customers).set({ lastVisitAt: new Date(), visitCount: sql`${customers.visitCount} + 1`, updatedAt: new Date() }).where(and(eq(customers.id, b.customerId), eq(customers.orgId, tctx.org.id)));
      }
    }
    if (input.recordPayment && (input.status === "completed" || input.status === "confirmed")) {
      const pr = await recordBookingPaymentInternal(tctx, input.bookingId, undefined, input.paymentMethod || "card");
      celebrations = [...celebrations, ...pr.celebrations];
      return { ok: true as const, celebrations, paymentRecorded: pr.amount };
    }
    return { ok: true as const, celebrations };
  }),

  recordBookingPayment: tenantMutation(
    z.object({ ...tenantInputBase, bookingId: z.number().int().positive(), amount: z.number().int().min(1000).optional(), paymentMethod: z.string().max(32).default("card") }),
    undefined,
    async ({ input, tctx }) => {
      requireAnyPerm(tctx, ["bookings.manage", "finance.manage"]);
      return recordBookingPaymentInternal(tctx, input.bookingId, input.amount, input.paymentMethod);
    },
  ),

  repeatBooking: tenantMutation(z.object({ ...tenantInputBase, bookingId: z.number().int().positive(), daysLater: z.number().int().min(1).max(90).default(7) }), "bookings.manage", async ({ input, tctx }) => {
    const db = getDb();
    const b = (await db.select().from(bookings).where(and(eq(bookings.id, input.bookingId), eq(bookings.orgId, tctx.org.id))).limit(1))[0];
    if (!b) throw new TRPCError({ code: "NOT_FOUND", message: "نوبت مبنا یافت نشد." });
    const baseStart = addDays(b.scheduledAt, input.daysLater);
    const dur = b.durationMinutes || 45;
    // Find first non-overlapping slot within +/- 3 hours of desired time
    for (let offsetMin = 0; offsetMin <= 180; offsetMin += 30) {
      for (const sign of [1, -1]) {
        if (sign === -1 && offsetMin === 0) continue;
        const s = new Date(baseStart.getTime() + sign * offsetMin * 60000);
        try {
          const { id } = await insertBookingChecked(tctx, {
            customerId: b.customerId,
            customerName: b.customerName,
            customerPhone: b.customerPhone || undefined,
            staffMemberId: b.staffMemberId ?? tctx.member.id,
            catalogItemId: b.catalogItemId,
            propertyId: b.propertyId,
            scheduledAt: s.toISOString(),
            durationMinutes: dur,
            partySize: b.partySize,
            resourceLabel: b.resourceLabel || undefined,
            amount: b.amount,
            notes: `تکرار خودکار نوبت قبلی (${b.customerName})`,
          });
          return { ok: true as const, id, scheduledAt: s, shiftedByMinutes: sign * offsetMin };
        } catch (err) {
          if (err instanceof TRPCError && err.code === "CONFLICT") continue;
          throw err;
        }
      }
    }
    throw new TRPCError({ code: "CONFLICT", message: "در روز موردنظر ظرفیت خالی نزدیک به ساعت قبلی یافت نشد. لطفاً ساعت دیگری انتخاب کنید." });
  }),

  // PROPERTIES + MATCHING
  listProperties: tenantQuery(z.object({ ...tenantInputBase, transactionType: z.string().optional(), district: z.string().optional(), status: z.string().optional(), q: z.string().optional() }), "properties.view", async ({ input, tctx }) => {
    const conds: SQL[] = [eq(properties.orgId, tctx.org.id)];
    if (input.transactionType && input.transactionType !== "all") conds.push(eq(properties.transactionType, input.transactionType));
    if (input.district) conds.push(eq(properties.district, input.district));
    if (input.status && input.status !== "all") conds.push(eq(properties.status, input.status));
    if (input.q) {
      const pat = persianSearchPatternStr(input.q);
      conds.push(sql`(${properties.title} REGEXP ${pat} OR ${properties.code} REGEXP ${pat} OR COALESCE(${properties.district}, '') REGEXP ${pat})`);
    }
    return getDb().select().from(properties).where(and(...conds)).orderBy(desc(properties.id));
  }),

  createProperty: tenantMutation(
    z.object({
      ...tenantInputBase,
      title: z.string().min(3).max(250),
      propertyType: z.string().default("apartment"),
      transactionType: z.enum(["sale", "rent"]).default("sale"),
      city: z.string().default("تهران"),
      district: z.string().min(1),
      address: z.string().optional(),
      areaSqm: z.number().int().min(10).max(50000),
      rooms: z.number().int().min(0).max(20).default(2),
      yearBuilt: z.number().int().min(1300).max(1450).default(1402),
      floor: z.number().int().optional(),
      price: z.number().int().min(0).default(0),
      deposit: z.number().int().min(0).default(0),
      rent: z.number().int().min(0).default(0),
      amenities: z.array(z.string()).default([]),
      ownerCustomerId: z.number().int().positive().optional().nullable(),
      description: z.string().max(2000).optional(),
    }),
    "properties.manage",
    async ({ input, tctx }) => {
      if (input.transactionType === "sale" && input.price <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "برای فایل فروش، قیمت فروش باید بیشتر از صفر باشد." });
      if (input.transactionType === "rent" && input.rent <= 0 && input.deposit <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "برای فایل رهن و اجاره، حداقل مبلغ ودیعه یا اجاره باید وارد شود." });
      if (input.ownerCustomerId) {
        const oc = (await getDb().select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.ownerCustomerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
        if (!oc) throw new TRPCError({ code: "BAD_REQUEST", message: "مالک انتخاب‌شده در مشتریان این سازمان ثبت نشده است." });
      }
      const res = await getDb().insert(properties).values({
        orgId: tctx.org.id,
        code: `FL-${Math.floor(1000 + Math.random() * 9000)}`,
        title: input.title,
        propertyType: input.propertyType,
        transactionType: input.transactionType,
        status: "available",
        city: input.city,
        district: input.district,
        address: input.address || null,
        areaSqm: input.areaSqm,
        rooms: input.rooms,
        yearBuilt: input.yearBuilt,
        floor: input.floor ?? 1,
        price: input.price,
        deposit: input.deposit,
        rent: input.rent,
        amenities: input.amenities,
        ownerCustomerId: input.ownerCustomerId ?? null,
        assignedAgentMemberId: tctx.member.id,
        description: input.description || null,
      });
      const id = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      await audit(tctx, "property.create", "property", id, `ثبت فایل ملکی «${input.title}»`);
      return { ok: true as const, id };
    },
  ),

  updatePropertyStatus: tenantMutation(z.object({ ...tenantInputBase, propertyId: z.number().int().positive(), status: z.enum(["available", "reserved", "sold", "rented", "archived"]) }), "properties.manage", async ({ input, tctx }) => {
    await getDb().update(properties).set({ status: input.status, updatedAt: new Date() }).where(and(eq(properties.id, input.propertyId), eq(properties.orgId, tctx.org.id)));
    return { ok: true as const };
  }),

  matchProperties: tenantQuery(z.object({ ...tenantInputBase, customerId: z.number().int().positive() }), "properties.view", async ({ input, tctx }) => {
    const db = getDb();
    const id = tctx.org.id;
    const cust = (await db.select().from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, id), isNull(customers.deletedAt))).limit(1))[0];
    if (!cust) throw new TRPCError({ code: "NOT_FOUND", message: "مشتری یافت نشد." });
    const cd = (cust.customData ?? {}) as Record<string, unknown>;
    const openDeals = await db.select({ value: deals.value }).from(deals).where(and(eq(deals.orgId, id), eq(deals.customerId, cust.id), sql`${deals.stage} NOT IN ('won','lost')`)).limit(5);
    const dealVal = openDeals.length ? Math.max(...openDeals.map((d) => d.value)) : 0;

    const reqBudgetMin = Number(cd.budgetMin ?? 0) || (dealVal ? Math.round(dealVal * 0.7) : 0);
    const reqBudgetMax = Number(cd.budgetMax ?? 0) || (dealVal ? Math.round(dealVal * 1.3) : 0);
    const reqDistrict = String(cd.preferredDistrict || "");
    const reqArea = Number(cd.minArea ?? 0);
    const reqRooms = Number(cd.rooms ?? 0);

    const props = await db.select().from(properties).where(and(eq(properties.orgId, id), inArray(properties.status, ["available", "reserved"])));
    const results = props
      .map((p) => {
        let score = 0;
        const reasons: string[] = [];
        const effectiveCost = p.transactionType === "sale" ? p.price : p.deposit + p.rent * 12;
        const reqEffectiveMax = p.transactionType === "sale" ? reqBudgetMax : reqBudgetMax;
        const reqEffectiveMin = reqBudgetMin;

        if (reqEffectiveMax > 0) {
          if (effectiveCost >= reqEffectiveMin * 0.75 && effectiveCost <= reqEffectiveMax) {
            score += 40;
            reasons.push("قیمت دقیقاً در بازه بودجه مشتری قرار دارد");
          } else if (effectiveCost <= reqEffectiveMax * 1.15) {
            score += 24;
            reasons.push("قیمت نزدیک به سقف بودجه (تا ۱۵٪ بالاتر)");
          } else if (effectiveCost <= reqEffectiveMax * 1.3) {
            score += 10;
            reasons.push("کمی بالاتر از بودجه اعلام‌شده");
          }
        } else {
          score += 20;
          reasons.push("بودجه دقیق ثبت نشده؛ امتیاز پایه تطابق");
        }

        if (reqDistrict) {
          if (p.district === reqDistrict) {
            score += 25;
            reasons.push(`واقع در منطقه مدنظر مشتری (${p.district})`);
          } else if (p.city === cust.city) {
            score += 8;
            reasons.push(`در همان شهر (${p.city}) اما منطقه متفاوت`);
          }
        } else {
          score += 15;
        }

        if (reqArea > 0) {
          if (p.areaSqm >= reqArea) {
            score += 20;
            reasons.push(`متراژ ${toFaDigits(p.areaSqm)} متری پاسخگوی نیاز حداقلی مشتری است`);
          } else if (p.areaSqm >= reqArea * 0.85) {
            score += 10;
            reasons.push("متراژ کمی کمتر از خواسته (کمتر از ۱۵٪)");
          }
        } else {
          score += 15;
        }

        if (reqRooms > 0) {
          if (p.rooms === reqRooms) {
            score += 15;
            reasons.push(`تعداد اتاق (${toFaDigits(p.rooms)}) دقیقاً مطابق خواسته`);
          } else if (p.rooms === reqRooms + 1) {
            score += 7;
            reasons.push("یک اتاق بیشتر از حداقل درخواستی");
          }
        } else {
          score += 10;
        }

        score = Math.min(100, Math.round(score));
        return { property: p, score, reasons, fitLabel: score >= 80 ? "تطابق عالی" : score >= 55 ? "تطابق خوب" : "قابل بررسی" };
      })
      .sort((a, b) => b.score - a.score);

    return { customer: cust, criteria: { reqBudgetMin, reqBudgetMax, reqDistrict, reqArea, reqRooms }, matches: results };
  }),

  // CONTRACTS & COMMISSIONS
  listContracts: tenantQuery(z.object({ ...tenantInputBase, status: z.string().optional() }), "contracts.view", async ({ input, tctx }) => {
    const conds: SQL[] = [eq(contracts.orgId, tctx.org.id)];
    if (input.status && input.status !== "all") conds.push(eq(contracts.status, input.status));
    return getDb().select().from(contracts).where(and(...conds)).orderBy(desc(contracts.id));
  }),

  createContract: tenantMutation(
    z.object({
      ...tenantInputBase,
      title: z.string().min(2),
      kind: z.string().default("service"),
      customerId: z.number().int().positive().optional().nullable(),
      propertyId: z.number().int().positive().optional().nullable(),
      agentMemberId: z.number().int().positive(),
      value: z.number().int().min(1),
      commissionRate: z.number().int().min(0).max(10000).default(250),
      startsAt: z.string().datetime().optional(),
      endsAt: z.string().datetime(),
      notes: z.string().optional(),
    }),
    "contracts.manage",
    async ({ input, tctx }) => {
      const db = getDb();
      if (input.customerId) {
        const c = (await db.select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
        if (!c) throw new TRPCError({ code: "BAD_REQUEST", message: "مشتری قرارداد متعلق به این سازمان نیست." });
      }
      if (input.propertyId) {
        const pr = (await db.select({ id: properties.id }).from(properties).where(and(eq(properties.id, input.propertyId), eq(properties.orgId, tctx.org.id))).limit(1))[0];
        if (!pr) throw new TRPCError({ code: "BAD_REQUEST", message: "فایل ملکی قرارداد متعلق به این سازمان نیست." });
      }
      const agentM = (await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.id, input.agentMemberId), eq(memberships.orgId, tctx.org.id))).limit(1))[0];
      if (!agentM) throw new TRPCError({ code: "BAD_REQUEST", message: "کارشناس/مشاور قرارداد عضو این سازمان نیست." });
      const commissionAmount = Math.round((input.value * input.commissionRate) / 10000);
      const res = await getDb().insert(contracts).values({
        orgId: tctx.org.id,
        contractNumber: `CT-${Math.floor(10000 + Math.random() * 89999)}`,
        kind: input.kind,
        title: input.title,
        customerId: input.customerId ?? null,
        propertyId: input.propertyId ?? null,
        agentMemberId: input.agentMemberId,
        value: input.value,
        commissionRate: input.commissionRate,
        commissionAmount,
        status: "active",
        startsAt: input.startsAt ? new Date(input.startsAt) : new Date(),
        endsAt: new Date(input.endsAt),
        signedAt: new Date(),
        notes: input.notes || null,
      });
      const id = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      await audit(tctx, "contract.create", "contract", id, `ثبت قرارداد «${input.title}» با ارزش ${toFaDigits(input.value)} تومان`);
      return { ok: true as const, id };
    },
  ),

  updateContractStatus: tenantMutation(
    z.object({ ...tenantInputBase, contractId: z.number().int().positive(), status: z.enum(["active", "completed", "cancelled", "expired"]) }),
    "contracts.manage",
    async ({ input, tctx }) => {
      const db = getDb();
      const c = (await db.select().from(contracts).where(and(eq(contracts.id, input.contractId), eq(contracts.orgId, tctx.org.id))).limit(1))[0];
      if (!c) throw new TRPCError({ code: "NOT_FOUND", message: "قرارداد یافت نشد." });
      await db.update(contracts).set({ status: input.status, updatedAt: new Date() }).where(and(eq(contracts.id, c.id), eq(contracts.orgId, tctx.org.id)));
      await audit(tctx, "contract.status", "contract", c.id, `تغییر وضعیت قرارداد «${c.title}» به ${input.status}`);
      return { ok: true as const };
    },
  ),

  commissionsSummary: tenantQuery(z.object({ ...tenantInputBase }), "contracts.view", async ({ tctx }) => {
    const rows = await getDb().select().from(contracts).where(and(eq(contracts.orgId, tctx.org.id), eq(contracts.status, "active")));
    const byAgent = new Map<number, { memberId: number; contractCount: number; totalValue: number; totalCommission: number }>();
    for (const c of rows) {
      const aid = c.agentMemberId ?? tctx.member.id;
      const cur = byAgent.get(aid) ?? { memberId: aid, contractCount: 0, totalValue: 0, totalCommission: 0 };
      cur.contractCount++;
      cur.totalValue += c.value;
      cur.totalCommission += c.commissionAmount;
      byAgent.set(aid, cur);
    }
    return Array.from(byAgent.values()).sort((a, b) => b.totalCommission - a.totalCommission);
  }),

  // PROJECTS
  listProjects: tenantQuery(z.object({ ...tenantInputBase, status: z.string().optional(), kind: z.string().optional() }), undefined, async ({ input, tctx }) => {
    if (!canViewProjects(tctx)) requirePerm(tctx, tctx.template.medicalPrivacy ? "medical.view" : "projects.view");
    const conds: SQL[] = [eq(projects.orgId, tctx.org.id)];
    if (input.status && input.status !== "all") conds.push(eq(projects.status, input.status));
    if (input.kind && input.kind !== "all") conds.push(eq(projects.kind, input.kind));
    return getDb().select().from(projects).where(and(...conds)).orderBy(desc(projects.id));
  }),

  createProject: tenantMutation(
    z.object({
      ...tenantInputBase,
      title: z.string().min(2).max(250),
      kind: z.string().optional(),
      customerId: z.number().int().positive().optional().nullable(),
      ownerMemberId: z.number().int().positive().optional(),
      status: z.string().optional(),
      priority: z.string().default("medium"),
      budget: z.number().int().min(0).default(0),
      cost: z.number().int().min(0).default(0),
      dueAt: z.string().datetime().optional(),
      attrs: z.record(z.string(), z.unknown()).default({}),
    }),
    undefined,
    async ({ input, tctx }) => {
      if (!canManageProjects(tctx)) requirePerm(tctx, tctx.template.medicalPrivacy ? "medical.manage" : "projects.manage");
      const cust = input.customerId ? (await getDb().select({ name: customers.name }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id))).limit(1))[0] : null;
      const res = await getDb().insert(projects).values({
        orgId: tctx.org.id,
        code: `PRJ-${Math.floor(1000 + Math.random() * 8999)}`,
        kind: input.kind || tctx.template.projectKind,
        title: input.title,
        customerId: input.customerId ?? null,
        customerName: cust?.name ?? null,
        ownerMemberId: input.ownerMemberId ?? tctx.member.id,
        status: input.status || tctx.template.projectStatuses[0]?.key || "new",
        priority: input.priority,
        budget: input.budget,
        cost: input.cost,
        progress: 0,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        attrs: input.attrs,
      });
      const id = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      return { ok: true as const, id };
    },
  ),

  updateProject: tenantMutation(z.object({ ...tenantInputBase, projectId: z.number().int().positive(), status: z.string().optional(), progress: z.number().int().min(0).max(100).optional(), cost: z.number().int().min(0).optional(), attrs: z.record(z.string(), z.unknown()).optional() }), undefined, async ({ input, tctx }) => {
    if (!canManageProjects(tctx)) requirePerm(tctx, tctx.template.medicalPrivacy ? "medical.manage" : "projects.manage");
    const db = getDb();
    const p = (await db.select().from(projects).where(and(eq(projects.id, input.projectId), eq(projects.orgId, tctx.org.id))).limit(1))[0];
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "پروژه یافت نشد." });
    const lastStatus = tctx.template.projectStatuses[tctx.template.projectStatuses.length - 1]?.key;
    const patch: Partial<typeof projects.$inferInsert> = { updatedAt: new Date() };
    if (input.status) patch.status = input.status;
    if (input.progress !== undefined) patch.progress = input.progress;
    if (input.cost !== undefined) patch.cost = input.cost;
    if (input.attrs) patch.attrs = { ...((p.attrs ?? {}) as Record<string, unknown>), ...input.attrs };
    const isNowCompleted = (input.status && input.status === lastStatus) || input.progress === 100;
    if (isNowCompleted && p.completedAt === null) {
      patch.completedAt = new Date();
      patch.progress = 100;
    }
    await db.update(projects).set(patch).where(and(eq(projects.id, p.id), eq(projects.orgId, tctx.org.id)));
    let celebrations: unknown[] = [];
    if (isNowCompleted && p.completedAt === null) {
      const r = await emitBusinessEvent(tctx, { eventType: "project_completed", eventKey: `project.completed:${p.id}`, memberId: p.ownerMemberId ?? tctx.member.id, value: p.budget, payload: { projectId: p.id, projectTitle: p.title, customerId: p.customerId }, reasonLabel: `تکمیل پروژه «${p.title}»` });
      celebrations = r.celebrations;
    }
    return { ok: true as const, celebrations };
  }),

  logProjectTime: tenantMutation(
    z.object({ ...tenantInputBase, projectId: z.number().int().positive(), minutes: z.number().int().min(5).max(1440), note: z.string().max(300).optional() }),
    undefined,
    async ({ input, tctx }) => {
      if (!canManageProjects(tctx)) requireAnyPerm(tctx, tctx.template.medicalPrivacy ? ["medical.manage"] : ["projects.manage", "tasks.manage"]);
      const db = getDb();
      const p = (await db.select().from(projects).where(and(eq(projects.id, input.projectId), eq(projects.orgId, tctx.org.id))).limit(1))[0];
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "پروژه یافت نشد." });
      const attrs = { ...((p.attrs ?? {}) as Record<string, unknown>) };
      const logs = Array.isArray(attrs.timeLogs) ? (attrs.timeLogs as Array<{ memberId: number; memberName: string; minutes: number; note: string; at: string }>) : [];
      const entry = { memberId: tctx.member.id, memberName: tctx.member.displayName, minutes: input.minutes, note: input.note || "", at: new Date().toISOString() };
      attrs.timeLogs = [entry, ...logs].slice(0, 500);
      const totalMinutes = Number(attrs.totalMinutes || 0) + input.minutes;
      attrs.totalMinutes = totalMinutes;
      await db.update(projects).set({ attrs, updatedAt: new Date() }).where(and(eq(projects.id, p.id), eq(projects.orgId, tctx.org.id)));
      await audit(tctx, "project.time_log", "project", p.id, `ثبت ${input.minutes} دقیقه زمان روی پروژه «${p.title}»`);
      return { ok: true as const, totalMinutes };
    },
  ),

  // FEEDBACK & LOYALTY
  listFeedback: tenantQuery(z.object({ ...tenantInputBase }), "crm.view", async ({ tctx }) => {
    return getDb().select().from(feedback).where(eq(feedback.orgId, tctx.org.id)).orderBy(desc(feedback.id)).limit(150);
  }),

  createFeedback: tenantMutation(z.object({ ...tenantInputBase, customerId: z.number().int().positive().optional().nullable(), customerName: z.string().optional(), rating: z.number().int().min(1).max(5), comment: z.string().min(2).max(1500), channel: z.string().default("manual") }), "crm.manage", async ({ input, tctx }) => {
    const db = getDb();
    const ins = await db.insert(feedback).values({ orgId: tctx.org.id, customerId: input.customerId ?? null, customerName: input.customerName || tctx.member.displayName, rating: input.rating, comment: input.comment, channel: input.channel, status: "new", relatedType: "general" });
    const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    let celebrations: unknown[] = [];
    if (input.rating === 5) {
      const r = await emitBusinessEvent(tctx, { eventType: "feedback_high", eventKey: `feedback.high:${id}`, memberId: tctx.member.id, payload: { feedbackId: id, rating: input.rating }, reasonLabel: "ثبت بازخورد ۵ ستاره مشتری" });
      celebrations = r.celebrations;
    }
    return { ok: true as const, id, celebrations };
  }),

  respondFeedback: tenantMutation(z.object({ ...tenantInputBase, feedbackId: z.number().int().positive(), response: z.string().min(2).max(1000) }), "crm.manage", async ({ input, tctx }) => {
    await getDb().update(feedback).set({ response: input.response, status: "answered", updatedAt: new Date() }).where(and(eq(feedback.id, input.feedbackId), eq(feedback.orgId, tctx.org.id)));
    return { ok: true as const };
  }),

  adjustLoyalty: tenantMutation(z.object({ ...tenantInputBase, customerId: z.number().int().positive(), pointsDelta: z.number().int(), reason: z.string().min(2).max(200) }), "crm.manage", async ({ input, tctx }) => {
    const db = getDb();
    const c = (await db.select().from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id))).limit(1))[0];
    if (!c) throw new TRPCError({ code: "NOT_FOUND", message: "مشتری یافت نشد." });
    const next = Math.max(0, c.loyaltyPoints + input.pointsDelta);
    await db.update(customers).set({ loyaltyPoints: next, updatedAt: new Date() }).where(and(eq(customers.id, c.id), eq(customers.orgId, tctx.org.id)));
    await db.insert(loyaltyTransactions).values({ orgId: tctx.org.id, customerId: c.id, pointsDelta: input.pointsDelta, balanceAfter: next, reason: input.reason, createdByMemberId: tctx.member.id });
    return { ok: true as const, balanceAfter: next };
  }),

  // PROMOTIONS & SHIFTS & BRANCHES
  listPromotions: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    requireAnyPerm(tctx, ["crm.view", "catalog.manage"]);
    return getDb().select().from(promotions).where(eq(promotions.orgId, tctx.org.id)).orderBy(desc(promotions.id));
  }),

  createPromotion: tenantMutation(z.object({ ...tenantInputBase, title: z.string().min(2), code: z.string().min(2).max(48), kind: z.string().default("percent"), discountPercent: z.number().int().min(0).max(100).default(0), discountAmount: z.number().int().min(0).default(0), maxUses: z.number().int().min(0).default(100), minOrderAmount: z.number().int().min(0).default(0), endsAt: z.string().datetime() }), undefined, async ({ input, tctx }) => {
    requireAnyPerm(tctx, ["crm.manage", "catalog.manage"]);
    await getDb().insert(promotions).values({ orgId: tctx.org.id, title: input.title, code: input.code.toUpperCase(), kind: input.kind, discountPercent: input.discountPercent, discountAmount: input.discountAmount, maxUses: input.maxUses, minOrderAmount: input.minOrderAmount, startsAt: new Date(), endsAt: new Date(input.endsAt), isActive: true });
    return { ok: true as const };
  }),

  listShifts: tenantQuery(z.object({ ...tenantInputBase, fromDate: z.string().optional(), toDate: z.string().optional() }), "team.view", async ({ input, tctx }) => {
    const conds: SQL[] = [eq(shifts.orgId, tctx.org.id)];
    if (input.fromDate) conds.push(gte(shifts.date, input.fromDate.slice(0, 10)));
    if (input.toDate) conds.push(lte(shifts.date, input.toDate.slice(0, 10)));
    const rows = await getDb().select().from(shifts).where(and(...conds)).orderBy(shifts.date).limit(400);
    const mIds = Array.from(new Set(rows.map((r) => r.memberId)));
    const ms = mIds.length ? await getDb().select({ id: memberships.id, displayName: memberships.displayName, jobRoleLabel: memberships.jobRoleLabel }).from(memberships).where(and(eq(memberships.orgId, tctx.org.id), inArray(memberships.id, mIds))) : [];
    const mMap = new Map(ms.map((m) => [m.id, m]));
    return rows.map((r) => ({ ...r, memberName: mMap.get(r.memberId)?.displayName ?? `عضو #${r.memberId}`, memberRoleLabel: mMap.get(r.memberId)?.jobRoleLabel ?? "" }));
  }),

  saveShift: tenantMutation(z.object({ ...tenantInputBase, shiftId: z.number().int().positive().optional(), memberId: z.number().int().positive(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), startTime: z.string().regex(/^\d{2}:\d{2}$/), endTime: z.string().regex(/^\d{2}:\d{2}$/), branchName: z.string().optional(), roleLabel: z.string().optional() }), "team.manage", async ({ input, tctx }) => {
    const db = getDb();
    const m = (await db.select({ id: memberships.id, jobRoleLabel: memberships.jobRoleLabel }).from(memberships).where(and(eq(memberships.id, input.memberId), eq(memberships.orgId, tctx.org.id))).limit(1))[0];
    if (!m) throw new TRPCError({ code: "BAD_REQUEST", message: "عضو انتخاب‌شده برای شیفت متعلق به این سازمان نیست." });
    if (input.shiftId) {
      await db.update(shifts).set({ memberId: input.memberId, date: input.date, startTime: input.startTime, endTime: input.endTime, branchName: input.branchName || null, roleLabel: input.roleLabel || m.jobRoleLabel || null }).where(and(eq(shifts.id, input.shiftId), eq(shifts.orgId, tctx.org.id)));
      return { ok: true as const, id: input.shiftId };
    }
    const ins = await db.insert(shifts).values({ orgId: tctx.org.id, memberId: input.memberId, date: input.date, startTime: input.startTime, endTime: input.endTime, branchName: input.branchName || null, roleLabel: input.roleLabel || m.jobRoleLabel || null, status: "scheduled" });
    const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    await audit(tctx, "shift.create", "shift", id, `ثبت شیفت کاری در تاریخ ${input.date}`);
    return { ok: true as const, id };
  }),

  updateShiftAttendance: tenantMutation(
    z.object({ ...tenantInputBase, shiftId: z.number().int().positive(), action: z.enum(["check_in", "check_out", "present", "absent", "leave", "scheduled"]) }),
    undefined,
    async ({ input, tctx }) => {
      const db = getDb();
      const sh = (await db.select().from(shifts).where(and(eq(shifts.id, input.shiftId), eq(shifts.orgId, tctx.org.id))).limit(1))[0];
      if (!sh) throw new TRPCError({ code: "NOT_FOUND", message: "شیفت کاری یافت نشد." });
      if (!hasPerm(tctx, "team.manage") && sh.memberId !== tctx.member.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "فقط مدیر تیم یا خود عضو شیفت می‌تواند وضعیت حضور این شیفت را ثبت کند." });
      }
      const now = new Date();
      const patch: Partial<typeof shifts.$inferInsert> = {};
      if (input.action === "check_in") { patch.status = "checked_in"; patch.checkInAt = now; }
      else if (input.action === "check_out") { patch.status = "completed"; patch.checkOutAt = now; if (!sh.checkInAt) patch.checkInAt = now; }
      else if (input.action === "present") { patch.status = "present"; if (!sh.checkInAt) patch.checkInAt = now; }
      else if (input.action === "absent") { patch.status = "absent"; }
      else if (input.action === "leave") { patch.status = "leave"; }
      else { patch.status = "scheduled"; patch.checkInAt = null; patch.checkOutAt = null; }
      await db.update(shifts).set(patch).where(and(eq(shifts.id, sh.id), eq(shifts.orgId, tctx.org.id)));
      await audit(tctx, "shift.attendance", "shift", sh.id, `ثبت وضعیت حضور شیفت به ${input.action}`);
      return { ok: true as const };
    },
  ),

  // STRICT MEDICAL CARE NOTES — isolated from CRM 360 & general activities
  listMedicalNotes: tenantQuery(z.object({ ...tenantInputBase, customerId: z.number().int().positive().optional() }), "medical.view", async ({ input, tctx }) => {
    requirePerm(tctx, "medical.view");
    const conds: SQL[] = [eq(activities.orgId, tctx.org.id), eq(activities.type, MEDICAL_NOTE_TYPE)];
    if (input.customerId) {
      const c = (await getDb().select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id))).limit(1))[0];
      if (!c) throw new TRPCError({ code: "NOT_FOUND", message: "مراجع موردنظر در این سازمان یافت نشد." });
      conds.push(eq(activities.customerId, input.customerId));
    }
    return getDb().select().from(activities).where(and(...conds)).orderBy(desc(activities.createdAt)).limit(100);
  }),

  createMedicalNote: tenantMutation(z.object({ ...tenantInputBase, customerId: z.number().int().positive(), noteType: z.enum(["care_followup", "reception_clinical_handoff", "post_care_instruction"]).default("care_followup"), summary: z.string().min(4).max(2000) }), "medical.manage", async ({ input, tctx }) => {
    requirePerm(tctx, "medical.manage");
    const cust = (await getDb().select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt))).limit(1))[0];
    if (!cust) throw new TRPCError({ code: "BAD_REQUEST", message: "مراجع انتخاب‌شده متعلق به این سازمان نیست." });
    const labels = { care_followup: "یادداشت پیگیری مراقبتی تخصصی", reception_clinical_handoff: "شرح‌حال اداری برای ارجاع پزشک", post_care_instruction: "توصیه مراقبت پس از مراجعه" };
    await getDb().insert(activities).values({
      orgId: tctx.org.id,
      customerId: input.customerId,
      type: MEDICAL_NOTE_TYPE,
      title: `${labels[input.noteType]} — ${new Date().toISOString().slice(0, 10)}`,
      body: input.summary,
      outcome: "ثبت محرمانه در پرونده مراقبتی جداگانه",
      createdByMemberId: tctx.member.id,
      createdByName: tctx.member.displayName,
    });
    await audit(tctx, "medical.note_create", "clinical_note", input.customerId, "ثبت یادداشت مراقبتی محرمانه (جدا از CRM عمومی)");
    return { ok: true as const };
  }),

});

async function insertBookingChecked(
  tctx: import("../lib-local/tenant").TenantCtx,
  input: {
    customerId?: number | null;
    customerName?: string;
    customerPhone?: string;
    staffMemberId: number;
    catalogItemId?: number | null;
    propertyId?: number | null;
    scheduledAt: string;
    durationMinutes?: number;
    partySize?: number;
    resourceLabel?: string;
    amount?: number;
    notes?: string;
  },
): Promise<{ id: number }> {
  const db = getDb();
  const orgId = tctx.org.id;
  const staffRows = await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.id, input.staffMemberId)));
  if (!staffRows[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "کارشناس/مسئول نوبت انتخاب‌شده عضو فعال این سازمان نیست." });

  let cName = input.customerName || "";
  let cPhone = input.customerPhone || null;
  if (input.customerId) {
    const c = (await db.select().from(customers).where(and(eq(customers.id, input.customerId), eq(customers.orgId, orgId), isNull(customers.deletedAt))).limit(1))[0];
    if (!c) throw new TRPCError({ code: "BAD_REQUEST", message: "مشتری انتخاب‌شده در این سازمان ثبت نشده است." });
    cName = c.name;
    cPhone = c.phone;
  }
  if (input.propertyId) {
    const prop = (await db.select({ id: properties.id }).from(properties).where(and(eq(properties.id, input.propertyId), eq(properties.orgId, orgId))).limit(1))[0];
    if (!prop) throw new TRPCError({ code: "BAD_REQUEST", message: "فایل ملکی انتخاب‌شده متعلق به این سازمان نیست." });
  }
  if (!cName || cName.length < 2) throw new TRPCError({ code: "BAD_REQUEST", message: "نام مشتری یا مراجع برای ثبت نوبت الزامی است." });

  let duration = input.durationMinutes;
  let amount = input.amount ?? 0;
  if (input.catalogItemId) {
    const item = (await db.select().from(catalogItems).where(and(eq(catalogItems.id, input.catalogItemId), eq(catalogItems.orgId, orgId))).limit(1))[0];
    if (!item) throw new TRPCError({ code: "BAD_REQUEST", message: "خدمت/مورد انتخاب‌شده معتبر نیست." });
    if (!duration) duration = item.durationMinutes || 45;
    if (!amount) amount = item.price;
  }
  duration = duration || 45;
  const start = new Date(input.scheduledAt);
  if (Number.isNaN(start.getTime())) throw new TRPCError({ code: "BAD_REQUEST", message: "زمان شروع نوبت معتبر نیست." });
  const end = addMinutes(start, duration);

  const dayStart = new Date(start.getTime() - 12 * 3600000);
  const dayEnd = new Date(start.getTime() + 24 * 3600000);
  const nearby = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.orgId, orgId), ne(bookings.status, "cancelled"), gte(bookings.scheduledAt, dayStart), lte(bookings.scheduledAt, dayEnd)));

  const conflict = nearby.find((b) => {
    if (b.staffMemberId !== input.staffMemberId) return false;
    const bEnd = b.endAt ? b.endAt.getTime() : b.scheduledAt.getTime() + (b.durationMinutes || 45) * 60000;
    return start.getTime() < bEnd && end.getTime() > b.scheduledAt.getTime();
  });
  if (conflict) {
    const hh = new Date(conflict.scheduledAt.getTime() + 3.5 * 3600000).toISOString().slice(11, 16);
    throw new TRPCError({ code: "CONFLICT", message: `تداخل زمانی: این کارشناس در بازه هم‌پوشان با نوبت «${conflict.customerName}» (ساعت ${hh}) مشغول است. لطفاً ساعت دیگری انتخاب کنید.` });
  }

  const res = await db.insert(bookings).values({
    orgId,
    kind: input.propertyId ? "property_visit" : tctx.template.bookingKind,
    customerId: input.customerId ?? null,
    customerName: cName,
    customerPhone: cPhone,
    staffMemberId: input.staffMemberId,
    propertyId: input.propertyId ?? null,
    catalogItemId: input.catalogItemId ?? null,
    resourceLabel: input.resourceLabel || null,
    scheduledAt: start,
    endAt: end,
    durationMinutes: duration,
    partySize: input.partySize ?? 1,
    status: "scheduled",
    notes: input.notes || null,
    amount,
  });
  const id = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);

  await audit(tctx, "booking.create", "booking", id, `ثبت نوبت/رزرو برای «${cName}»`);
  return { id };
}


async function finalizeOrderCompletion(tctx: import("../lib-local/tenant").TenantCtx, orderId: number): Promise<unknown[]> {
  const db = getDb();
  const orgId = tctx.org.id;
  const o = (await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.orgId, orgId))).limit(1))[0];
  if (!o || o.status === "completed" || o.status === "cancelled") return [];

  // Atomic compare-and-set claim prevents double completion, double stock deduction and double customer spend
  const claim = await db
    .update(orders)
    .set({ status: "completed", paymentStatus: "paid", paidAt: new Date(), completedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(orders.id, o.id), eq(orders.orgId, orgId), ne(orders.status, "completed"), ne(orders.status, "cancelled")));
  const claimedRows = Number((claim as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);
  if (claimedRows === 0) return [];

  // Deduct inventory atomically for product items
  const lines = (o.items ?? []) as OrderLine[];
  for (const line of lines) {
    if (!line.catalogItemId) continue;
    const item = (await db.select().from(catalogItems).where(and(eq(catalogItems.id, line.catalogItemId), eq(catalogItems.orgId, orgId))).limit(1))[0];
    if (!item || item.kind !== "product") continue;
    const upd = await db.update(catalogItems).set({ stockQty: sql`${catalogItems.stockQty} - ${line.qty}`, updatedAt: new Date() }).where(and(eq(catalogItems.id, item.id), gte(catalogItems.stockQty, line.qty)));
    const affected = Number((upd as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);
    if (affected > 0) {
      const fresh = (await db.select({ s: catalogItems.stockQty }).from(catalogItems).where(eq(catalogItems.id, item.id)).limit(1))[0];
      await db.insert(inventoryMovements).values({ orgId, catalogItemId: item.id, delta: -line.qty, reason: `فروش سفارش ${o.orderNumber}`, balanceAfter: fresh?.s ?? 0, createdByMemberId: tctx.member.id });
    } else {
      // Avoid negative stock: record zero-quantity note without allowing negative numbers
      await db.update(catalogItems).set({ stockQty: 0 }).where(eq(catalogItems.id, item.id));
    }
  }

  if (o.customerId) {
    const pts = Math.floor(o.total / 10000);
    await db
      .update(customers)
      .set({
        totalSpend: sql`${customers.totalSpend} + ${o.total}`,
        visitCount: sql`${customers.visitCount} + 1`,
        lastVisitAt: new Date(),
        loyaltyPoints: sql`${customers.loyaltyPoints} + ${pts}`,
        updatedAt: new Date(),
      })
      .where(and(eq(customers.id, o.customerId), eq(customers.orgId, orgId)));
    const c = (await db.select({ lp: customers.loyaltyPoints }).from(customers).where(eq(customers.id, o.customerId)).limit(1))[0];
    await db.insert(loyaltyTransactions).values({ orgId, customerId: o.customerId, pointsDelta: pts, balanceAfter: c?.lp ?? pts, reason: `خرید سفارش ${o.orderNumber}`, createdByMemberId: tctx.member.id });
  }

  const creditMember = o.assignedToMemberId ?? tctx.member.id;
  const r = await emitBusinessEvent(tctx, {
    eventType: "order_completed",
    eventKey: `order.completed:${o.id}`,
    memberId: creditMember,
    value: o.total,
    payload: { orderId: o.id, orderNumber: o.orderNumber, total: o.total, customerId: o.customerId, customerName: o.customerName },
    reasonLabel: `تکمیل سفارش ${o.orderNumber}`,
  });
  return r.celebrations;
}


function persianSearchPatternStr(q: string): string {
  return buildPattern(q);
}

async function recordBookingPaymentInternal(
  tctx: import("../lib-local/tenant").TenantCtx,
  bookingId: number,
  explicitAmount: number | undefined,
  paymentMethod: string,
): Promise<{ ok: true; amount: number; transactionId: number; alreadyPaid: boolean; celebrations: unknown[] }> {
  const db = getDb();
  const orgId = tctx.org.id;
  const b = (await db.select().from(bookings).where(and(eq(bookings.id, bookingId), eq(bookings.orgId, orgId))).limit(1))[0];
  if (!b) throw new TRPCError({ code: "NOT_FOUND", message: "نوبت یا رزرو موردنظر در این سازمان یافت نشد." });
  if (b.status === "cancelled" || b.status === "no_show") {
    throw new TRPCError({ code: "BAD_REQUEST", message: "برای نوبت لغوشده یا عدم حضور نمی‌توان پرداخت ثبت کرد." });
  }
  const existing = await db
    .select()
    .from(financeTransactions)
    .where(and(eq(financeTransactions.orgId, orgId), eq(financeTransactions.originType, "booking"), eq(financeTransactions.originId, b.id), eq(financeTransactions.status, "paid")))
    .limit(1);
  if (existing[0] || b.paymentStatus === "paid") {
    return { ok: true as const, amount: existing[0]?.amount ?? b.amount, transactionId: existing[0]?.id ?? 0, alreadyPaid: true, celebrations: [] };
  }
  let amount = explicitAmount ?? b.amount;
  if (!amount && b.catalogItemId) {
    const item = (await db.select({ price: catalogItems.price }).from(catalogItems).where(and(eq(catalogItems.id, b.catalogItemId), eq(catalogItems.orgId, orgId))).limit(1))[0];
    amount = item?.price ?? 0;
  }
  if (!amount || amount <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "مبلغ قابل پرداخت برای این نوبت صفر است؛ لطفاً مبلغ پرداخت را وارد کنید." });

  const invNo = `BK-${b.id}-${Date.now().toString().slice(-5)}`;
  const idem = `booking.pay:${b.id}`;
  let txId = 0;
  try {
    const ins = await db.insert(financeTransactions).values({
      orgId,
      type: "income",
      title: `دریافت بابت ${tctx.template.bookingNoun} — ${b.customerName}`,
      amount,
      category: "درآمد نوبت‌ها",
      paymentMethod,
      status: "paid",
      invoiceNumber: invNo,
      customerId: b.customerId,
      originType: "booking",
      originId: b.id,
      occurredAt: new Date(),
      createdByMemberId: tctx.member.id,
      idempotencyKey: idem,
    });
    txId = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      const ex = (await db.select().from(financeTransactions).where(and(eq(financeTransactions.orgId, orgId), eq(financeTransactions.idempotencyKey, idem))).limit(1))[0];
      return { ok: true as const, amount: ex?.amount ?? amount, transactionId: ex?.id ?? 0, alreadyPaid: true, celebrations: [] };
    }
    throw err;
  }

  await db.update(bookings).set({ paymentStatus: "paid", paidAt: new Date(), paymentMethod, updatedAt: new Date() }).where(and(eq(bookings.id, b.id), eq(bookings.orgId, orgId)));
  if (b.customerId) {
    await db.update(customers).set({ totalSpend: sql`${customers.totalSpend} + ${amount}`, updatedAt: new Date() }).where(and(eq(customers.id, b.customerId), eq(customers.orgId, orgId)));
  }
  await audit(tctx, "booking.payment", "booking", b.id, `ثبت پرداخت ${toFaDigits(amount)} تومانی برای «${b.customerName}»`);
  return { ok: true as const, amount, transactionId: txId, alreadyPaid: false, celebrations: [] };
}
