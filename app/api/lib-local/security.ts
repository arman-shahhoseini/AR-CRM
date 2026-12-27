import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.startsWith("scrypt$")) return false;
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function passwordStrengthError(pw: string): string | null {
  if (pw.length < 8) return "رمز عبور باید حداقل ۸ نویسه باشد";
  if (!/[a-zA-Zآ-ی]/.test(pw) && !/[۰-۹]/.test(pw)) return "رمز عبور باید شامل حروف باشد";
  if (!/\d|[۰-۹]/.test(pw)) return "رمز عبور باید شامل حداقل یک عدد باشد";
  return null;
}

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString("hex");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Normalize Iranian mobile numbers to 09xxxxxxxxx. Returns null if invalid. */
export function normalizeIranPhone(input: string): string | null {
  if (!input) return null;
  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  let s = input.trim().replace(/[۰-۹]/g, (d) => String(faDigits.indexOf(d))).replace(/[\s\-()]/g, "");
  if (s.startsWith("+98")) s = "0" + s.slice(3);
  else if (s.startsWith("0098")) s = "0" + s.slice(4);
  else if (s.startsWith("98") && s.length === 12) s = "0" + s.slice(2);
  if (!/^09\d{9}$/.test(s)) return null;
  return s;
}

export function normalizeIranContactPhone(input: string): string | null {
  const mobile = normalizeIranPhone(input);
  if (mobile) return mobile;
  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  let s = (input || "").trim().replace(/[۰-۹]/g, (d) => String(faDigits.indexOf(d))).replace(/[\s\-()]/g, "");
  if (s.startsWith("+98")) s = "0" + s.slice(3);
  else if (s.startsWith("0098")) s = "0" + s.slice(4);
  if (/^0[1-8]\d{8,9}$/.test(s)) return s;
  return null;
}

export function toEnglishDigits(input: string): string {
  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arDigits = "٠١٢٣٤٥٦٧٨٩";
  return input
    .replace(/[۰-۹]/g, (d) => String(faDigits.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arDigits.indexOf(d)));
}

// Simple, bounded sliding-window rate limiter (per process).
const buckets = new Map<string, number[]>();
let lastCleanup = Date.now();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (now - lastCleanup > 60_000) {
    for (const [k, arr] of buckets) {
      const filtered = arr.filter((t) => now - t < windowMs);
      if (filtered.length === 0) buckets.delete(k);
      else buckets.set(k, filtered);
    }
    lastCleanup = now;
  }
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= maxRequests) {
    const oldest = arr[0];
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) };
  }
  arr.push(now);
  buckets.set(key, arr);
  return { ok: true, retryAfterSec: 0 };
}

export function getClientIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "unknown"
  );
}

/** MySQL/TiDB duplicate-entry detector that unwraps DrizzleQueryError.cause chains. */
export function isDuplicateKeyError(err: unknown): boolean {
  const e = err as { code?: string; errno?: number; message?: string; cause?: { code?: string; errno?: number; message?: string; cause?: { code?: string; errno?: number } } } | null;
  return Boolean(
    e?.code === "ER_DUP_ENTRY" || e?.errno === 1062 ||
    e?.cause?.code === "ER_DUP_ENTRY" || e?.cause?.errno === 1062 ||
    e?.cause?.cause?.code === "ER_DUP_ENTRY" || e?.cause?.cause?.errno === 1062 ||
    (typeof e?.message === "string" && e.message.includes("Duplicate entry")),
  );
}
