import { Link } from "react-router";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from "recharts";
import { CheckCircle2, Lock, Sparkles, ArrowLeft, Clock } from "lucide-react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { trpc } from "@/providers/trpc";
import { useCurrency } from "@/lib/i18n";
import { formatJalaliDate, formatMoneyToman, formatNumberFa, formatTimeFa, toFaDigits } from "@/lib/format";
import { formatKpiValue } from "@/lib/format-kpi";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import { toast } from "sonner";
import { Badge, Button, ErrorBanner, PageHeader, PageLoading, StatCard } from "@/components/common";
import { StatusBadge, queryErrorView } from "@/components/ModulePrimitives";

export function DashboardView() {
  const { org, template, member, can, tInput, visibleModules, isPublicDemo } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const dashQuery = trpc.analytics.dashboard.useQuery(tInput(), { retry: false });

  const completeTaskMut = trpc.crm.completeTask.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      if (!res.alreadyDone) toast.success("وظیفه تکمیل شد!");
      void utils.analytics.dashboard.invalidate();
      void utils.crm.listTasks.invalidate();
      void utils.gamification.overview.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  if (dashQuery.isLoading) return <PageLoading />;
  if (dashQuery.isError) return <>{queryErrorView(dashQuery.error, () => void dashQuery.refetch())}</>;
  const d = dashQuery.data;
  if (!d) return <ErrorBanner message="داده‌ای برای داشبورد دریافت نشد." />;

  const pathFor = (viewKey: string) => {
    const m = visibleModules.find((mod) => mod.view === viewKey || mod.key === viewKey);
    return m?.path || "/app";
  };

  const chartData = d.series14d.map((s) => ({
    ...s,
    label: formatJalaliDate(`${s.dateKey}T12:00:00+03:30`, { withYear: false }),
  }));

  const quickModules = visibleModules
    .filter((m) => m.view !== "dashboard" && m.view !== "settings" && m.group !== "growth")
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`سلام، ${member.displayName}`}
        description={`نمای کلی امروز «${org.name}» — همه آمار از داده‌های واقعی سازمان محاسبه شده‌اند.`}
        badge={<Badge tone="purple">{template.nameFa}</Badge>}
        actions={
          <div className="flex flex-wrap gap-2">
            {can("ai.use") ? (
              <Link to={pathFor("ai")}>
                <Button variant="outline" size="sm">
                  <Sparkles className="ml-1.5 h-4 w-4 text-[var(--accent-primary)]" />
                  پرسش از دستیار هوشمند
                </Button>
              </Link>
            ) : null}
            {can("reports.view") ? (
              <Link to={pathFor("reports")}>
                <Button variant="secondary" size="sm">گزارش‌های تحلیلی</Button>
              </Link>
            ) : null}
          </div>
        }
      />

      {/* KPI cards — respect masked permission */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {d.kpis.map((k) => (
          k.masked ? (
            <div key={k.key} className="brand-card flex min-h-[118px] items-center justify-between p-4 opacity-80">
              <div>
                <p className="text-xs text-[var(--text-secondary)]">{k.label}</p>
                <p className="mt-2 text-sm font-semibold text-[var(--text-faint)]">محدودشده برای نقش شما</p>
              </div>
              <Lock className="h-5 w-5 text-[var(--text-faint)]" />
            </div>
          ) : (
            <StatCard
              key={k.key}
              title={k.label}
              value={formatKpiValue(k.value, k.format, money)}
              sub={k.key === "revenue_30" ? "جمع ۳۰ روز اخیر (تکمیل‌شده)" : undefined}
              icon={<span className="h-2 w-2 rounded-full" />}
            />
          )
        ))}
      </div>

      {/* Industry contextual strip */}
      <IndustryContextStrip />

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Revenue trend */}
        <div className="brand-card p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">روند ۱۴ روز اخیر</h2>
              <p className="text-xs text-[var(--text-secondary)]">فروش/درآمد ثبت‌شده در تقویم میلادی ↔ شمسی (برچسب‌های شمسی)</p>
            </div>
            {!d.financeSummary.masked ? (
              <div className="flex flex-wrap gap-3 text-xs">
                <span>جمع درآمد: <strong>{money(d.financeSummary.income30)}</strong></span>
                <span>هزینه: <strong>{money(d.financeSummary.expense30)}</strong></span>
                <span>تراز: <strong className="text-[var(--accent-primary)]">{money(d.financeSummary.net30)}</strong></span>
              </div>
            ) : null}
          </div>
          <div dir="ltr" className="h-64 w-full min-w-0">
            {chartData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C74D38" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#C74D38" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-secondary)" }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-secondary)" }} tickFormatter={(v: number) => formatNumberFa(Math.round(v / 1000000)) + "M"} width={44} />
                  <Tooltip
                    formatter={(value: unknown) => formatMoneyToman(Number(value))}
                    labelStyle={{ color: "var(--text-primary)", direction: "rtl" }}
                    contentStyle={{ background: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, direction: "rtl" }}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#AD3926" strokeWidth={2.5} fill="url(#revGrad)" name="درآمد" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-secondary)]">نمودار روند برای سطح دسترسی شما فعال نیست.</div>
            )}
          </div>
        </div>

        {/* My tasks */}
        <div className="brand-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">وظایف باز من</h2>
            <Link to={pathFor("tasks")} className="flex min-h-9 items-center gap-1 text-xs font-bold text-[var(--accent-primary)]">
              همه وظایف <ArrowLeft className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-2">
            {d.myTasks.length ? (
              d.myTasks.slice(0, 6).map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] p-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{t.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                      <Clock className="h-3 w-3" /> سررسید: {formatJalaliDate(t.dueAt)} ساعت {formatTimeFa(t.dueAt)}
                    </p>
                  </div>
                  {can("tasks.manage") ? (
                    <button
                      type="button"
                      disabled={completeTaskMut.isPending}
                      onClick={() => completeTaskMut.mutate(tInput({ taskId: t.id }))}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--success-soft)] text-[var(--success)]"
                      title="تکمیل وظیفه (+XP)"
                      aria-label={`تکمیل وظیفه ${t.title}`}
                    >
                      <CheckCircle2 className="h-4.5 w-4.5" />
                    </button>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">وظیفه بازی برای شما ثبت نشده است.</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Funnel */}
        {d.funnel.length > 0 && (
          <div className="brand-card p-5">
            <h2 className="mb-4 text-base font-bold">قیف فروش بر اساس مرحله</h2>
            <div dir="ltr" className="h-56 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.funnel} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="label" width={92} tick={{ fontSize: 11, fill: "var(--text-primary)" }} />
                  <Tooltip
                    formatter={(v: unknown, _n, p: unknown) => {
                      const val = typeof v === "number" ? v : 0;
                      const payload = (p as { payload?: { value?: number } } | undefined)?.payload;
                      return [money(payload?.value ?? val), "ارزش"];
                    }}
                    contentStyle={{ background: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12 }}
                  />
                  <Bar dataKey="value" fill="#C74D38" radius={[0, 8, 8, 0]} name="ارزش" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Today bookings */}
        {can("bookings.view") && (
          <div className="brand-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">{template.bookingNoun} امروز</h2>
              <Link to={pathFor("bookings")} className="text-xs font-bold text-[var(--accent-primary)]">مشاهده همه</Link>
            </div>
            <div className="space-y-2">
              {d.todayBookings.length ? (
                d.todayBookings.slice(0, 5).map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-xl bg-[var(--bg-muted)] px-3 py-2.5">
                    <div>
                      <p className="text-xs font-bold">{b.customerName}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">ساعت {formatTimeFa(b.scheduledAt)} • {b.resourceLabel || template.bookingNoun}</p>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-xs text-[var(--text-secondary)]">نوبتی برای امروز ثبت نشده است.</p>
              )}
            </div>
          </div>
        )}

        {/* Top performers */}
        <div className="brand-card p-5">
          <h2 className="mb-3 text-base font-bold">برترین‌های هفته (XP)</h2>
          <div className="space-y-2">
            {d.topPerformers.length ? (
              d.topPerformers.map((p, idx) => (
                <div key={p.memberId} className="flex items-center justify-between rounded-xl bg-[var(--bg-muted)] px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-surface)] text-xs font-black text-[var(--accent-primary)]">
                      {toFaDigits(idx + 1)}
                    </span>
                    <div>
                      <p className="text-xs font-bold">{p.name}</p>
                      <p className="text-[10px] text-[var(--text-secondary)]">{p.jobRoleLabel}</p>
                    </div>
                  </div>
                  <Badge tone="purple">{toFaDigits(p.xp)} XP</Badge>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-xs text-[var(--text-secondary)]">هنوز امتیازی ثبت نشده است.</p>
            )}
          </div>
        </div>
      </div>

      {/* Getting started checklist */}
      <div className="brand-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">چک‌لیست راه‌اندازی فضای کاری</h2>
          {d.hasSampleData && !isPublicDemo && can("settings.manage") ? (
            <Badge tone="amber">داده‌های نمونه در فضای کاری فعال است — از تنظیمات قابل حذف است</Badge>
          ) : null}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {d.checklist.map((c) => (
            <Link
              key={c.key}
              to={c.href === "settings" ? pathFor("settings") : pathFor(c.href)}
              className="flex min-h-14 items-center gap-2.5 rounded-xl border border-[var(--border-color)] p-3 text-xs transition hover:border-[var(--accent-primary)]"
            >
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${c.done ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--bg-muted)] text-[var(--text-faint)]"}`}>
                ✓
              </span>
              <span className={c.done ? "text-[var(--text-secondary)]" : "font-medium"}>{c.label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Quick access modules */}
      {quickModules.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-bold text-[var(--text-secondary)]">دسترسی سریع به ماژول‌های فعال</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {quickModules.map((m) => (
              <Link
                key={m.key}
                to={m.path}
                className="brand-card brand-card-hover flex min-h-24 flex-col justify-between p-4"
              >
                <span className="text-xs font-bold">{m.labelFa}</span>
                <span className="text-[11px] text-[var(--accent-primary)]">ورود ←</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function IndustryContextStrip() {
  const { orgId, template, can, tInput } = useWorkspace();
  const { money } = useCurrency();

  const tablesQuery = trpc.industry.tablesState.useQuery(tInput(), {
    enabled: !!template.hasTables && can("tables.view"),
  });
  const propsQuery = trpc.industry.listProperties.useQuery(tInput({}), {
    enabled: !!template.hasProperties && can("properties.view"),
  });

  if (template.hasTables && can("tables.view") && tablesQuery.data) {
    const occ = tablesQuery.data.filter((t) => t.state === "occupied").length;
    const res = tablesQuery.data.filter((t) => t.state === "reserved").length;
    return (
      <div className="brand-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-bold">وضعیت لحظه‌ای میزها و سالن</p>
          <p className="text-xs text-[var(--text-secondary)]">پایش زنده اشغال میزها بر اساس سفارش‌های باز ثبت‌شده</p>
        </div>
        <div className="flex flex-wrap gap-4 text-xs">
          <span>کل میزها: <strong>{toFaDigits(tablesQuery.data.length)}</strong></span>
          <span>اشغال: <strong className="text-[var(--accent-primary)]">{toFaDigits(occ)}</strong></span>
          <span>رزرو: <strong>{toFaDigits(res)}</strong></span>
          <span>آزاد: <strong className="text-[var(--success)]">{toFaDigits(tablesQuery.data.length - occ - res)}</strong></span>
        </div>
      </div>
    );
  }

  if (template.medicalPrivacy) {
    return (
      <div className="brand-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-bold">حریم خصوصی و محرمانگی بالینی کلینیک فعال است</p>
          <p className="text-xs text-[var(--text-secondary)]">
            پرونده‌ها و یادداشت‌های مراقبتی فقط با مجوز {template.medicalPrivacy ? "medical.view / medical.manage" : "ویژه"} قابل مشاهده‌اند و مدیر سیستم یا پذیرش بدون این مجوز به آن‌ها دسترسی ندارد.
          </p>
        </div>
        <Badge tone={can("medical.view") ? "green" : "neutral"}>{can("medical.view") ? "دسترسی بالینی دارید" : "دسترسی بالینی ندارید"}</Badge>
      </div>
    );
  }

  if (template.hasProperties && can("properties.view") && propsQuery.data) {
    const sale = propsQuery.data.filter((p) => p.transactionType === "sale").length;
    const rent = propsQuery.data.length - sale;
    const totalValue = propsQuery.data.reduce((s, p) => s + Number(p.price || 0), 0);
    return (
      <div className="brand-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-bold">پورتفوی فایل‌های ملکی</p>
          <p className="text-xs text-[var(--text-secondary)]">{toFaDigits(sale)} فایل فروش • {toFaDigits(rent)} فایل رهن و اجاره</p>
        </div>
        <span className="text-xs">ارزش کل پورتفوی فروش: <strong>{money(totalValue)}</strong></span>
      </div>
    );
  }

  if (template.catalogKind === "course") {
    return (
      <div className="brand-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-bold">محیط آموزشی و ثبت‌نام شهریه‌ها</p>
          <p className="text-xs text-[var(--text-secondary)]">دوره‌ها در بخش «{template.catalogNoun}»، کلاس‌ها در «{template.projectNoun}» و شهریه‌ها در «امور مالی» مدیریت می‌شوند.</p>
        </div>
      </div>
    );
  }

  void orgId;
  return null;
}
