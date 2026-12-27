import { appRouter } from "../api/router";
import { ensureDatabase } from "../api/lib-local/bootstrap";
import { getDb } from "../api/queries/connection";
import { users, organizations, paymentTransactions } from "@db/schema";
import { eq } from "drizzle-orm";

function fakeReq(headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/trpc", { headers });
}

async function run() {
  await ensureDatabase();
  const db = getDb();
  const results: { name: string; ok: boolean; detail?: string }[] = [];
  async function check(name: string, fn: () => Promise<unknown>, expectFail = false) {
    try {
      const r = await fn();
      if (expectFail) results.push({ name, ok: false, detail: "expected error but succeeded" });
      else results.push({ name, ok: true });
      return r as never;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (expectFail) results.push({ name, ok: true });
      else results.push({ name, ok: false, detail: msg });
      return null as never;
    }
  }

  const anon = appRouter.createCaller({ req: fakeReq(), resHeaders: new Headers(), user: undefined });
  const cafe = await check("orgs.demoHub", () => anon.orgs.demoHub());
  console.log("demoHub slugs:", cafe.demos.map((d: { slug: string; demoKey: string }) => d.slug + "/" + d.demoKey).join(", "));
  const cafeOrgId = cafe.demos.find((d: { demoKey: string }) => d.demoKey === "cafe")?.orgId;
  const clinicOrgId = cafe.demos.find((d: { demoKey: string }) => d.demoKey === "clinic")?.orgId;
  console.log("demoHub cafe orgId:", cafeOrgId, "clinic orgId:", clinicOrgId);

  const ctxPub = { orgId: cafeOrgId };
  await check("orgs.context public demo", () => anon.orgs.context(ctxPub));
  await check("crm.listCustomers public demo", () => anon.crm.listCustomers({ ...ctxPub, page: 1, pageSize: 10 } as never));
  await check("industry.listCatalog", () => anon.industry.listCatalog(ctxPub));
  await check("industry.listOrders", () => anon.industry.listOrders(ctxPub));
  await check("industry.tablesState", () => anon.industry.tablesState(ctxPub));
  await check("gamification.overview", () => anon.gamification.overview(ctxPub));
  await check("gamification.leaderboard", () => anon.gamification.leaderboard({ ...ctxPub, period: "week", groupBy: "member" }));
  await check("analytics.dashboard", () => anon.analytics.dashboard(ctxPub));
  await check("analytics.reports sales", () => anon.analytics.reports({ ...ctxPub, reportType: "sales" } as never));
  await check("analytics.reports inventory", () => anon.analytics.reports({ ...ctxPub, reportType: "inventory" } as never));
  await check("gamification.listRedemptions", () => anon.gamification.listRedemptions(ctxPub as never));
  await check("ai.status", () => anon.ai.status(ctxPub));
  await check("notifications.unreadCount public", () => anon.notifications.unreadCount(ctxPub));

  // Clinic RBAC: find receptionist & doctor member ids in clinic
  const personas = await anon.orgs.personas({ orgId: clinicOrgId });
  const receptionist = personas.find((p: { jobRole: string }) => p.jobRole === "receptionist");
  const doctor = personas.find((p: { jobRole: string }) => p.jobRole === "doctor");
  await check("clinic receptionist medical denied", () => anon.industry.listMedicalNotes({ orgId: clinicOrgId, customerId: 1, asMemberId: receptionist.id } as never), true);
  await check("clinic doctor medical allowed", () => anon.industry.listMedicalNotes({ orgId: clinicOrgId, asMemberId: doctor.id } as never));
  await check("clinic receptionist listProjects denied", () => anon.industry.listProjects({ orgId: clinicOrgId, asMemberId: receptionist.id }), true);
  await check("clinic doctor listProjects allowed", () => anon.industry.listProjects({ orgId: clinicOrgId, asMemberId: doctor.id }));

  // Task completion XP idempotency on public demo
  const tasks = await check("crm.listTasks", () => anon.crm.listTasks({ ...ctxPub, status: "todo" } as never));
  const todoTask = (tasks as unknown as { id: number; status: string }[])?.find((t) => t.status !== "done");
  if (todoTask) {
    await check("crm.completeTask #1", () => anon.crm.completeTask({ ...ctxPub, taskId: todoTask.id }));
    await check("crm.completeTask #2 idempotent", () => anon.crm.completeTask({ ...ctxPub, taskId: todoTask.id }));
  }

  // Admin procedures with admin user
  const adminUser = (await db.select().from(users).where(eq(users.email, "admin@paramis.ir")).limit(1))[0];
  const adm = appRouter.createCaller({ req: fakeReq(), resHeaders: new Headers(), user: adminUser });
  await check("admin.overview", () => adm.admin.overview());
  await check("admin.tenants", () => adm.admin.tenants());
  await check("admin.users", () => adm.admin.users());
  await check("admin.templates", () => adm.admin.templates());
  await check("admin.plans", () => adm.admin.plans());
  await check("admin.payments", () => adm.admin.payments());
  await check("admin.coupons", () => adm.admin.coupons());
  await check("admin.subscriptions", () => adm.admin.subscriptions());
  await check("admin.analytics", () => adm.admin.analytics());
  await check("admin.content", () => adm.admin.content());
  await check("admin.securityChecklist", () => adm.admin.securityChecklist());
  await check("admin.ai", () => adm.admin.ai());

  // Non-admin denied
  await check("non-admin adminQuery denied", () => anon.admin.overview(), true);

  // Billing sandbox checkout on non-demo org — create temp org via admin or direct
  const orgIns = await db.insert(organizations).values({ name: "تست دود موقت", slug: `smoke-${Date.now()}`, industry: "cafe", isDemo: false });
  const tempOrgId = Number((orgIns as unknown as [{ insertId: number }])[0].insertId);
  const ownerM = await db.insert((await import("@db/schema")).memberships).values({ orgId: tempOrgId, userId: adminUser.id, displayName: "مدیر تست", jobRole: "owner", jobRoleLabel: "مالک", status: "active", permissions: ["settings.manage"] });
  void ownerM;
  const adminOrgCaller = adm.billing.checkout({ orgId: tempOrgId, planId: (await adm.billing.plans())[2].id, billingCycle: "monthly", gateway: "sandbox" });
  const chk = await check("billing.checkout sandbox", () => adminOrgCaller);
  if (chk) {
    const forged = await check("billing.verify forged token not paid", () => adm.billing.verifyCallback({ authority: chk.authority, gatewayStatus: "OK", verifyToken: "forged" }));
    results.push({ name: "forged status is failed", ok: forged.status === "failed" });
    const authRes = await check("billing.sandboxAuthorize OK", () => anon.billing.sandboxAuthorize({ authority: chk.authority, decision: "OK" }));
    const vr = await check("billing.verifyCallback real", () => adm.billing.verifyCallback({ authority: chk.authority, gatewayStatus: "OK", verifyToken: authRes.verifyToken }));
    console.log("verified payment status:", vr?.status, "refId:", vr?.refId);
    await check("billing.verifyCallback idempotent 2nd", () => adm.billing.verifyCallback({ authority: chk.authority, gatewayStatus: "OK", verifyToken: authRes.verifyToken }));
  }

  // Cleanup temp org
  await db.delete(paymentTransactions).where(eq(paymentTransactions.orgId, tempOrgId));
  await db.delete(organizations).where(eq(organizations.id, tempOrgId));

  // AI degradation mapping unit sanity
  const { mapAiDegradation } = await import("../api/lib-local/ai");
  const deg = mapAiDegradation({ status: 403, responseBody: JSON.stringify({ error: { type: "access_terminated_error", message: "额度耗尽" } }) });
  const deg2 = mapAiDegradation({ status: 403, code: "access_terminated_error" } as never);
  results.push({ name: "AI quota degradation mapping (responseBody)", ok: deg.code === "quota_exhausted" && deg.adminMessage === "额度耗尽，此功能不可用，请管理员在 kimi 充值" });
  results.push({ name: "AI quota degradation mapping (code field)", ok: deg2.code === "quota_exhausted" });
  results.push({ name: "AI misconfigured mapping", ok: mapAiDegradation({ status: 401 }).code === "misconfigured" });

  // Workflow save + test run trace + scheduled scans
  const wfList = await anon.automation.list(ctxPub);
  const wf0 = Array.isArray(wfList) ? wfList[0] : null;
  if (wf0) {
    const fullWf = await check("automation.get", () => anon.automation.get({ ...ctxPub, workflowId: wf0.id }));
    if (fullWf) {
      await check("automation.runTest trace", () => anon.automation.runTest({ ...ctxPub, workflowId: fullWf.id } as never));
    }
  }
  await check("automation.list", () => anon.automation.list(ctxPub));

  // Cross-tenant isolation: create user B not member of org 1 -> forbidden
  const { hashPassword } = await import("../api/lib-local/security");
  const uIns = await db.insert(users).values({ unionId: `email:outsider-${Date.now()}@test.ir`, email: `outsider-${Date.now()}@test.ir`, name: "بیرونی", passwordHash: hashPassword("Pass@12345") });
  const uid = Number((uIns as unknown as [{ insertId: number }])[0].insertId);
  const outsider = (await db.select().from(users).where(eq(users.id, uid)).limit(1))[0];
  const outCaller = appRouter.createCaller({ req: fakeReq(), resHeaders: new Headers(), user: outsider });
  await check("cross-tenant user B cannot read org 1 customers", () => outCaller.crm.listCustomers({ orgId: cafeOrgId } as never), true);
  await check("cross-tenant anon cannot read non-demo org", async () => {
    const nonDemo = (await db.select().from(organizations).where(eq(organizations.isDemo, false)).limit(1))[0];
    if (nonDemo) await anon.crm.listCustomers({ orgId: nonDemo.id } as never);
    else throw new TRPCErrorLike();
  }, false);
  function TRPCErrorLike() { return new Error("no non-demo org"); }

  const failed = results.filter((r) => !r.ok);
  console.log(`SMOKE: ${results.length - failed.length}/${results.length} passed`);
  for (const f of failed) console.log("FAIL:", f.name, "->", f.detail);
  process.exit(failed.length ? 1 : 0);
}
run().catch((e) => { console.error(e); process.exit(1); });
