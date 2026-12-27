import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useTheme } from "next-themes";
import { Menu, Moon, Sun, Download, ArrowLeft, Sparkles } from "lucide-react";
import { ParamisLogo } from "@/lib/brand";
import { Button, Drawer } from "@/components/common";
import { usePwaInstall } from "@/components/PwaManager";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { toFaDigits } from "@/lib/format";

const NAV_LINKS = [
  { to: "/features", label: "امکانات" },
  { to: "/solutions", label: "راهکارها" },
  { to: "/industries", label: "صنایع" },
  { to: "/pricing", label: "تعرفه‌ها" },
  { to: "/blog", label: "وبلاگ" },
  { to: "/faq", label: "سوالات متداول" },
];

const FOOTER_COLS = [
  {
    title: "محصول",
    links: [
      { to: "/features", label: "امکانات کامل" },
      { to: "/pricing", label: "تعرفه‌ها و اشتراک" },
      { to: "/demo", label: "نسخه نمایشی زنده" },
      { to: "/solutions", label: "راهکار بر اساس مدل کسب‌وکار" },
      { to: "/industries", label: "۱۸ صنعت تخصصی" },
    ],
  },
  {
    title: "صنایع پرتقاضا",
    links: [
      { to: "/solutions/cafe", label: "کافه و کافی‌شاپ" },
      { to: "/solutions/restaurant", label: "رستوران و فست‌فود" },
      { to: "/solutions/real-estate", label: "املاک و مشاورین املاک" },
      { to: "/solutions/beauty", label: "سالن زیبایی و آرایشی" },
      { to: "/solutions/clinic", label: "کلینیک و مرکز درمانی" },
      { to: "/solutions/retail", label: "فروشگاه و خرده‌فروشی" },
    ],
  },
  {
    title: "منابع و پشتیبانی",
    links: [
      { to: "/help", label: "مرکز راهنما" },
      { to: "/blog", label: "وبلاگ و مقالات" },
      { to: "/faq", label: "سوالات متداول" },
      { to: "/about", label: "درباره پارامیس" },
      { to: "/contact", label: "تماس با ما" },
    ],
  },
  {
    title: "حقوقی و دسترسی",
    links: [
      { to: "/privacy", label: "حریم خصوصی" },
      { to: "/terms", label: "قوانین و شرایط استفاده" },
      { to: "/sitemap.xml", label: "نقشه سایت (XML)", external: true },
      { to: "/robots.txt", label: "فایل robots.txt", external: true },
    ],
  },
];

