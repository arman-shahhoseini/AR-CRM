import { toJalaali, toGregorian } from "jalaali-js";

const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;

/** YYYY-MM-DD in Asia/Tehran (UTC+03:30, no DST since 2022). */
export function tehranDateKey(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + TEHRAN_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

export function tehranDayStart(date: Date = new Date()): Date {
  const key = tehranDateKey(date);
  return new Date(`${key}T00:00:00+03:30`);
}

export function tehranMonthRange(date: Date = new Date()): { start: Date; end: Date } {
  const j = toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  // Convert from Tehran calendar parts (UTC+3:30) for precision:
  const shifted = new Date(date.getTime() + TEHRAN_OFFSET_MS);
  const tj = toJalaali(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
  void j;
  const gStart = toGregorian(tj.jy, tj.jm, 1);
  const nextMonth = tj.jm === 12 ? { jy: tj.jy + 1, jm: 1 } : { jy: tj.jy, jm: tj.jm + 1 };
  const gEnd = toGregorian(nextMonth.jy, nextMonth.jm, 1);
  const start = new Date(Date.UTC(gStart.gy, gStart.gm - 1, gStart.gd) - TEHRAN_OFFSET_MS);
  const end = new Date(Date.UTC(gEnd.gy, gEnd.gm - 1, gEnd.gd) - TEHRAN_OFFSET_MS);
  return { start, end };
}

export function tehranWeekStart(date: Date = new Date()): Date {
  const dayStart = tehranDayStart(date);
  const shifted = new Date(dayStart.getTime() + TEHRAN_OFFSET_MS);
  const dow = shifted.getUTCDay(); // 0=Sun ... 6=Sat; Iranian week starts Saturday (6)
  const diffFromSat = (dow + 1) % 7;
  return new Date(dayStart.getTime() - diffFromSat * 86400000);
}

export function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 86400000);
}

export function addMinutes(base: Date, mins: number): Date {
  return new Date(base.getTime() + mins * 60000);
}

export function tehranParts(date: Date = new Date()): { jy: number; jm: number; jd: number; hh: number; mm: number } {
  const shifted = new Date(date.getTime() + TEHRAN_OFFSET_MS);
  const j = toJalaali(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
  return { ...j, hh: shifted.getUTCHours(), mm: shifted.getUTCMinutes() };
}

export function tehranDateTimeFromLocal(dateKey: string, time = "09:00"): Date {
  return new Date(`${dateKey}T${time}:00+03:30`);
}

export function isValidDate(v: unknown): v is Date {
  return v instanceof Date && !Number.isNaN(v.getTime());
}

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
export function toFaDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

export function formatFaNum(n: number): string {
  return toFaDigits(Math.round(n).toLocaleString("en-US"));
}
