import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ShieldCheck, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, Badge, DataTable, ErrorBanner, Field, Input, PageLoading, Select, StatCard, Toggle } from "@/components/common";
import { formatJalaliDateTime, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { asBool, asStr } from "@/lib/loose";
import { AdminSectionCard, SubHeading, statusBadge } from "./adminShared";
import { AiQuotaModal } from "./adminSectionsA";

export function AdminAiSection() {
  const utils = trpc.useUtils();
  const q = trpc.admin.ai.useQuery(undefined, { retry: false });
  const quotaMut = trpc.admin.setOrgAiQuota.useMutation();
  const [quotaOrg, setQuotaOrg] = useState<{ id: number; name: string; aiQuotaOverride: number | null } | null>(null);
  const [orgSearch, setOrgSearch] = useState("");

  return (
    <div className="space-y-6">
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="اتصال Gateway هوش مصنوعی" value={q.data.envPresent ? "متصل" : "بدون کلید"} sub="کلید فقط در سرور نگهداری می‌شود" accent={q.data.envPresent ? "#10B981" : "#EF4444"} />
            <StatCard title="مدل پیش‌فرض" value={<span dir="ltr" className="font-latin text-base">{q.data.defaultModelId || "—"}</span>} sub={`${toFaDigits(q.data.models.length)} مدل در دسترس`} accent="#3B82F6" />
            <StatCard title="گروه‌های وضعیت مصرف" value={toFaDigits(q.data.byStatus.length)} accent="#8B5CF6" />
            <StatCard title="قابلیت‌های فعال مصرف‌کننده" value={toFaDigits(q.data.byFeature.length)} accent="#F59E0B" />
          </div>

          {q.data.modelError ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-7 text-[var(--text-primary)]">
              <p className="font-bold">هشدار دریافت فهرست مدل‌ها:</p>
              <p className="mt-1 text-xs">{q.data.modelError}</p>
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-2">
            <AdminSectionCard title="مصرف به تفکیک وضعیت و نوع خطا">
              <div className="space-y-2">
                {q.data.byStatus.map((s, i) => (
                  <div key={`${s.status}-${s.errorType || i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-muted)] p-3 text-xs">
                    <div className="flex items-center gap-2">{statusBadge(s.status)}{s.errorType ? <Badge tone="amber">{s.errorType}</Badge> : null}</div>
                    <p className="text-[var(--text-secondary)]">{toFaDigits(s.n)} بار • {toFaDigits(s.tokens)} توکن • میانگین {toFaDigits(Math.round(s.avgLatency))}ms</p>
                  </div>
                ))}
                {q.data.byStatus.length === 0 ? <p className="py-4 text-center text-xs text-[var(--text-faint)]">هنوز فراخوانی AI ثبت نشده است.</p> : null}
              </div>
            </AdminSectionCard>

            <AdminSectionCard title="مدل‌های موجود در Gateway">
              <div className="flex flex-wrap gap-2">
                {q.data.models.map((m) => (
                  <Badge key={m.id} tone={m.id === q.data?.defaultModelId ? "purple" : "neutral"}>
                    <span dir="ltr" className="font-latin">{m.displayName || m.id}</span>
                  </Badge>
                ))}
                {q.data.models.length === 0 ? <p className="text-xs text-[var(--text-faint)]">فهرست مدلی دریافت نشد.</p> : null}
              </div>
              {q.data.byFeature.length > 0 ? (
                <div className="mt-5 border-t border-[var(--border-color)] pt-4">
                  <SubHeading>مصرف به تفکیک قابلیت</SubHeading>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {q.data.byFeature.map((f) => <Badge key={f.feature} tone="blue">{f.feature}: {toFaDigits(f.n)}</Badge>)}
                  </div>
                </div>
              ) : null}
            </AdminSectionCard>
          </div>

          <AdminSectionCard
            title="سقف سفارشی AI سازمان‌ها"
            actions={<Input value={orgSearch} onChange={(e) => setOrgSearch(e.target.value)} placeholder="جستجوی نام سازمان..." className="w-56" />}
          >
            <DataTable
              rows={q.data.orgs.filter((o) => !orgSearch.trim() || o.name.includes(orgSearch.trim())).map((o) => ({ ...o }))}
              columns={[
                { key: "name", header: "سازمان", render: (o) => o.name },
                { key: "quota", header: "سقف ماهانه AI", render: (o) => o.aiQuotaOverride === null ? <Badge tone="neutral">پیش‌فرض پلن</Badge> : <Badge tone="purple">{toFaDigits(o.aiQuotaOverride)} فراخوانی</Badge> },
                { key: "actions", header: "عملیات", render: (o) => <Button size="sm" variant="outline" onClick={() => setQuotaOrg(o)}>تغییر سقف</Button> },
              ]}
            />
          </AdminSectionCard>

          <AdminSectionCard title="۶۰ فراخوانی اخیر هوش مصنوعی" description="لاگ‌های فنی مصرف؛ محتوای حساس بالینی در این جدول نمایش داده نمی‌شود.">
            <DataTable
              rows={q.data.recent}
              columns={[
                { key: "id", header: "#", render: (r) => toFaDigits(r.id) },
                { key: "org", header: "سازمان", render: (r) => toFaDigits(r.orgId) },
                { key: "feature", header: "قابلیت", render: (r) => <span dir="ltr" className="font-latin text-xs">{r.feature}</span> },
                { key: "tokens", header: "توکن", render: (r) => toFaDigits(r.inputTokens + r.outputTokens) },
                { key: "lat", header: "زمان پاسخ", render: (r) => `${toFaDigits(r.latencyMs)}ms`, hideOnMobileCard: true },
                { key: "status", header: "وضعیت", render: (r) => <div className="flex flex-wrap gap-1">{statusBadge(r.status)}{r.errorType ? <Badge tone="red">{r.errorType}</Badge> : null}</div> },
                { key: "date", header: "زمان", render: (r) => formatJalaliDateTime(r.createdAt), hideOnMobileCard: true },
              ]}
            />
          </AdminSectionCard>
        </>
      ) : null}

      {quotaOrg ? (
        <AiQuotaModal
          key={quotaOrg.id}
          orgName={quotaOrg.name}
          current={quotaOrg.aiQuotaOverride}
          loading={quotaMut.isPending}
          onClose={() => setQuotaOrg(null)}
          onSubmit={(val) => quotaMut.mutate({ orgId: quotaOrg.id, aiQuotaOverride: val }, {
            onSuccess: () => { toast.success("سقف AI به‌روزرسانی شد."); setQuotaOrg(null); utils.admin.ai.invalidate(); utils.admin.tenants.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}
    </div>
  );
}

export function AdminSecuritySection() {
  const q = trpc.admin.securityChecklist.useQuery(undefined, { retry: false });
  return (
    <AdminSectionCard
      title="چک‌لیست امنیت زیرساخت پارامیس"
      description="بررسی وضعیت کنترل‌های امنیتی و وجود متغیرهای محیطی در سرور — مقادیر کلیدها هرگز نمایش داده نمی‌شوند."
      actions={q.data ? <Badge tone="neutral">تولیدشده: {formatJalaliDateTime(q.data.generatedAt)}</Badge> : undefined}
    >
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {q.data.items.map((item) => (
            <div key={item.key} className="flex items-start gap-3 rounded-2xl border border-[var(--border-color)] p-4">
              <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.ok ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--warning-soft)] text-[var(--warning)]"}`}>
                {item.ok ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">{item.label}</p>
                  <Badge tone={item.ok ? "green" : "amber"}>{item.ok ? "فعال" : "نیازمند پیکربندی"}</Badge>
                </div>
                <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)]">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="mt-6 flex items-center gap-2 rounded-2xl bg-[var(--bg-muted)] p-4 text-xs text-[var(--text-secondary)]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
        همه اندپوینت‌های این کنسول با `adminQuery` در سمت سرور محافظت می‌شوند و دسترسی فقط برای کاربرانی با `role = admin` مجاز است.
      </div>
    </AdminSectionCard>
  );
}

export function AdminSettingsSection() {
  const q = trpc.admin.platformSettings.useQuery(undefined, { retry: false });
  if (q.isLoading) return <PageLoading />;
  if (q.isError) return <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} />;
  const data = q.data ?? {};
  return <PlatformSettingsForm key={JSON.stringify(data)} initial={data} />;
}

function PlatformSettingsForm({ initial }: { initial: Record<string, unknown> }) {
  const utils = trpc.useUtils();
  const mut = trpc.admin.savePlatformSettings.useMutation();
  const [maintenanceMode, setMaintenanceMode] = useState(() => asBool(initial.maintenanceMode, false));
  const [publicDemoEnabled, setPublicDemoEnabled] = useState(() => asBool(initial.publicDemoEnabled, true));
  const [registrationEnabled, setRegistrationEnabled] = useState(() => asBool(initial.registrationEnabled, true));
  const [supportEmail, setSupportEmail] = useState(() => asStr(initial.supportEmail, ""));
  const [announcementBanner, setAnnouncementBanner] = useState(() => asStr(initial.announcementBanner, ""));

  const emailValid = !supportEmail.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail.trim());

  return (
    <AdminSectionCard
      title="تنظیمات سراسری پلتفرم"
      description="این سه کلید مستقیماً در سرور اعمال می‌شوند: حالت تعمیر موتور نوشتن کاربران غیرمدیر را در سازمان‌ها متوقف می‌کند؛ دموی عمومی ورود به دموها را کنترل می‌کند؛ و ثبت‌نام عمومی (به‌جز کاربران دارای دعوت‌نامه) را باز یا بسته می‌کند."
    >
      <div className="max-w-2xl space-y-5">
        <div className="rounded-2xl border border-[var(--border-color)] p-4">
          <Toggle checked={maintenanceMode} onChange={setMaintenanceMode} label="حالت تعمیر و نگهداری (توقف عملیات نوشتن غیرمدیران)" description="کاربران عادی پیام شفاف دریافت می‌کنند و داده‌ها دست‌نخورده می‌مانند. مدیران پلتفرم همچنان می‌توانند کار کنند." />
        </div>
        <div className="rounded-2xl border border-[var(--border-color)] p-4">
          <Toggle checked={publicDemoEnabled} onChange={setPublicDemoEnabled} label="ورود به دموی عمومی فعال باشد" description="در صورت غیرفعال‌سازی، فراخوانی enterDemo با پیام فارسی مسدود می‌شود." />
        </div>
        <div className="rounded-2xl border border-[var(--border-color)] p-4">
          <Toggle checked={registrationEnabled} onChange={setRegistrationEnabled} label="ثبت‌نام عمومی فعال باشد" description="ثبت‌نام با کد دعوت تیمی حتی هنگام غیرفعال بودن ثبت‌نام عمومی نیز مجاز است." />
        </div>
        <Field label="ایمیل پشتیبانی (اختیاری)" error={!emailValid ? "فرمت ایمیل معتبر نیست." : undefined}>
          <Input dir="ltr" type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} placeholder="support@example.com" />
        </Field>
        <Field label="متن اعلان سراسری (حداکثر ۳۰۰ نویسه)" hint={`${toFaDigits(announcementBanner.length)} از ۳۰۰ نویسه`}>
          <Input value={announcementBanner} onChange={(e) => setAnnouncementBanner(e.target.value.slice(0, 300))} placeholder="مثلاً: سرویس پشتیبانی جمعه‌ها با ساعات محدود پاسخگوست." />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={!emailValid}
            loading={mut.isPending}
            onClick={() =>
              mut.mutate(
                { maintenanceMode, publicDemoEnabled, registrationEnabled, supportEmail: supportEmail.trim(), announcementBanner: announcementBanner.trim() },
                {
                  onSuccess: () => { toast.success("تنظیمات پلتفرم ذخیره و اعمال شد."); utils.admin.platformSettings.invalidate(); utils.admin.auditLogs.invalidate(); },
                  onError: (e) => toast.error(friendlyError(e)),
                },
              )
            }
          >
            ذخیره تنظیمات پلتفرم
          </Button>
          {mut.isSuccess ? <Badge tone="green">آخرین تغییر با موفقیت ذخیره شد</Badge> : null}
        </div>
      </div>
    </AdminSectionCard>
  );
}

export function AdminAuditSection() {
  const [limit, setLimit] = useState("100");
  const q = trpc.admin.auditLogs.useQuery({ limit: Number(limit) }, { retry: false });

  return (
    <AdminSectionCard
      title="لاگ حسابرسی عملیات حساس"
      description="ثبت خودکار عملیات مدیریتی، مالی و تغییرات نقش و سازمان‌ها در سرور."
      actions={
        <Select value={limit} onChange={(e) => setLimit(e.target.value)} className="w-40">
          <option value="50">۵۰ رکورد آخر</option>
          <option value="100">۱۰۰ رکورد آخر</option>
          <option value="200">۲۰۰ رکورد آخر</option>
          <option value="300">۳۰۰ رکورد آخر</option>
        </Select>
      }
    >
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <DataTable
          rows={q.data}
          columns={[
            { key: "time", header: "زمان", render: (l) => formatJalaliDateTime(l.createdAt), hideOnMobileCard: true },
            { key: "actor", header: "انجام‌دهنده", render: (l) => l.actorName || (l.actorUserId ? `کاربر #${toFaDigits(l.actorUserId)}` : "سیستم") },
            { key: "action", header: "عملیات", render: (l) => <span dir="ltr" className="font-latin text-xs font-bold">{l.action}</span> },
            { key: "entity", header: "موجودیت", render: (l) => `${l.entityType}${l.entityId ? ` #${l.entityId}` : ""}` },
            { key: "summary", header: "شرح", render: (l) => <span className="text-xs leading-5">{l.summary}</span> },
            { key: "org", header: "سازمان", render: (l) => l.orgId ? toFaDigits(l.orgId) : "پلتفرم", hideOnMobileCard: true },
          ]}
        />
      ) : null}
    </AdminSectionCard>
  );
}
