import * as schema from "./db/schema";
import { getTableConfig, MySqlTable } from "drizzle-orm/mysql-core";
import { MySqlDialect } from "drizzle-orm/mysql-core";
const dialect = new MySqlDialect();
const kinds = new Map<string, string>();
for (const t of Object.values(schema) as any[]) {
  if (!t || typeof t !== "object" || !t[Symbol.for("drizzle:Table")]) continue;
  const cfg = getTableConfig(t);
  for (const c of cfg.columns as any[]) {
    const d = c.default;
    const tname = d === undefined ? "undefined" : d instanceof Date ? "Date" : typeof d === "object" && Array.isArray(d.queryChunks) ? "SQL" : Array.isArray(d) ? "Array" : typeof d;
    let sample = "";
    try { if (d && typeof d === "object" && !Array.isArray(d)) sample = dialect.sqlToQuery(d).sql; else sample = JSON.stringify(d); } catch (e: any) { sample = "ERR:" + e.message; }
    const key = `${c.columnType}|default:${tname}|hasDefault:${c.hasDefault}|defaultFn:${!!c.defaultFn}|generated:${!!c.generated}`;
    if (!kinds.has(key)) { kinds.set(key, sample); }
  }
}
for (const [k, s] of kinds) console.log(k, "=>", s);
