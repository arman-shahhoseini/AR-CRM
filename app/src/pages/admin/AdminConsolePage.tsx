import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  BarChart3,
  Bot,
  CreditCard,
  ExternalLink,
  FileText,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  Receipt,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  TicketPercent,
  Users,
  Building2,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { RouterOutputs } from "@/lib/router-types";
import { Button, Drawer, PageLoading } from "@/components/common";
import { ParamisLogo } from "@/lib/brand";
import { usePageSeo } from "@/lib/seo";
import { useAuth } from "@/hooks/useAuth";
import { friendlyError } from "@/lib/errors";
import {
  AdminAnalyticsSection,
  AdminOverviewSection,
  AdminPaymentsSection,
  AdminSubscriptionsSection,
  AdminTenantsSection,
  AdminUsersSection,
} from "./adminSectionsA";
import { AdminCouponsSection, AdminPlansSection, AdminTemplatesSection } from "./adminSectionsB";
import { AdminContentSection } from "./adminContentSection";
import { AdminAiSection, AdminAuditSection, AdminSecuritySection, AdminSettingsSection } from "./adminSectionsC";

const NAV_ITEMS = [
  { key: "overview", label: "نمای کلی", icon: LayoutDashboard },
  { key: "analytics", label: "تحلیل رشد", icon: BarChart3 },
  { key: "tenants", label: "سازمان‌ها", icon: Building2 },
  { key: "users", label: "کاربران", icon: Users },
  { key: "subscriptions", label: "اشتراک‌ها", icon: Receipt },
  { key: "payments", label: "پرداخت‌ها", icon: CreditCard },
  { key: "plans", label: "پلن‌ها", icon: Package },
  { key: "templates", label: "قالب‌های صنعتی", icon: Sliders },
  { key: "coupons", label: "کدهای تخفیف", icon: TicketPercent },
  { key: "content", label: "محتوا و پشتیبانی", icon: FileText },
  { key: "ai", label: "هوش مصنوعی", icon: Bot },
  { key: "security", label: "امنیت", icon: ShieldCheck },
  { key: "settings", label: "تنظیمات پلتفرم", icon: Settings },
  { key: "audit", label: "لاگ حسابرسی", icon: ScrollText },
] as const;

