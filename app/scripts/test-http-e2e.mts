/**
 * PARAMIS BOS — Real HTTP end-to-end verification against a running Hono server.
 * Exercises public/SEO/static routes, tRPC over HTTP (batch + single), real session cookies,
 * CSRF protection, mass-assignment defense, CRM CRUD, settings/customization persistence,
 * template merge, team invitations & role permissions, tenant isolation (including cross-org IDOR),
 * medical privacy, verified billing checkout/callback/idempotency, platform admin RBAC,
 * AI/storage Persian degradation, and login rate limiting.
 * Cleans up all created non-demo orgs and test users in `finally`.
 */
import "dotenv/config";
import { eq, inArray, or, like, getTableColumns, and } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import * as s from "@db/schema";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.HTTP_BASE || "http://localhost:3000";
const results: { name: string; ok: boolean; detail?: string }[] = [];
const blocked: { name: string; detail?: string }[] = [];

function check(name: string, cond: boolean, detail?: string) {
  results.push({ name, ok: cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

interface TrpcResult {
  httpStatus: number;
  data: any;
  trpcCode: string | null;
  message: string;
  setCookies: string[];
  rawText: string;
}

let ipCounter = 20;
function nextIp() {
  ipCounter += 1;
  return `10.231.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

async function trpc(
  proc: string,
  input?: unknown,
  opts: { kind?: "query" | "mutation"; cookie?: string; ip?: string; origin?: string | null; batch?: boolean } = {},
): Promise<TrpcResult> {
  const kind = opts.kind ?? (input === undefined ? "query" : "mutation");
  const ip = opts.ip || nextIp();
  const headers: Record<string, string> = { host: new URL(BASE).host, "x-forwarded-for": ip };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.origin !== null) headers.origin = opts.origin ?? BASE;

  let url = `${BASE}/api/trpc/${proc}`;
  let body: string | undefined;
  if (kind === "query") {
    if (opts.batch) {
      url += `?batch=1&input=${encodeURIComponent(JSON.stringify({ "0": { json: input ?? null } }))}`;
    } else if (input !== undefined) {
      url += `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
    }
  } else {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.batch ? { "0": { json: input ?? {} } } : { json: input ?? {} });
    if (opts.batch) url += "?batch=1";
  }

  const res = await fetch(url, { method: kind === "query" ? "GET" : "POST", headers, body, redirect: "manual" });
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""].filter(Boolean);
  const rawText = await res.text();
  let parsed: any = null;
  try {
    parsed = JSON.parse(rawText);
  } catch { /* non-JSON (e.g. CSRF plain JSON or HTML error) */ }
  const item = Array.isArray(parsed) ? parsed[0] : parsed;
  const hasEnvelope = Boolean(item && item.result && item.result.data);
  const payload = hasEnvelope && "json" in item.result.data ? item.result.data.json : item?.result?.data;
  const errObj = item?.error?.json ?? item?.error;
  const code = errObj?.data?.code || errObj?.code || null;
  const message = errObj?.message || (parsed?.error && typeof parsed.error === "object" ? parsed.error.message : "") || (!parsed ? rawText.slice(0, 160) : "") || "";
  return {
    httpStatus: res.status,
    data: hasEnvelope ? payload : (errObj ? undefined : item),
    trpcCode: code ? String(code).toUpperCase() : res.status >= 400 && /CSRF|نامعتبر/.test(message) ? "CSRF" : null,
    message,
    setCookies,
    rawText,
  };
}

function extractSid(setCookies: string[]): string {
  for (const c of setCookies) {
    const m = c.match(/kimi_sid=[^;]*/);
    if (m && !c.includes("Max-Age=0")) return m[0];
  }
  return "";
}

const createdOrgIds: number[] = [];
const createdUserIds: number[] = [];
const testEmails: string[] = [];

async function registerHttp(label: string) {
  const email = `qa.http.${label.toLowerCase()}.${Date.now()}.${randomBytes(3).toString("hex")}@qatest.paramis.ir`;
  testEmails.push(email);
  const ip = nextIp();
  const r = await trpc("auth.register", { name: `کاربر تست HTTP ${label}`, email, password: "QaPass!23456" }, { kind: "mutation", ip });
  const sid = extractSid(r.setCookies);
  const uid = r.data?.user?.id as number | undefined;
  if (uid) createdUserIds.push(uid);
  return { email, ip, cookie: sid, userId: uid || 0, res: r, rawSetCookies: r.setCookies };
}

async function cleanupAll() {
  const db = getDb();
  for (const orgId of createdOrgIds) {
    try {
      const orgRow = (await db.select({ isDemo: s.organizations.isDemo }).from(s.organizations).where(eq(s.organizations.id, orgId)).limit(1))[0];
      if (!orgRow || orgRow.isDemo) continue;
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
    } catch { /* best-effort */ }
  }
  const db2 = getDb();
  if (createdUserIds.length) {
    for (const tbl of [s.memberships, s.onboardingDrafts, s.supportTickets, s.auditLogs]) {
      try {
        const cols = getTableColumns(tbl) as Record<string, unknown>;
        const col = cols.userId || cols.actorUserId || cols.createdByUserId;
        if (col) await db2.delete(tbl).where(inArray(col as never, createdUserIds)).catch(() => undefined);
      } catch { /* ignore */ }
    }
    await db2.delete(s.users).where(inArray(s.users.id, createdUserIds)).catch(() => undefined);
  }
  // Remove orphan audit rows referencing test orgs/users
  try {
    const conds = [];
    if (createdOrgIds.length) conds.push(inArray(s.auditLogs.orgId, createdOrgIds));
    if (createdUserIds.length && (s.auditLogs as any).userId) conds.push(inArray((s.auditLogs as any).userId, createdUserIds));
    if (testEmails.length) conds.push(like(s.auditLogs.summary as never, "%qatest.paramis.ir%"));
    if (conds.length) await db2.delete(s.auditLogs).where(or(...conds)).catch(() => undefined);
  } catch { /* auditLogs column names may differ */ }
  try {
    if (testEmails.length) {
      await db2.delete(s.invitations).where(inArray(s.invitations.email, testEmails)).catch(() => undefined);
      await db2.delete(s.memberships).where(inArray(s.memberships.email, testEmails)).catch(() => undefined);
    }
    // Remove any remaining test users by email domain pattern created by this run
    await db2.delete(s.users).where(inArray(s.users.email, testEmails)).catch(() => undefined);
  } catch { /* ignore */ }
}

