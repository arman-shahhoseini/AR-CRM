import { toJalaali, toGregorian, jalaaliMonthLength, isValidJalaaliDate } from "jalaali-js";

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function toFaDigits(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return "";
  return String(input).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

export function toEnDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

export function formatNumberFa(n: number): string {
  const rounded = Math.round(n);
  return toFaDigits(rounded.toLocaleString("en-US"));
}

/** Money is ALWAYS passed in Toman (IRT). Rial display multiplies by 10. */
export function formatMoneyToman(amountToman: number, currency: "IRT" | "IRR" = "IRT", withUnit = true): string {
  const value = currency === "IRR" ? Math.round(amountToman) * 10 : Math.round(amountToman);
  const formatted = formatNumberFa(value);
  if (!withUnit) return formatted;
  return `${formatted} ${currency === "IRR" ? "ریال" : "تومان"}`;
}

export function parseMoneyInput(raw: string): number {
  const clean = toEnDigits(raw).replace(/[^0-9]/g, "");
  return clean ? Number(clean) : 0;
}

export const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

/** Saturday-first Persian weekdays */
export const WEEKDAYS_FA = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"] as const;
export const WEEKDAYS_SHORT_FA = ["ش", "ی", "د", "س", "چ", "پ", "ج"] as const;

const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;

export function tehranShifted(date: Date | string | number = new Date()): Date {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  return new Date(d.getTime() + TEHRAN_OFFSET_MS);
}

/** Gregorian YYYY-MM-DD in Asia/Tehran */
export function tehranDateKey(date: Date | string | number = new Date()): string {
  return tehranShifted(date).toISOString().slice(0, 10);
}

export function toJalaliParts(input: Date | string | number = new Date()): { jy: number; jm: number; jd: number } {
  const shifted = tehranShifted(input);
  return toJalaali(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

export function jalaliToDate(jy: number, jm: number, jd: number): Date {
  const g = toGregorian(jy, jm, jd);
  // Noon Tehran time so calendar arithmetic never slips a day
  return new Date(Date.UTC(g.gy, g.gm - 1, g.gd, 12, 0, 0) - TEHRAN_OFFSET_MS);
}

export function jalaliDateKey(jy: number, jm: number, jd: number): string {
  return tehranDateKey(jalaliToDate(jy, jm, jd));
}

export function getTodayJalali() {
  return toJalaliParts(new Date());
}

export function formatJalaliDate(input: Date | string | number | null | undefined, opts?: { withYear?: boolean; withMonthName?: boolean }): string {
  if (!input) return "—";
  const d = typeof input === "string" || typeof input === "number" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  const { jy, jm, jd } = toJalaliParts(d);
  const withYear = opts?.withYear ?? true;
  const monthPart = opts?.withMonthName === false ? toFaDigits(jm) : JALALI_MONTHS[jm - 1];
  return `${toFaDigits(jd)} ${monthPart}${withYear ? ` ${toFaDigits(jy)}` : ""}`;
}

export function formatJalaliDateTime(input: Date | string | number | null | undefined): string {
  if (!input) return "—";
  const d = typeof input === "string" || typeof input === "number" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return `${formatJalaliDate(d)} — ساعت ${formatTimeFa(d)}`;
}

export function formatTimeFa(input: Date | string | number | null | undefined): string {
  if (!input) return "—";
  const d = typeof input === "string" || typeof input === "number" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  const s = tehranShifted(d);
  return `${toFaDigits(String(s.getUTCHours()).padStart(2, "0"))}:${toFaDigits(String(s.getUTCMinutes()).padStart(2, "0"))}`;
}

export function toTehranIso(dateKey: string, timeHHmm = "09:00"): string {
  const dt = new Date(`${dateKey}T${timeHHmm}:00+03:30`);
  return dt.toISOString();
}

export function toLocalDateTimeInputValue(input?: Date | string | null): string {
  if (!input) return "";
  const s = tehranShifted(input);
  const isoDate = s.toISOString().slice(0, 10);
  const hh = String(s.getUTCHours()).padStart(2, "0");
  const mm = String(s.getUTCMinutes()).padStart(2, "0");
  return `${isoDate}T${hh}:${mm}`;
}

export function fromLocalDateTimeInputValue(localVal: string): string {
  // Input from <input type="datetime-local"> is local wall clock; interpret as Tehran time
  if (!localVal) return new Date().toISOString();
  const withSec = localVal.length === 16 ? `${localVal}:00` : localVal;
  return new Date(`${withSec}+03:30`).toISOString();
}

export interface JalaliCell {
  key: string;
  jy: number;
  jm: number;
  jd: number;
  dateKey: string; // Gregorian YYYY-MM-DD (Tehran)
  inMonth: boolean;
  isToday: boolean;
  isFriday: boolean;
  weekdayIndex: number; // 0 = Saturday
}

export function jalaliMonthGrid(jy: number, jm: number): JalaliCell[] {
  const firstDateKey = jalaliDateKey(jy, jm, 1);
  const firstDate = new Date(`${firstDateKey}T12:00:00+03:30`);
  const g = toJalaali(jy, jm, 1);
  void g;
  // Compute weekday index (Saturday = 0) from Gregorian day
  const gParts = toGregorian(jy, jm, 1);
  const jsDay = new Date(Date.UTC(gParts.gy, gParts.gm - 1, gParts.gd)).getUTCDay(); // 0 Sun ... 6 Sat
  const weekdayIndex = (jsDay + 1) % 7; // Sat -> 0
  void firstDate;

  const daysInMonth = jalaaliMonthLength(jy, jm);
  const todayKey = tehranDateKey(new Date());
  const cells: JalaliCell[] = [];

  // Previous month trailing days
  const prevJy = jm === 1 ? jy - 1 : jy;
  const prevJm = jm === 1 ? 12 : jm - 1;
  const prevLen = jalaaliMonthLength(prevJy, prevJm);
  for (let i = weekdayIndex - 1; i >= 0; i--) {
    const jd = prevLen - i;
    cells.push({
      key: `${prevJy}-${prevJm}-${jd}`,
      jy: prevJy,
      jm: prevJm,
      jd,
      dateKey: jalaliDateKey(prevJy, prevJm, jd),
      inMonth: false,
      isToday: jalaliDateKey(prevJy, prevJm, jd) === todayKey,
      isFriday: weekdayIndex - 1 - i === 6 || false,
      weekdayIndex: weekdayIndex - 1 - i,
    });
  }
  for (let jd = 1; jd <= daysInMonth; jd++) {
    cells.push({
      key: `${jy}-${jm}-${jd}`,
      jy,
      jm,
      jd,
      dateKey: jalaliDateKey(jy, jm, jd),
      inMonth: true,
      isToday: jalaliDateKey(jy, jm, jd) === todayKey,
      isFriday: (weekdayIndex + jd - 1) % 7 === 6,
      weekdayIndex: (weekdayIndex + jd - 1) % 7,
    });
  }
  const nextJy = jm === 12 ? jy + 1 : jy;
  const nextJm = jm === 12 ? 1 : jm + 1;
  let nd = 1;
  while (cells.length < 42) {
    cells.push({
      key: `${nextJy}-${nextJm}-${nd}`,
      jy: nextJy,
      jm: nextJm,
      jd: nd,
      dateKey: jalaliDateKey(nextJy, nextJm, nd),
      inMonth: false,
      isToday: jalaliDateKey(nextJy, nextJm, nd) === todayKey,
      isFriday: false,
      weekdayIndex: (cells.length % 7),
    });
    nd++;
  }
  // Fix weekdayIndex & isFriday accurately for all cells from their dateKey
  return cells.map((c) => {
    const dt = new Date(`${c.dateKey}T12:00:00+03:30`);
    const jsD = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate())).getUTCDay();
    const wi = (jsD + 1) % 7;
    return { ...c, weekdayIndex: wi, isFriday: wi === 6 };
  });
}

export function shiftJalaliMonth(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  const total = (jy * 12 + (jm - 1)) + delta;
  return { jy: Math.floor(total / 12), jm: (total % 12) + 1 };
}

export function timeAgoFa(input: Date | string | number | null | undefined): string {
  if (!input) return "";
  const t = new Date(input).getTime();
  if (Number.isNaN(t)) return "";
  const diffSec = Math.round((Date.now() - t) / 1000);
  if (diffSec < 45) return "همین الان";
  if (diffSec < 3600) return `${toFaDigits(Math.floor(diffSec / 60))} دقیقه پیش`;
  if (diffSec < 86400) return `${toFaDigits(Math.floor(diffSec / 3600))} ساعت پیش`;
  return formatJalaliDate(new Date(t));
}

export function isValidJalali(jy: number, jm: number, jd: number): boolean {
  return isValidJalaaliDate(jy, jm, jd);
}
