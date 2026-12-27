export function friendlyError(err: unknown, fallback = "عملیات انجام نشد. لطفاً دوباره تلاش کنید."): string {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "اتصال اینترنت برقرار نیست. تغییرات آفلاین ذخیره یا همگام‌سازی نمی‌شوند؛ پس از بازگشت اینترنت دوباره تلاش کنید.";
  }
  const anyErr = err as { message?: string; data?: { httpStatus?: number; code?: string } } | null;
  const msg = anyErr?.message || (typeof err === "string" ? err : "");
  if (!msg) return fallback;
  // Strip Zod JSON array formatting into readable Persian messages
  if (msg.trim().startsWith("[")) {
    try {
      const issues = JSON.parse(msg) as Array<{ path?: unknown[]; message?: string }>;
      const parts = issues.map((i) => i.message).filter(Boolean).slice(0, 3);
      if (parts.length) return parts.join(" • ");
    } catch { /* not JSON */ }
  }
  if (/Failed query:|SQL syntax|ECONNREFUSED|ETIMEDOUT|at [a-zA-Z]+\s*\(/i.test(msg)) {
    return "خطای فنی در پردازش درخواست رخ داد. لطفاً چند لحظه دیگر دوباره تلاش کنید.";
  }
  if (/Failed to fetch|NetworkError|fetch failed/i.test(msg)) {
    return "ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره امتحان کنید.";
  }
  if (/^Unauthorized$/i.test(msg)) return "برای انجام این کار ابتدا وارد حساب کاربری خود شوید.";
  if (/^Forbidden$/i.test(msg)) return "مجوز لازم برای انجام این عملیات را ندارید.";
  return msg;
}

export function toEnglishDigitsLocal(s: string): string {
  const fa = "۰۱۲۳۴۵۶۷۸۹";
  const ar = "٠١٢٣٤٥٦٧٨٩";
  return s.replace(/[۰-۹]/g, (d) => String(fa.indexOf(d))).replace(/[٠-٩]/g, (d) => String(ar.indexOf(d)));
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const content = "﻿" + [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} مگابایت`;
}
