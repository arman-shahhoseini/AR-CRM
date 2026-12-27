import { ensureDatabase } from "../api/lib-local/bootstrap";

async function seed() {
  await ensureDatabase();
  console.log("Database schema ensured and baseline platform/demo data seeded.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