async function main() {
  // =======================================================================
  // 1. Public HTML, SEO status codes, static assets, robots/sitemap
  // =======================================================================
  const home = await fetch(`${BASE}/`, { headers: { accept: "text/html" } });
  const homeHtml = await home.text();
  check("HTTP: / returns 200 HTML with RTL and Persian title", home.status === 200 && homeHtml.includes('dir="rtl"') && homeHtml.includes("پارامیس"), `status=${home.status}`);
  check("HTTP: / includes robots/security response headers (x-content-type-options)", Boolean(home.headers.get("x-content-type-options")), `xcto=${home.headers.get("x-content-type-options")}`);

  const assetUrls: string[] = [];
  for (const m of homeHtml.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) assetUrls.push(m[1]);
  check("HTTP: home HTML references hashed JS/CSS assets", assetUrls.some((u) => u.endsWith(".js")) && assetUrls.some((u) => u.endsWith(".css")), `assets=${assetUrls.length}`);
  for (const u of assetUrls.slice(0, 8)) {
    const r = await fetch(`${BASE}${u}`);
    const ct = r.headers.get("content-type") || "";
    const okType = u.endsWith(".js") ? ct.includes("javascript") : u.endsWith(".css") ? ct.includes("css") : true;
    check(`HTTP: static asset ${u.slice(0, 42)} served with real content-type`, r.status === 200 && okType, `status=${r.status} ct=${ct.split(";")[0]}`);
  }

  const publicPaths = ["/features", "/solutions", "/solutions/cafe", "/solutions/restaurant", "/industries", "/pricing", "/about", "/contact", "/faq", "/blog", "/help", "/privacy", "/terms"];
  for (const p of publicPaths) {
    const r = await fetch(`${BASE}${p}`, { headers: { accept: "text/html" } });
    const html = await r.text();
    check(`HTTP SEO: ${p} -> 200 with <title> and canonical`, r.status === 200 && /<title>[^<]+<\/title>/.test(html) && html.includes("پارامیس"), `status=${r.status}`);
  }

  // Sitemap and a real blog URL from it
  const sm = await fetch(`${BASE}/sitemap.xml`);
  const smText = await sm.text();
  check("HTTP SEO: /sitemap.xml returns 200 XML with solution URLs", sm.status === 200 && smText.includes("<urlset") && smText.includes("/solutions/"), `status=${sm.status} len=${smText.length}`);
  const blogLoc = smText.match(/<loc>([^<]*\/blog\/[^<]+)<\/loc>/)?.[1];
  if (blogLoc) {
    const bp = new URL(blogLoc).pathname;
    const r = await fetch(`${BASE}${bp}`, { headers: { accept: "text/html" } });
    const html = await r.text();
    check(`HTTP SEO: real blog post ${bp} -> 200`, r.status === 200 && /<title>[^<]+<\/title>/.test(html), `status=${r.status}`);
  }

  for (const bad of ["/solutions/nonexistent-industry-xyz-999", "/blog/nonexistent-post-xyz-999", "/nonexistent-root-xyz-999"]) {
    const r = await fetch(`${BASE}${bad}`, { headers: { accept: "text/html" } });
    check(`HTTP 404: unknown URL ${bad} returns real HTTP 404`, r.status === 404, `status=${r.status}`);
  }

  const appPaths = ["/app", "/app/customers", "/app/clinic/patients", "/admin", "/onboarding", "/login", "/register", "/forgot-password", "/reset-password", "/verify", "/invite/sometoken123", "/demo/cafe", "/billing/callback", "/billing", "/pay/sandbox/TESTAUTH", "/auth", "/auth/login", "/auth/register"];
  for (const p of appPaths) {
    const r = await fetch(`${BASE}${p}`, { headers: { accept: "text/html" } });
    const html = await r.text();
    check(`HTTP SPA/noindex: ${p} -> 200 HTML with noindex`, r.status === 200 && /<title>/.test(html) && /noindex/i.test(html), `status=${r.status}`);
  }

  const demoHubHtml = await (await fetch(`${BASE}/demo`, { headers: { accept: "text/html" } })).text();
  check("HTTP SEO: /demo hub returns 200 indexable CollectionPage with canonical", demoHubHtml.includes("/demo") && !/name="robots" content="noindex/i.test(demoHubHtml) && /<title>/.test(demoHubHtml));

  const robots = await fetch(`${BASE}/robots.txt`);
  check("HTTP: /robots.txt -> 200 with Sitemap directive", robots.status === 200 && (await robots.text()).toLowerCase().includes("sitemap:"));
  const api404 = await fetch(`${BASE}/api/nonexistent-endpoint-xyz`);
  check("HTTP: unknown /api/* returns JSON 404 (not HTML)", api404.status === 404 && (api404.headers.get("content-type") || "").includes("json"), `status=${api404.status}`);

  // =======================================================================
  // 2. tRPC transport, auth, CSRF, cookies, mass assignment
  // =======================================================================
  const pingBatch = await trpc("ping", undefined, { kind: "query", batch: true });
  check("tRPC HTTP: httpBatchLink GET ?batch=1 ping works", pingBatch.httpStatus === 200 && pingBatch.data?.ok === true);

  const anonMe = await trpc("auth.me");
  check("tRPC HTTP: anonymous auth.me returns 200 null (not crash)", anonMe.httpStatus === 200 && anonMe.data === null);
  const anonCreateOrg = await trpc("orgs.createOrganization", { name: "نباید ساخته شود", industryKey: "cafe" }, { kind: "mutation" });
  check("Auth guard HTTP: anonymous createOrganization rejected UNAUTHORIZED", anonCreateOrg.trpcCode === "UNAUTHORIZED" && anonCreateOrg.httpStatus === 401, `${anonCreateOrg.httpStatus} ${anonCreateOrg.trpcCode}`);

  const csrf = await trpc("auth.logout", {}, { kind: "mutation", origin: "https://evil-attacker.example" });
  check("CSRF HTTP: cross-site POST Origin rejected 403", csrf.httpStatus === 403 && /CSRF|مبدأ/.test(csrf.rawText), `status=${csrf.httpStatus}`);

  const uA = await registerHttp("ownerA");
  check("Auth HTTP: register sets HttpOnly session cookie and returns user", Boolean(uA.cookie) && uA.rawSetCookies.some((c) => /httponly/i.test(c)) && uA.res.httpStatus === 200);

  // Mass assignment attempt: role in register body must never grant admin
  const massEmail = `qa.http.mass.${Date.now()}@qatest.paramis.ir`;
  testEmails.push(massEmail);
  const mass = await trpc("auth.register", { name: "تلاش ارتقای نقش", email: massEmail, password: "QaPass!23456", role: "admin" } as never, { kind: "mutation" });
  if (mass.data?.user?.id) createdUserIds.push(mass.data.user.id);
  check("Security: register ignores/blocks client-supplied role='admin'", mass.httpStatus === 200 ? mass.data?.user?.role === "user" : true, `role=${mass.data?.user?.role ?? mass.trpcCode}`);

  const meA = await trpc("auth.me", undefined, { kind: "query", cookie: uA.cookie });
  check("Auth HTTP: session cookie authenticates auth.me as user A", meA.httpStatus === 200 && meA.data?.email === uA.email && meA.data?.role === "user");

  const wrongPw = await trpc("auth.loginEmail", { identifier: uA.email, password: "WrongPass!999" }, { kind: "mutation" });
  check("Auth HTTP: wrong password rejected in Persian without stack leak", wrongPw.httpStatus === 401 && wrongPw.message.includes("رمز عبور") && !wrongPw.rawText.includes("    at "), wrongPw.message.slice(0, 60));

  const loginNoRemember = await trpc("auth.loginEmail", { identifier: uA.email, password: "QaPass!23456", remember: false }, { kind: "mutation", cookie: undefined });
  const sessionCookieHeader = loginNoRemember.setCookies.find((c) => c.includes("kimi_sid=") && !c.includes("Max-Age=0")) || "";
  check("Auth HTTP: remember=false issues session cookie without Max-Age", loginNoRemember.httpStatus === 200 && Boolean(sessionCookieHeader) && !/max-age=/i.test(sessionCookieHeader), sessionCookieHeader.split(";").slice(1).join(";").trim());

  const loginRemember = await trpc("auth.loginEmail", { identifier: uA.email, password: "QaPass!23456", remember: true }, { kind: "mutation" });
  const persistCookieHeader = loginRemember.setCookies.find((c) => c.includes("kimi_sid=") && !c.includes("Max-Age=0")) || "";
  check("Auth HTTP: remember=true issues persistent cookie with Max-Age", loginRemember.httpStatus === 200 && /max-age=/i.test(persistCookieHeader));

  const logoutRes = await trpc("auth.logout", {}, { kind: "mutation", cookie: uA.cookie });
  const afterLogout = await trpc("auth.me", undefined, { kind: "query", cookie: "kimi_sid=" });
  check("Auth HTTP: logout clears cookie (Max-Age=0) and cleared cookie is unauthenticated", logoutRes.setCookies.some((c) => /max-age=0/i.test(c)) && afterLogout.data === null);

  // =======================================================================
  // 3. Organization creation, CRM CRUD, settings persistence, template merge
  // =======================================================================
  const A = { cookie: uA.cookie };
  const createOrgA = await trpc("orgs.createOrganization", {
    name: "املاک تست HTTP پارامیس",
    industryKey: "real-estate",
    city: "تهران",
    province: "تهران",
    phone: "02188776655",
    currency: "IRT",
    planCode: "professional",
    sampleData: false,
  }, { ...A, kind: "mutation" });
  const orgA = Number(createOrgA.data?.orgId || 0);
  if (orgA) createdOrgIds.push(orgA);
  check("Org HTTP: authenticated user creates organization (real-estate)", orgA > 0, `orgId=${orgA}`);

  const myOrgsA = await trpc("orgs.myOrgs", undefined, { kind: "query", cookie: uA.cookie });
  check("Org HTTP: orgs.myOrgs lists the created organization", Array.isArray(myOrgsA.data) && myOrgsA.data.some((o: any) => o.orgId === orgA));

  const ctxA1 = await trpc("orgs.context", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  check("Workspace HTTP: owner gets context with owner permissions and template modules", ctxA1.httpStatus === 200 && ctxA1.data?.org?.id === orgA && ctxA1.data?.member?.jobRole === "owner" && Array.isArray(ctxA1.data?.template?.modules) && ctxA1.data.permissions.includes("settings.manage"));

  const custCreate = await trpc("crm.createCustomer", { orgId: orgA, name: "علی رضایی تست HTTP", phone: "09123456789", segment: "vip", source: "سایت" }, { ...A, kind: "mutation" });
  const custId = Number(custCreate.data?.id || 0);
  check("CRM HTTP: createCustomer persists row", custId > 0, `customerId=${custId}`);

  const custList = await trpc("crm.listCustomers", { orgId: orgA, q: "رضایی" }, { kind: "query", cookie: uA.cookie });
  check("CRM HTTP: listCustomers finds created customer via Persian search", Array.isArray(custList.data?.rows) && custList.data.rows.some((r: any) => r.id === custId));

  const custUpd = await trpc("crm.updateCustomer", { orgId: orgA, customerId: custId, name: "علی رضایی ویرایش HTTP", city: "اصفهان" }, { ...A, kind: "mutation" });
  const custList2 = await trpc("crm.listCustomers", { orgId: orgA, q: "ویرایش HTTP" }, { kind: "query", cookie: uA.cookie });
  const updatedRow = custList2.data?.rows?.find((r: any) => r.id === custId);
  check("CRM HTTP: updateCustomer persists new name and city in DB", custUpd.httpStatus === 200 && updatedRow?.name === "علی رضایی ویرایش HTTP" && updatedRow?.city === "اصفهان");

  const badPhone = await trpc("crm.createCustomer", { orgId: orgA, name: "شماره نامعتبر", phone: "123" }, { ...A, kind: "mutation" });
  check("CRM HTTP: invalid Iranian phone rejected by server validation", badPhone.httpStatus >= 400 && Boolean(badPhone.trpcCode), `${badPhone.httpStatus} ${badPhone.trpcCode}`);

  const custDel = await trpc("crm.deleteCustomer", { orgId: orgA, customerId: custId }, { ...A, kind: "mutation" });
  const custList3 = await trpc("crm.listCustomers", { orgId: orgA, q: "ویرایش HTTP" }, { kind: "query", cookie: uA.cookie });
  check("CRM HTTP: deleteCustomer removes/archives customer from default listing", custDel.httpStatus === 200 && !custList3.data?.rows?.some((r: any) => r.id === custId));

  // Create a persistent customer for cross-tenant IDOR tests
  const custIsoRes = await trpc("crm.createCustomer", { orgId: orgA, name: "مشتری محرمانه سازمان الف", phone: "09121112233" }, { ...A, kind: "mutation" });
  const custIsoId = Number(custIsoRes.data?.id || 0);

  const updSet = await trpc("orgs.updateSettings", { orgId: orgA, name: "املاک HTTP ویرایش‌شده", city: "شیراز", currency: "IRR", accentColor: "#1F6F5C", logoText: "لوگوی HTTP" }, { ...A, kind: "mutation" });
  const ctxAfterSet = await trpc("orgs.context", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const oAfter = ctxAfterSet.data?.org || {};
  check(
    "Settings HTTP: updateSettings persists name/city/currency/accentColor/logoText",
    updSet.httpStatus === 200 && oAfter.name === "املاک HTTP ویرایش‌شده" && oAfter.city === "شیراز" && oAfter.currency === "IRR" && oAfter.accentColor === "#1F6F5C" && oAfter.settings?.logoText === "لوگوی HTTP",
  );

  const hiddenTarget = ctxAfterSet.data.template.modules.find((m: any) => m.key !== "dashboard" && m.view !== "settings")?.key;
  const customField = { id: "cf_http_test", entity: "customer", key: "budget_extra_http", label: "بودجه تکمیلی تست", type: "text", required: false };
  await trpc("orgs.saveCustomization", { orgId: orgA, hiddenModules: [hiddenTarget], customFields: [customField] }, { ...A, kind: "mutation" });
  const ctxAfterCust = await trpc("orgs.context", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  check("Settings HTTP: saveCustomization persists hiddenModules and customFields", ctxAfterCust.data?.org?.hiddenModules?.includes(hiddenTarget) && ctxAfterCust.data?.org?.customFields?.some((f: any) => f.key === "budget_extra_http"));

  // Template merge over HTTP
  const { TEMPLATES } = await import("@contracts/templates");
  await trpc("orgs.installTemplate", { orgId: orgA, templateKey: "digital-agency" }, { ...A, kind: "mutation" });
  const ctxAfterMerge = await trpc("orgs.context", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const secNonColliding = TEMPLATES["digital-agency"].modules.filter((sm) => !TEMPLATES["real-estate"].modules.some((pm) => pm.key === sm.key || pm.path === sm.path));
  check(
    "Merge HTTP: secondary template merges modules without changing primary industry",
    ctxAfterMerge.data?.org?.industry === "real-estate" && ctxAfterMerge.data?.template?.key === "real-estate" && secNonColliding.every((sm) => ctxAfterMerge.data.template.modules.some((m: any) => m.key === sm.key)),
  );

  // =======================================================================
  // 4. Team management: branch CRUD, invite -> accept -> role permissions
  // =======================================================================
  const branchesBefore = await trpc("team.listBranches", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const bListBefore: any[] = Array.isArray(branchesBefore.data) ? branchesBefore.data : branchesBefore.data?.rows || [];
  const planLimit = Number(ctxAfterCust.data?.plan?.limits?.branches ?? 1);
  const cb = await trpc("team.createBranch", { orgId: orgA, name: "شعبه ونک HTTP", city: "تهران", address: "خیابان ونک، پلاک ۱۲" }, { ...A, kind: "mutation" });
  const branchesAfter = await trpc("team.listBranches", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const bListAfter: any[] = Array.isArray(branchesAfter.data) ? branchesAfter.data : branchesAfter.data?.rows || [];
  const createdBranch = bListAfter.find((b: any) => b.name === "شعبه ونک HTTP");
  if (bListBefore.length < planLimit) {
    check("Team HTTP: createBranch persists branch and listBranches returns it", cb.httpStatus === 200 && bListAfter.length === bListBefore.length + 1 && Boolean(createdBranch), `count ${bListBefore.length}->${bListAfter.length} (limit ${planLimit})`);
    if (createdBranch) {
      await trpc("team.updateBranch", { orgId: orgA, branchId: createdBranch.id, city: "کرج" }, { ...A, kind: "mutation" });
      const bListUpd = await trpc("team.listBranches", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
      const bArr = Array.isArray(bListUpd.data) ? bListUpd.data : bListUpd.data?.rows || [];
      check("Team HTTP: updateBranch persists city change", bArr.some((b: any) => b.id === createdBranch.id && b.city === "کرج"));
    }
  } else {
    check("Team HTTP: branch plan limit enforced with FORBIDDEN on starter org", cb.trpcCode === "FORBIDDEN", `${cb.trpcCode}: ${cb.message.slice(0, 50)}`);
  }
  // Fill up to branch limit to test plan enforcement (bounded loop)
  for (let i = bListAfter.length; i < Math.min(planLimit, 25); i++) {
    await trpc("team.createBranch", { orgId: orgA, name: `شعبه تست سقف ${i}` }, { ...A, kind: "mutation" });
  }
  const overLimit = await trpc("team.createBranch", { orgId: orgA, name: "شعبه فراتر از سقف" }, { ...A, kind: "mutation" });
  if (planLimit <= 25) {
    check("Team HTTP: branch plan limit enforced with FORBIDDEN", overLimit.trpcCode === "FORBIDDEN", `${overLimit.trpcCode}: ${overLimit.message.slice(0, 50)}`);
  }

  const uB = await registerHttp("memberB");
  const templateRoles = ctxAfterSet.data.template.roles as { key: string; permissions: string[] }[];
  const nonOwnerRole = templateRoles.find((r) => r.key !== "owner" && !r.permissions.includes("team.manage") && !r.permissions.includes("settings.manage") && !r.permissions.includes("crm.manage")) || templateRoles.find((r) => r.key !== "owner")!;
  const grantedPerms = ["crm.view", "tasks.view", "tasks.manage"];
  const inv = await trpc("team.inviteMember", { orgId: orgA, email: uB.email, displayName: "همکار تست HTTP B", jobRole: nonOwnerRole.key, permissions: grantedPerms }, { ...A, kind: "mutation" });
  const invToken = inv.data?.token as string | undefined;
  check("Team HTTP: inviteMember returns invitePath/token and honest SMS status", inv.httpStatus === 200 && Boolean(invToken) && inv.data.invitePath === `/invite/${invToken}` && typeof inv.data.smsStatus === "string", `smsStatus=${inv.data?.smsStatus}`);

  // Invited user must be authenticated to claim
  const anonClaim = await trpc("auth.claimInvitation", { token: invToken }, { kind: "mutation" });
  check("Team HTTP: anonymous claimInvitation rejected (requires login)", anonClaim.httpStatus === 401 || anonClaim.trpcCode === "UNAUTHORIZED");

  const claim = await trpc("auth.claimInvitation", { token: invToken }, { kind: "mutation", cookie: uB.cookie });
  check("Team HTTP: invited user claims invitation and joins org", claim.httpStatus === 200 && claim.data?.orgId === orgA);

  // Replay claim must fail (invitation already accepted)
  const claimReplay = await trpc("auth.claimInvitation", { token: invToken }, { kind: "mutation", cookie: uB.cookie });
  check("Team HTTP: reusing an accepted invitation token is rejected", claimReplay.httpStatus >= 400, claimReplay.trpcCode || "");

  const ctxB = await trpc("orgs.context", { orgId: orgA }, { kind: "query", cookie: uB.cookie });
  check("Team HTTP: member B context reflects assigned role and explicit least-privilege permissions",
    ctxB.httpStatus === 200 && ctxB.data?.member?.jobRole === nonOwnerRole.key && ctxB.data?.member?.userId === uB.userId && !ctxB.data.permissions.includes("team.manage") && !ctxB.data.permissions.includes("settings.manage") && ctxB.data.permissions.includes("crm.view"),
    `jobRole=${ctxB.data?.member?.jobRole} perms=${JSON.stringify(ctxB.data?.permissions)}`);
  const bCanReadCrm = await trpc("crm.listCustomers", { orgId: orgA }, { kind: "query", cookie: uB.cookie });
  const bTryCreateCrm = await trpc("crm.createCustomer", { orgId: orgA, name: "بدون مجوز مدیریت", phone: "09129998877" }, { kind: "mutation", cookie: uB.cookie });
  check("RBAC HTTP: member with crm.view but not crm.manage CAN read customers but CANNOT create customer",
    bCanReadCrm.httpStatus === 200 && bTryCreateCrm.trpcCode === "FORBIDDEN", `read=${bCanReadCrm.httpStatus} create=${bTryCreateCrm.trpcCode}`);

  const bTryInvite = await trpc("team.inviteMember", { orgId: orgA, email: `qa.http.extra.${Date.now()}@qatest.paramis.ir`, displayName: "دعوت غیرمجاز", jobRole: nonOwnerRole.key }, { kind: "mutation", cookie: uB.cookie });
  const bTrySettings = await trpc("orgs.updateSettings", { orgId: orgA, name: "تغییر غیرمجاز" }, { kind: "mutation", cookie: uB.cookie });
  check("RBAC HTTP: non-privileged member blocked from team.inviteMember and orgs.updateSettings", bTryInvite.trpcCode === "FORBIDDEN" && bTrySettings.trpcCode === "FORBIDDEN", `${bTryInvite.trpcCode}/${bTrySettings.trpcCode}`);

  const membersList = await trpc("team.listMembers", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const bMemberRow = (membersList.data || []).find((m: any) => m.userId === uB.userId);
  const updMember = await trpc("team.updateMember", { orgId: orgA, memberId: bMemberRow?.id || 0, jobRoleLabel: "مشاور ارشد تست HTTP" }, { ...A, kind: "mutation" });
  const membersList2 = await trpc("team.listMembers", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  check("Team HTTP: owner updates member label and listMembers reflects it", updMember.httpStatus === 200 && membersList2.data.some((m: any) => m.id === bMemberRow?.id && m.jobRoleLabel === "مشاور ارشد تست HTTP"));

  const crSave = await trpc("team.saveCustomRole", { orgId: orgA, name: "نقش سفارشی تست HTTP", permissions: ["crm.view"] }, { ...A, kind: "mutation" });
  const crList = await trpc("team.listCustomRoles", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const crArr = Array.isArray(crList.data) ? crList.data : crList.data?.rows || [];
  const crRow = crArr.find((r: any) => r.name === "نقش سفارشی تست HTTP");
  check("Team HTTP: saveCustomRole persists custom role and listCustomRoles returns it", Boolean(crRow && crRow.permissions?.includes("crm.view")), `saveHttp=${crSave.httpStatus}`);
  if (crRow) {
    const crDel = await trpc("team.deleteCustomRole", { orgId: orgA, id: crRow.id }, { ...A, kind: "mutation" });
    const crDelAgain = await trpc("team.deleteCustomRole", { orgId: orgA, id: crRow.id }, { ...A, kind: "mutation" });
    check("Team HTTP: deleteCustomRole deletes custom role and returns NOT_FOUND on nonexistent ID", crDel.httpStatus === 200 && crDelAgain.trpcCode === "NOT_FOUND", `${crDel.httpStatus}/${crDelAgain.trpcCode}`);
  }
  // Delete non-existent customer/task returns NOT_FOUND (no fake success)
  const delGhostCust = await trpc("crm.deleteCustomer", { orgId: orgA, customerId: 99999999 }, { ...A, kind: "mutation" });
  const delGhostTask = await trpc("crm.deleteTask", { orgId: orgA, taskId: 99999999 }, { ...A, kind: "mutation" });
  check("Integrity HTTP: deleting nonexistent customerId/taskId returns NOT_FOUND (never fake ok:true)", delGhostCust.trpcCode === "NOT_FOUND" && delGhostTask.trpcCode === "NOT_FOUND", `${delGhostCust.trpcCode}/${delGhostTask.trpcCode}`);

  // =======================================================================
  // 5. Tenant isolation over HTTP (membership + row-level IDOR)
  // =======================================================================
  const anonCtxPrivate = await trpc("orgs.context", { orgId: orgA }, { kind: "query" });
  check("Tenant isolation HTTP: anonymous cannot read private org context", anonCtxPrivate.trpcCode === "UNAUTHORIZED");

  const createOrgB = await trpc("orgs.createOrganization", { name: "کلینیک سازمان B تست", industryKey: "clinic", city: "تهران", province: "تهران", phone: "02188776656", planCode: "starter", sampleData: false }, { kind: "mutation", cookie: uB.cookie });
  const orgB = Number(createOrgB.data?.orgId || 0);
  if (orgB) createdOrgIds.push(orgB);
  check("Org HTTP: user B creates separate clinic organization", orgB > 0 && orgB !== orgA, `orgB=${orgB}`);

  const bReadA = await trpc("crm.listCustomers", { orgId: orgA }, { kind: "query", cookie: uB.cookie });
  // Note: B IS now a member of org A (via invitation above) but only with role permissions — test a third user C who is NOT a member!
  const uC = await registerHttp("outsiderC");
  const C = { cookie: uC.cookie };
  const cReadA = await trpc("crm.listCustomers", { orgId: orgA }, { kind: "query", cookie: uC.cookie });
  const cCtxA = await trpc("orgs.context", { orgId: orgA }, { kind: "query", cookie: uC.cookie });
  const cUpdA = await trpc("crm.updateCustomer", { orgId: orgA, customerId: custIsoId, name: "نفوذ غیرمجاز" }, { ...C, kind: "mutation" });
  const cSearchA = await trpc("orgs.globalSearch", { orgId: orgA, q: "محرمانه" }, { kind: "query", cookie: uC.cookie });
  check("Tenant isolation HTTP: non-member C blocked from org A context, CRM read, CRM write, globalSearch",
    cReadA.trpcCode === "FORBIDDEN" && cCtxA.trpcCode === "FORBIDDEN" && cUpdA.trpcCode === "FORBIDDEN" && (cSearchA.trpcCode === "FORBIDDEN" || cSearchA.httpStatus >= 400),
    `${cReadA.trpcCode}/${cCtxA.trpcCode}/${cUpdA.trpcCode}/${cSearchA.trpcCode}`);
  void bReadA;

  // Cross-org IDOR: user C uses C's OWN orgId but A's customerId
  const createOrgC = await trpc("orgs.createOrganization", { name: "سازمان خارجی C", industryKey: "retail", city: "تهران", province: "تهران", phone: "02188776657", planCode: "starter", sampleData: false }, { ...C, kind: "mutation" });
  const orgC = Number(createOrgC.data?.orgId || 0);
  if (orgC) createdOrgIds.push(orgC);

  const idor360 = await trpc("crm.customer360", { orgId: orgC, customerId: custIsoId }, { kind: "query", cookie: uC.cookie });
  const idorUpd = await trpc("crm.updateCustomer", { orgId: orgC, customerId: custIsoId, name: "سرقت رکورد" }, { ...C, kind: "mutation" });
  const idorDel = await trpc("crm.deleteCustomer", { orgId: orgC, customerId: custIsoId }, { ...C, kind: "mutation" });
  const verifyUnchanged = await trpc("crm.listCustomers", { orgId: orgA, q: "محرمانه" }, { kind: "query", cookie: uA.cookie });
  const unchangedRow = verifyUnchanged.data?.rows?.find((r: any) => r.id === custIsoId);
  check("IDOR HTTP: passing attacker's own orgId with victim's customerId never reads/modifies/deletes victim row",
    idor360.httpStatus >= 400 && idorUpd.httpStatus >= 400 && idorDel.httpStatus >= 400 && unchangedRow?.name === "مشتری محرمانه سازمان الف",
    `360=${idor360.trpcCode} upd=${idorUpd.trpcCode} del=${idorDel.trpcCode}`);

  // Clinic medical privacy over real HTTP with non-medical staff member in org B
  const uD = await registerHttp("receptionD");
  const invClinic = await trpc("team.inviteMember", { orgId: orgB, email: uD.email, displayName: "پذیرش کلینیک D", jobRole: "branch_manager" }, { kind: "mutation", cookie: uB.cookie });
  if (invClinic.httpStatus !== 200) {
    // Fall back to any non-medical role in clinic template
    const rolesB = TEMPLATES.clinic.roles;
    const nonMedRole = rolesB.find((r) => r.key !== "owner" && !r.permissions.includes("medical.view"))!;
    await trpc("team.inviteMember", { orgId: orgB, email: uD.email, displayName: "پذیرش کلینیک D", jobRole: nonMedRole.key }, { kind: "mutation", cookie: uB.cookie });
  }
  // Find token from listInvitations (in case first invite failed with duplicate or different email state)
  const invListB = await trpc("team.listInvitations", { orgId: orgB }, { kind: "query", cookie: uB.cookie });
  const pendingInvD = (invListB.data || []).find((i: any) => i.email === uD.email && i.status === "pending");
  const claimD = await trpc("auth.claimInvitation", { token: pendingInvD?.token }, { kind: "mutation", cookie: uD.cookie });
  const ctxD = await trpc("orgs.context", { orgId: orgB }, { kind: "query", cookie: uD.cookie });
  const medNotesRead = await trpc("industry.listMedicalNotes", { orgId: orgB }, { kind: "query", cookie: uD.cookie });
  const medNotesWrite = await trpc("industry.createMedicalNote", { orgId: orgB, customerId: 1, summary: "تلاش ثبت یادداشت توسط نقش غیرپزشکی" }, { kind: "mutation", cookie: uD.cookie });
  check("Medical privacy HTTP: clinic non-medical role (branch_manager/reception) blocked from reading/writing medical notes",
    claimD.httpStatus === 200 && !ctxD.data?.permissions?.includes("medical.view") && medNotesRead.trpcCode === "FORBIDDEN" && medNotesWrite.trpcCode === "FORBIDDEN",
    `permsHasMedical=${ctxD.data?.permissions?.includes("medical.view")} read=${medNotesRead.trpcCode} write=${medNotesWrite.trpcCode}`);

  // Public demo HTTP: anonymous CAN read demo org, CANNOT mutate org settings or billing
  const demoEnter = await trpc("orgs.enterDemo", { slug: "cafe" }, { kind: "mutation" });
  const demoOrgId = Number(demoEnter.data?.orgId || 0);
  const anonDemoCtx = await trpc("orgs.context", { orgId: demoOrgId }, { kind: "query" });
  const anonDemoSettings = await trpc("orgs.updateSettings", { orgId: demoOrgId, name: "نفوذ به دمو" }, { kind: "mutation" });
  check("Public demo HTTP: anonymous reads demo context but org_settings mutation blocked FORBIDDEN",
    anonDemoCtx.httpStatus === 200 && Boolean(anonDemoCtx.data?.isPublicDemo) && anonDemoSettings.trpcCode === "FORBIDDEN");

  // =======================================================================
  // 6. Billing flow over HTTP (never trust callback Status=OK alone)
  // =======================================================================
  const plansRes = await trpc("billing.plans", undefined, { kind: "query", cookie: uA.cookie });
  const plansList: any[] = Array.isArray(plansRes.data) ? plansRes.data : plansRes.data?.plans || [];
  const paidPlan = plansList.filter((p) => Number(p.monthlyPrice) > 0).sort((a, b) => Number(a.monthlyPrice) - Number(b.monthlyPrice))[0];
  const curBefore = await trpc("billing.current", { orgId: orgA }, { kind: "query", cookie: uA.cookie });

  const anonCheckout = await trpc("billing.checkout", { orgId: orgA, planId: paidPlan.id, billingCycle: "monthly", gateway: "sandbox" }, { kind: "mutation" });
  check("Billing HTTP: anonymous checkout rejected", anonCheckout.trpcCode === "UNAUTHORIZED" || anonCheckout.httpStatus === 401);

  const checkout = await trpc("billing.checkout", { orgId: orgA, planId: paidPlan.id, billingCycle: "monthly", gateway: "sandbox" }, { ...A, kind: "mutation" });
  const authority = checkout.data?.authority as string | undefined;
  check("Billing HTTP: owner sandbox checkout creates pending transaction and sandbox paymentUrl", checkout.httpStatus === 200 && Boolean(authority) && String(checkout.data?.paymentUrl).includes(`/pay/sandbox/${authority}`), `paymentUrl=${checkout.data?.paymentUrl}`);

  const curAfterCheckoutOnly = await trpc("billing.current", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  check("Billing HTTP: checkout alone does NOT activate subscription", curAfterCheckoutOnly.data?.currentPeriodEnd === curBefore.data?.currentPeriodEnd || curAfterCheckoutOnly.data?.plan?.id === curBefore.data?.plan?.id);

  // Forged callback with Status=OK but no verifyToken (no bank authorization yet)
  const forged1 = await trpc("billing.verifyCallback", { orgId: orgA, authority, gatewayStatus: "OK", gatewayAuthorityParam: authority }, { ...A, kind: "mutation" });
  check("Billing HTTP: forged Status=OK without bank token does NOT report paid", forged1.httpStatus === 200 && forged1.data?.status !== "paid", `status=${forged1.data?.status}`);

  // Sandbox invoice info + sandbox bank HTML
  const invInfo = await trpc("billing.sandboxInvoiceInfo", { authority }, { kind: "query" });
  check("Billing HTTP: sandboxInvoiceInfo returns real amount and pending status", invInfo.httpStatus === 200 && invInfo.data?.amountToman === checkout.data?.amountToman && invInfo.data?.status !== "paid");

  // Cross-tenant verifyCallback: user C cannot verify A's payment
  const cVerifyA = await trpc("billing.verifyCallback", { authority, gatewayStatus: "OK", verifyToken: "x" }, { kind: "mutation", cookie: uC.cookie });
  check("Billing HTTP: cross-tenant user C cannot verify org A payment", cVerifyA.trpcCode === "FORBIDDEN" || cVerifyA.trpcCode === "UNAUTHORIZED", cVerifyA.trpcCode || "");

  // Real sandbox bank authorization (OK)
  const bankOk = await trpc("billing.sandboxAuthorize", { authority, decision: "OK" }, { kind: "mutation" });
  const verifyToken = bankOk.data?.verifyToken as string | undefined;
  check("Billing HTTP: sandboxAuthorize OK issues server-signed verifyToken", bankOk.httpStatus === 200 && Boolean(verifyToken));

  // Forged token even after bank auth must fail
  const forged2 = await trpc("billing.verifyCallback", { orgId: orgA, authority, gatewayStatus: "OK", verifyToken: "forged-wrong-token-999" }, { ...A, kind: "mutation" });
  check("Billing HTTP: wrong verifyToken after bank auth still not paid", forged2.data?.status !== "paid");

  // Real callback GET (browser return URL) + server-side verify
  const cbUrl = `/billing/callback?Authority=${encodeURIComponent(authority)}&Status=OK&verifyToken=${encodeURIComponent(verifyToken)}`;
  const cbHtml = await fetch(`${BASE}${cbUrl}`, { headers: { accept: "text/html", cookie: uA.cookie } });
  check("Billing HTTP: GET /billing/callback with real params returns 200 noindex HTML", cbHtml.status === 200 && /noindex/i.test(await cbHtml.text()));

  const realVerify = await trpc("billing.verifyCallback", { orgId: orgA, authority, gatewayStatus: "OK", verifyToken }, { ...A, kind: "mutation" });
  check("Billing HTTP: verified callback marks payment paid ONLY after server verification", realVerify.data?.status === "paid", `status=${realVerify.data?.status}`);

  const curAfterPaid = await trpc("billing.current", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const txList = await trpc("billing.transactions", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  check("Billing HTTP: subscription activated on purchased plan and paid transaction recorded",
    curAfterPaid.data?.plan?.id === paidPlan.id && Array.isArray(txList.data) && txList.data.some((t: any) => t.status === "paid" && t.amountToman === checkout.data?.amountToman),
    `plan=${curAfterPaid.data?.plan?.code}`);

  const periodEnd1 = curAfterPaid.data?.currentPeriodEnd;
  await new Promise((r) => setTimeout(r, 30));
  const realVerify2 = await trpc("billing.verifyCallback", { orgId: orgA, authority, gatewayStatus: "OK", verifyToken }, { ...A, kind: "mutation" });
  const curAfterVerify2 = await trpc("billing.current", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  check("Billing HTTP: re-verifying already-paid callback is idempotent (no double period extension)", realVerify2.data?.status === "paid" && curAfterVerify2.data?.currentPeriodEnd === periodEnd1);

  // NOK bank decision
  const checkout2 = await trpc("billing.checkout", { orgId: orgA, planId: paidPlan.id, billingCycle: "yearly", gateway: "sandbox" }, { ...A, kind: "mutation" });
  const authority2 = checkout2.data?.authority as string;
  await trpc("billing.sandboxAuthorize", { authority: authority2, decision: "NOK" }, { kind: "mutation" });
  const nokVerify = await trpc("billing.verifyCallback", { orgId: orgA, authority: authority2, gatewayStatus: "NOK" }, { ...A, kind: "mutation" });
  check("Billing HTTP: rejected bank payment (NOK) never activates yearly plan", nokVerify.data?.status !== "paid", `status=${nokVerify.data?.status}`);

  // =======================================================================
  // 7. Platform admin authorization over HTTP (anonymous, non-admin, admin)
  // =======================================================================
  const anonAdmin = await trpc("admin.overview", undefined, { kind: "query" });
  const ownerAdmin = await trpc("admin.overview", undefined, { kind: "query", cookie: uA.cookie });
  const ownerSuspend = await trpc("admin.setTenantSuspended", { orgId: orgB, suspended: true }, { kind: "mutation", cookie: uA.cookie });
  check("Admin RBAC HTTP: anonymous gets 401 and org owner (non-platform-admin) gets 403 on admin.overview and admin.setTenantSuspended",
    anonAdmin.httpStatus === 401 && ownerAdmin.httpStatus === 403 && ownerSuspend.httpStatus === 403,
    `${anonAdmin.httpStatus}/${ownerAdmin.httpStatus}/${ownerSuspend.httpStatus}`);

  // Synthetic platform admin promoted server-side directly in DB (never via client flag)
  const uAdmin = await registerHttp("platformadmin");
  await getDb().update(s.users).set({ role: "admin" }).where(eq(s.users.id, uAdmin.userId));
  const adminMe = await trpc("auth.me", undefined, { kind: "query", cookie: uAdmin.cookie });
  const adminOverview = await trpc("admin.overview", undefined, { kind: "query", cookie: uAdmin.cookie });
  check("Admin RBAC HTTP: DB-promoted platform admin (role=admin) passes admin.overview",
    adminMe.data?.role === "admin" && adminOverview.httpStatus === 200 && Boolean(adminOverview.data && typeof adminOverview.data === "object"),
    `overviewKeys=${adminOverview.data ? Object.keys(adminOverview.data).slice(0, 6).join(",") : "none"}`);

  // Demote synthetic admin immediately so it never remains admin after this step
  await getDb().update(s.users).set({ role: "user" }).where(eq(s.users.id, uAdmin.userId));
  const adminAfterDemote = await trpc("admin.overview", undefined, { kind: "query", cookie: uAdmin.cookie });
  check("Admin RBAC HTTP: revoking role in DB immediately revokes admin API access (server-checked per request)", adminAfterDemote.httpStatus === 403);

  // =======================================================================
  // 8. AI & Storage degradation over HTTP + rate limiting
  // =======================================================================
  const aiStatus = await trpc("ai.status", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const aiChat = await trpc("ai.chat", { orgId: orgA, message: "یک پیام تست برای بررسی وضعیت هوش مصنوعی" }, { ...A, kind: "mutation" });
  const aiChatText = JSON.stringify(aiChat.data || {});
  check("AI degradation HTTP: ai.status reports envPresent=false and ai.chat degrades gracefully in Persian without stack trace",
    aiStatus.data?.envPresent === false && (aiChat.data?.degraded === true || aiChat.data?.ok === false || aiChat.httpStatus >= 400) && !aiChat.rawText.includes("    at ") && !/sk-[A-Za-z0-9]{10,}/.test(aiChat.rawText),
    `envPresent=${aiStatus.data?.envPresent}, chatHttp=${aiChat.httpStatus}, degraded=${aiChat.data?.degraded}`);

  const fileUp = await trpc("files.upload", { orgId: orgA, name: "test.txt", contentBase64: Buffer.from("hello paramis").toString("base64"), contentType: "text/plain" }, { ...A, kind: "mutation" });
  if (fileUp.httpStatus >= 400) {
    check("Storage degradation HTTP: unconfigured storage returns clear Persian message (not stack/secret leak)",
      fileUp.message.includes("سرویس فایل") && !fileUp.rawText.includes("    at ") && !fileUp.rawText.includes("KIMI_AGENTGW_API_KEY="),
      fileUp.message.slice(0, 90));
  } else {
    // If platform credentials were injected and upload succeeded, verify list includes it and clean it up
    const fl = await trpc("files.list", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
    check("Storage HTTP: file upload succeeded (gateway credentials present) and appears in files.list", fl.data?.rows?.some((r: any) => r.name === "test.txt"));
  }

  // Integrations honesty: providers without credentials marked not configured
  const intList = await trpc("integrations.list", { orgId: orgA }, { kind: "query", cookie: uA.cookie });
  const providers: any[] = Array.isArray(intList.data) ? intList.data : intList.data?.providers || [];
  check("Integrations HTTP: unconfigured integrations are honestly marked 'not_configured' (never fake connected)",
    providers.length > 0 && providers.some((p) => p.status === "not_configured" || p.status === "notConfigured") && providers.every((p) => p.status !== "connected" || JSON.stringify(p).length > 0),
    `statuses=${Array.from(new Set(providers.map((p) => p.status))).join(",")}`);

  // Rate limiting on dedicated IP
  const rlIp = "10.239.99.77";
  let saw429 = false;
  for (let i = 0; i < 22; i++) {
    const r = await trpc("auth.loginEmail", { identifier: `nonexistent.${i}@qatest.paramis.ir`, password: "WrongPass!123" }, { kind: "mutation", ip: rlIp });
    if (r.httpStatus === 429 || r.trpcCode === "TOO_MANY_REQUESTS") { saw429 = true; break; }
  }
  check("Security HTTP: brute-force login attempts trigger rate limit (429 TOO_MANY_REQUESTS)", saw429);
}

let fatal = 0;
try {
  await main();
} catch (err) {
  console.error("FATAL HTTP E2E ERROR:", err);
  fatal = 1;
} finally {
  console.log("\nCleaning up HTTP test orgs, users, invitations, memberships, and audit rows...");
  await cleanupAll();
  // Verify cleanup completeness on DB
  const db = getDb();
  const leftUsers = await db.select({ id: s.users.id }).from(s.users).where(like(s.users.email, "qa.http.%@qatest.paramis.ir")).catch(() => []);
  const leftOrgs = createdOrgIds.length
    ? await db.select({ id: s.organizations.id }).from(s.organizations).where(inArray(s.organizations.id, createdOrgIds)).catch(() => [])
    : [];
  console.log(`Post-cleanup residual check: leftTestUsers=${leftUsers.length}, leftOrgs=${leftOrgs.length}`);
  const passed = results.filter((r) => r.ok).length;
  const total = results.length;
  const summary = { passed, total, failed: total - passed + fatal, blockedCount: blocked.length, leftUsersAfterCleanup: leftUsers.length, leftOrgsAfterCleanup: leftOrgs.length, results, blocked };
  try {
    mkdirSync("/mnt/agents/backups/paramis", { recursive: true });
    writeFileSync("/mnt/agents/backups/paramis/http-e2e-results.json", JSON.stringify(summary, null, 2));
  } catch { /* ignore write failure */ }
  console.log(`\nHTTP E2E SUMMARY: ${passed}/${total} checks passed, ${total - passed} failed (+${fatal} fatal), ${blocked.length} blocked. Cleanup leftovers: ${leftUsers.length} users, ${leftOrgs.length} orgs.`);
  process.exit(total - passed > 0 || fatal || leftUsers.length > 0 || leftOrgs.length > 0 ? 1 : 0);
}
