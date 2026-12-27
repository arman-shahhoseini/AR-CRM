import { toEnDigits } from "@/lib/format";

export function normalizeIranMobile(raw: string): string | null {
  let d = toEnDigits(raw).replace(/[^\d]/g, "");
  if (d.startsWith("0098")) d = "0" + d.slice(4);
  else if (d.startsWith("98") && d.length === 12) d = "0" + d.slice(2);
  return /^09\d{9}$/.test(d) ? d : null;
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());
}

export function passwordPolicyError(pw: string): string | null {
  if (pw.length < 8) return "رمز عبور باید حداقل ۸ نویسه باشد.";
  const hasLetterOrFaDigit = /[a-zA-Zآ-ی]/.test(pw) || /[۰-۹]/.test(pw);
  const hasDigit = /[0-9۰-۹]/.test(pw);
  if (!hasLetterOrFaDigit || !hasDigit) return "رمز عبور باید شامل حروف یا حروف فارسی و حداقل یک رقم باشد.";
  return null;
}

/** Only allow same-origin relative paths starting with a single slash. */
export function safeNextPath(next: string | null | undefined, fallback = "/app"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("://")) return fallback;
  return next;
}
