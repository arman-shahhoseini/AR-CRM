import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { generateText } from "ai";
import { TEMPLATE_LIST, TEMPLATES, getSolutionPage } from "@contracts/templates";
import { ALL_PERMISSIONS } from "@contracts/constants";
import { createKimiGateway, listModels } from "../ai/ai-client";
import { getEffectiveTemplateModules } from "../lib-local/template-modules";
import {
  buildVisibleModules,
  findModuleForPath,
  normalizePath,
  resolveWorkspaceHref,
} from "../../src/lib/nav";

const rootDir = path.resolve(import.meta.dirname, "../..");
const readSrc = (rel: string) => readFileSync(path.join(rootDir, rel), "utf8");

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else if (full.endsWith(".ts") || full.endsWith(".tsx")) out.push(full);
  }
  return out;
}

function extractSupportedViews(): string[] {
  const src = readSrc("src/components/workspace/views/index.tsx");
  const m = src.match(/export const SUPPORTED_VIEWS\s*=\s*\[([\s\S]*?)\]\s*as const/);
  expect(m, "SUPPORTED_VIEWS export must exist").toBeTruthy();
  return Array.from(m![1].matchAll(/"([a-z0-9_]+)"/g)).map((x) => x[1]);
}

function routePatternsFromApp(): string[] {
  const src = readSrc("src/App.tsx");
  const patterns = Array.from(src.matchAll(/<Route\s+path="([^"]+)"/g)).map((m) => m[1]);
  return patterns;
}

