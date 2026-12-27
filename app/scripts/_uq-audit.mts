import "dotenv/config";
import { TABLE_META } from "../api/lib-local/ddl";
import mysql from "mysql2/promise";
const conn = await mysql.createConnection(process.env.DATABASE_URL!);
for (const m of TABLE_META) {
  const expectedUq = m.indexes.filter((i) => i.unique);
  if (!expectedUq.length) continue;
  const [rows] = (await conn.query("SELECT INDEX_NAME, NON_UNIQUE, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) cols FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? GROUP BY INDEX_NAME, NON_UNIQUE", [m.table])) as any;
  for (const u of expectedUq) {
    const exact = rows.find((r: any) => r.INDEX_NAME === u.name);
    const byCols = rows.find((r: any) => r.cols === u.columns.join(",") && Number(r.NON_UNIQUE) === 0);
    if (!exact || Number(exact.NON_UNIQUE) !== 0) {
      console.log("UNIQUE GAP:", m.table, u.name, u.columns.join(","), "exactLive=", exact, "byColsUnique=", byCols ? "yes(" + byCols.INDEX_NAME + ")" : "no");
    }
  }
}
await conn.end();
process.exit(0);
