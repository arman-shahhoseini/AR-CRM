import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { KeyRound, Mail, Phone, ShieldCheck, Sparkles } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, Field, Input, Toggle } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { friendlyError } from "@/lib/errors";
import { safeNextPath } from "@/lib/validation";
import { FLAGSHIP_KEYS, TEMPLATE_LIST } from "@contracts/templates";

function getOAuthUrl() {
  const kimiAuthUrl = import.meta.env.VITE_KIMI_AUTH_URL;
  const appID = import.meta.env.VITE_APP_ID;
  const redirectUri = `${window.location.origin}/api/oauth/callback`;
  const state = btoa(redirectUri);

  const url = new URL(`${kimiAuthUrl}/api/oauth/authorize`);
  url.searchParams.set("client_id", appID);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "profile");
  url.searchParams.set("state", state);

  return url.toString();
}

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const utils = trpc.useUtils();

  usePageSeo({
    title: "ورود به پارامیس | فضای کاری هوشمند",
    description: "ورود به حساب کاربری و فضای کاری پارامیس با ایمیل، موبایل یا حساب Kimi.",
    canonicalPath: "/login",
    noindex: true,
    jsonLd: [],
  });

  const nextTarget = safeNextPath(searchParams.get("next"), "/app");

  const loginMut = trpc.auth.loginEmail.useMutation({
    onSuccess: async () => {
      await utils.invalidate();
      navigate(nextTarget, { replace: true });
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const demoLoginMut = trpc.auth.quickDemoLogin.useMutation();
  const enterDemoMut = trpc.orgs.enterDemo.useMutation();
  const demoBusy = demoLoginMut.isPending || enterDemoMut.isPending;

  const loginEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (identifier.trim().length < 3) { setErr("ایمیل یا شماره موبایل خود را وارد کنید."); return; }
    if (!password) { setErr("رمز عبور را وارد کنید."); return; }
    loginMut.mutate({ identifier: identifier.trim(), password, remember });
  };

  const enterDemoAccount = async (industryKey: string) => {
    setErr(null);
    try {
      await demoLoginMut.mutateAsync({ industryKey });
      const demoRes = await enterDemoMut.mutateAsync({ slug: industryKey });
      localStorage.setItem("paramis_active_org", String(demoRes.orgId));
      await utils.invalidate();
      navigate(`/app?org=${demoRes.orgId}`, { replace: true });
    } catch (ex) {
      setErr(friendlyError(ex));
    }
  };

  const flagshipTemplates = FLAGSHIP_KEYS.map((k) => TEMPLATE_LIST.find((t) => t.key === k)).filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
      <div className="grid items-start gap-8 lg:grid-cols-12">
        <div className="brand-card p-6 sm:p-8 lg:col-span-7">
          <h1 className="text-2xl font-black sm:text-3xl">ورود به فضای کاری پارامیس</h1>
          <p className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">
            به سیستم‌عامل کسب‌وکار هوشمند خود خوش برگشتی. با ایمیل و رمز عبور یا حساب Kimi وارد شوید.
          </p>

          {err ? <div className="mt-5"><ErrorBanner message={err} /></div> : null}

          <div className="mt-6">
            <Button
              variant="dark"
              size="lg"
              className="w-full"
              onClick={() => {
                window.location.href = getOAuthUrl();
              }}
            >
              <ShieldCheck className="h-5 w-5 text-[#F5B5A3]" /> ورود امن با حساب Kimi
            </Button>
          </div>

          <div className="my-6 flex items-center gap-3 text-xs text-[var(--text-faint)]">
            <div className="h-px flex-1 bg-[var(--border-color)]" />
            <span>یا ورود با ایمیل / موبایل</span>
            <div className="h-px flex-1 bg-[var(--border-color)]" />
          </div>

          <form onSubmit={loginEmailSubmit} className="space-y-4">
            <Field label="ایمیل یا شماره موبایل" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
                <Input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com یا 09123456789"
                  autoComplete="username"
                  className="pr-10"
                />
              </div>
            </Field>
            <Field label="رمز عبور" required>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
                <Input
                  type="password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="pr-10"
                />
              </div>
            </Field>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Toggle checked={remember} onChange={setRemember} label="مرا به خاطر بسپار" />
              <Link to="/forgot-password" className="inline-flex min-h-[44px] items-center text-xs font-bold text-[var(--accent-primary)] hover:underline">
                رمز عبورم را فراموش کرده‌ام
              </Link>
            </div>

            <Button type="submit" size="lg" className="w-full" loading={loginMut.isPending}>ورود به حساب</Button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
            حساب کاربری ندارید؟{" "}
            <Link to="/register" className="font-bold text-[var(--accent-primary)] hover:underline">ثبت‌نام رایگان کنید</Link>
          </p>
        </div>

        <aside className="space-y-5 lg:col-span-5">
          <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-muted)] p-6">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--accent-primary)]" />
              <h2 className="text-base font-black">ورود آزمایشی به حساب دموی صنفی</h2>
            </div>
            <p className="mt-2 text-xs leading-7 text-[var(--text-secondary)]">
              برای دیدن فضای کاری با دسترسی کامل مدیر، وارد یکی از ۷ حساب دموی نمایشی مشترک شوید. این حساب‌ها عمومی و نمایشی هستند؛ اطلاعات واقعی یا شخصی در آن‌ها وارد نکنید.
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {flagshipTemplates.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  disabled={demoBusy}
                  onClick={() => void enterDemoAccount(t.key)}
                  className="flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] disabled:opacity-50"
                >
                  دموی {t.nameFa}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[11px] leading-6 text-[var(--text-faint)]">
              یا می‌توانید بدون ثبت‌نام و بدون تغییر حساب فعلی، وارد <Link to="/demo" className="font-bold text-[var(--accent-primary)] underline">دموی عمومی مشاهده‌ای</Link> شوید.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 text-xs leading-7 text-[var(--text-secondary)]">
            <p className="flex items-center gap-2 font-bold text-[var(--text-primary)]"><Phone className="h-4 w-4 text-[var(--accent-primary)]" /> ورود با موبایل چطور است؟</p>
            <p className="mt-1">اگر هنگام ثبت‌نام شماره موبایل ۱۱ رقمی خود را ثبت کرده‌اید، می‌توانید همان شماره را در کادر «ایمیل یا شماره موبایل» وارد کنید و با همان رمز عبور وارد شوید.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
