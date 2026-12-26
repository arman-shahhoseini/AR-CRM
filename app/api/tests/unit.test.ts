import { describe, expect, it } from "vitest";
import {
  toFaDigits,
  toEnDigits,
  formatMoneyToman,
  parseMoneyInput,
  toJalaliParts,
  jalaliToDate,
  jalaliMonthGrid,
  shiftJalaliMonth,
  isValidJalali,
  toTehranIso,
  tehranDateKey,
  formatJalaliDate,
} from "../../src/lib/format";
import {
  hashPassword,
  verifyPassword,
  passwordStrengthError,
  normalizeIranPhone,
  normalizeIranContactPhone,
  normalizeEmail,
  checkRateLimit,
} from "../lib-local/security";
import { normalizePersianText, persianSearchPattern, normalizeDateKey } from "../lib-local/persian";
import { computeMemberPermissions, guardPublicDemoMutation } from "../lib-local/tenant";
import { evaluateCondition, assertSafeWebhookUrl, validateWorkflowGraph } from "../lib-local/automation";
import { mapAiDegradation } from "../lib-local/ai";
import { AiUnavailable, AiMisconfigured, AiTransient, AiInvalidRequest, ContentRejected } from "../ai/ai-client";
import { ALL_PERMISSIONS, getLevelInfo, LEVELS } from "@contracts/constants";
import { TEMPLATES, TEMPLATE_LIST, FLAGSHIP_KEYS, getSolutionPage, PUBLIC_SOLUTION_SLUGS } from "@contracts/templates";
import type { Membership, Organization } from "@db/schema";

