import "dotenv/config";
import mysql from "mysql2/promise";
import { TABLE_DDL, TABLE_META } from "./ddl";
import { log } from "../lib/logger";

let bootPromise: Promise<void> | null = null;

function errCode(err: unknown): string | undefined {
  return typeof err === "object" && err !== null && "code" in err ? String((err as { code?: unknown }).code) : undefined;
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

interface ColumnInfo {
  COLUMN_NAME: string;
  COLUMN_DEFAULT: string | null;
  EXTRA: string;
}

async function syncSchemaNonDestructive(conn: mysql.Connection): Promise<void> {
  for (const ddl of TABLE_DDL) {
    await conn.query(ddl);
  }

  for (const meta of TABLE_META) {
    const [rows] = (await conn.query(
      "SELECT COLUMN_NAME, COLUMN_DEFAULT, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
      [meta.table],
    )) as unknown as [ColumnInfo[], unknown];
    const existing = new Map(rows.map((r) => [r.COLUMN_NAME, r]));

    for (const col of meta.columns) {
      const live = existing.get(col.name);
      if (!live) {
        try {
          await conn.query(`ALTER TABLE \`${meta.table}\` ADD COLUMN ${col.def}`);
          log.info("bootstrap added column", { table: meta.table, column: col.name });
        } catch (err: unknown) {
          // Non-empty table + NOT NULL column without DB default: add nullable so startup never bricks data.
          if (errCode(err) === "ER_NO_DEFAULT_FOR_FIELD" && col.def.includes(" NOT NULL")) {
            try {
              const nullableDef = col.def.replace(" NOT NULL", " NULL");
              await conn.query(`ALTER TABLE \`${meta.table}\` ADD COLUMN ${nullableDef}`);
              log.warn("bootstrap added column as nullable fallback", { table: meta.table, column: col.name });
            } catch (fallbackErr: unknown) {
              log.error("bootstrap failed to add column (fallback)", { table: meta.table, column: col.name, error: errMsg(fallbackErr) });
            }
          } else {
            log.error("bootstrap failed to add column", { table: meta.table, column: col.name, error: errMsg(err) });
          }
        }
      } else if (col.hasSqlDefault && !col.isAuto && live.COLUMN_DEFAULT === null && !/auto_increment/i.test(live.EXTRA || "")) {
        // Repair missing DEFAULT on existing columns (e.g. tables previously created without defaultNow serialization).
        try {
          await conn.query(`ALTER TABLE \`${meta.table}\` MODIFY COLUMN ${col.def}`);
          log.info("bootstrap repaired column default", { table: meta.table, column: col.name });
        } catch (err: unknown) {
          log.error("bootstrap failed to repair column default", { table: meta.table, column: col.name, error: errMsg(err) });
        }
      }
    }

    // Ensure declared indexes / unique keys exist (non-destructive).
    try {
      const [idxRows] = (await conn.query(
        "SELECT DISTINCT INDEX_NAME, NON_UNIQUE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
        [meta.table],
      )) as unknown as [{ INDEX_NAME: string; NON_UNIQUE: number }[], unknown];
      const existingIdx = new Map(idxRows.map((r) => [r.INDEX_NAME.toLowerCase(), Number(r.NON_UNIQUE) === 0]));
      for (const idx of meta.indexes) {
        const key = idx.name.toLowerCase();
        const has = existingIdx.get(key);
        const colsSql = idx.columns.map((c) => `\`${c}\``).join(", ");
        if (has === undefined) {
          try {
            await conn.query(`CREATE ${idx.unique ? "UNIQUE " : ""}INDEX \`${idx.name}\` ON \`${meta.table}\` (${colsSql})`);
            log.info("bootstrap added index", { table: meta.table, index: idx.name });
          } catch (err: unknown) {
            log.warn("bootstrap skipped index creation", { table: meta.table, index: idx.name, code: errCode(err), error: errMsg(err) });
          }
        } else if (idx.unique && has === false && idx.name !== "PRIMARY") {
          // Index exists but lacks uniqueness (from earlier faulty DDL) — recreate as unique if no duplicates exist.
          try {
            const dupCheckSql = `SELECT ${colsSql}, COUNT(*) AS c FROM \`${meta.table}\` GROUP BY ${colsSql} HAVING COUNT(*) > 1 LIMIT 1`;
            const [dupRows] = (await conn.query(dupCheckSql)) as unknown as [unknown[], unknown];
            if (Array.isArray(dupRows) && dupRows.length > 0) {
              log.warn("bootstrap unique index skipped due to duplicate data", { table: meta.table, index: idx.name });
              continue;
            }
            await conn.query(`DROP INDEX \`${idx.name}\` ON \`${meta.table}\``);
            await conn.query(`CREATE UNIQUE INDEX \`${idx.name}\` ON \`${meta.table}\` (${colsSql})`);
            log.info("bootstrap upgraded index to UNIQUE", { table: meta.table, index: idx.name });
          } catch (err: unknown) {
            log.warn("bootstrap failed to upgrade index to UNIQUE", { table: meta.table, index: idx.name, code: errCode(err), error: errMsg(err) });
          }
        }
      }
    } catch (err: unknown) {
      log.warn("bootstrap index sync warning", { table: meta.table, error: errMsg(err) });
    }
  }
}

async function runBootstrap(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const conn = await mysql.createConnection({ uri: url, multipleStatements: false });
  try {
    await syncSchemaNonDestructive(conn);
    // Seed platform baseline (plans, FAQs, blog, templates, demo tenants) — idempotent.
    const { seedPlatform } = await import("../seed/platform");
    await seedPlatform();
  } finally {
    await conn.end();
  }
}

export function ensureDatabase(): Promise<void> {
  if (!bootPromise) {
    bootPromise = runBootstrap().catch((err) => {
      bootPromise = null;
      throw err;
    });
  }
  return bootPromise;
}
