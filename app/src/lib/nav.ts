import type { IndustryTemplate, ModuleDef, ModuleGroup } from "@contracts/domain";

export const GROUP_LABELS: Record<ModuleGroup, string> = {
  core: "اصلی و ارتباط با مشتری",
  industry: "عملیات صنف",
  growth: "رشد، هوش مصنوعی و انگیزه",
  system: "سیستم، مالی و تنظیمات",
};

export const GROUP_ORDER: ModuleGroup[] = ["core", "industry", "growth", "system"];

export const UNIVERSAL_FINANCE_MODULE: ModuleDef = {
  key: "universal_finance",
  labelFa: "امور مالی و صندوق",
  labelEn: "Finance & Cashbook",
  icon: "Wallet",
  group: "system",
  path: "/app/finance",
  view: "finance",
  defaultEnabled: true,
  permission: "finance.view",
  descriptionFa: "مدیریت درآمد، هزینه، فاکتورهای مالی و صندوق به تومان و ریال",
};

export const UNIVERSAL_BILLING_MODULE: ModuleDef = {
  key: "universal_billing",
  labelFa: "اشتراک و پلن‌ها",
  labelEn: "Subscription & Billing",
  icon: "CreditCard",
  group: "system",
  path: "/app/billing",
  view: "billing",
  defaultEnabled: true,
  permission: "settings.manage",
  descriptionFa: "مدیریت پلن اشتراک، پرداخت و سقف مصرف",
};

export function normalizePath(p: string): string {
  if (!p) return "/app";
  const clean = p.split("?")[0].replace(/\/+$/, "");
  return clean || "/app";
}

export function buildVisibleModules(
  template: IndustryTemplate,
  org: { enabledModules?: string[] | null; hiddenModules?: string[] | null; navOrder?: string[] | null },
  can: (p?: string) => boolean,
): ModuleDef[] {
  const enabled = org.enabledModules ?? [];
  const hidden = org.hiddenModules ?? [];
  const out = template.modules.filter((m) => {
    if (m.key !== "dashboard" && enabled.length > 0 && !enabled.includes(m.key) && m.view !== "dashboard") return false;
    if (hidden.includes(m.key)) return false;
    if (m.view === "settings" || m.key === "settings") return true;
    return can(m.permission);
  });

  if (!out.some((m) => m.view === "dashboard")) {
    const dash = template.modules.find((m) => m.view === "dashboard");
    if (dash) out.unshift(dash);
  }

  if ((can("finance.view") || can("finance.manage")) && !out.some((m) => m.view === "finance")) {
    out.push(UNIVERSAL_FINANCE_MODULE);
  }
  if (can("settings.manage") && !out.some((m) => m.view === "billing")) {
    out.push(UNIVERSAL_BILLING_MODULE);
  }

  const navOrder = org.navOrder ?? [];
  if (navOrder.length) {
    const rank = new Map(navOrder.map((k, i) => [k, i]));
    out.sort((a, b) => {
      const ra = rank.has(a.key) ? (rank.get(a.key) as number) : 1000;
      const rb = rank.has(b.key) ? (rank.get(b.key) as number) : 1000;
      return ra - rb;
    });
  }
  return out;
}

export function findModuleForPath(
  pathname: string,
  visibleModules: ModuleDef[],
  template: IndustryTemplate,
): { status: "found"; module: ModuleDef } | { status: "forbidden_or_disabled"; module: ModuleDef } | { status: "missing" } {
  const p = normalizePath(pathname);
  const matchIn = (list: ModuleDef[]) =>
    list.find((m) => normalizePath(m.path) === p) ||
    (p === "/app" ? list.find((m) => m.view === "dashboard" || m.path === "/app") : undefined);

  const vis = matchIn(visibleModules);
  if (vis) return { status: "found", module: vis };

  if (p === "/app/finance") {
    return { status: "forbidden_or_disabled", module: UNIVERSAL_FINANCE_MODULE };
  }
  if (p === "/app/billing") {
    return { status: "forbidden_or_disabled", module: UNIVERSAL_BILLING_MODULE };
  }

  const inTemplate = matchIn(template.modules);
  if (inTemplate) return { status: "forbidden_or_disabled", module: inTemplate };
  return { status: "missing" };
}

export function resolveWorkspaceHref(href: string, visibleModules: ModuleDef[], template: IndustryTemplate): string {
  if (!href) return "/app";
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith("#")) return `/app${href}`;

  const qIdx = href.indexOf("?");
  const rawPath = qIdx >= 0 ? href.slice(0, qIdx) : href;
  const suffix = qIdx >= 0 ? href.slice(qIdx) : "";

  // Non-workspace absolute paths (public site, /admin, etc.) pass through unchanged.
  if (rawPath.startsWith("/") && rawPath !== "/app" && !rawPath.startsWith("/app/")) {
    return `${rawPath}${suffix}`;
  }

  const p = normalizePath(rawPath);
  const all = [...visibleModules, ...template.modules];

  if (p === "/app") return `/app${suffix}`;
  if (p.startsWith("/app/")) {
    const exact = all.find((m) => normalizePath(m.path) === p);
    if (exact) return `${normalizePath(exact.path)}${suffix}`;
    if (p === "/app/finance" || p === "/app/billing") return `${p}${suffix}`;
    // Canonical /app/<view-or-key> hrefs (e.g. /app/tasks from notifications) map to the
    // template's real module path (e.g. /app/clinic/followups on the clinic template).
    const seg = p.slice("/app/".length).split("/")[0];
    const bySeg = all.find((m) => m.view === seg || m.key === seg);
    if (bySeg) return `${normalizePath(bySeg.path)}${suffix}`;
    return `${p}${suffix}`;
  }
  const clean = rawPath.replace(/^#/, "").replace(/^\/+/, "");
  const byKey = all.find((m) => m.key === clean || m.view === clean || normalizePath(m.path).endsWith(`/${clean}`));
  if (byKey) return `${normalizePath(byKey.path)}${suffix}`;
  return `/app/${clean}${suffix}`;
}