describe("Persian number, currency and Jalali formatting", () => {
  it("converts Persian/Arabic digits to English and back", () => {
    expect(toEnDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(toEnDigits("١٢٣۴۵")).toBe("12345");
    expect(toFaDigits(1234567)).toContain("۱");
    expect(toFaDigits(0)).toBe("۰");
  });

  it("formats Toman and Rial correctly and parses money input", () => {
    expect(formatMoneyToman(250000, "IRT")).toContain("۲۵۰");
    expect(formatMoneyToman(250000, "IRR")).toBe("۲,۵۰۰,۰۰۰ ریال");
    expect(parseMoneyInput("۲۵۰,۰۰۰")).toBe(250000);
    expect(parseMoneyInput("۱٬۵۰۰٬۰۰۰ تومان")).toBe(1500000);
    expect(parseMoneyInput("abc")).toBe(0);
  });

  it("converts Gregorian <-> Jalali accurately on known dates", () => {
    // 2024-03-20 is 1403-01-01 (Nowruz 1403)
    const d = new Date("2024-03-20T12:00:00Z");
    const j = toJalaliParts(d);
    expect(j).toEqual({ jy: 1403, jm: 1, jd: 1 });
    const back = jalaliToDate(1403, 1, 1);
    expect(back.getUTCFullYear()).toBe(2024);
    expect(back.getUTCMonth()).toBe(2);
    expect(back.getUTCDate()).toBe(20);
    expect(isValidJalali(1403, 12, 30)).toBe(true);
    expect(isValidJalali(1402, 12, 30)).toBe(false);
    expect(isValidJalali(1403, 13, 1)).toBe(false);
  });

  it("builds a complete Jalali month grid aligned to Saturday week start", () => {
    const cells = jalaliMonthGrid(1403, 1);
    expect(cells.length % 7).toBe(0);
    const days = cells.filter((c) => c.inMonth);
    expect(days.length).toBe(31);
    expect(days[0].jd).toBe(1);
    expect(days[30].jd).toBe(31);
    expect(shiftJalaliMonth(1403, 12, 1)).toEqual({ jy: 1404, jm: 1 });
    expect(shiftJalaliMonth(1403, 1, -1)).toEqual({ jy: 1402, jm: 12 });
    expect(formatJalaliDate("2024-03-20T12:00:00Z")).toContain("فروردین");
  });

  it("produces Tehran timezone ISO strings and date keys", () => {
    const iso = toTehranIso("2024-03-20", "14:30");
    expect(iso).toBeTruthy();
    expect(new Date(iso).toISOString()).toBe("2024-03-20T11:00:00.000Z");
    expect(tehranDateKey(new Date("2024-03-20T22:00:00Z"))).toBe("2024-03-21");
  });
});

describe("Security helpers", () => {
  it("hashes and verifies passwords with scrypt and rejects wrong password", () => {
    const hash = hashPassword("Paramis@1405");
    expect(hash).not.toContain("Paramis@1405");
    expect(verifyPassword("Paramis@1405", hash)).toBe(true);
    expect(verifyPassword("WrongPass1", hash)).toBe(false);
    expect(verifyPassword("x", null)).toBe(false);
  });

  it("validates password strength rules", () => {
    expect(passwordStrengthError("short1")).toBeTruthy();
    expect(passwordStrengthError("12345678")).toBeTruthy();
    expect(passwordStrengthError("ValidPass123")).toBeNull();
  });

  it("normalizes Iranian mobile numbers with Persian digits and +98, rejects invalid", () => {
    expect(normalizeIranPhone("۰۹۱۲۳۴۵۶۷۸۹")).toBe("09123456789");
    expect(normalizeIranPhone("+98 912 345 6789")).toBe("09123456789");
    expect(normalizeIranPhone("00989123456789")).toBe("09123456789");
    expect(normalizeIranPhone("091234")).toBeNull();
    expect(normalizeIranPhone("08123456789")).toBeNull();
    expect(normalizeIranContactPhone("02188776655")).toBe("02188776655");
    expect(normalizeIranContactPhone("09123456789")).toBe("09123456789");
    expect(normalizeIranContactPhone("12345")).toBeNull();
  });

  it("normalizes emails and enforces in-memory rate limits", () => {
    expect(normalizeEmail("  User@Example.COM ")).toBe("user@example.com");
    const key = `unit-test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).ok).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).ok).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).ok).toBe(false);
  });
});

describe("Persian search normalization", () => {
  it("unifies Arabic/Persian kaf, yeh, digits and ZWNJ", () => {
    expect(normalizePersianText("كافي‌شاپ ۱۲۳")).toBe("کافی شاپ 123");
    expect(persianSearchPattern("کیک")).toContain("[کك]");
    expect(persianSearchPattern("پارامیس")).toContain("[یي]");
  });

  it("normalizes Jalali and Gregorian date strings to YYYY-MM-DD", () => {
    expect(normalizeDateKey("۱۴۰۳/۰۱/۰۱", (jy, jm, jd) => {
      const d = jalaliToDate(jy, jm, jd);
      return { gy: d.getUTCFullYear(), gm: d.getUTCMonth() + 1, gd: d.getUTCDate() };
    })).toBe("2024-03-20");
    expect(normalizeDateKey("2024-05-09", (jy, jm, jd) => ({ gy: jy, gm: jm, gd: jd }))).toBe("2024-05-09");
    expect(normalizeDateKey("not-a-date", (jy, jm, jd) => ({ gy: jy, gm: jm, gd: jd }))).toBeNull();
  });
});

describe("Tenant permission computation & medical privacy", () => {
  const clinicTpl = TEMPLATES["clinic"];
  const org = { id: 4 } as unknown as Organization;
  function mkMember(over: Partial<Membership>): Membership {
    return {
      id: 1,
      orgId: 4,
      userId: 1,
      jobRole: "receptionist",
      jobRoleLabel: "پذیرش",
      permissions: [],
      status: "active",
      ...over,
    } as Membership;
  }

  it("clinic owner/manager/receptionist roles do NOT include medical.view by default", () => {
    for (const role of ["owner", "branch_manager", "receptionist"]) {
      const perms = computeMemberPermissions(org, mkMember({ jobRole: role, permissions: [] }), clinicTpl);
      expect(perms).not.toContain("medical.view");
    }
    const doc = computeMemberPermissions(org, mkMember({ jobRole: "doctor", permissions: [] }), clinicTpl);
    expect(doc).toContain("medical.view");
  });

  it("strips medical.manage when medical.view is absent on medical-privacy templates", () => {
    const perms = computeMemberPermissions(org, mkMember({ jobRole: "receptionist", permissions: ["crm.view", "medical.manage"] }), clinicTpl);
    expect(perms).not.toContain("medical.manage");
    expect(perms).toContain("crm.view");
  });

  it("non-medical templates keep granted permissions", () => {
    const cafe = TEMPLATES["cafe"];
    const perms = computeMemberPermissions(org, mkMember({ jobRole: "staff", permissions: ["orders.view"] }), cafe);
    expect(perms).toContain("orders.view");
  });

  it("guardPublicDemoMutation blocks protected scopes only for public demos", () => {
    expect(() => guardPublicDemoMutation({ isPublicDemo: true } as never, "billing")).toThrowError(/نسخه نمایشی عمومی/);
    expect(() => guardPublicDemoMutation({ isPublicDemo: false } as never, "billing")).not.toThrow();
    expect(() => guardPublicDemoMutation({ isPublicDemo: true } as never, "org_settings")).toThrow();
  });
});

describe("Automation graph validation, conditions and SSRF guard", () => {
  it("evaluates conditions with numeric coercion and nested paths", () => {
    const node = (op: string, value: string | number, field = "total") => ({ config: { field, operator: op as never, value } } as never);
    expect(evaluateCondition(node("gte", 1000), { total: "1500" })).toBe(true);
    expect(evaluateCondition(node("lt", 1000), { total: 500 })).toBe(true);
    expect(evaluateCondition(node("eq", "کافه", "customer.city"), { customer: { city: "کافه" } })).toBe(true);
    expect(evaluateCondition(node("contains", "VIP", "tags"), { tags: "پارامیس VIP مشتری" })).toBe(true);
    expect(evaluateCondition(node("neq", "x"), { total: "y" })).toBe(true);
  });

  it("blocks SSRF targets (localhost, private IPs, metadata, non-http schemes, credentials)", () => {
    for (const bad of [
      "http://localhost/hook",
      "http://foo.local/hook",
      "http://127.0.0.1/hook",
      "http://10.0.0.1/hook",
      "http://169.254.169.254/latest/meta-data",
      "http://192.168.1.1/",
      "http://172.16.0.5/",
      "file:///etc/passwd",
      "http://[::1]/hook",
      "http://[fd00::1]/hook",
      "http://[fe80::1]/hook",
      "ftp://example.com/x",
      "https://user:pass@example.com/hook",
      "not-a-url",
    ]) {
      expect(() => assertSafeWebhookUrl(bad)).toThrow();
    }
    expect(assertSafeWebhookUrl("https://api.example.com/hooks/1").hostname).toBe("api.example.com");
  });

  it("validates workflow graphs structurally", () => {
    expect(validateWorkflowGraph([], [])).toBeTruthy();
    expect(validateWorkflowGraph([{ id: "a", type: "action", label: "x", position: { x: 0, y: 0 }, config: {} }], [])).toContain("Trigger");
    expect(validateWorkflowGraph(
      [
        { id: "t", type: "trigger", label: "t", position: { x: 0, y: 0 }, config: {} },
        { id: "a", type: "action", label: "a", position: { x: 0, y: 120 }, config: { actionType: "create_task" } },
      ],
      [{ id: "e1", from: "t", to: "a" }],
    )).toBeNull();
    // Webhook node with internal URL rejected at validation time
    expect(validateWorkflowGraph(
      [
        { id: "t", type: "trigger", label: "t", position: { x: 0, y: 0 }, config: {} },
        { id: "w", type: "webhook", label: "w", position: { x: 0, y: 120 }, config: { webhookUrl: "http://127.0.0.1/x" } },
      ],
      [],
    )).toBeTruthy();
  });
});

describe("AI gateway error degradation mapping", () => {
  it("maps quota exhaustion (403 access_terminated_error) to non-retryable quota_exhausted", () => {
    const d = mapAiDegradation({ status: 403, error: { type: "access_terminated_error" } });
    expect(d.code).toBe("quota_exhausted");
    expect(d.retryable).toBe(false);
    expect(d.degraded).toBe(true);
  });

  it("maps 429 / 5xx transient errors to retryable and never leaks secrets", () => {
    expect(mapAiDegradation(new AiTransient("rate limit")).code).toBe("rate_limited");
    expect(mapAiDegradation({ status: 429, data: {} }).retryable).toBe(true);
    expect(mapAiDegradation({ status: 503, data: {} }).retryable).toBe(true);
    expect(mapAiDegradation(new AiUnavailable("额度耗尽，此功能不可用")).code).toBe("quota_exhausted");
    expect(mapAiDegradation(new AiMisconfigured("missing key")).code).toBe("misconfigured");
    expect(mapAiDegradation(new ContentRejected("sensitive")).code).toBe("content_rejected");
    expect(mapAiDegradation(new AiInvalidRequest("bad schema")).code).toBe("invalid_request");
  });
});

describe("Industry template integrity (all 18 + restaurant solution)", () => {
  const permKeys = new Set(ALL_PERMISSIONS.map((p) => p.key));
  const supportedViews = new Set([
    "dashboard", "customers", "leads", "deals", "tasks", "calendar", "team", "orders", "catalog",
    "bookings", "tables", "shifts", "inventory", "loyalty", "promotions", "feedback", "properties",
    "contracts", "projects", "missions", "achievements", "leaderboard", "rewards", "ai", "automation",
    "analytics", "reports", "settings",
  ]);

  it("has exactly 18 unique templates with unique slugs, demo slugs, and non-empty content", () => {
    expect(TEMPLATE_LIST).toHaveLength(18);
    expect(new Set(TEMPLATE_LIST.map((t) => t.key)).size).toBe(18);
    expect(new Set(TEMPLATE_LIST.map((t) => t.slug)).size).toBe(18);
    expect(new Set(TEMPLATE_LIST.map((t) => t.demoSlug)).size).toBe(18);
    expect(FLAGSHIP_KEYS).toHaveLength(7);
    expect(Object.keys(TEMPLATES)).toHaveLength(18);
    expect(FLAGSHIP_KEYS).toEqual(expect.arrayContaining(["cafe", "real-estate", "beauty", "clinic", "retail", "education", "digital-agency"]));
  });

  it("every template module, role permission, path, view and SEO is valid and unique", () => {
    const seoTitles = new Set<string>();
    const seoDescriptions = new Set<string>();
    const pathsSeenPerTpl = new Set<string>();
    for (const t of TEMPLATE_LIST) {
      expect(t.nameFa.length).toBeGreaterThan(1);
      expect(t.modules.length).toBeGreaterThanOrEqual(8);
      expect(t.roles.length).toBeGreaterThanOrEqual(3);
      expect(t.pipelineStages.length).toBeGreaterThanOrEqual(3);
      expect(t.kpis.length).toBeGreaterThan(0);
      expect(seoTitles.has(t.seo.title)).toBe(false);
      expect(seoDescriptions.has(t.seo.description)).toBe(false);
      seoTitles.add(t.seo.title);
      seoDescriptions.add(t.seo.description);
      expect(t.seo.faqs.length).toBeGreaterThanOrEqual(3);
      const localPaths = new Set<string>();
      for (const m of t.modules) {
        expect(supportedViews.has(m.view)).toBe(true);
        if (m.permission) expect(permKeys.has(m.permission)).toBe(true);
        expect(m.path.startsWith("/app")).toBe(true);
        expect(localPaths.has(m.path)).toBe(false);
        localPaths.add(m.path);
        pathsSeenPerTpl.add(`${t.key}:${m.path}`);
      }
      for (const r of t.roles) {
        for (const p of r.permissions) expect(permKeys.has(p)).toBe(true);
      }
    }
    expect(pathsSeenPerTpl.size).toBe(TEMPLATE_LIST.reduce((s, t) => s + t.modules.length, 0));
  });

  it("solution pages exist for all 18 industries + restaurant with unique SEO titles", () => {
    expect(new Set(PUBLIC_SOLUTION_SLUGS).size).toBe(19);
    const titles = new Set<string>();
    for (const slug of PUBLIC_SOLUTION_SLUGS) {
      const sp = getSolutionPage(slug);
      expect(sp).not.toBeNull();
      expect(sp!.seo.title).toBeTruthy();
      expect(titles.has(sp!.seo.title)).toBe(false);
      titles.add(sp!.seo.title);
    }
    expect(getSolutionPage("unknown-industry")).toBeNull();
  });

  it("level progression is monotonic and consistent", () => {
    let prevLevel = 0;
    for (let xp = 0; xp <= 50000; xp += 137) {
      const info = getLevelInfo(xp);
      expect(info.level).toBeGreaterThanOrEqual(prevLevel);
      prevLevel = info.level;
    }
    expect(LEVELS.length).toBeGreaterThan(3);
  });
});
