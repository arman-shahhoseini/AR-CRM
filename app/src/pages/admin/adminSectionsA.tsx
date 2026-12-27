import { useState } from "react";
import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell } from "recharts";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import type { RouterOutputs } from "@/lib/router-types";
import { Button, Badge, ConfirmModal, DataTable, ErrorBanner, Field, Input, Modal, PageLoading, Select, StatCard } from "@/components/common";
import { formatJalaliDate, formatJalaliDateTime, formatMoneyToman, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { AdminSectionCard, JalaliDateField, statusBadge } from "./adminShared";

const CHART_COLORS = ["#C74D38", "#3B82F6", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#14B8A6"];

type OverviewData = RouterOutputs["admin"]["overview"];

export function AdminOverviewSection({ overview }: { overview: OverviewData }) {
  const k = overview.kpis;
  const recentOrgsCols = [
    { key: "name", header: "سازمان", render: (r: OverviewData["recentOrgs"][number]) => <div><p className="font-bold">{r.name}</p><p dir="ltr" className="font-latin text-[11px] text-[var(--text-faint)]">{r.slug}</p></div> },
    { key: "industry", header: "صنعت", render: (r: OverviewData["recentOrgs"][number]) => r.industry },
    { key: "status", header: "اشتراک", render: (r: OverviewData["recentOrgs"][number]) => statusBadge(r.subscriptionStatus) },
    { key: "createdAt", header: "تاریخ ساخت", render: (r: OverviewData["recentOrgs"][number]) => formatJalaliDate(r.createdAt) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="سازمان‌های واقعی" value={toFaDigits(k.tenantsTotal)} sub={`${toFaDigits(k.tenantsActive)} فعال • ${toFaDigits(k.tenantsTrialing)} آزمایشی`} accent="#C74D38" />
        <StatCard title="درآمد ماهانه تکراری (MRR)" value={formatMoneyToman(k.mrrToman)} sub={`حجم تراکنش پرداخت‌شده: ${formatMoneyToman(k.paidVolumeToman)}`} accent="#10B981" />
        <StatCard title="کاربران پلتفرم" value={toFaDigits(k.usersTotal)} sub={`${toFaDigits(k.membershipsTotal)} عضویت در سازمان‌ها`} accent="#3B82F6" />
        <StatCard title="فراخوانی AI (۳۰ روز)" value={toFaDigits(k.aiTokens30d)} sub={`${toFaDigits(k.aiCalls30d)} درخواست • ${toFaDigits(k.aiErrors30d)} خطا`} accent="#8B5CF6" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="فضاهای دموی عمومی" value={toFaDigits(k.demoTenants)} accent="#F59E0B" />
        <StatCard title="مشتریان ثبت‌شده کل" value={toFaDigits(k.customersTotal)} accent="#14B8A6" />
        <StatCard title="سفارش‌ها و پرونده‌های کل" value={toFaDigits(k.ordersTotal)} accent="#EC4899" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminSectionCard title="توزیع وضعیت اشتراک سازمان‌ها">
          <div className="flex flex-wrap gap-2">
            {overview.subscriptionStatusBreakdown.map((s) => (
              <Badge key={s.name} tone={s.name === "active" ? "green" : s.name === "trialing" ? "blue" : "neutral"}>
                {statusBadge(s.name)} <span className="mr-1 font-black">{toFaDigits(s.value)}</span>
              </Badge>
            ))}
            {overview.subscriptionStatusBreakdown.length === 0 ? <p className="text-sm text-[var(--text-faint)]">هنوز سازمانی ثبت نشده است.</p> : null}
          </div>
        </AdminSectionCard>
        <AdminSectionCard title="پراکندگی قالب‌های صنعتی سازمان‌ها">
          <div className="flex flex-wrap gap-2">
            {overview.templateDistribution.slice(0, 10).map((t) => (
              <Badge key={t.key} tone="neutral">{t.name}: {toFaDigits(t.value)}</Badge>
            ))}
            {overview.templateDistribution.length === 0 ? <p className="text-sm text-[var(--text-faint)]">داده‌ای ثبت نشده است.</p> : null}
          </div>
        </AdminSectionCard>
      </div>

      <AdminSectionCard title="جدیدترین سازمان‌های ثبت‌شده" description="فقط سازمان‌های واقعی (غیر نمایشی)">
        <DataTable columns={recentOrgsCols} rows={overview.recentOrgs} />
      </AdminSectionCard>

      <AdminSectionCard title="آخرین تراکنش‌های مالی">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-right text-xs">
            <thead><tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)]"><th className="p-3">شماره صورتحساب</th><th className="p-3">درگاه</th><th className="p-3">مبلغ</th><th className="p-3">وضعیت</th><th className="p-3">تاریخ</th></tr></thead>
            <tbody>
              {overview.recentPayments.map((p) => (
                <tr key={p.id} className="border-b border-[var(--border-color)] last:border-0">
                  <td dir="ltr" className="p-3 font-latin font-bold">{p.invoiceNumber || p.authority}</td>
                  <td className="p-3">{p.gateway}</td>
                  <td className="p-3 font-bold">{formatMoneyToman(p.amountToman)}</td>
                  <td className="p-3">{statusBadge(p.status)}</td>
                  <td className="p-3">{formatJalaliDateTime(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminSectionCard>
    </div>
  );
}

export function AdminAnalyticsSection() {
  const q = trpc.admin.analytics.useQuery(undefined, { retry: false });
  if (q.isLoading) return <PageLoading />;
  if (q.isError) return <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  if (!d) return null;
  return (
    <div className="space-y-6">
      <AdminSectionCard title="سازمان‌های تازه ساخته‌شده (۶ ماه اخیر)" description="سازمان‌های غیر نمایشی به تفکیک ماه شمسی/میلادی سیستم سرور">
        <div className="h-72 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={d.orgsCreatedMonthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Area type="monotone" dataKey="count" name="سازمان جدید" stroke="#C74D38" fill="#C74D3830" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </AdminSectionCard>
      <div className="grid gap-6 lg:grid-cols-2">
        <AdminSectionCard title="پذیرش ماژول‌ها و عملیات ثبت‌شده">
          <div className="h-72 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.adoption}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} width={40} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="تعداد" fill="#3B82F6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AdminSectionCard>
        <AdminSectionCard title="سهم صنف‌های سازمان‌های واقعی">
          {d.templateDistribution.length === 0 ? (
            <p className="py-16 text-center text-sm text-[var(--text-faint)]">هنوز سازمان واقعی ثبت نشده است.</p>
          ) : (
            <div className="h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={d.templateDistribution} dataKey="value" nameKey="name" outerRadius={95} label>
                    {d.templateDistribution.map((entry, i) => (
                      <Cell key={entry.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </AdminSectionCard>
      </div>
    </div>
  );
}

type TenantRow = RouterOutputs["admin"]["tenants"][number];

export function AdminTenantsSection() {
  const utils = trpc.useUtils();
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const tenantsQ = trpc.admin.tenants.useQuery(q ? { q } : undefined, { retry: false });
  const plansQ = trpc.admin.plans.useQuery(undefined, { retry: false });

  const [suspendTarget, setSuspendTarget] = useState<TenantRow | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [planTarget, setPlanTarget] = useState<TenantRow | null>(null);
  const [quotaTarget, setQuotaTarget] = useState<TenantRow | null>(null);

  const suspendMut = trpc.admin.setTenantSuspended.useMutation();
  const planMut = trpc.admin.changeTenantPlan.useMutation();
  const quotaMut = trpc.admin.setOrgAiQuota.useMutation();

  const refresh = () => {
    utils.admin.tenants.invalidate();
    utils.admin.overview.invalidate();
  };

  return (
    <AdminSectionCard
      title="مدیریت سازمان‌ها و مستأجران"
      description="تعلیق فضای کاری، تغییر پلن و سقف مصرف هوش مصنوعی — همه عملیات در لاگ حسابرسی ثبت می‌شوند."
      actions={
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQ(searchInput.trim()); }}>
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="نام، اسلاگ یا صنعت..." className="w-56" />
          <Button type="submit" variant="outline">جستجو</Button>
          {q ? <Button type="button" variant="ghost" onClick={() => { setSearchInput(""); setQ(""); }}>پاک‌سازی</Button> : null}
        </form>
      }
    >
      {tenantsQ.isLoading ? <PageLoading /> : null}
      {tenantsQ.isError ? <ErrorBanner message={friendlyError(tenantsQ.error)} onRetry={() => tenantsQ.refetch()} /> : null}
      {tenantsQ.data ? (
        <DataTable
          rows={tenantsQ.data}
          columns={[
            {
              key: "name",
              header: "سازمان",
              render: (o) => (
                <div>
                  <p className="font-bold">{o.name} {o.isDemo ? <Badge tone="amber" className="mr-1">نمایشی</Badge> : null}</p>
                  <p dir="ltr" className="font-latin text-[11px] text-[var(--text-faint)]">{o.slug}</p>
                </div>
              ),
            },
            { key: "industry", header: "صنعت", render: (o) => o.industry },
            { key: "members", header: "اعضا", render: (o) => toFaDigits(o.memberCount), hideOnMobileCard: true },
            { key: "plan", header: "پلن / اشتراک", render: (o) => <div className="space-y-1"><p className="text-xs font-bold">{o.plan?.nameFa || "—"}</p>{statusBadge(o.suspendedAt ? "cancelled" : o.subscriptionStatus)}{o.suspendedAt ? <p className="text-[11px] font-bold text-[var(--danger)]">تعلیق‌شده</p> : null}</div> },
            {
              key: "actions",
              header: "عملیات",
              render: (o) => (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setPlanTarget(o)}>تغییر پلن</Button>
                  <Button size="sm" variant="ghost" onClick={() => setQuotaTarget(o)}>سقف AI</Button>
                  <Button
                    size="sm"
                    variant={o.suspendedAt ? "secondary" : "danger"}
                    onClick={() => { setSuspendReason(""); setSuspendTarget(o); }}
                  >
                    {o.suspendedAt ? "رفع تعلیق" : "تعلیق"}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      ) : null}

      <Modal
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title={suspendTarget?.suspendedAt ? "رفع تعلیق فضای کاری" : "تعلیق فضای کاری"}
        subtitle={suspendTarget?.name}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSuspendTarget(null)}>انصراف</Button>
            <Button
              variant={suspendTarget?.suspendedAt ? "primary" : "danger"}
              loading={suspendMut.isPending}
              onClick={() => {
                if (!suspendTarget) return;
                suspendMut.mutate(
                  { orgId: suspendTarget.id, suspend: !suspendTarget.suspendedAt, reason: suspendReason.trim() || undefined },
                  {
                    onSuccess: () => { toast.success("وضعیت سازمان به‌روزرسانی شد."); setSuspendTarget(null); refresh(); },
                    onError: (e) => toast.error(friendlyError(e)),
                  },
                );
              }}
            >
              تأیید و اجرا
            </Button>
          </div>
        }
      >
        <Field label="دلیل (اختیاری — در لاگ حسابرسی ثبت می‌شود)">
          <Input value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} placeholder="مثلاً: نقض قوانین استفاده" />
        </Field>
      </Modal>

      {planTarget && plansQ.data ? (
        <TenantPlanModal
          key={`${planTarget.id}-${planTarget.planId ?? 0}`}
          tenant={planTarget}
          plans={plansQ.data}
          loading={planMut.isPending}
          onClose={() => setPlanTarget(null)}
          onSubmit={(payload) => {
            planMut.mutate(
              { orgId: planTarget.id, ...payload },
              {
                onSuccess: () => { toast.success("پلن سازمان تغییر کرد."); setPlanTarget(null); refresh(); utils.admin.subscriptions.invalidate(); },
                onError: (e) => toast.error(friendlyError(e)),
              },
            );
          }}
        />
      ) : null}

      {quotaTarget ? (
        <AiQuotaModal
          key={quotaTarget.id}
          orgName={quotaTarget.name}
          current={quotaTarget.aiQuotaOverride}
          loading={quotaMut.isPending}
          onClose={() => setQuotaTarget(null)}
          onSubmit={(val) => {
            quotaMut.mutate(
              { orgId: quotaTarget.id, aiQuotaOverride: val },
              {
                onSuccess: () => { toast.success("سقف AI سازمان ذخیره شد."); setQuotaTarget(null); refresh(); utils.admin.ai.invalidate(); },
                onError: (e) => toast.error(friendlyError(e)),
              },
            );
          }}
        />
      ) : null}
    </AdminSectionCard>
  );
}

export function AiQuotaModal({
  orgName,
  current,
  loading,
  onClose,
  onSubmit,
}: {
  orgName: string;
  current: number | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (val: number | null) => void;
}) {
  const [raw, setRaw] = useState(current === null ? "" : String(current));
  const num = raw.trim() === "" ? null : Number(raw);
  const invalid = num !== null && (!Number.isInteger(num) || num < 0);
  return (
    <Modal
      open
      onClose={onClose}
      title="تنظیم سقف سفارشی مصرف AI"
      subtitle={orgName}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button disabled={invalid} loading={loading} onClick={() => onSubmit(num)}>ذخیره سقف</Button>
        </div>
      }
    >
      <Field label="تعداد فراخوانی در ماه (خالی = سقف پیش‌فرض پلن)" error={invalid ? "عدد صحیح صفر یا بزرگ‌تر وارد کنید." : undefined}>
        <Input type="number" min={0} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="مثلاً ۵۰۰" dir="ltr" />
      </Field>
    </Modal>
  );
}

function TenantPlanModal({
  tenant,
  plans,
  loading,
  onClose,
  onSubmit,
}: {
  tenant: TenantRow;
  plans: RouterOutputs["admin"]["plans"];
  loading: boolean;
  onClose: () => void;
  onSubmit: (p: { planId: number; billingCycle: "monthly" | "yearly"; status: "active" | "trialing" | "cancelled" }) => void;
}) {
  const [planId, setPlanId] = useState(String(tenant.planId || plans[0]?.id || 1));
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [status, setStatus] = useState<"active" | "trialing" | "cancelled">(
    tenant.subscriptionStatus === "trialing" || tenant.subscriptionStatus === "cancelled" ? tenant.subscriptionStatus : "active",
  );
  return (
    <Modal
      open
      onClose={onClose}
      title="تغییر پلن اشتراک سازمان"
      subtitle={tenant.name}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button loading={loading} onClick={() => onSubmit({ planId: Number(planId), billingCycle: cycle, status })}>ثبت تغییر پلن</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="پلن" required>
          <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.nameFa} — {formatMoneyToman(p.monthlyPrice)} / ماهانه</option>)}
          </Select>
        </Field>
        <Field label="دوره">
          <Select value={cycle} onChange={(e) => setCycle(e.target.value as "monthly" | "yearly")}>
            <option value="monthly">ماهانه (۳۰ روز)</option>
            <option value="yearly">سالانه (۳۶۵ روز)</option>
          </Select>
        </Field>
        <Field label="وضعیت اشتراک">
          <Select value={status} onChange={(e) => setStatus(e.target.value as "active" | "trialing" | "cancelled")}>
            <option value="active">فعال</option>
            <option value="trialing">آزمایشی</option>
            <option value="cancelled">لغوشده</option>
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

export function AdminUsersSection({ currentUserId }: { currentUserId: number }) {
  const utils = trpc.useUtils();
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const usersQ = trpc.admin.users.useQuery(q ? { q } : undefined, { retry: false });
  const roleMut = trpc.admin.setUserRole.useMutation();
  const suspMut = trpc.admin.setUserSuspended.useMutation();
  const [roleTarget, setRoleTarget] = useState<RouterOutputs["admin"]["users"][number] | null>(null);

  const refresh = () => {
    utils.admin.users.invalidate();
    utils.admin.overview.invalidate();
  };

  return (
    <AdminSectionCard
      title="کاربران و نقش مدیر پلتفرم"
      description="نقش مدیر فقط در سرور بررسی می‌شود. حذف نقش آخرین مدیر یا تعلیق حساب خودتان در سرور مسدود است."
      actions={
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQ(searchInput.trim()); }}>
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="نام یا ایمیل..." className="w-56" />
          <Button type="submit" variant="outline">جستجو</Button>
        </form>
      }
    >
      {usersQ.isLoading ? <PageLoading /> : null}
      {usersQ.isError ? <ErrorBanner message={friendlyError(usersQ.error)} onRetry={() => usersQ.refetch()} /> : null}
      {usersQ.data ? (
        <DataTable
          rows={usersQ.data}
          columns={[
            { key: "name", header: "کاربر", render: (u) => <div><p className="font-bold">{u.name || "—"} {u.id === currentUserId ? <Badge tone="purple" className="mr-1">شما</Badge> : null}</p><p dir="ltr" className="font-latin text-[11px] text-[var(--text-faint)]">{u.email || u.phone || "—"}</p></div> },
            { key: "role", header: "نقش", render: (u) => <Badge tone={u.role === "admin" ? "purple" : "neutral"}>{u.role === "admin" ? "مدیر پلتفرم" : "کاربر عادی"}</Badge> },
            { key: "verified", header: "ایمیل", render: (u) => u.emailVerified ? <Badge tone="green">تأییدشده</Badge> : <Badge tone="neutral">تأییدنشده</Badge> },
            { key: "status", header: "وضعیت", render: (u) => u.suspendedAt ? <Badge tone="red">تعلیق‌شده</Badge> : <Badge tone="green">فعال</Badge> },
            { key: "last", header: "آخرین ورود", render: (u) => u.lastSignInAt ? formatJalaliDate(u.lastSignInAt) : "—", hideOnMobileCard: true },
            {
              key: "actions",
              header: "عملیات",
              render: (u) => (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" disabled={u.id === currentUserId && u.role === "admin"} onClick={() => setRoleTarget(u)}>
                    {u.role === "admin" ? "تنزل به کاربر" : "ارتقا به مدیر"}
                  </Button>
                  <Button
                    size="sm"
                    variant={u.suspendedAt ? "secondary" : "danger"}
                    disabled={u.id === currentUserId}
                    loading={suspMut.isPending && suspMut.variables?.userId === u.id}
                    onClick={() => suspMut.mutate({ userId: u.id, suspend: !u.suspendedAt }, { onSuccess: () => { toast.success("وضعیت کاربر به‌روز شد."); refresh(); }, onError: (e) => toast.error(friendlyError(e)) })}
                  >
                    {u.suspendedAt ? "رفع تعلیق" : "تعلیق"}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      ) : null}

      <ConfirmModal
        open={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title={roleTarget?.role === "admin" ? "حذف دسترسی مدیر پلتفرم" : "اعطای دسترسی مدیر پلتفرم"}
        description={roleTarget?.role === "admin" ? `کاربر «${roleTarget?.name || roleTarget?.email}» دیگر به پنل مدیریت کل دسترسی نخواهد داشت.` : `کاربر «${roleTarget?.name || roleTarget?.email}» به همه فضاهای کاری و داده‌های مدیریتی پلتفرم دسترسی خواهد داشت. مطمئن هستید؟`}
        danger={roleTarget?.role === "admin"}
        loading={roleMut.isPending}
        onConfirm={() => {
          if (!roleTarget) return;
          roleMut.mutate(
            { userId: roleTarget.id, role: roleTarget.role === "admin" ? "user" : "admin" },
            { onSuccess: () => { toast.success("نقش کاربر تغییر کرد."); setRoleTarget(null); refresh(); }, onError: (e) => toast.error(friendlyError(e)) },
          );
        }}
      />
    </AdminSectionCard>
  );
}

export function AdminSubscriptionsSection() {
  const utils = trpc.useUtils();
  const q = trpc.admin.subscriptions.useQuery(undefined, { retry: false });
  const mut = trpc.admin.updateSubscription.useMutation();
  const [target, setTarget] = useState<RouterOutputs["admin"]["subscriptions"][number] | null>(null);

  return (
    <AdminSectionCard title="اشتراک‌های سازمان‌ها" description="ویرایش وضعیت اشتراک هم‌زمان وضعیت اشتراک روی سازمان را نیز به‌روزرسانی می‌کند.">
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <DataTable
          rows={q.data}
          columns={[
            { key: "org", header: "سازمان", render: (s) => <span className="font-bold">{s.orgName}</span> },
            { key: "plan", header: "پلن / دوره", render: (s) => `${s.planName} (${s.billingCycle === "yearly" ? "سالانه" : "ماهانه"})` },
            { key: "status", header: "وضعیت", render: (s) => statusBadge(s.status) },
            { key: "end", header: "پایان دوره", render: (s) => formatJalaliDate(s.currentPeriodEnd) },
            { key: "actions", header: "عملیات", render: (s) => <Button size="sm" variant="outline" onClick={() => setTarget(s)}>ویرایش</Button> },
          ]}
        />
      ) : null}
      {target ? (
        <SubscriptionEditModal
          key={target.id}
          sub={target}
          loading={mut.isPending}
          onClose={() => setTarget(null)}
          onSave={(payload) => {
            mut.mutate(payload, {
              onSuccess: () => { toast.success("اشتراک به‌روزرسانی شد."); setTarget(null); utils.admin.subscriptions.invalidate(); utils.admin.tenants.invalidate(); },
              onError: (e) => toast.error(friendlyError(e)),
            });
          }}
        />
      ) : null}
    </AdminSectionCard>
  );
}

function SubscriptionEditModal({
  sub,
  loading,
  onClose,
  onSave,
}: {
  sub: RouterOutputs["admin"]["subscriptions"][number];
  loading: boolean;
  onClose: () => void;
  onSave: (p: { id: number; status: "active" | "trialing" | "past_due" | "cancelled" | "expired"; currentPeriodEnd?: string }) => void;
}) {
  const [status, setStatus] = useState<"active" | "trialing" | "past_due" | "cancelled" | "expired">(
    (["active", "trialing", "past_due", "cancelled", "expired"] as const).find((x) => x === sub.status) ?? "active",
  );
  const [endIso, setEndIso] = useState<string>(sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toISOString() : "");
  return (
    <Modal
      open
      onClose={onClose}
      title="ویرایش اشتراک"
      subtitle={`${sub.orgName} — ${sub.planName}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button loading={loading} onClick={() => onSave({ id: sub.id, status, currentPeriodEnd: endIso || undefined })}>ذخیره</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="وضعیت اشتراک">
          <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="active">فعال</option>
            <option value="trialing">آزمایشی</option>
            <option value="past_due">معوقه پرداخت</option>
            <option value="cancelled">لغوشده</option>
            <option value="expired">منقضی‌شده</option>
          </Select>
        </Field>
        <JalaliDateField label="تاریخ پایان دوره جاری" valueIso={endIso} onChangeIso={setEndIso} timeHHmm="23:59" />
      </div>
    </Modal>
  );
}

export function AdminPaymentsSection() {
  const utils = trpc.useUtils();
  const q = trpc.admin.payments.useQuery(undefined, { retry: false });
  const refundMut = trpc.admin.refundPayment.useMutation();
  const [refundTarget, setRefundTarget] = useState<RouterOutputs["admin"]["payments"][number] | null>(null);

  return (
    <AdminSectionCard
      title="تراکنش‌های مالی"
      description="استرداد تراکنش Sandbox در همین پنل ثبت می‌شود؛ برای درگاه واقعی باید از پنل همان درگاه اقدام کنید (جلوگیری از استرداد جعلی)."
    >
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <DataTable
          rows={q.data}
          columns={[
            { key: "org", header: "سازمان / فاکتور", render: (t) => <div><p className="font-bold">{t.orgName}</p><p dir="ltr" className="font-latin text-[11px] text-[var(--text-faint)]">{t.invoiceNumber || t.authority}</p></div> },
            { key: "gateway", header: "درگاه", render: (t) => <Badge tone={t.gateway === "sandbox" ? "amber" : "blue"}>{t.gateway}</Badge> },
            { key: "amount", header: "مبلغ", render: (t) => <span className="font-bold">{formatMoneyToman(t.amountToman)}</span> },
            { key: "status", header: "وضعیت", render: (t) => statusBadge(t.status) },
            { key: "date", header: "تاریخ", render: (t) => formatJalaliDate(t.createdAt), hideOnMobileCard: true },
            {
              key: "actions",
              header: "عملیات",
              render: (t) => t.status === "paid" ? (
                <Button size="sm" variant="danger" onClick={() => setRefundTarget(t)}>استرداد</Button>
              ) : <span className="text-xs text-[var(--text-faint)]">—</span>,
            },
          ]}
        />
      ) : null}

      <ConfirmModal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="درخواست استرداد تراکنش"
        description={refundTarget?.gateway === "sandbox" ? "این یک تراکنش Sandbox است و وضعیت آن در پایگاه‌داده به «مستردشده» تغییر می‌کند." : "برای درگاه واقعی، این پنل وجه را برنمی‌گرداند؛ درخواست در لاگ حسابرسی ثبت شده و پیام راهنمای استرداد از پنل درگاه نمایش داده می‌شود."}
        confirmLabel="اجرای بررسی استرداد"
        loading={refundMut.isPending}
        onConfirm={() => {
          if (!refundTarget) return;
          refundMut.mutate(
            { id: refundTarget.id, note: "ثبت از کنسول مدیر پلتفرم" },
            {
              onSuccess: (res) => {
                toast.success(res.message);
                setRefundTarget(null);
                utils.admin.payments.invalidate();
                utils.admin.overview.invalidate();
              },
              onError: (e) => {
                toast.error(e.message || friendlyError(e), { duration: 9000 });
                setRefundTarget(null);
                utils.admin.auditLogs.invalidate();
              },
            },
          );
        }}
      />
    </AdminSectionCard>
  );
}
