import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CheckCircle2, MailCheck } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, Field, Input } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { friendlyError } from "@/lib/errors";
import { isValidEmail, normalizeIranMobile, passwordPolicyError, safeNextPath } from "@/lib/validation";

type RegisterResult = {
  emailDeliveryNote: string;
  verificationPreviewUrl: string;
  inviteAccepted: boolean;
};

function previewHref(url: string): string {
  try {
    const u = new URL(url, window.location.origin);
    return `${u.pathname}${u.search}`;
  } catch {
    return url;
  }
}

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get("inviteToken") || searchParams.get("invite") || undefined;
  const planCode = searchParams.get("plan") || undefined;
  const industryKey = searchParams.get("industry") || undefined;
  const nextRaw = searchParams.get("next");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<RegisterResult | null>(null);

  usePageSeo({
    title: "ثبت‌نام رایگان در پارامیس | ساخت فضای کاری هوشمند",
    description: "ایجاد حساب کاربری پارامیس و شروع ۱۴ روز آزمایشی رایگان برای سازمان شما.",
    canonicalPath: "/register",
    noindex: true,
    jsonLd: [],
  });

  const registerMut = trpc.auth.register.useMutation({
    onSuccess: async (res) => {
      setDone({
        emailDeliveryNote: res.emailDeliveryNote,
        verificationPreviewUrl: res.verificationPreviewUrl,
        inviteAccepted: res.inviteAccepted,
      });
      await utilsInvalidate();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const utils = trpc.useUtils();
  const utilsInvalidate = async () => {
    await utils.invalidate();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (name.trim().length < 2) { setErr("نام و نام خانوادگی باید حداقل ۲ نویسه باشد."); return; }
    if (!isValidEmail(email)) { setErr("نشانی ایمیل معتبر وارد کنید."); return; }
    let normalizedPhone: string | undefined = undefined;
    if (phone.trim()) {
      const n = normalizeIranMobile(phone);
      if (!n) { setErr("شماره موبایل باید ۱۱ رقم با پیش‌شماره ۰۹ باشد (مثلاً 09123456789)."); return; }
      normalizedPhone = n;
    }
    const pwErr = passwordPolicyError(password);
    if (pwErr) { setErr(pwErr); return; }
    if (password !== confirmPassword) { setErr("تکرار رمز عبور با رمز اصلی یکسان نیست."); return; }
    registerMut.mutate({ name: name.trim(), email: email.trim(), password, phone: normalizedPhone, inviteToken });
  };

  const buildOnboardingHref = () => {
    const p = new URLSearchParams();
    if (industryKey) p.set("industry", industryKey);
    if (planCode) p.set("plan", planCode);
    const qs = p.toString();
    return `/onboarding${qs ? `?${qs}` : ""}`;
  };

  const nextTarget = safeNextPath(nextRaw, "");

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="brand-card p-6 sm:p-10">
        {done ? (
          <div>
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--success-soft)] text-[var(--success)]">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <h1 className="mt-5 text-2xl font-black sm:text-3xl">حساب شما با موفقیت ساخته شد</h1>
            <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">
              شما اکنون وارد حساب جدید خود شده‌اید. {done.inviteAccepted ? "دعوت‌نامه سازمانی شما نیز به‌طور خودکار پذیرفته و به تیم اضافه شدید." : ""}
            </p>

            <div className="mt-6 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)] p-5">
              <div className="flex items-center gap-2">
                <MailCheck className="h-5 w-5 text-[var(--accent-primary)]" />
                <h2 className="text-sm font-black">وضعیت تأیید ایمیل</h2>
              </div>
              <p className="mt-3 text-xs leading-7 text-[var(--text-secondary)]">{done.emailDeliveryNote}</p>
              {done.verificationPreviewUrl ? (
                <Link to={previewHref(done.verificationPreviewUrl)} className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--accent-soft)] px-4 text-xs font-bold text-[var(--accent-on-soft)]">
                  باز کردن لینک تأیید ایمیل (پیش‌نمایش سرور — کلیک برای تأیید)
                </Link>
              ) : null}
            </div>

            {inviteToken && !done.inviteAccepted ? (
              <p className="mt-4 rounded-xl bg-[var(--warning-soft)] p-3 text-xs leading-6 text-[var(--warning)]">
                حساب ساخته شد اما پذیرش خودکار دعوت‌نامه انجام نشد.{" "}
                <Link to={`/invite/${inviteToken}`} className="font-bold underline">از اینجا صفحه دعوت‌نامه را باز کنید</Link> تا جزئیات و علت را ببینید.
              </p>
            ) : null}

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {inviteToken && done.inviteAccepted ? (
                <Link to={nextTarget || "/app"} className="sm:col-span-2">
                  <Button size="lg" className="w-full">ورود به فضای کاری سازمان</Button>
                </Link>
              ) : (
                <>
                  <Link to={nextTarget || buildOnboardingHref()}>
                    <Button size="lg" className="w-full">ساخت سازمان و راه‌اندازی</Button>
                  </Link>
                  <Link to="/app">
                    <Button size="lg" variant="outline" className="w-full">فعلاً ورود به فضای کاری</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-black sm:text-3xl">ثبت‌نام رایگان در پارامیس</h1>
            <p className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">
              حساب خود را بسازید و سازمان‌تان را با قالب اختصاصی صنعت‌تان راه‌اندازی کنید.
              {inviteToken ? <span className="mt-1 block font-bold text-[var(--accent-primary)]">شما با یک دعوت‌نامه سازمانی ثبت‌نام می‌کنید و پس از ساخت حساب به تیم دعوت‌کننده خواهید پیوست.</span> : null}
            </p>

            {err ? <div className="mt-5"><ErrorBanner message={err} /></div> : null}

            <form onSubmit={submit} className="mt-6 space-y-4">
              <Field label="نام و نام خانوادگی" required>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً امیرحسین رضایی" autoComplete="name" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="ایمیل" required>
                  <Input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
                </Field>
                <Field label="موبایل (اختیاری — برای ورود با شماره)" hint="۱۱ رقم با ۰۹">
                  <Input dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09123456789" autoComplete="tel" />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="رمز عبور" required hint="حداقل ۸ نویسه شامل حروف و رقم">
                  <Input dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                </Field>
                <Field label="تکرار رمز عبور" required>
                  <Input dir="ltr" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
                </Field>
              </div>

              <Button type="submit" size="lg" className="w-full" loading={registerMut.isPending}>ساخت حساب کاربری</Button>
            </form>

            <p className="mt-4 text-center text-[11px] leading-6 text-[var(--text-faint)]">
              با ثبت‌نام، <Link to="/terms" className="underline">قوانین استفاده</Link> و <Link to="/privacy" className="underline">سیاست حریم خصوصی</Link> پارامیس را می‌پذیرید.
            </p>
            <p className="mt-4 text-center text-xs text-[var(--text-secondary)]">
              قبلاً ثبت‌نام کرده‌اید؟ <Link to="/login" className="font-bold text-[var(--accent-primary)] hover:underline">وارد حساب شوید</Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
