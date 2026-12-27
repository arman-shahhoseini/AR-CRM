import * as schema from "../db/schema";
import { getTableConfig, MySqlTable, MySqlDialect } from "drizzle-orm/mysql-core";
import { writeFileSync } from "fs";

const dialect = new MySqlDialect();

interface MetaColumn {
  name: string;
  def: string;
  hasSqlDefault: boolean;
  isAuto: boolean;
}

interface MetaIndex {
  name: string;
  columns: string[];
  unique: boolean;
}

const out: string[] = [];
const seen = new Set<unknown>();
const meta: { table: string; columns: MetaColumn[]; indexes: MetaIndex[] }[] = [];

function sqlDefaultOf(col: any): { sql: string | null; hasSqlDefault: boolean } {
  const d = col.default;
  if (d === undefined || d === null) return { sql: null, hasSqlDefault: false };
  if (d instanceof Date) {
    return { sql: d.toISOString().slice(0, 19).replace("T", " "), hasSqlDefault: true };
  }
  // Drizzle SQL wrapper (e.g. .defaultNow() -> sql`(now())`)
  if (typeof d === "object" && Array.isArray(d.queryChunks)) {
    try {
      const q = dialect.sqlToQuery(d).sql;
      if (!q) return { sql: null, hasSqlDefault: false };
      // MySQL requires expression defaults to be parenthesized unless bare CURRENT_TIMESTAMP
      const bare = /^CURRENT_TIMESTAMP(\(\))?$/i.test(q.trim());
      const wrapped = bare ? q.trim() : q.trim().startsWith("(") ? q.trim() : `(${q.trim()})`;
      return { sql: wrapped, hasSqlDefault: true };
    } catch {
      return { sql: null, hasSqlDefault: false };
    }
  }
  if (typeof d === "boolean") return { sql: d ? "1" : "0", hasSqlDefault: true };
  if (typeof d === "number") return { sql: Number.isFinite(d) ? String(d) : null, hasSqlDefault: Number.isFinite(d) };
  if (typeof d === "string") return { sql: `'${d.replace(/\\/g, "\\\\").replace(/'/g, "''")}'`, hasSqlDefault: true };
  return { sql: null, hasSqlDefault: false };
}

function columnDef(col: any, tableName: string): { def: string; hasSqlDefault: boolean; isAuto: boolean } {
  let sqlType: string = col.getSQLType();
  const isAuto = !!col.autoincrement || sqlType === "serial";
  if (sqlType === "serial") sqlType = "bigint unsigned";
  let def = `\`${col.name}\` ${sqlType}${isAuto ? " AUTO_INCREMENT" : ""}`;
  def += col.notNull ? " NOT NULL" : " NULL";
  let hasSqlDefault = false;
  if (!isAuto) {
    const d = sqlDefaultOf(col);
    hasSqlDefault = d.hasSqlDefault && d.sql !== null;
    if (hasSqlDefault) {
      def += ` DEFAULT ${d.sql}`;
    }
  }
  void tableName;
  return { def, hasSqlDefault, isAuto };
}

for (const t of Object.values(schema) as unknown[]) {
  if (!(t instanceof MySqlTable) || seen.has(t)) continue;
  seen.add(t);
  const cfg = getTableConfig(t);
  const colLines: string[] = [];
  const metaCols: MetaColumn[] = [];
  const indexDefs: MetaIndex[] = [];
  const uniqueNames = new Set<string>();

  for (const col of cfg.columns as any[]) {
    const { def, hasSqlDefault, isAuto } = columnDef(col, cfg.name);
    colLines.push(def);
    metaCols.push({ name: col.name, def, hasSqlDefault, isAuto });
    if (col.isUnique) {
      const uname = col.uniqueName || `uq_${cfg.name}_${col.name}`.slice(0, 64);
      uniqueNames.add(col.name);
      indexDefs.push({ name: uname, columns: [col.name], unique: true });
    }
  }

  const pkCols = cfg.columns.filter((c: any) => c.primary).map((c: any) => `\`${(c as any).name}\``);
  if (pkCols.length) colLines.push(`PRIMARY KEY (${pkCols.join(", ")})`);

  for (const idx of cfg.indexes as any[]) {
    const cols: string[] = idx.config.columns.map((c: any) => c.name);
    const name: string = idx.config.name || `idx_${cfg.name}_${cols.join("_")}`.slice(0, 64);
    const unique = idx.config.unique === true || idx.config.isUnique === true;
    const colSql = cols.map((c) => `\`${c}\``).join(", ");
    colLines.push(`${unique ? "UNIQUE " : ""}INDEX \`${name}\` (${colSql})`);
    indexDefs.push({ name, columns: cols, unique });
    void uniqueNames;
  }

  out.push(
    `CREATE TABLE IF NOT EXISTS \`${cfg.name}\` (\n  ${colLines.join(",\n  ")}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  );
  meta.push({ table: cfg.name, columns: metaCols, indexes: indexDefs });
}

const ts = `// AUTO-GENERATED from db/schema.ts via scripts/gen-ddl.mts — idempotent bootstrap
export const TABLE_DDL: string[] = ${JSON.stringify(out, null, 2)};
export const TABLE_META: { table: string; columns: { name: string; def: string; hasSqlDefault: boolean; isAuto: boolean }[]; indexes: { name: string; columns: string[]; unique: boolean }[] }[] = ${JSON.stringify(meta, null, 2)};
`;
writeFileSync("api/lib-local/ddl.ts", ts);
console.log(`Generated ${out.length} table DDL statements`);