export default function MarketingLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { theme, setTheme } = useTheme();
  const { canInstall, promptInstall } = usePwaInstall();
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const faqsQ = trpc.cms.faqs.useQuery(undefined, { staleTime: 300_000 });
  const faqPreview = (faqsQ.data ?? []).slice(0, 3);

  const isActive = (to: string) => location.pathname === to || (to === "/industries" && location.pathname.startsWith("/solutions/"));

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)] text-[var(--text-primary)]" dir="rtl">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:right-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-[var(--accent-primary)] focus:px-4 focus:py-3 focus:text-white"
      >
        پرش به محتوای اصلی
      </a>

      <header className="sticky top-0 z-40 border-b border-[var(--border-color)] bg-[var(--bg-page)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link to="/" aria-label="پارامیس — صفحه اصلی" onClick={() => setMenuOpen(false)}>
              <ParamisLogo size="md" />
            </Link>
            <nav aria-label="ناوبری اصلی" className="hidden items-center gap-1 lg:flex">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-bold transition ${
                    isActive(item.to)
                      ? "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {canInstall ? (
              <Button variant="ghost" size="sm" onClick={() => void promptInstall()} className="hidden xl:inline-flex" title="نصب اپلیکیشن پارامیس">
                <Download className="h-4 w-4" /> نصب اپ
              </Button>
            ) : null}
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label={theme === "dark" ? "تغییر به حالت روشن" : "تغییر به حالت تاریک"}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)]"
            >
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            {isAuthenticated ? (
              <Link to="/app" className="hidden sm:inline-flex">
                <Button variant="outline" size="sm">
                  فضای کاری من <ArrowLeft className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <Link to="/login" className="hidden sm:inline-flex">
                <Button variant="ghost" size="sm">ورود</Button>
              </Link>
            )}
            <Link to="/register" className="hidden sm:inline-flex">
              <Button size="sm">شروع رایگان</Button>
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="باز کردن منوی سایت"
              aria-expanded={menuOpen}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--border-color)] bg-[var(--bg-muted)]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <ParamisLogo size="md" />
              <p className="mt-4 max-w-sm text-sm leading-7 text-[var(--text-secondary)]">
                پارامیس (PARAMIS) یک سیستم‌عامل کسب‌وکار هوشمند (Business Operating System) است؛ یک فضای کاری یکپارچه برای مدیریت مشتریان، فروش، عملیات، مالی، اتوماسیون و رشد تیم.
              </p>
              <div className="mt-5 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 font-bold text-[var(--text-secondary)]">فارسی و راست‌به‌چپ</span>
                <span className="rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 font-bold text-[var(--text-secondary)]">تقویم جلالی و واحد تومان/ریال</span>
                <span className="rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 font-bold text-[var(--text-secondary)]">چند سازمانی با جداسازی داده</span>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link to="/demo" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--accent-soft)] px-4 text-xs font-bold text-[var(--accent-on-soft)]">
                  <Sparkles className="h-4 w-4" /> امتحان نسخه نمایشی بدون ثبت‌نام
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
              {FOOTER_COLS.map((col) => (
                <div key={col.title}>
                  <h2 className="text-sm font-extrabold text-[var(--text-primary)]">{col.title}</h2>
                  <ul className="mt-4 space-y-2">
                    {col.links.map((l) => (
                      <li key={l.to}>
                        {"external" in l && l.external ? (
                          <a href={l.to} className="inline-flex min-h-[40px] items-center text-xs text-[var(--text-secondary)] transition hover:text-[var(--accent-primary)]" target="_blank" rel="noreferrer">
                            {l.label}
                          </a>
                        ) : (
                          <Link to={l.to} className="inline-flex min-h-[40px] items-center text-xs text-[var(--text-secondary)] transition hover:text-[var(--accent-primary)]">
                            {l.label}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {faqPreview.length > 0 ? (
            <div className="mt-12 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold">پرسش‌های پرتکرار در یک نگاه</h2>
                <Link to="/faq" className="inline-flex min-h-[44px] items-center text-xs font-bold text-[var(--accent-primary)]">
                  مشاهده همه سوالات متداول ({toFaDigits((faqsQ.data ?? []).length)})
                </Link>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                {faqPreview.map((f) => (
                  <div key={f.id} className="rounded-xl bg-[var(--bg-muted)] p-3">
                    <p className="text-xs font-bold leading-6">{f.question}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-10 flex flex-col gap-3 border-t border-[var(--border-color)] pt-6 text-xs text-[var(--text-faint)] md:flex-row md:items-center md:justify-between">
            <p>© پارامیس (PARAMIS) — سیستم‌عامل کسب‌وکار هوشمند. تمامی حقوق محفوظ است.</p>
            <p className="leading-6">هزینه‌های سرویس هوش مصنوعی، فضای ذخیره‌سازی و انتشار از سهمیه مالک سایت محاسبه می‌شوند. ماژول مدیریت محتوای وب‌سایت (CMS) یک ماژول اختیاری داخلی در تنظیمات است.</p>
          </div>
        </div>
      </footer>

      {menuOpen ? (
        <Drawer open onClose={() => setMenuOpen(false)} title="منوی پارامیس" subtitle="دسترسی سریع به بخش‌های سایت">
          <nav aria-label="منوی موبایل" className="space-y-2">
            {NAV_LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive: active }) =>
                  `flex min-h-[48px] items-center justify-between rounded-xl px-4 text-sm font-bold ${active ? "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]" : "bg-[var(--bg-muted)] text-[var(--text-primary)]"}`
                }
              >
                {l.label}
                <ArrowLeft className="h-4 w-4" />
              </NavLink>
            ))}
          </nav>
          <div className="mt-6 space-y-2 border-t border-[var(--border-color)] pt-4">
            <p className="text-xs font-bold text-[var(--text-secondary)]">دسترسی سریع</p>
            {[
              { to: "/demo", label: "نسخه نمایشی زنده" },
              { to: "/about", label: "درباره ما" },
              { to: "/contact", label: "تماس با ما" },
              { to: "/help", label: "مرکز راهنما" },
              { to: "/solutions/restaurant", label: "راهکار رستوران" },
            ].map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-xl px-3 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
              >
                {l.label}
              </Link>
            ))}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 pb-safe">
            {isAuthenticated ? (
              <Link to="/app" onClick={() => setMenuOpen(false)} className="col-span-2">
                <Button className="w-full">ورود به فضای کاری من</Button>
              </Link>
            ) : (
              <Link to="/login" onClick={() => setMenuOpen(false)}>
                <Button variant="outline" className="w-full">ورود</Button>
              </Link>
            )}
            <Link to="/register" onClick={() => setMenuOpen(false)} className={isAuthenticated ? "col-span-2" : ""}>
              <Button variant="dark" className="w-full">شروع رایگان</Button>
            </Link>
          </div>
        </Drawer>
      ) : null}
    </div>
  );
}
