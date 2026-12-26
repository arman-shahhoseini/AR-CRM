import { useState } from "react";
import { Link } from "react-router";
import { KeyRound } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, Field, Input } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { friendlyError } from "@/lib/errors";
import { isValidEmail } from "@/lib/validation";

function toLocalHref(url: string): string {
  try {
    const u = new URL(url, window.location.origin);
    return `${u.pathname}${u.search}`;
  } catch {
    return url;
  }
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ message: string; resetPreviewUrl: string | null } | null>(null);

  usePageSeo({
    title: "بازیابی رمز عبور | پارامیس",
    description: "درخواست بازیابی رمز عبور حساب کاربری پارامیس.",
    canonicalPath: "/forgot-password",
    noindex: true,
    jsonLd: [],
  });

  const mut = trpc.auth.forgotPassword.useMutation({
    onSuccess: (res) => {
      setErr(null);
      setResult({ message: res.message, resetPreviewUrl: res.resetPreviewUrl });
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!isValidEmail(email)) { setErr("لطفاً ایمیل معتبر حساب خود را وارد کنید."); return; }
    mut.mutate({ email: email.trim() });
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6 lg:py-20">
      <div className="brand-card p-6 sm:p-8">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]"><KeyRound className="h-5 w-5" /></span>
        <h1 className="mt-4 text-2xl font-black">بازیابی رمز عبور</h1>
        <p className="mt-2 text-xs leading-7 text-[var(--text-secondary)]">ایمیل ثبت‌شده در حساب خود را وارد کنید تا دستورالعمل بازیابی آماده شود.</p>

        {err ? <div className="mt-4"><ErrorBanner message={err} /></div> : null}

        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="ایمیل حساب" required>
            <Input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={mut.isPending}>ارسال درخواست بازیابی</Button>
        </form>

        {result ? (
          <div role="status" className="mt-6 space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)] p-4">
            <p className="text-xs font-bold leading-7 text-[var(--text-primary)]">{result.message}</p>
            <p className="text-xs leading-7 text-[var(--text-secondary)]">
              حالت تحویل: پیش‌نمایش مستقیم در صفحه (سرویس ایمیل SMTP پیکربندی نشده و هیچ ایمیلی واقعاً ارسال نشده است).
            </p>
            {result.resetPreviewUrl ? (
              <Link to={toLocalHref(result.resetPreviewUrl)} className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-white">
                باز کردن صفحه تعیین رمز جدید (لینک پیش‌نمایش)
              </Link>
            ) : null}
          </div>
        ) : null}

        <p className="mt-6 text-center text-xs"><Link to="/login" className="font-bold text-[var(--accent-primary)] hover:underline">بازگشت به صفحه ورود</Link></p>
      </div>
    </div>
  );
}
