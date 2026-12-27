import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, Building2, CheckCircle2, LogIn, Play, ShieldCheck, Sparkles, Users } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, Badge, ErrorBanner, PageLoading } from "@/components/common";
import { ParamisLogo, IconByName } from "@/lib/brand";
import { IndustryCard } from "@/components/marketing/blocks";
import { PUBLIC_SEO } from "@/components/marketing/seo-data";
import { FLAGSHIP_KEYS } from "@contracts/templates";
import { usePageSeo } from "@/lib/seo";
import { useAuth } from "@/hooks/useAuth";
import { formatMoneyToman, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { originUrl } from "@/components/marketing/seo-data";

export default function DemoHubPage() {
  usePageSeo({
    title: PUBLIC_SEO.demo.title,
    description: PUBLIC_SEO.demo.description,
    canonicalPath: "/demo",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: PUBLIC_SEO.demo.title,
        description: PUBLIC_SEO.demo.description,
        url: `${originUrl()}/demo`,
        inLanguage: "fa-IR",
      },
    ],
  });

  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const hubQ = trpc.orgs.demoHub.useQuery(undefined, { staleTime: 60_000 });
  const myOrgsQ = trpc.orgs.myOrgs.useQuery(undefined, { enabled: isAuthenticated && !authLoading, retry: false });

  const enterMut = trpc.orgs.enterDemo.useMutation();
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const enter = (slug: string) => {
    setErr("");
    setPendingSlug(slug);
    enterMut
      .mutateAsync({ slug })
      .then((res) => {
        localStorage.setItem("paramis_active_org", String(res.orgId));
        return utils.invalidate().then(() => {
          navigate(`/app?org=${res.orgId}`);
        });
      })
      .catch((e: unknown) => {
        setErr(friendlyError(e));
        setPendingSlug(null);
      });
  };

  const flagshipDemos = (hubQ.data?.demos ?? [])
    .filter((d) => d.isFlagship)
    .sort((a, b) => FLAGSHIP_KEYS.indexOf(a.demoKey as (typeof FLAGSHIP_KEYS)[number]) - FLAGSHIP_KEYS.indexOf(b.demoKey as (typeof FLAGSHIP_KEYS)[number]));

  const templates = (hubQ.data?.templates ?? []).filter((t) => (t as { registryStatus?: string }).registryStatus !== "draft");
  const myOrgs = myOrgsQ.data ?? [];

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="inline-flex min-h-[44px] items-center" aria-label="پارامیس — صفحه اصلی">
            <ParamisLogo />
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/industries" className="inline-flex min-h-[44px] items-center rounded-xl px-3 text-sm font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]">
              صفحات صنفی
            </Link>
            {isAuthenticated ? (
              <Link to={myOrgs[0] ? `/app?org=${myOrgs[0].orgId}` : "/app"} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--bg-muted)] px-3 text-xs font-bold">
                <Building2 className="h-4 w-4" />
                بازگشت به فضای کاری من
              </Link>
            ) : (
              <Link to="/login" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]">
                <LogIn className="h-4 w-4" />
                ورود
              </Link>
            )}
            <Link to="/register" className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-bold text-white">
              ساخت فضای کاری واقعی
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Badge tone="purple" className="mb-4">
              <Sparkles className="ml-1 h-3.5 w-3.5" />
              دموی زنده بدون نیاز به ثبت‌نام
            </Badge>
            <h1 className="text-3xl font-black leading-tight sm:text-4xl lg:text-5xl">فضای کاری واقعی پارامیس را همین حالا امتحان کنید</h1>
            <p className="mt-4 max-w-3xl text-base leading-8 text-[var(--text-secondary)] sm:text-lg">
              هر دموی زیر یک سازمان واقعی و کاملاً جدا در پایگاه‌داده پارامیس است — نه تصویر ثابت و نه داده ساختگی در مرورگر. وارد شوید، مشتری و سفارش ثبت کنید، گزارش‌ها و ماژول‌های اختصاصی هر صنعت را ببینید و با نقش‌های مختلف تیم، سطح دسترسی را تجربه کنید.
            </p>
          </div>
          <div className="brand-card p-5 lg:col-span-4">
            <p className="flex items-center gap-2 text-sm font-black">
              <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
              قوانین محیط نمایشی
            </p>
            <ul className="mt-3 space-y-2.5 text-xs leading-6 text-[var(--text-secondary)]">
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />کاملاً جدا از سازمان‌های واقعی مشتریان</li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />تغییر نقش کاربری (پرسونا) از نوار بالای فضای کاری</li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />مصرف هوش مصنوعی در دموی عمومی سقف روزانه دارد و از سهمیه صاحب سایت کم می‌شود</li>
            </ul>
          </div>
        </div>

        {err ? <div className="mt-6"><ErrorBanner message={err} /></div> : null}

        <section className="mt-12" aria-labelledby="flagship-demo-heading">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="flagship-demo-heading" className="text-2xl font-black sm:text-3xl">۷ دموی پرچم‌دار صنعت</h2>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">آمار زیر مستقیماً از رکوردهای فعلی هر سازمان نمایشی خوانده می‌شود.</p>
            </div>
            <Badge tone="green">{toFaDigits(flagshipDemos.length)} دموی آماده</Badge>
          </div>

          {hubQ.isLoading ? <PageLoading label="در حال آماده‌سازی دموی‌های زنده..." /> : null}
          {hubQ.isError ? <ErrorBanner message={friendlyError(hubQ.error)} onRetry={() => hubQ.refetch()} /> : null}

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {flagshipDemos.map((d) => (
              <article key={d.orgId} className="brand-card flex flex-col p-6 transition hover:shadow-lg">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: `${d.accent}18`, color: d.accent }}>
                      <IconByName name={d.icon} className="h-6 w-6" />
                    </span>
                    <div>
                      <h3 className="text-lg font-black">{d.templateNameFa}</h3>
                      <p className="text-xs text-[var(--text-faint)]">{d.name}</p>
                    </div>
                  </div>
                  <Badge tone="purple">پرچم‌دار</Badge>
                </div>
                <p className="mt-4 line-clamp-2 text-sm leading-7 text-[var(--text-secondary)]">{d.tagline}</p>
                <dl className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-[var(--bg-muted)] p-3.5 text-xs">
                  <div>
                    <dt className="text-[var(--text-faint)]">مشتریان ثبت‌شده</dt>
                    <dd className="mt-1 text-base font-black tabular-fa">{toFaDigits(d.customersCount)}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-faint)]">سفارش‌ها / پرونده‌ها</dt>
                    <dd className="mt-1 text-base font-black tabular-fa">{toFaDigits(d.ordersCount)}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-faint)]">فروش ثبت‌شده تکمیلی</dt>
                    <dd className="mt-1 text-sm font-black tabular-fa">{formatMoneyToman(d.revenue30)}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-faint)]">ماژول‌های فعال</dt>
                    <dd className="mt-1 text-base font-black tabular-fa">{toFaDigits(d.enabledModulesCount)} ماژول</dd>
                  </div>
                </dl>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                  <Button className="flex-1" loading={pendingSlug === d.slug} disabled={pendingSlug !== null} onClick={() => enter(d.slug)}>
                    <Play className="ml-1.5 h-4 w-4" />
                    ورود به دموی زنده
                  </Button>
                  <Link
                    to={`/solutions/${templates.find((t) => t.key === d.demoKey)?.slug || d.demoKey}`}
                    className="inline-flex min-h-[46px] items-center rounded-xl border border-[var(--border-color)] px-3 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                  >
                    معرفی صنف
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16" aria-labelledby="all-demo-heading">
          <div className="mb-6">
            <h2 id="all-demo-heading" className="text-2xl font-black sm:text-3xl">ورود به دموی هر ۱۸ صنعت</h2>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              برای صنف‌های غیر پرچم‌دار نیز یک سازمان نمایشی اختصاصی ساخته می‌شود تا همان ماژول‌ها و جریان کاری صنف خود را ببینید.
            </p>
          </div>
          {hubQ.isLoading ? <PageLoading label="در حال بارگذاری فهرست قالب‌ها..." /> : null}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {templates.map((t) => (
              <IndustryCard key={t.key} t={t} />
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center gap-3">
              <Users className="h-5 w-5 text-[var(--accent-primary)]" />
              <p className="text-sm font-bold">دنبال جریان کاری رستوران و کافه با جزئیات منو، میز و آشپزخانه هستید؟</p>
            </div>
            <Link to="/solutions/restaurant" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-[var(--accent-primary)]">
              صفحه تخصصی رستوران
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
