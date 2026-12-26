import type { IndustryTemplate, ModuleDef } from "@contracts/domain";
import { TEMPLATES } from "@contracts/templates";

function normPath(p: string): string {
  const clean = (p || "/app").split("?")[0].replace(/\/+$/, "");
  return clean || "/app";
}

/**
 * Computes the full set of modules available to an organization, including modules
 * from additional industry templates merged into this workspace via installTemplate.
 * Primary template modules keep priority on key/path collisions. Enablement and role
 * permissions are applied separately (buildVisibleModules on client + requirePerm on server).
 */
export function getEffectiveTemplateModules(
  org: { industry: string; settings?: unknown },
  template: IndustryTemplate,
): ModuleDef[] {
  const out: ModuleDef[] = [...template.modules];
  const usedKeys = new Set(template.modules.map((m) => m.key));
  const usedPaths = new Set(template.modules.map((m) => normPath(m.path)));

  const settings = (org.settings && typeof org.settings === "object" ? org.settings : {}) as Record<string, unknown>;
  const rawMerged = Array.isArray(settings.mergedTemplateKeys)
    ? settings.mergedTemplateKeys.filter((x): x is string => typeof x === "string")
    : [];

  const candidateKeys = Array.from(
    new Set(
      [template.key, org.industry, ...rawMerged]
        .map((k) => (k === "restaurant" ? "cafe" : k))
        .filter((k) => k !== template.key),
    ),
  );

  for (const tk of candidateKeys) {
    const sec = TEMPLATES[tk];
    if (!sec) continue;
    for (const m of sec.modules) {
      if (usedKeys.has(m.key) || usedPaths.has(normPath(m.path))) continue;
      usedKeys.add(m.key);
      usedPaths.add(normPath(m.path));
      out.push(m);
    }
  }

  return out;
}