export default function AdminConsolePage() {
  usePageSeo({
    title: "کنسول مدیریت پلتفرم | پارامیس",
    description: "پنل مدیریت ارشد پارامیس — دسترسی فقط برای مدیر پلتفرم.",
    canonicalPath: "/admin",
    noindex: true,
    jsonLd: [],
  });

  const { user, isLoading: authLoading } = useAuth();
  const overviewQ = trpc.admin.overview.useQuery(undefined, {
    enabled: Boolean(user),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const code = (overviewQ.error?.data as { code?: string } | undefined)?.code;

  if (authLoading || (user && overviewQ.isLoading)) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#0B1220] p-6 text-white">
        <div className="mx-auto max-w-3xl pt-24">
          <PageLoading label="در حال بررسی سطح دسترسی مدیر پلتفرم..." />
        </div>
      </div>
    );
  }

  if (!user || overviewQ.isError || !overviewQ.data) {
    const unauthorized = !user || code === "UNAUTHORIZED";
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#0B1220] px-4 py-12 text-slate-100">
        <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <div className="flex justify-center rounded-2xl bg-white py-3"><ParamisLogo /></div>
          <div className="mx-auto mt-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300">
            {unauthorized ? <Lock className="h-8 w-8" /> : <ShieldAlert className="h-8 w-8" />}
          </div>
          <p className="mt-4 text-xs font-bold tracking-widest text-amber-300">HTTP 403 • FORBIDDEN</p>
          <h1 className="mt-2 text-2xl font-black text-white">
            {unauthorized ? "برای دسترسی وارد حساب مدیر شوید" : "دسترسی مدیر پلتفرم لازم است"}
          </h1>
          <p className="mt-3 text-sm leading-8 text-slate-300">
            {unauthorized
              ? "کنسول مدیریت پارامیس فقط برای حساب‌های دارای نقش مدیر پلتفرم قابل دسترسی است. سطح دسترسی همیشه در سمت سرور بررسی می‌شود."
              : code === "FORBIDDEN"
                ? "حساب کاربری فعلی شما نقش «مدیر پلتفرم» ندارد و اجازه مشاهده داده‌های کنسول مدیریتی را ندارد. فضاهای کاری عادی شما همچنان در دسترس است."
                : friendlyError(overviewQ.error)}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {unauthorized ? (
              <Link to="/login?next=/admin" className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[var(--accent-primary)] px-5 text-sm font-bold text-white">
                ورود به حساب مدیر
              </Link>
            ) : overviewQ.isError && code !== "FORBIDDEN" ? (
              <Button onClick={() => overviewQ.refetch()}>تلاش دوباره</Button>
            ) : null}
            <Link to="/app" className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-slate-700 px-5 text-sm font-bold text-slate-200 hover:bg-slate-800">
              رفتن به فضای کاری من
            </Link>
            <Link to="/" className="inline-flex min-h-[46px] items-center justify-center rounded-xl px-4 text-sm font-bold text-slate-300 hover:bg-slate-800">
              صفحه اصلی
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <AdminShell overview={overviewQ.data} userName={user.name || user.email || "مدیر پلتفرم"} userId={user.id} />;
}

function AdminShell({
  overview,
  userName,
  userId,
}: {
  overview: RouterOutputs["admin"]["overview"];
  userName: string;
  userId: number;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileNav, setMobileNav] = useState(false);
  const requested = searchParams.get("section") || "overview";
  const activeKey = NAV_ITEMS.some((n) => n.key === requested) ? requested : "overview";
  const activeItem = NAV_ITEMS.find((n) => n.key === activeKey) ?? NAV_ITEMS[0];

  const setActiveKey = (key: string) => {
    setSearchParams(key === "overview" ? {} : { section: key }, { replace: true });
    setMobileNav(false);
  };

  const navList = (
    <nav aria-label="بخش‌های کنسول مدیر" className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.key === activeKey;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => setActiveKey(item.key)}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-right text-sm font-bold transition ${
              active ? "bg-[var(--accent-primary)] text-white shadow" : "text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  const sidebarBrand = (
    <div className="mb-6 border-b border-slate-800 pb-5">
      <div className="rounded-xl bg-white px-3 py-2.5"><ParamisLogo /></div>
      <p className="mt-3 px-1 text-xs font-black text-amber-300">کنسول مدیریت ارشد پلتفرم</p>
      <p className="mt-1 px-1 text-[11px] text-slate-400">محیط مجزا از فضای کاری سازمان‌ها</p>
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <div className="flex">
        <aside className="sticky top-0 hidden h-screen w-72 shrink-0 overflow-y-auto bg-[#0B1220] p-4 lg:block">
          {sidebarBrand}
          {navList}
          <div className="mt-8 space-y-2 border-t border-slate-800 pt-4 text-xs">
            <Link to="/app" className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 font-bold text-slate-300 hover:bg-slate-800">
              <ExternalLink className="h-3.5 w-3.5" /> ورود به فضای کاری BOS
            </Link>
            <Link to="/" className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 font-bold text-slate-300 hover:bg-slate-800">
              <ExternalLink className="h-3.5 w-3.5" /> مشاهده وب‌سایت عمومی
            </Link>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-slate-800 bg-[#0B1220] px-4 py-3 text-slate-100 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Button variant="dark" size="icon" className="lg:hidden" aria-label="باز کردن منوی مدیریت" onClick={() => setMobileNav(true)}>
                  <Menu className="h-5 w-5" />
                </Button>
                <div>
                  <p className="text-xs text-slate-400">پارامیس / کنسول مدیر</p>
                  <p className="text-sm font-black text-white">{activeItem.label}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 sm:inline-block">{userName}</span>
                <Link to="/app" className="inline-flex min-h-[44px] items-center rounded-xl bg-slate-800 px-3 text-xs font-bold text-slate-100 hover:bg-slate-700">
                  فضای کاری من
                </Link>
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-black sm:text-3xl">{activeItem.label}</h1>
            </div>

            {activeKey === "overview" ? <AdminOverviewSection overview={overview} /> : null}
            {activeKey === "analytics" ? <AdminAnalyticsSection /> : null}
            {activeKey === "tenants" ? <AdminTenantsSection /> : null}
            {activeKey === "users" ? <AdminUsersSection currentUserId={userId} /> : null}
            {activeKey === "subscriptions" ? <AdminSubscriptionsSection /> : null}
            {activeKey === "payments" ? <AdminPaymentsSection /> : null}
            {activeKey === "plans" ? <AdminPlansSection /> : null}
            {activeKey === "templates" ? <AdminTemplatesSection /> : null}
            {activeKey === "coupons" ? <AdminCouponsSection /> : null}
            {activeKey === "content" ? <AdminContentSection /> : null}
            {activeKey === "ai" ? <AdminAiSection /> : null}
            {activeKey === "security" ? <AdminSecuritySection /> : null}
            {activeKey === "settings" ? <AdminSettingsSection /> : null}
            {activeKey === "audit" ? <AdminAuditSection /> : null}
          </main>
        </div>
      </div>

      <Drawer open={mobileNav} onClose={() => setMobileNav(false)} title="منوی مدیریت پلتفرم">
        <div className="rounded-2xl bg-[#0B1220] p-3 text-slate-100">{navList}</div>
      </Drawer>
    </div>
  );
}
