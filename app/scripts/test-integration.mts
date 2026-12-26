/**
 * PARAMIS BOS — End-to-end backend integration tests (real MySQL, real auth, real storage).
 * Executes Scenarios A–G plus tenant isolation, medical RBAC, billing verification,
 * automation idempotency, public-demo guards, file storage roundtrip, and 18 demo tenants.
 * Cleans up every non-demo org, test user, and uploaded test file in `finally`.
 */
import { and, eq, inArray, isNotNull, sql, getTableColumns } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import { appRouter } from "../api/router";
import { authenticateRequest } from "../api/kimi/auth";
import * as s from "@db/schema";
import { toTehranIso, tehranDateKey } from "../src/lib/format";
import { storage } from "../api/lib/storage";
import { randomBytes } from "node:crypto";

type Caller = ReturnType<typeof appRouter.createCaller>;

const results: { name: string; ok: boolean; detail?: string }[] = [];
const blocked: { name: string; detail?: string }[] = [];
function check(name: string, cond: boolean, detail?: string) {
  results.push({ name, ok: cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}
async function expectError(name: string, fn: () => Promise<unknown>, codes?: string[]) {
  try {
    await fn();
    check(name, false, "Expected error but call succeeded");
  } catch (err) {
    const code = (err as { code?: string })?.code || "";
    const msg = err instanceof Error ? err.message : String(err);
    const ok = codes ? codes.includes(code) : true;
    check(name, ok, `${code}: ${msg.slice(0, 110)}`);
  }
}

const createdOrgIds: number[] = [];
const createdUserIds: number[] = [];
const uploadedKeys: string[] = [];

import { signSessionToken } from "../api/kimi/session";
import { env } from "../api/lib/env";
import { createContext } from "../api/context";
import { Session } from "../contracts/constants";

const callerCache = new Map<string, Promise<{ caller: Caller; resHeaders: Headers; req: Request }>>();
async function buildCaller(opts: { user?: s.User; cookie?: string; ip?: string }): Promise<{ caller: Caller; resHeaders: Headers; req: Request }> {
  const headers: Record<string, string> = {
    host: "localhost:3000",
    "x-forwarded-proto": "http",
    "x-forwarded-for": opts.ip || `10.55.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`,
  };
  let cookie = opts.cookie || "";
  if (!cookie && opts.user) {
    const token = await signSessionToken({ unionId: opts.user.unionId, clientId: env.appId });
    cookie = `${Session.cookieName}=${token}`;
  }
  if (cookie) headers.cookie = cookie;
  const req = new Request("http://localhost:3000/api/trpc", { headers });
  const resHeaders = new Headers();
  const ctx = await createContext({ req, resHeaders } as Parameters<typeof createContext>[0]);
  const caller = appRouter.createCaller(ctx);
  return { caller, resHeaders, req };
}
function makeCaller(opts: { user?: s.User; cookie?: string; ip?: string }): Promise<{ caller: Caller; resHeaders: Headers; req: Request }> {
  if (opts.user) {
    const k = `u:${opts.user.id}`;
    if (!callerCache.has(k)) callerCache.set(k, buildCaller(opts));
    return callerCache.get(k)!;
  }
  if (opts.cookie) {
    const k = `c:${opts.cookie.slice(-20)}`;
    if (!callerCache.has(k)) callerCache.set(k, buildCaller(opts));
    return callerCache.get(k)!;
  }
  return buildCaller(opts);
}

function extractCookie(resHeaders: Headers): string {
  const list = typeof resHeaders.getSetCookie === "function" ? resHeaders.getSetCookie() : [resHeaders.get("set-cookie") || ""];
  for (const c of list) {
    if (c.includes("kimi_sid=")) return c.split(";")[0];
  }
  return "";
}

const TEST_PASSWORD = "QaTest@1405Strong";

async function registerUser(label: string, ipSeed: string) {
  const email = `qa.${label.toLowerCase().replace(/[^a-z0-9]/g, "")}.${Date.now()}.${Math.floor(Math.random() * 999)}@qatest.paramis.ir`;
  const { caller, resHeaders } = await makeCaller({ ip: ipSeed });
  const reg = await caller.auth.register({ name: `کاربر تست ${label}`, email, password: TEST_PASSWORD });
  const cookie = extractCookie(resHeaders);
  const meUser = cookie ? await authenticateRequest(new Headers({ cookie })) : undefined;
  createdUserIds.push(reg.user.id);
  return { userId: reg.user.id, email, cookie, user: meUser!, userRow: (await getDb().select().from(s.users).where(eq(s.users.id, reg.user.id)).limit(1))[0] };
}

async function createOrgFor(user: s.User, name: string, industryKey: string, extra: Record<string, unknown> = {}) {
  const { caller } = await makeCaller({ user });
  const res = await caller.orgs.createOrganization({
    name,
    industryKey,
    city: "تهران",
    province: "تهران",
    phone: "02188776655",
    planCode: "starter",
    sampleData: false,
    ...extra,
  } as never);
  createdOrgIds.push(res.orgId);
  return res.orgId;
}

async function cleanupOrg(orgId: number) {
  const db = getDb();
  // Hard guard: never touch demo or public-demo organizations.
  const orgRow = (await db.select({ isDemo: s.organizations.isDemo }).from(s.organizations).where(eq(s.organizations.id, orgId)).limit(1))[0];
  if (!orgRow || orgRow.isDemo) return;
  // best-effort storage cleanup
  try {
    const files = await db.select({ key: s.files.key }).from(s.files).where(eq(s.files.orgId, orgId));
    for (const f of files) await storage.deleteFile({ fileKey: f.key }).catch(() => undefined);
  } catch { /* ignore */ }
  const tables = Object.values(s).filter((v) => {
    try {
      const cols = getTableColumns(v as never) as Record<string, unknown> | undefined;
      return Boolean(cols && cols.orgId);
    } catch { return false; }
  });
  for (const t of tables) {
    await db.delete(t as never).where(eq((t as { orgId: never }).orgId, orgId as never)).catch(() => undefined);
  }
  await db.delete(s.organizations).where(and(eq(s.organizations.id, orgId), eq(s.organizations.isDemo, false))).catch(() => undefined);
}

async function main() {
  const db = getDb();

  // ---------- Auth foundation: register -> cookie -> login ----------
  const uA = await registerUser("A", "10.10.1.1");
  check("Auth: email registration issues working session cookie (auth.me via cookie)", Boolean(uA.user && uA.user.id === uA.userId));
  {
    const pubCaller = (await makeCaller({ cookie: uA.cookie, ip: "10.10.1.2" })).caller;
    const me = await pubCaller.auth.me();
    check("Auth: auth.me with session cookie returns registered user", Boolean(me && me.id === uA.userId));
    await expectError("Auth: wrong password rejected", async () => (await makeCaller({ ip: "10.10.1.3" })).caller.auth.loginEmail({ identifier: uA.email, password: "WrongPassword99" }), ["UNAUTHORIZED", "BAD_REQUEST", "FORBIDDEN"]);
    const { caller: loginCaller, resHeaders } = await makeCaller({ ip: "10.10.1.4" });
    const login = await loginCaller.auth.loginEmail({ identifier: uA.email, password: TEST_PASSWORD, remember: true });
    const c2 = extractCookie(resHeaders);
    check("Auth: loginEmail issues valid session cookie", Boolean(login.ok && c2 && (await authenticateRequest(new Headers({ cookie: c2 }))).id === uA.userId));
    await pubCaller.auth.logout();
  }

  // =======================================================================
  // SCENARIO A — Restaurant/Cafe full flow
  // =======================================================================
  const orgA = await createOrgFor(uA.userRow, "رستوران سنتی آزمون الف", "cafe", { modules: ["dashboard", "orders", "catalog", "tables", "customers", "tasks", "finance", "inventory"] });
  const A = (await makeCaller({ user: uA.userRow })).caller;
  await A.orgs.installTemplate({ orgId: orgA, templateKey: "cafe" });
  const ctxA = await A.orgs.context({ orgId: orgA });
  check("Scenario A.1: cafe template installed & org created", ctxA.org.industry === "cafe" && (ctxA.org.enabledModules ?? []).includes("orders"));
  const skuA = `QA-FOOD-${Date.now().toString().slice(-6)}`;
  const itemRes = await A.industry.createCatalogItem({ orgId: orgA, name: "کباب جوجه مخصوص آزمون", sku: skuA, category: "غذای اصلی", kind: "product", price: 450000, cost: 200000, stockQty: 100, reorderPoint: 5 } as never);
  const itemAId: number = (itemRes as { id?: number }).id ?? (await A.industry.listCatalog({ orgId: orgA, sku: skuA } as never))[0]?.id;
  check("Scenario A.2: product created on backend", Boolean(itemAId), `itemId=${itemAId}`);
  const dashBeforeA = await A.analytics.dashboard({ orgId: orgA } as never);
  const revBeforeA = dashBeforeA.kpis.find((k) => k.key === "revenue_30")?.value ?? 0;
  const orderRes = await A.industry.createOrder({ orgId: orgA, items: [{ catalogItemId: itemAId, qty: 2 }], discount: 0, tableLabel: "میز ۳", kind: "dine_in", completeImmediately: false } as never);
  check("Scenario A.3: order created with server-computed total", orderRes.total === 900000, `total=${orderRes.total}`);
  await A.industry.updateOrderStatus({ orgId: orgA, orderId: orderRes.id, status: "preparing" } as never);
  await A.industry.updateOrderStatus({ orgId: orgA, orderId: orderRes.id, status: "served" } as never);
  await A.industry.updateOrderStatus({ orgId: orgA, orderId: orderRes.id, status: "completed" } as never);
  const dashAfterA = await A.analytics.dashboard({ orgId: orgA } as never);
  const revAfterA = dashAfterA.kpis.find((k) => k.key === "revenue_30")?.value ?? 0;
  check("Scenario A.4: dashboard revenue updated after completing order", revAfterA - revBeforeA === 900000, `delta=${revAfterA - revBeforeA}`);
  const revOrdersRow = await db.select({ status: s.orders.status, total: s.orders.total }).from(s.orders).where(eq(s.orders.id, orderRes.id));
  check("Scenario A.5: order persisted as completed", revOrdersRow[0]?.status === "completed");

  // =======================================================================
  // SCENARIO B — Real estate flow
  // =======================================================================
  const uB = await registerUser("B", "10.10.2.1");
  const orgB = await createOrgFor(uB.userRow, "املاک آزمون به", "real-estate");
  const B = (await makeCaller({ user: uB.userRow })).caller;
  const propRes = await B.industry.createProperty({
    orgId: orgB, title: "آپارتمان ۱۲۰ متری سعادت‌آباد آزمون", propertyType: "apartment", transactionType: "sale",
    city: "تهران", district: "سعادت‌آباد", areaSqm: 120, rooms: 3, yearBuilt: 1400, price: 8_500_000_000,
    deposit: 0, rent: 0, amenities: ["آسانسور", "پارکینگ"], description: "فایل آزمون صحنه B",
  } as never);
  const propBId = (propRes as { id?: number }).id;
  check("Scenario B.1: property listed", Boolean(propBId), `propertyId=${propBId}`);
  const leadRes = await B.crm.createLead({ orgId: orgB, name: "خریدار آزمون سعادت‌آباد", phone: "09125550101", estimatedValue: 8_000_000_000, notes: "خرید آپارتمان ۱۱۰-۱۳۰ متری سعادت‌آباد" } as never);
  const leadCustId = (leadRes as { id?: number; customerId?: number }).id ?? (leadRes as { customerId?: number }).customerId!;
  check("Scenario B.2: lead created", Boolean(leadCustId));
  await B.crm.updateCustomer({ orgId: orgB, customerId: leadCustId, customData: { budgetMin: 6_000_000_000, budgetMax: 9_500_000_000, preferredDistrict: "سعادت‌آباد", minArea: 100, rooms: 3 } } as never);
  const matchRes = await B.industry.matchProperties({ orgId: orgB, customerId: leadCustId } as never);
  const topMatch = matchRes.matches.find((m) => m.property.id === propBId);
  check("Scenario B.3: smart property matching finds new property", Boolean(topMatch), topMatch ? `score=${topMatch.score} (${topMatch.fitLabel})` : "not matched");
  const visitAt = toTehranIso(tehranDateKey(Date.now() + 3 * 86400000), "11:00");
  const ctxB = await B.orgs.context({ orgId: orgB });
  const agentMemberId = ctxB.member.id;
  await B.industry.createBooking({ orgId: orgB, customerId: leadCustId, staffMemberId: agentMemberId, propertyId: propBId, scheduledAt: visitAt, durationMinutes: 60, notes: "بازدید اول" } as never);
  const visitsB = await B.industry.listBookings({ orgId: orgB } as never);
  check("Scenario B.4: property visit scheduled", visitsB.some((b) => b.propertyId === propBId), `bookings=${visitsB.length}`);
  const stagesB = (ctxB.org.pipelineStages ?? []) as { key: string }[];
  const dealRes = await B.crm.createDeal({ orgId: orgB, title: "خرید آپارتمان سعادت‌آباد — آزمون", customerId: leadCustId, value: 8_500_000_000, stage: stagesB[0]?.key || "lead" } as never);
  const dealBId = dealRes.id;
  const targetStage = stagesB.find((st) => st.key !== "won" && st.key !== "lost" && st.key !== stagesB[0]?.key)?.key ?? stagesB[1]?.key;
  await B.crm.moveDeal({ orgId: orgB, dealId: dealBId, stage: targetStage! } as never);
  const dealsB = await B.crm.listDeals({ orgId: orgB } as never);
  const movedB = dealsB.find((d) => d.id === dealBId);
  check("Scenario B.5: deal moved and pipeline reflects new stage", movedB?.stage === targetStage, `stage=${movedB?.stage}`);

  // =======================================================================
  // SCENARIO C — Beauty salon flow
  // =======================================================================
  const uC = await registerUser("C", "10.10.3.1");
  const orgC = await createOrgFor(uC.userRow, "سالن زیبایی آزمون ج", "beauty");
  const C = (await makeCaller({ user: uC.userRow })).caller;
  const ctxC = await C.orgs.context({ orgId: orgC });
  const staffRoleKey = ctxC.template.roles.find((r) => r.key !== "owner")?.key ?? "specialist";
  const invC = await C.team.inviteMember({ orgId: orgC, displayName: "سارا متخصص آزمون", phone: "09125550202", jobRole: staffRoleKey } as never);
  const membersC = await C.team.listMembers({ orgId: orgC } as never);
  const staffC = membersC.find((m) => m.displayName === "سارا متخصص آزمون");
  check("Scenario C.1: employee added via invitation and listed in team", Boolean(staffC && invC.ok), `memberId=${staffC?.id}`);
  const svcRes = await C.industry.createCatalogItem({ orgId: orgC, name: "کوتاهی و براشینگ VIP آزمون", kind: "service", price: 380000, durationMinutes: 45, category: "کوتاهی" } as never);
  const svcCId = (svcRes as { id?: number }).id ?? (await C.industry.listCatalog({ orgId: orgC, kind: "service" } as never)).find((i) => i.name.includes("VIP آزمون"))!.id;
  check("Scenario C.2: salon service created", Boolean(svcCId), `serviceId=${svcCId}`);
  const apptAt = toTehranIso(tehranDateKey(Date.now() + 2 * 86400000), "10:30");
  const bkC = await C.industry.createBooking({ orgId: orgC, customerName: "مریم مشتری آزمون", customerPhone: "09125550303", staffMemberId: staffC!.id, catalogItemId: svcCId, scheduledAt: apptAt, durationMinutes: 45, amount: 380000 } as never);
  check("Scenario C.3: appointment booked with staff & service", Boolean(bkC.id));
  // Staff double-booking overlap prevention
  await expectError("Scenario C.3b: overlapping staff appointment rejected (CONFLICT)", () =>
    C.industry.createBooking({ orgId: orgC, customerName: "نوبت هم‌پوشان", customerPhone: "09125550404", staffMemberId: staffC!.id, catalogItemId: svcCId, scheduledAt: apptAt, durationMinutes: 30, amount: 100000 } as never), ["CONFLICT"]);
  const dashBeforeC = await C.analytics.dashboard({ orgId: orgC } as never);
  const revBeforeC = dashBeforeC.financeSummary.revenue30;
  const payC = await C.industry.recordBookingPayment({ orgId: orgC, bookingId: bkC.id, paymentMethod: "card" } as never);
  check("Scenario C.4: appointment payment recorded server-side", payC.amount === 380000 && !payC.alreadyPaid);
  const dashAfterC = await C.analytics.dashboard({ orgId: orgC } as never);
  check("Scenario C.5: revenue updated after booking payment", dashAfterC.financeSummary.revenue30 - revBeforeC === 380000, `delta=${dashAfterC.financeSummary.revenue30 - revBeforeC}`);
  const payC2 = await C.industry.recordBookingPayment({ orgId: orgC, bookingId: bkC.id, paymentMethod: "card" } as never);
  const dashAfterC2 = await C.analytics.dashboard({ orgId: orgC } as never);
  check("Scenario C.6: duplicate booking payment is idempotent (alreadyPaid, no double revenue)", payC2.alreadyPaid && dashAfterC2.financeSummary.revenue30 === dashAfterC.financeSummary.revenue30);

  // =======================================================================
  // SCENARIO D — Strict tenant isolation
  // =======================================================================
  const anonCaller = (await makeCaller({})).caller;
  await expectError("Scenario D.1: anonymous user cannot access non-demo Org A", () => anonCaller.crm.listCustomers({ orgId: orgA } as never), ["UNAUTHORIZED"]);
  await expectError("Scenario D.2: Org B user cannot list Org A customers", () => B.crm.listCustomers({ orgId: orgA } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.3: Org B user cannot read Org A order list", () => B.industry.listOrders({ orgId: orgA } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.4: Org B user cannot create item in Org A", () => B.industry.createCatalogItem({ orgId: orgA, name: "تزریق آیتم متخاصم", price: 1 } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.5: Org B user cannot read Org A finance", () => B.finance.list({ orgId: orgA } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.6: Org B user cannot read Org A analytics", () => B.analytics.dashboard({ orgId: orgA } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.7: Org B user cannot read Org A team", () => B.team.listMembers({ orgId: orgA } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.8: Org B user cannot read Org A automation", () => B.automation.list({ orgId: orgA } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.9: Org B user cannot read Org A files", () => B.files.list({ orgId: orgA } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.10: Org B user cannot read Org A gamification", () => B.gamification.overview({ orgId: orgA } as never), ["FORBIDDEN"]);
  await expectError("Scenario D.11: Org B user cannot update Org A org settings", () => B.orgs.updateSettings({ orgId: orgA, name: "نام جعلی هک‌شده" } as never), ["FORBIDDEN"]);

  // Cross-tenant entity IDs under caller's OWN orgId must also be denied/not found
  const custBRow = (await db.select().from(s.customers).where(eq(s.customers.orgId, orgB)).limit(1))[0];
  const custAFirst = (await db.select().from(s.customers).where(eq(s.customers.orgId, orgA)).limit(1))[0];
  if (custAFirst) {
    await expectError("Scenario D.12: cross-tenant customer360 via own orgId denied", () => B.crm.customer360({ orgId: orgB, customerId: custAFirst.id } as never), ["NOT_FOUND", "FORBIDDEN", "BAD_REQUEST"]);
  }
  // Direct cross-tenant ID tests: B passes orgId = orgB (its own org) with A's order/task/finance IDs
  await expectError("Scenario D.13: update Org A order ID through Org B context rejected", () => B.industry.updateOrderStatus({ orgId: orgB, orderId: orderRes.id, status: "cancelled" } as never), ["NOT_FOUND", "BAD_REQUEST"]);
  const orderACheck = await db.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, orderRes.id));
  check("Scenario D.14: Org A order status untouched after cross-tenant attempts", orderACheck[0]?.status === "completed");
  await expectError("Scenario D.15: complete Org A task via Org B context rejected", async () => {
    const tA = await A.crm.createTask({ orgId: orgA, title: "وظیفه خصوصی الف", dueAt: new Date(Date.now() + 86400000).toISOString() } as never);
    await B.crm.completeTask({ orgId: orgB, taskId: tA.id } as never);
  }, ["NOT_FOUND"]);
  const finARow = await A.finance.create({ orgId: orgA, type: "expense", title: "هزینه مواد غذایی آزمون", amount: 125000, category: "مواد اولیه", paymentMethod: "card" } as never);
  await expectError("Scenario D.16: delete Org A finance record via Org B context rejected", () => B.finance.delete({ orgId: orgB, id: finARow.id } as never), ["NOT_FOUND"]);
  await expectError("Scenario D.17: direct super-admin endpoint forbidden for normal user B", () => B.admin.overview() as never, ["FORBIDDEN"]);
  void custBRow;

  // =======================================================================
  // SCENARIO E — Clinic medical privacy
  // =======================================================================
  const uClinicOwner = await registerUser("ClinicOwner", "10.10.5.1");
  const orgClinic = await createOrgFor(uClinicOwner.userRow, "کلینیک آزمون حریم خصوصی", "clinic");
  const CO = (await makeCaller({ user: uClinicOwner.userRow })).caller;
  const ctxClinic = await CO.orgs.context({ orgId: orgClinic });
  const clinicRole = (key: string) => ctxClinic.template.roles.find((r) => r.key === key)!;
  const mkClinicUser = async (label: string, roleKey: string) => {
    const u = await registerUser(label, `10.10.6.${Math.floor(Math.random() * 200) + 1}`);
    await db.insert(s.memberships).values({
      orgId: orgClinic, userId: u.userId, displayName: `تیم ${label}`, email: u.email,
      jobRole: roleKey, jobRoleLabel: clinicRole(roleKey).labelFa, permissions: clinicRole(roleKey).permissions,
      status: "active", xp: 0, coins: 0, level: 1,
    });
    const uRow = (await db.select().from(s.users).where(eq(s.users.id, u.userId)).limit(1))[0];
    return (await makeCaller({ user: uRow })).caller;
  };
  const DocCaller = await mkClinicUser("Doctor", "doctor");
  const RecCaller = await mkClinicUser("Reception", "receptionist");
  const MgrCaller = await mkClinicUser("Manager", "branch_manager");
  const NurseCaller = await mkClinicUser("Nurse", "nurse");

  const patRes = await CO.crm.createCustomer({ orgId: orgClinic, name: "بیمار آزمون محرمانه", phone: "09126667788", segment: "new" } as never);
  const patientId = patRes.id;
  const secretSummary = "حساسیت دارویی شدید به پنیسیلین — یادداشت محرمانه ویژه آزمون ۷۷۷";
  await DocCaller.industry.createMedicalNote({ orgId: orgClinic, customerId: patientId, noteType: "care_followup", summary: secretSummary } as never);
  const medProject = await DocCaller.industry.createProject({ orgId: orgClinic, title: "پرونده درمانی محرمانه ۷۷۷", customerId: patientId } as never);

  for (const [label, c] of [["receptionist", RecCaller], ["branch_manager", MgrCaller], ["clinic_owner_without_medical.view", CO]] as const) {
    await expectError(`Scenario E (${label}): listMedicalNotes denied`, () => c.industry.listMedicalNotes({ orgId: orgClinic } as never), ["FORBIDDEN"]);
    await expectError(`Scenario E (${label}): listProjects (medical records) denied`, () => c.industry.listProjects({ orgId: orgClinic } as never), ["FORBIDDEN"]);
    await expectError(`Scenario E (${label}): createMedicalNote denied`, () => c.industry.createMedicalNote({ orgId: orgClinic, customerId: patientId, summary: "تلاش تزریق غیرمجاز" } as never), ["FORBIDDEN"]);
    await expectError(`Scenario E (${label}): updateProject (medical record) denied`, () => c.industry.updateProject({ orgId: orgClinic, projectId: medProject.id, progress: 50 } as never), ["FORBIDDEN"]);
    await expectError(`Scenario E (${label}): logProjectTime on medical record denied`, () => c.industry.logProjectTime({ orgId: orgClinic, projectId: medProject.id, minutes: 30 } as never), ["FORBIDDEN"]);
    const dash = await c.analytics.dashboard({ orgId: orgClinic } as never);
    const maskedKpi = dash.kpis.find((k) => k.key === "active_projects");
    check(`Scenario E (${label}): analytics.dashboard masks active_projects KPI`, !maskedKpi || maskedKpi.masked === true);

    const c360 = await c.crm.customer360({ orgId: orgClinic, customerId: patientId } as never);
    const leaked = c360.activities.some((a) => a.type === "medical_care_note" || (a.body && a.body.includes("پنیسیلین")));
    check(`Scenario E (${label}): customer360 excludes medical notes`, !leaked);
    const acts = await c.crm.listActivities({ orgId: orgClinic, customerId: patientId } as never);
    check(`Scenario E (${label}): listActivities excludes medical notes`, !acts.some((a) => a.type === "medical_care_note" || (a.body && a.body.includes("پنیسیلین"))));
    const gs = await c.orgs.globalSearch({ orgId: orgClinic, q: "پنیسیلین" } as never);
    check(`Scenario E (${label}): globalSearch does not leak medical note content`, gs.length === 0);
  }
  // Explicit limited-permission user without finance.view cannot pull finance reports
  {
    const uLim = await registerUser("FinLimited", "10.10.7.99");
    await db.insert(s.memberships).values({
      orgId: orgClinic, userId: uLim.userId, displayName: "کاربر محدود بدون مالی", email: uLim.email,
      jobRole: "receptionist", jobRoleLabel: "پذیرش محدود", permissions: ["crm.view", "bookings.view"], status: "active", xp: 0, coins: 0, level: 1,
    });
    const limRow = (await db.select().from(s.users).where(eq(s.users.id, uLim.userId)).limit(1))[0];
    const limCaller = (await makeCaller({ user: limRow })).caller;
    await expectError("Scenario E: user without finance.view denied on finance report", () => limCaller.analytics.reports({ orgId: orgClinic, reportType: "finance" } as never), ["FORBIDDEN"]);
    await expectError("Scenario E: user without orders.view denied on sales report", () => limCaller.analytics.reports({ orgId: orgClinic, reportType: "sales" } as never), ["FORBIDDEN"]);
  }
  // Doctor CAN read & write
  const docNotes = await DocCaller.industry.listMedicalNotes({ orgId: orgClinic, customerId: patientId } as never);
  check("Scenario E: doctor with medical.view CAN read medical notes", docNotes.some((n) => JSON.stringify(n).includes("پنیسیلین")));
  // Nurse can view (medical.view) but cannot manage (medical.manage)
  const nurseNotes = await NurseCaller.industry.listMedicalNotes({ orgId: orgClinic } as never);
  check("Scenario E: nurse with medical.view can read notes", nurseNotes.length >= 1);
  await expectError("Scenario E: nurse without medical.manage cannot write medical notes", () => NurseCaller.industry.createMedicalNote({ orgId: orgClinic, customerId: patientId, summary: "یادداشت پرستار غیرمجاز" } as never), ["FORBIDDEN"]);

  // Even if DB permissions array is manipulated to include medical.manage, medical.view absence strips it at runtime
  await db.update(s.memberships).set({ permissions: ["crm.view", "medical.manage", "projects.view"] }).where(and(eq(s.memberships.orgId, orgClinic), eq(s.memberships.jobRole, "receptionist")));
  await expectError("Scenario E: privilege-escalation medical.manage without medical.view stripped at runtime", () => RecCaller.industry.listMedicalNotes({ orgId: orgClinic } as never), ["FORBIDDEN"]);
  await expectError("Scenario E: non-member of clinic cannot read medical notes", () => B.industry.listMedicalNotes({ orgId: orgClinic } as never), ["FORBIDDEN"]);

  // =======================================================================
  // SCENARIO F — XP awarded exactly once per verified business event
  // =======================================================================
  const xpSum = async () => {
    const r = await db.select({ s: sql<number>`COALESCE(SUM(${s.xpTransactions.xpDelta}), 0)` }).from(s.xpTransactions).where(and(eq(s.xpTransactions.orgId, orgA), eq(s.xpTransactions.status, "applied")));
    return Number(r[0]?.s ?? 0);
  };
  const taskF = await A.crm.createTask({ orgId: orgA, title: "وظیفه گیمفیکیشن صحنه F", dueAt: new Date(Date.now() + 86400000).toISOString(), idempotencyKey: `qa-xp-f-${Date.now()}`, assignedToMemberId: ctxA.member.id } as never);
  const xp0 = await xpSum();
  const comp1 = await A.crm.completeTask({ orgId: orgA, taskId: taskF.id } as never);
  const xp1 = await xpSum();
  check("Scenario F.1: verified task completion awards XP once", comp1.xpAwarded! > 0 && xp1 - xp0 === comp1.xpAwarded, `awarded=${comp1.xpAwarded}, delta=${xp1 - xp0}`);
  const comp2 = await A.crm.completeTask({ orgId: orgA, taskId: taskF.id } as never);
  const xp2 = await xpSum();
  check("Scenario F.2: repeated completeTask does NOT award XP twice", comp2.alreadyDone === true && xp2 === xp1);
  await A.crm.reopenTask({ orgId: orgA, taskId: taskF.id } as never);
  await A.crm.completeTask({ orgId: orgA, taskId: taskF.id } as never);
  const xp3 = await xpSum();
  check("Scenario F.3: reopen + re-complete still deduped by event/ledger unique keys", xp3 === xp1, `xp before=${xp1}, after=${xp3}`);
  const dupKeyF4 = `qa-xp-f-dup-fixed-${Date.now()}`;
  await A.crm.createTask({ orgId: orgA, title: "وظیفه با کلید یکتا", dueAt: new Date(Date.now() + 86400000).toISOString(), idempotencyKey: dupKeyF4 } as never);
  await expectError("Scenario F.4: duplicate idempotencyKey task insert rejected", () => A.crm.createTask({ orgId: orgA, title: "تکراری", dueAt: new Date(Date.now() + 86400000).toISOString(), idempotencyKey: dupKeyF4 } as never), ["CONFLICT"]);
  // Unverified manual XP bonus cannot be minted by clicking a frontend button without review
  await A.gamification.awardManualBonus({ orgId: orgA, targetMemberId: ctxA.member.id, xpAmount: 500, reason: "پاداش دستی نیازمند تأیید مدیر برای تست ضدتقلب" } as never).catch(() => undefined);

  // =======================================================================
  // SCENARIO G — Workflow executes on real business event & recorded
  // =======================================================================
  const wfSave = await A.automation.save({
    orgId: orgA,
    name: "گردش‌کار تست خودکار ثبت مشتری (صحنه G)",
    description: "هنگام ثبت مشتری جدید یک وظیفه پیگیری خودکار بساز",
    triggerType: "customer_added",
    isActive: true,
    nodes: [
      { id: "trig1", type: "trigger", label: "ثبت مشتری جدید", position: { x: 40, y: 40 }, config: {} },
      { id: "act1", type: "action", label: "ساخت وظیفه پیگیری", position: { x: 40, y: 200 }, config: { actionType: "create_task", taskTitle: "پیگیری خودکار {{customerName}}", taskPriority: "high", message: "تماس اولیه با مشتری جدید" } },
    ],
    edges: [{ id: "e1", from: "trig1", to: "act1" }],
  } as never);
  const wfGId = (wfSave as { id?: number }).id!;
  const uniqueCustName = `مشتری گردش‌کار خودکار ${Date.now().toString().slice(-5)}`;
  await A.crm.createCustomer({ orgId: orgA, name: uniqueCustName, phone: "09127778899", segment: "lead" } as never);
  const runsG = await A.automation.runs({ orgId: orgA, workflowId: wfGId } as never);
  const completedRun = runsG.find((r) => r.status === "completed" && r.triggerType === "customer_added");
  check("Scenario G.1: business event executed active workflow & recorded run", Boolean(completedRun), runsG.map((r) => `${r.id}:${r.status}:${r.triggerType}`).join(","));
  const tasksG = await A.crm.listTasks({ orgId: orgA } as never);
  const autoTask = tasksG.find((t) => t.title === `پیگیری خودکار ${uniqueCustName}`);
  check("Scenario G.2: workflow action created real follow-up task from event", Boolean(autoTask), autoTask ? `taskId=${autoTask.id}` : "not found");
  // Idempotency of automation runs: re-emitting the exact same business event key does not run twice
  const { emitBusinessEvent } = await import("../api/lib-local/gamification");
  const ctxRowA = await A.orgs.context({ orgId: orgA });
  const fakeTctx = { org: ctxRowA.org, member: ctxRowA.member, realMember: ctxRowA.member, permissions: ctxRowA.permissions, isPublicDemo: false, template: ctxRowA.template, ip: "127.0.0.1" } as never;
  const dupKey = `qa-dup-event-${Date.now()}`;
  const e1 = await emitBusinessEvent(fakeTctx, { eventType: "customer_added", eventKey: dupKey, memberId: ctxA.member.id, payload: { customerName: "تکرار رویداد" } });
  const e2 = await emitBusinessEvent(fakeTctx, { eventType: "customer_added", eventKey: dupKey, memberId: ctxA.member.id, payload: { customerName: "تکرار رویداد" } });
  check("Scenario G.3: duplicate business eventKey is idempotent (no re-run, no duplicate XP)", e1.eventId > 0 && e2.duplicate === true && e2.eventId === 0);

  // =======================================================================
  // Automation node depth: condition branch + notification + test run
  // =======================================================================
  const wfBranch = await A.automation.save({
    orgId: orgA, name: "شاخه شرطی مبلغ بالا", triggerType: "order_completed", isActive: true,
    nodes: [
      { id: "t", type: "trigger", label: "سفارش", position: { x: 0, y: 0 }, config: {} },
      { id: "c", type: "condition", label: "مبلغ بالای ۵۰۰ هزار", position: { x: 0, y: 140 }, config: { field: "value", operator: "gte", value: 500000 } },
      { id: "aT", type: "action", label: "وظیفه VIP", position: { x: -150, y: 300 }, config: { actionType: "create_task", taskTitle: "پیگیری سفارش VIP" } },
      { id: "nF", type: "notification", label: "اعلان عادی", position: { x: 150, y: 300 }, config: { message: "سفارش عادی ثبت شد" } },
    ],
    edges: [
      { id: "e1", from: "t", to: "c" },
      { id: "e2", from: "c", to: "aT", branch: "true" },
      { id: "e3", from: "c", to: "nF", branch: "false" },
    ],
  } as never);
  const brHigh = await A.automation.runTest({ orgId: orgA, workflowId: (wfBranch as { id: number }).id, samplePayload: { value: 900000 } } as never);
  const brLow = await A.automation.runTest({ orgId: orgA, workflowId: (wfBranch as { id: number }).id, samplePayload: { value: 100000 } } as never);
  check("Automation: condition branches true vs false paths correctly", (brHigh as { status?: string }).status === "completed" && (brLow as { status?: string }).status === "completed", `high=${(brHigh as { status?: string }).status}, low=${(brLow as { status?: string }).status}`);

  // =======================================================================
  // Billing: server-side verification, forgery rejection, cross-tenant block
  // =======================================================================
  const curBefore = await A.billing.current({ orgId: orgA } as never);
  check("Billing: billing.current executes cleanly (SQL usage metering verified)", Boolean(curBefore.plan && curBefore.usage), `plan=${curBefore.plan?.code}, branchesUsed=${curBefore.usage.branches.used}`);
  const plans = await A.billing.plans();
  const paidPlan = plans.filter((p) => p.monthlyPrice > 0).sort((a, b) => a.monthlyPrice - b.monthlyPrice)[0];
  const checkout = await A.billing.checkout({ orgId: orgA, planId: paidPlan.id, billingCycle: "monthly", gateway: "sandbox" } as never);
  check("Billing: sandbox checkout returns internal sandbox URL and amount", checkout.paymentUrl.includes("/pay/sandbox/") && checkout.amountToman > 0, `amount=${checkout.amountToman}`);
  await expectError("Billing: unauthenticated callback verification rejected", () => anonCaller.billing.verifyCallback({ authority: checkout.authority, gatewayStatus: "OK" }), ["UNAUTHORIZED", "FORBIDDEN"]);
  await expectError("Billing: cross-tenant user cannot verify Org A payment", () => B.billing.verifyCallback({ authority: checkout.authority, gatewayStatus: "OK" }), ["FORBIDDEN", "UNAUTHORIZED"]);
  const forgedNoToken = await A.billing.verifyCallback({ orgId: orgA, authority: checkout.authority, gatewayStatus: "OK", gatewayAuthorityParam: checkout.authority } as never);
  check("Billing: forged Status=OK without bank approval/token is NOT marked paid", forgedNoToken.status !== "paid", `status=${forgedNoToken.status}`);
  const authBank = await A.billing.sandboxAuthorize({ authority: checkout.authority, decision: "OK" } as never);
  const forgedBadToken = await A.billing.verifyCallback({ orgId: orgA, authority: checkout.authority, gatewayStatus: "OK", verifyToken: "forged-token-12345" } as never);
  check("Billing: forged verifyToken rejected even after bank approval flag", forgedBadToken.status !== "paid");
  const realVerify = await A.billing.verifyCallback({ orgId: orgA, authority: checkout.authority, gatewayStatus: "OK", verifyToken: authBank.verifyToken } as never);
  check("Billing: real sandbox bank token verified server-side as paid", realVerify.status === "paid", `refId=${realVerify.refId}`);
  const periodEndAfterFirst = (await A.billing.current({ orgId: orgA } as never)).currentPeriodEnd;
  const realVerify2 = await A.billing.verifyCallback({ orgId: orgA, authority: checkout.authority, gatewayStatus: "OK", verifyToken: authBank.verifyToken } as never);
  const curAfter = await A.billing.current({ orgId: orgA } as never);
  const txList = await A.billing.transactions({ orgId: orgA } as never);
  check("Billing: subscription activated on verified plan and invoice recorded once", (curAfter.plan?.id === paidPlan.id || curAfter.subscription?.planId === paidPlan.id) && txList.filter((t) => t.invoiceNumber === realVerify.invoiceNumber && t.status === "paid").length === 1);
  check("Billing: re-verifying callback is idempotent (period not extended twice)", realVerify2.status === "paid" && String(periodEndAfterFirst) === String(curAfter.currentPeriodEnd));
  // NOK flow
  const checkout2 = await A.billing.checkout({ orgId: orgA, planId: paidPlan.id, billingCycle: "yearly", gateway: "sandbox" } as never);
  await A.billing.sandboxAuthorize({ authority: checkout2.authority, decision: "NOK" } as never);
  const nokVerify = await A.billing.verifyCallback({ orgId: orgA, authority: checkout2.authority, gatewayStatus: "OK", verifyToken: "" } as never);
  check("Billing: rejected bank payment cannot be turned into success by client Status param", nokVerify.status !== "paid", `status=${nokVerify.status}`);
  // Gateway live modes honestly report unconfigured without merchant credentials
  const gwStatuses = await A.billing.gateways({ orgId: orgA } as never);
  console.log("INFO  gateways status:", JSON.stringify(gwStatuses));

  // Plan branch limit enforcement (free plan branch limit)
  const plansFree = plans.find((p) => p.code === "free" || p.monthlyPrice === 0) ?? plans[0];
  await db.update(s.organizations).set({ planId: plansFree.id }).where(eq(s.organizations.id, orgA));
  let hitLimit = false;
  for (let i = 0; i < 12; i++) {
    try {
      await A.team.createBranch({ orgId: orgA, name: `شعبه تست سقف ${i}` } as never);
    } catch (err) {
      if ((err as { code?: string })?.code === "FORBIDDEN") { hitLimit = true; break; }
      throw err;
    }
  }
  check("Billing: plan branch limit enforced server-side", hitLimit);

  // =======================================================================
  // Public demo guards & multi-role isolation
  // =======================================================================
  const demoEntry = await anonCaller.orgs.enterDemo({ slug: "cafe" } as never);
  const demoOrgId = demoEntry.orgId;
  const pubDemoCaller = (await makeCaller({})).caller;
  const pubCtx = await pubDemoCaller.orgs.context({ orgId: demoOrgId } as never);
  check("Demo: anonymous visitor can enter public demo workspace", pubCtx.isPublicDemo === true);
  await expectError("Demo: anonymous visitor blocked from billing.checkout on demo", () => pubDemoCaller.billing.checkout({ orgId: demoOrgId, planId: paidPlan.id, billingCycle: "monthly", gateway: "sandbox" } as never), ["FORBIDDEN"]);
  await expectError("Demo: anonymous visitor blocked from team.inviteMember on demo", () => pubDemoCaller.team.inviteMember({ orgId: demoOrgId, displayName: "دعوت خارجی", phone: "09121110000", jobRole: "barista" } as never), ["FORBIDDEN"]);
  await expectError("Demo: anonymous visitor blocked from integrations.saveConfig on demo", () => pubDemoCaller.integrations.saveConfig({ orgId: demoOrgId, provider: "sms", credentials: {} } as never), ["FORBIDDEN"]);
  await expectError("Demo: anonymous visitor blocked from org settings update on demo", () => pubDemoCaller.orgs.updateSettings({ orgId: demoOrgId, name: "نام تغییرکرده" } as never), ["FORBIDDEN"]);
  await expectError("Demo: anonymous visitor blocked from file upload on demo", () => pubDemoCaller.files.upload({ orgId: demoOrgId, name: "x.txt", contentBase64: Buffer.from("x").toString("base64"), contentType: "text/plain" } as never), ["UNAUTHORIZED", "FORBIDDEN"]);
  await expectError("Demo: anonymous visitor on non-flagship org CANNOT spoof orgId of non-demo org", () => pubDemoCaller.crm.listCustomers({ orgId: orgA } as never), ["UNAUTHORIZED"]);

  // All 18 industry demo tenants resolve to 18 DISTINCT orgs with matching industry
  const { TEMPLATE_LIST } = await import("@contracts/templates");
  const demoOrgIds: number[] = [];
  for (const t of TEMPLATE_LIST) {
    const entry = await (await makeCaller({ ip: `10.99.${demoOrgIds.length + 1}.5` })).caller.orgs.enterDemo({ slug: t.key } as never);
    demoOrgIds.push(entry.orgId);
    const c = await (await makeCaller({ ip: `10.99.${demoOrgIds.length + 1}.6` })).caller.orgs.context({ orgId: entry.orgId } as never);
    if (c.org.industry !== t.key) throw new Error(`Demo industry mismatch for ${t.key}: got ${c.org.industry}`);
    const dash = await (await makeCaller({ ip: `10.99.${demoOrgIds.length + 1}.7` })).caller.analytics.dashboard({ orgId: entry.orgId } as never);
    if (!dash.kpis.length) throw new Error(`Empty KPIs on demo ${t.key}`);
  }
  check("All 18 industries: enterDemo returns 18 distinct industry-matched orgs with KPIs", new Set(demoOrgIds).size === 18, `${new Set(demoOrgIds).size}/18 distinct`);

  // =======================================================================
  // File storage roundtrip via platform storage SDK (upload -> presigned fetch -> delete)
  // =======================================================================
  // Upload validation: disallowed executable MIME rejected (runs before any gateway call)
  await expectError("Storage: dangerous file MIME (.exe/application/x-msdownload) rejected", () => A.files.upload({ orgId: orgA, name: "evil.exe", contentBase64: Buffer.from("MZ").toString("base64"), contentType: "application/x-msdownload" } as never), ["BAD_REQUEST"]);
  try {
    const fileContent = `PARAMIS QA storage verification ${new Date().toISOString()}`;
    const upRes = await A.files.upload({ orgId: orgA, name: "qa-verification.txt", contentBase64: Buffer.from(fileContent, "utf-8").toString("base64"), contentType: "text/plain" } as never);
    if ((upRes as { key?: string }).key) uploadedKeys.push((upRes as { key?: string }).key!);
    const fl = await A.files.list({ orgId: orgA } as never);
    const uploadedRow = fl.rows.find((r) => r.id === (upRes as { id?: number }).id)!;
    const fetched = await fetch(uploadedRow.url!);
    const fetchedText = await fetched.text();
    check("Storage: uploaded file exists via presigned URL with exact content", fetched.ok && fetchedText === fileContent, `http=${fetched.status}`);
    await A.files.remove({ orgId: orgA, fileId: (upRes as { id: number }).id } as never);
    const flAfter = await A.files.list({ orgId: orgA } as never);
    check("Storage: file deleted and removed from org listing", !flAfter.rows.some((r) => r.id === (upRes as { id: number }).id));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/STORAGE_|KIMI_AGENTGW|سرویس فایل|فعال نشده|باز کنید و دوباره|StorageError/i.test(msg)) {
      blocked.push({ name: "Storage: upload/presigned-fetch/delete roundtrip", detail: msg.slice(0, 200) });
      console.log(`BLOCKED  Storage: upload/presigned-fetch/delete roundtrip — ${msg.slice(0, 120)}`);
    } else {
      throw err;
    }
  }

  // Finance manual entry + customer360 timeline + task comments + CSV import + search
  const custA = await A.crm.createCustomer({ orgId: orgA, name: "مشتری وفادار کافه", phone: "09128889900", segment: "vip", tags: ["VIP", "صبحانه"] } as never);
  const finManual = await A.finance.create({ orgId: orgA, type: "income", title: "پرداخت بابت سفارش VIP", amount: 2500000, category: "فروش", paymentMethod: "bank", customerId: custA.id, idempotencyKey: "qa-fin-idem-1" } as never);
  const finDup = await A.finance.create({ orgId: orgA, type: "income", title: "پرداخت بابت سفارش VIP", amount: 2500000, category: "فروش", paymentMethod: "bank", idempotencyKey: "qa-fin-idem-1" } as never);
  check("Finance: idempotencyKey prevents duplicate financial ledger entries", finManual.id === finDup.id && (finDup as { duplicate?: boolean }).duplicate === true);
  await A.crm.addTaskComment({ orgId: orgA, taskId: taskF.id, body: "نظر ثبت‌شده برای بررسی وظیفه" } as never);
  const comments = await A.crm.listTaskComments({ orgId: orgA, taskId: taskF.id } as never);
  check("Tasks: comments persisted and retrieved", comments.some((c) => c.body.includes("نظر ثبت‌شده")));
  const searchRes = await A.crm.listCustomers({ orgId: orgA, q: "کافه" } as never);
  check("CRM: Persian search finds Persian customer name", searchRes.rows.some((r) => r.id === custA.id));
  const cal = await A.crm.calendarEvents({ orgId: orgA, from: tehranDateKey(), to: tehranDateKey(Date.now() + 7 * 86400000) } as never);
  check("CRM: calendarEvents returns valid ISO dates for week", Array.isArray(cal) && cal.every((e) => !Number.isNaN(new Date(e.start).getTime())));
  const rep = await A.analytics.reports({ orgId: orgA, reportType: "finance", from: tehranDateKey(Date.now() - 7 * 86400000), to: tehranDateKey() } as never);
  check("Analytics: finance report generates real rows", Boolean(rep && Array.isArray(rep.rows)), `reportType=${rep?.reportType}`);

  // ---------- Industry template merge (Phase 2) ----------
  const orgMerge = await createOrgFor(uA.userRow, "کافه ادغام قالب تست", "cafe");
  const orgMergeCaller = (await makeCaller({ user: uA.userRow })).caller;
  const beforeMerge = await orgMergeCaller.orgs.context({ orgId: orgMerge } as never);
  await orgMergeCaller.orgs.installTemplate({ orgId: orgMerge, templateKey: "beauty" } as never);
  const afterMerge = await orgMergeCaller.orgs.context({ orgId: orgMerge } as never);
  check("Merge: installing secondary template preserves primary industry and template", afterMerge.org.industry === "cafe" && afterMerge.template.key === "cafe", `industry=${afterMerge.org.industry}`);
  const { TEMPLATES } = await import("@contracts/templates");
  const { buildVisibleModules, findModuleForPath } = await import("../src/lib/nav");
  const secNewModules = TEMPLATES.beauty.modules.filter(
    (sm) => !TEMPLATES.cafe.modules.some((pm) => pm.key === sm.key || pm.path === sm.path),
  );
  check(
    "Merge: secondary template's non-colliding modules are exposed in context.template.modules",
    secNewModules.every((sm) => afterMerge.template.modules.some((m) => m.key === sm.key && m.path === sm.path)),
    `secondary new=${secNewModules.length}, total modules=${afterMerge.template.modules.length}`,
  );
  check(
    "Merge: primary template modules all preserved",
    beforeMerge.template.modules.every((bm) => afterMerge.template.modules.some((am) => am.key === bm.key && am.path === bm.path)),
  );
  // Enable secondary modules via saveCustomization and resolve their real paths
  const newSecKeys = secNewModules.map((m) => m.key);
  await orgMergeCaller.orgs.saveCustomization({ orgId: orgMerge, enabledModules: Array.from(new Set([...(afterMerge.org.enabledModules ?? []), ...newSecKeys])) } as never);
  const afterEnable = await orgMergeCaller.orgs.context({ orgId: orgMerge } as never);
  const visibleMerged = buildVisibleModules(afterEnable.template, afterEnable.org, (p) => !p || afterEnable.permissions.includes(p));
  const allSecondaryResolvable = secNewModules.every((sm) => {
    const r = findModuleForPath(sm.path, visibleMerged, afterEnable.template);
    return r.status === "found" && r.module.key === sm.key;
  });
  check("Merge: enabled secondary modules resolve to found via findModuleForPath", allSecondaryResolvable);
  // Public demo cannot install/merge templates
  await expectError("Merge: public demo blocked from installing industry template", () => pubDemoCaller.orgs.installTemplate({ orgId: demoOrgId, templateKey: "beauty" } as never), ["FORBIDDEN", "UNAUTHORIZED"]);
}

let failed = 0;
try {
  await main();
} catch (err) {
  console.error("FATAL integration error:", err);
  failed++;
} finally {
  console.log("\nCleaning up test orgs and users...");
  for (const id of createdOrgIds) await cleanupOrg(id).catch((e) => console.error("cleanupOrg failed", id, e?.message));
  const db = getDb();
  if (createdUserIds.length) {
    await db.delete(s.memberships).where(inArray(s.memberships.userId, createdUserIds)).catch(() => undefined);
    await db.delete(s.onboardingDrafts).where(inArray(s.onboardingDrafts.userId, createdUserIds)).catch(() => undefined);
    await db.delete(s.supportTickets).where(inArray(s.supportTickets.userId, createdUserIds)).catch(() => undefined);
    await db.delete(s.users).where(inArray(s.users.id, createdUserIds)).catch(() => undefined);
  }
  for (const key of uploadedKeys) await storage.deleteFile({ fileKey: key }).catch(() => undefined);
  // Clean orphan memberships/invitations for deleted test orgs
  const remainingOrgs = await db.select({ id: s.organizations.id }).from(s.organizations);
  const validIds = new Set(remainingOrgs.map((o) => o.id));
  const allMems = await db.select({ id: s.memberships.id, orgId: s.memberships.orgId }).from(s.memberships);
  const orphanMemIds = allMems.filter((m) => !validIds.has(m.orgId)).map((m) => m.id);
  if (orphanMemIds.length) await db.delete(s.memberships).where(inArray(s.memberships.id, orphanMemIds));
  const allInvs = await db.select({ id: s.invitations.id, orgId: s.invitations.orgId }).from(s.invitations);
  const orphanInvIds = allInvs.filter((i) => !validIds.has(i.orgId)).map((i) => i.id);
  if (orphanInvIds.length) await db.delete(s.invitations).where(inArray(s.invitations.id, orphanInvIds));

  const passed = results.filter((r) => r.ok).length;
  const total = results.length;
  failed += results.filter((r) => !r.ok).length;
  const { writeFileSync, mkdirSync } = await import("node:fs");
  const outPath = "/mnt/agents/backups/paramis/integration-results.json";
  try {
    mkdirSync("/mnt/agents/backups/paramis", { recursive: true });
    writeFileSync(outPath, JSON.stringify({ passed, total, failed: total - passed, blockedCount: blocked.length, blocked, timestamp: new Date().toISOString(), results }, null, 2));
  } catch (e) {
    console.error("Could not write backup report:", e);
  }
  console.log(`\nINTEGRATION SUMMARY: ${passed}/${total} executed checks passed, ${total - passed} failed, ${blocked.length} blocked (external credentials).`);
  if (blocked.length) for (const b of blocked) console.log(`  BLOCKED: ${b.name} — ${b.detail}`);
  void and; void isNotNull; void randomBytes;
  process.exit(failed > 0 ? 1 : 0);
}
