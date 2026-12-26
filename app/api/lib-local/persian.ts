import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { toEnglishDigits } from "./security";

/** Normalize Persian/Arabic letter variants and spacing for robust search. */
export function normalizePersianText(input: string): string {
  return toEnglishDigits(input || "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ۀة]/g, "ه")
    .replace(/[أإآ]/g, "ا")
    .replace(/\u200c/g, " ")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Build a MySQL/TiDB REGEXP pattern matching ی/ي, ک/ك and ZWNJ/space variants. */
export function persianSearchPattern(rawQ: string): string {
  const norm = normalizePersianText(rawQ);
  const special = new Set([".", "*", "+", "?", "^", "$", "{", "}", "(", ")", "|", "[", "]", "\\"]);
  let out = "";
  for (const ch of norm) {
    if (ch === "ی") out += "[یي]";
    else if (ch === "ک") out += "[کك]";
    else if (ch === " ") out += "[ \u200c]";
    else if (special.has(ch)) out += "\\" + ch;
    else out += ch;
  }
  return out || ".*";
}

/** SQL condition matching a column against a Persian-normalized query. */
export function persianMatch(col: SQLWrapper, q: string): SQL {
  return sql`${col} REGEXP ${persianSearchPattern(q)}`;
}

/** Convert a Jalali (shamsi) or Gregorian date string (with Persian digits) to YYYY-MM-DD. */
export function normalizeDateKey(value: string, toGregorian: (jy: number, jm: number, jd: number) => { gy: number; gm: number; gd: number }): string | null {
  const s = toEnglishDigits(value || "").trim();
  const m = s.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (!m) return null;
  let y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y >= 1300 && y <= 1500) {
    const g = toGregorian(y, mo, d);
    y = g.gy;
    const mm = String(g.gm).padStart(2, "0");
    const dd = String(g.gd).padStart(2, "0");
    return `${y}-${mm}-${dd}`;
  }
  if (y >= 1900 && y <= 2200 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  return null;
}