function matchesPattern(targetPath: string, patterns: string[]): boolean {
  const clean = targetPath.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  for (const raw of patterns) {
    if (raw === "*") continue;
    if (raw.endsWith("/*")) {
      const prefix = raw.slice(0, -2);
      if (clean === prefix || clean.startsWith(`${prefix}/`)) return true;
      continue;
    }
    const regex = new RegExp(
      "^" + raw.split("/").map((seg) => (seg.startsWith(":") ? "[^/]+" : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("/") + "$",
    );
    if (regex.test(clean)) return true;
  }
  // Single-segment root slugs are handled by RootSlugRoute (redirect if known solution, else real 404 UI)
  if (/^\/[^/]+$/.test(clean)) return true;
  return false;
}

describe("Route architecture (Phase 1)", () => {
  const patterns = routePatternsFromApp();

  it("registers every public, auth, demo, billing, onboarding, workspace, and admin route", () => {
    const expected = [
      "/", "/features", "/solutions", "/solutions/:slug", "/industries", "/pricing",
      "/about", "/contact", "/faq", "/blog", "/blog/:slug", "/help", "/privacy", "/terms",
      "/login", "/register", "/forgot-password", "/reset-password", "/verify", "/invite/:token",
      "/:slug", "*", "/onboarding", "/demo", "/demo/:slug", "/w/:slug",
      "/billing/callback", "/billing", "/pay/sandbox/:authority", "/admin",
      "/app", "/app/*", "/auth", "/auth/login", "/auth/register",
    ];
    for (const p of expected) expect(patterns).toContain(p);
  });

  it("wraps protected routes in the correct guards", () => {
    const src = readSrc("src/App.tsx");
    expect(src).toMatch(/<RequireAuth>\s*<OnboardingPage\s*\/>\s*<\/RequireAuth>/);
    expect(src).toMatch(/<RequireSuperAdmin>\s*<AdminConsolePage\s*\/>\s*<\/RequireSuperAdmin>/);
    // Workspace handles anonymous public demo + server-side tenant guards internally.
    expect(src).not.toMatch(/<RequireAuth>\s*<WorkspacePage/);
  });

  it("uses /login as canonical LOGIN_PATH and redirects legacy /auth paths preserving query", () => {
    expect(readSrc("src/const.ts")).toContain('export const LOGIN_PATH = "/login"');
    const app = readSrc("src/App.tsx");
    expect(app).toContain('<RedirectPreserveSearch to="/login" />');
    expect(app).toContain('<RedirectPreserveSearch to="/register" />');
    expect(app).toContain('<RedirectPreserveSearch to="/app/billing" />');
  });

  it("never routes to the Vite placeholder Home.tsx", () => {
    const app = readSrc("src/App.tsx");
    expect(app).toContain('import("@/pages/public/Home")');
    expect(app).not.toContain('import("@/pages/Home")');
  });

  it("all literal Link/href/navigate targets in src resolve to a registered route or server endpoint", () => {
    const files = walkFiles(path.join(rootDir, "src"));
    const serverPrefixes = ["/api/", "/sitemap.xml", "/robots.txt"];
    const unresolved: string[] = [];
    for (const file of files) {
      const s = readFileSync(file, "utf8");
      const found: string[] = [];
      for (const m of s.matchAll(/(?:to|href)\s*=\s*["'`](\/[^"'`]*)["'`]/g)) found.push(m[1]);
      for (const m of s.matchAll(/navigate\(\s*["'`](\/[^"'`]*)["'`]/g)) found.push(m[1]);
      for (const raw of found) {
        if (raw.includes("*")) continue; // glob patterns, not links
        const clean = raw.split("?")[0].split("#")[0];
        if (serverPrefixes.some((p) => raw === p || clean.startsWith(p))) continue;
        // Template-literal static segment before ${...} interpolation
        const staticPrefix = clean.split("${")[0].replace(/\/+$/, "") || "/";
        if (clean.includes("${")) {
          // Parameterized hrefs must have a matching dynamic route prefix
          const okDynamic =
            matchesPattern(staticPrefix, patterns) ||
            ["/solutions", "/blog", "/invite", "/demo", "/w", "/app", "/login", "/register", "/pay/sandbox"].some(
              (p) => staticPrefix === p || staticPrefix.startsWith(`${p}/`),
            );
          if (!okDynamic) unresolved.push(`${path.relative(rootDir, file)} -> ${raw}`);
          continue;
        }
        if (!matchesPattern(clean, patterns)) unresolved.push(`${path.relative(rootDir, file)} -> ${raw}`);
      }
    }
    expect(unresolved).toEqual([]);
  });
});

describe("Workspace module resolution & permissions (Phase 2)", () => {
  const supportedViews = extractSupportedViews();
  const allPermKeys = new Set(ALL_PERMISSIONS.map((p) => p.key));

  it("covers all 30 supported views and maps every supported view to a renderer case", () => {
    expect(supportedViews.length).toBe(30);
    const rendererSrc = readSrc("src/components/workspace/views/index.tsx");
    for (const v of supportedViews) {
      expect(rendererSrc).toContain(`case "${v}":`);
    }
  });

  it("all 18 templates expose only supported views and valid permission keys, all resolvable", () => {
    expect(TEMPLATE_LIST.length).toBe(18);
    const reachedViews = new Set<string>();
    for (const t of TEMPLATE_LIST) {
      const canAll = () => true;
      const visible = buildVisibleModules(t, {}, canAll);
      // Dashboard and settings must always be present
      expect(visible.some((m) => m.view === "dashboard")).toBe(true);
      expect(visible.some((m) => m.view === "settings")).toBe(true);

      for (const m of t.modules) {
        expect(supportedViews).toContain(m.view);
        if (m.permission) expect(allPermKeys.has(m.permission)).toBe(true);
        const res = findModuleForPath(m.path, visible, t);
        expect(res.status, `${t.key} ${m.key} (${m.path})`).toBe("found");
        if (res.status === "found") expect(res.module.key).toBe(m.key);
        reachedViews.add(m.view);
      }

      // /app always resolves to dashboard
      const rootRes = findModuleForPath("/app", visible, t);
      expect(rootRes.status).toBe("found");
      if (rootRes.status === "found") expect(rootRes.module.view).toBe("dashboard");

      // Universal finance and billing views are reachable when permitted
      for (const p of ["/app/finance", "/app/billing"]) {
        const r = findModuleForPath(p, visible, t);
        expect(r.status).toBe("found");
      }
      reachedViews.add("finance");
      reachedViews.add("billing");
    }
    for (const v of supportedViews) expect(reachedViews.has(v), `view ${v} reachable across templates`).toBe(true);
  });

  it("returns forbidden_or_disabled (never missing or found) for disabled or permission-denied modules", () => {
    const t = TEMPLATES.cafe;
    // Disable finance view in org.enabledModules and deny permission
    const someMod = t.modules.find((m) => m.permission && m.key !== "dashboard" && m.view !== "settings")!;
    const enabledOnlyDashboard = ["dashboard", "settings"];
    const visibleRestricted = buildVisibleModules(t, { enabledModules: enabledOnlyDashboard }, (p) => p === "crm.view");
    expect(visibleRestricted.some((m) => m.key === someMod.key)).toBe(false);
    const res = findModuleForPath(someMod.path, visibleRestricted, t);
    expect(res.status).toBe("forbidden_or_disabled");

    // Universal finance & billing without permissions
    const noFin = buildVisibleModules(t, {}, () => false);
    expect(findModuleForPath("/app/finance", noFin, t).status).toBe("forbidden_or_disabled");
    expect(findModuleForPath("/app/billing", noFin, t).status).toBe("forbidden_or_disabled");

    // Nonexistent path returns missing
    expect(findModuleForPath("/app/does-not-exist-xyz", noFin, t).status).toBe("missing");
  });

  it("resolveWorkspaceHref maps canonical /app/<view> hrefs to template-specific module paths and preserves queries", () => {
    const clinic = TEMPLATES.clinic;
    const vis = buildVisibleModules(clinic, {}, () => true);
    const clinicTasks = clinic.modules.find((m) => m.view === "tasks")!;
    expect(clinicTasks.path).not.toBe("/app/tasks");

    expect(resolveWorkspaceHref("/app/tasks", vis, clinic)).toBe(clinicTasks.path);
    expect(resolveWorkspaceHref("/app/tasks?status=open", vis, clinic)).toBe(`${clinicTasks.path}?status=open`);
    expect(resolveWorkspaceHref("tasks?status=open", vis, clinic)).toBe(`${clinicTasks.path}?status=open`);
    expect(resolveWorkspaceHref("settings", vis, clinic)).toBe("/app/settings");
    expect(resolveWorkspaceHref("/app", vis, clinic)).toBe("/app");
    expect(resolveWorkspaceHref("", vis, clinic)).toBe("/app");
    expect(resolveWorkspaceHref("/app/finance", vis, clinic)).toBe("/app/finance");
    expect(resolveWorkspaceHref("/app/billing", vis, clinic)).toBe("/app/billing");
    expect(resolveWorkspaceHref("#section", vis, clinic)).toBe("/app#section");
    expect(resolveWorkspaceHref("https://example.com/x", vis, clinic)).toBe("https://example.com/x");
    expect(resolveWorkspaceHref("/", vis, clinic)).toBe("/");
    expect(normalizePath("/app/clinic/patients/")).toBe("/app/clinic/patients");

    // Every resolved internal href for known canonical keys resolves to a real module on ALL 18 templates
    for (const t of TEMPLATE_LIST) {
      const visible = buildVisibleModules(t, {}, () => true);
      const byView = visible.find((m) => m.view === "tasks")!;
      const resolved = resolveWorkspaceHref("/app/tasks", visible, t);
      expect(resolved).toBe(normalizePath(byView.path));
      expect(findModuleForPath(resolved, visible, t).status).toBe("found");
    }
  });

  it("clinic medical privacy: non-medical roles never get medical.view from role defaults", () => {
    const clinic = TEMPLATES.clinic;
    expect(clinic.medicalPrivacy).toBe(true);
    const nonMedicalRoles = clinic.roles.filter((r) => !r.permissions.includes("medical.view"));
    expect(nonMedicalRoles.length).toBeGreaterThan(0);
    for (const r of nonMedicalRoles) expect(r.permissions).not.toContain("medical.manage");
  });
});

describe("Merged industry templates (Phase 2 — installTemplate merge)", () => {
  it("getEffectiveTemplateModules merges secondary modules without key/path collisions and keeps primary priority", () => {
    const primary = TEMPLATES.cafe;
    const org = {
      industry: "cafe",
      settings: { mergedTemplateKeys: ["cafe", "beauty", "restaurant", "nonexistent-template", "beauty"] },
    };
    const merged = getEffectiveTemplateModules(org, primary);
    const keys = merged.map((m) => m.key);
    const paths = merged.map((m) => normalizePath(m.path));
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(paths).size).toBe(paths.length);

    // Primary modules appear first and unchanged
    expect(merged.slice(0, primary.modules.length)).toEqual(primary.modules);

    // Secondary modules that don't collide are present and resolvable when enabled
    const secondaryExpected = TEMPLATES.beauty.modules.filter(
      (m) => !primary.modules.some((pm) => pm.key === m.key || normalizePath(pm.path) === normalizePath(m.path)),
    );
    for (const sm of secondaryExpected) {
      expect(merged.some((m) => m.key === sm.key)).toBe(true);
    }

    const mergedEnabled = [...primary.modules.map((m) => m.key), ...secondaryExpected.map((m) => m.key)];
    const ctxTemplate = { ...primary, modules: merged };
    const visible = buildVisibleModules(ctxTemplate, { enabledModules: mergedEnabled }, () => true);
    for (const m of merged) {
      expect(findModuleForPath(m.path, visible, ctxTemplate).status).toBe("found");
    }
  });

  it("without mergedTemplateKeys only primary modules are returned", () => {
    const primary = TEMPLATES.clinic;
    const merged = getEffectiveTemplateModules({ industry: "clinic", settings: {} }, primary);
    expect(merged).toHaveLength(primary.modules.length);
  });
});

describe("Public solution slugs", () => {
  it("root-level slugs redirect only for known solution pages", () => {
    for (const t of TEMPLATE_LIST) expect(getSolutionPage(t.slug)).toBeTruthy();
    expect(getSolutionPage("definitely-not-a-solution-9999")).toBeFalsy();
    expect(getSolutionPage("admin")).toBeFalsy();
  });
});

describe("AI gateway attribution & model discovery (website-ai self-check)", () => {
  const envKeys = ["KIMI_AGENTGW_BASE_URL", "KIMI_AGENTGW_API_KEY", "APP_ID"] as const;
  const saved: Record<string, string | undefined> = {};

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const k of envKeys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  function saveEnv() {
    for (const k of envKeys) if (!(k in saved)) saved[k] = process.env[k];
  }

  it("throws AiMisconfigured with Persian guidance when gateway env vars are absent", async () => {
    saveEnv();
    delete process.env.KIMI_AGENTGW_BASE_URL;
    delete process.env.KIMI_AGENTGW_API_KEY;
    await expect(listModels()).rejects.toMatchObject({ name: "AiMisconfigured" });
  });

  it("createKimiGateway sends X-Kimi-App-Id equal to APP_ID and Bearer key on generateText", async () => {
    saveEnv();
    process.env.KIMI_AGENTGW_BASE_URL = "https://mock-gw.invalid/coding/v1";
    process.env.KIMI_AGENTGW_API_KEY = "test-gateway-secret-key";
    process.env.APP_ID = "app-attribution-check-12345";

    const calls: { url: string; headers: Record<string, string>; body?: string }[] = [];
    const mockFetch = vi.fn(async (input: unknown, init?: { headers?: unknown; body?: unknown }) => {
      const req = input as { url?: string; headers?: unknown } | string | URL;
      const url = typeof req === "string" ? req : req instanceof URL ? req.href : (req.url ?? "");
      const headers: Record<string, string> = {};
      new Headers((init?.headers as ConstructorParameters<typeof Headers>[0] | undefined) ?? (typeof req === "object" && "headers" in req ? (req.headers as ConstructorParameters<typeof Headers>[0]) : undefined)).forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
      let body: string | undefined = typeof init?.body === "string" ? init.body : undefined;
      if (!body && typeof req === "object" && "text" in req && typeof (req as { text?: unknown }).text === "function") {
        body = await (req as { text: () => Promise<string> }).text();
      }
      calls.push({ url, headers, body });
      return new Response(
        JSON.stringify({
          id: "chatcmpl-unit",
          object: "chat.completion",
          created: 1700000000,
          model: "model-from-gateway",
          choices: [{ index: 0, message: { role: "assistant", content: "سلام" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", mockFetch);

    const gw = createKimiGateway();
    const result = await generateText({
      model: gw("model-from-gateway"),
      prompt: "Hello",
      maxRetries: 0,
    });

    expect(result.text).toBe("سلام");
    expect(calls.length).toBe(1);
    expect(calls[0].url).toBe("https://mock-gw.invalid/coding/v1/chat/completions");
    expect(calls[0].headers["x-kimi-app-id"]).toBe("app-attribution-check-12345");
    expect(calls[0].headers["authorization"]).toBe("Bearer test-gateway-secret-key");
    expect(calls[0].body).toContain("model-from-gateway");
  });

  it("listModels requests /models with attribution headers and uses server default_model_id without hardcoding", async () => {
    saveEnv();
    process.env.KIMI_AGENTGW_BASE_URL = "https://mock-gw.invalid/coding/v1/";
    process.env.KIMI_AGENTGW_API_KEY = "test-gateway-secret-key";
    process.env.APP_ID = "app-list-models-99";

    const calls: { url: string; headers: Record<string, string> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: { headers?: unknown }) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : (input as { url: string }).url;
        const headers: Record<string, string> = {};
        new Headers(init?.headers as ConstructorParameters<typeof Headers>[0]).forEach((v, k) => {
          headers[k.toLowerCase()] = v;
        });
        calls.push({ url, headers });
        return new Response(
          JSON.stringify({
            default_model_id: "gw-default-xyz-2026",
            data: [
              { id: "gw-first-aaa", display_name: "First" },
              { id: "gw-default-xyz-2026", display_name: "Default" },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );

    const res = await listModels();
    expect(res.defaultModelId).toBe("gw-default-xyz-2026");
    expect(res.models.map((m) => m.id)).toEqual(["gw-first-aaa", "gw-default-xyz-2026"]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://mock-gw.invalid/coding/v1/models");
    expect(calls[0].headers["x-kimi-app-id"]).toBe("app-list-models-99");
    expect(calls[0].headers["authorization"]).toBe("Bearer test-gateway-secret-key");
  });
});
