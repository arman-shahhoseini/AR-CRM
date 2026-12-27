import { ensureDatabase } from "../api/lib-local/bootstrap";
import { getDb } from "../api/queries/connection";
import { ensureDemoTenant } from "../api/seed/engine";
import { TEMPLATE_LIST } from "../contracts/templates";

async function run() {
  await ensureDatabase();
  const db = getDb();
  void db;
  for (const t of TEMPLATE_LIST) {
    try {
      const r = await ensureDemoTenant(t.key);
      console.log(`OK ${t.key} -> org ${r.orgId} slug ${r.slug}`);
    } catch (e) {
      console.error(`FAIL ${t.key}:`, e instanceof Error ? e.message : e);
    }
  }
  process.exit(0);
}
run();
