import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, PieChart, Pie, Cell } from "recharts";
import { Plus, Download, Printer, Trash2, Bookmark, Lock, Search, Receipt, Wallet, ArrowUpRight, ArrowDownLeft, CreditCard, CheckCircle2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useCurrency } from "@/lib/i18n";
import { formatJalaliDate, formatJalaliDateTime, formatNumberFa, tehranDateKey, toFaDigits } from "@/lib/format";
import { downloadCsv, friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import {
  Badge,
  Button,
  ConfirmModal,
  DataTable,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  PermissionNotice,
  Select,
  StatCard,
  Tabs,
  Textarea,
  type DataColumn,
} from "@/components/common";
import { JalaliDatePicker, MoneyInput } from "@/components/pickers";
import { StatusBadge, queryErrorView } from "@/components/ModulePrimitives";
import type { FinanceRow, PlanRow } from "@/lib/router-types";
import { asArr, asNum, asRec } from "@/lib/loose";

const REPORT_DEFS: { key: ReportType; label: string; perm: string }[] = [
  { key: "sales", label: "فروش و سفارش‌ها", perm: "orders.view" },
  { key: "customers", label: "مشتریان", perm: "crm.view" },
  { key: "deals", label: "معاملات فروش", perm: "deals.view" },
  { key: "bookings", label: "نوبت‌ها و رزروها", perm: "bookings.view" },
  { key: "staff", label: "عملکرد تیم", perm: "team.view" },
  { key: "inventory", label: "موجودی و انبار", perm: "inventory.view" },
  { key: "commissions", label: "کمیسیون‌ها", perm: "contracts.view" },
  { key: "finance", label: "تراکنش‌های مالی", perm: "finance.view" },
  { key: "xp", label: "امتیازهای XP", perm: "gamification.manage" },
];

type ReportType = "sales" | "customers" | "deals" | "bookings" | "staff" | "inventory" | "commissions" | "xp" | "finance";

function isReportType(v: string | null): v is ReportType {
  return !!v && REPORT_DEFS.some((r) => r.key === v);
}

const PIE_COLORS = ["#C74D38", "#1E1A14", "#D97706", "#15803D", "#2563EB", "#7C2D12", "#6B7280"];

function formatReportCell(key: string, val: unknown, moneyFn: (toman: number) => string): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "number") {
    const moneyKeys = ["amount", "revenue", "total", "price", "commission", "income", "expense", "cost", "profit", "budget", "paid"];
    if (moneyKeys.some((k) => key.toLowerCase().includes(k))) return moneyFn(val);
    return toFaDigits(val);
  }
  return String(val);
}

interface ReportPreset {
  reportType?: string;
  from?: string;
  to?: string;
}

function ReportRunner({ initialType, initialFrom, initialTo, onSavePreset }: {
  initialType: ReportType;
  initialFrom?: string;
  initialTo?: string;
  onSavePreset?: (type: ReportType, from: string, to: string) => void;
}) {
  const { tInput, can } = useWorkspace();
  const { money } = useCurrency();
  const defaultFrom = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return tehranDateKey(d);
  }, []);

  const [reportType, setReportType] = useState<ReportType>(initialType);
  const [fromDraft, setFromDraft] = useState(initialFrom || defaultFrom);
  const [toDraft, setToDraft] = useState(initialTo || tehranDateKey());
  const [applied, setApplied] = useState({ from: initialFrom || defaultFrom, to: initialTo || tehranDateKey() });

  const allowedTypes = REPORT_DEFS.filter((r) => can(r.perm) && can("reports.view"));
  const effectiveType = allowedTypes.some((r) => r.key === reportType) ? reportType : (allowedTypes[0]?.key ?? reportType);

  const q = trpc.analytics.reports.useQuery(
    tInput({ reportType: effectiveType, from: applied.from || undefined, to: applied.to || undefined }),
    { enabled: can("reports.view") && !!effectiveType, retry: false },
  );

  if (!can("reports.view")) {
    return <PermissionNotice title="دسترسی گزارش‌ها محدود است" description="برای مشاهده گزارش‌های سازمان به مجوز «مشاهده گزارش‌ها» (reports.view) نیاز دارید." />;
  }

  const data = q.data;

  function exportCsv() {
    if (!data) return;
    downloadCsv(
      `paramis-report-${data.reportType}-${data.from}.csv`,
      data.columns.map((c) => c.label),
      data.rows.map((r) => data.columns.map((c) => String(r[c.key] ?? ""))),
    );
    toast.success("فایل CSV گزارش دانلود شد.");
  }

  return (
    <div className="space-y-4">
      <div className="brand-card space-y-3 p-4 no-print">
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="نوع گزارش">
            <Select value={effectiveType} onChange={(e) => setReportType(e.target.value as ReportType)}>
              {allowedTypes.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </Select>
          </Field>
          <Field label="از تاریخ (شمسی)">
            <JalaliDatePicker value={fromDraft} onChange={setFromDraft} />
          </Field>
          <Field label="تا تاریخ (شمسی)">
            <JalaliDatePicker value={toDraft} onChange={setToDraft} />
          </Field>
          <div className="flex items-end gap-2">
            <Button className="flex-1" onClick={() => setApplied({ from: fromDraft, to: toDraft })} loading={q.isFetching}>اعمال بازه</Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[var(--text-faint)]">
            {data ? `گزارش از ${toFaDigits(data.from)} تا ${toFaDigits(data.to)} • تهیه‌شده برای «${data.orgName}»` : "انتخاب بازه شمسی و نمایش گزارش واقعی"}
          </p>
          <div className="flex flex-wrap gap-2">
            {onSavePreset ? (
              <Button size="sm" variant="outline" onClick={() => onSavePreset(effectiveType, applied.from, applied.to)}>
                <Bookmark className="ml-1 h-4 w-4" /> ذخیره به‌عنوان گزارش پرتکرار
              </Button>
            ) : null}
            <Button size="sm" variant="outline" disabled={!data} onClick={exportCsv}><Download className="ml-1 h-4 w-4" /> خروجی CSV</Button>
            <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="ml-1 h-4 w-4" /> چاپ / PDF</Button>
          </div>
        </div>
      </div>

      <div className="print-area space-y-4">
        {q.isLoading ? <PageLoading /> : q.isError ? queryErrorView(q.error, () => void q.refetch()) : data ? (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">{data.title}</h2>
            </div>
            {data.summaryCards.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {data.summaryCards.map((c, i) => <StatCard key={i} title={c.label} value={toFaDigits(c.value)} />)}
              </div>
            ) : null}
            <div className="brand-card overflow-x-auto p-3">
              {data.rows.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--text-faint)]">در این بازه داده‌ای برای این گزارش وجود ندارد.</p>
              ) : (
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="border-b border-[var(--border-color)] text-[var(--text-faint)]">
                    <tr>
                      {data.columns.map((c) => <th key={c.key} className="whitespace-nowrap px-3 py-2.5 font-bold">{c.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r, i) => (
                      <tr key={i} className="border-b border-[var(--border-color)] last:border-0 hover:bg-[var(--bg-muted)]/60">
                        {data.columns.map((c) => <td key={c.key} className="whitespace-nowrap px-3 py-2.5">{formatReportCell(c.key, r[c.key], money)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function AnalyticsView() {
  const { tInput, can } = useWorkspace();
  const { money } = useCurrency();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const dashQ = trpc.analytics.dashboard.useQuery(tInput({}));
  const savedQ = trpc.analytics.savedReports.useQuery(tInput({}), { enabled: can("reports.view") });
  const [deleteSavedId, setDeleteSavedId] = useState<number | null>(null);
  const deleteSavedMut = trpc.analytics.deleteSavedReport.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("گزارش ذخیره‌شده حذف شد.");
      setDeleteSavedId(null);
      void utils.analytics.savedReports.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const d = dashQ.data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="تحلیل‌های عملکرد و داشبورد تحلیلی"
        description="تحلیل روندهای فروش، هزینه، قیف فروش و سهم دسته‌بندی‌ها از داده‌های واقعی ثبت‌شده"
        actions={can("reports.view") ? <Button variant="outline" onClick={() => navigate("/app/reports")}>مرکز گزارش‌ها</Button> : undefined}
      />

      {dashQ.isLoading ? <PageLoading /> : dashQ.isError ? queryErrorView(dashQ.error, () => void dashQ.refetch()) : d ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {d.kpis.slice(0, 4).map((k) => (
              <StatCard key={k.key} title={k.label} value={k.masked ? "••••" : k.format === "currency" ? money(Number(k.value)) : toFaDigits(Number(k.value))} sub={k.masked ? "مبلغ پنهان (نیازمند مجوز مالی)" : undefined} />
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="brand-card p-4 lg:col-span-2">
              <h3 className="mb-4 font-bold">روند درآمد و هزینه ۱۴ روز اخیر</h3>
              {d.series14d.length === 0 ? <p className="py-12 text-center text-xs text-[var(--text-faint)]">داده کافی وجود ندارد.</p> : (
                <div dir="ltr" className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={d.series14d} margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#C74D38" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#C74D38" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="dateKey" tickFormatter={(v: string) => formatJalaliDate(v, { withYear: false }).slice(0, 6)} fontSize={11} />
                      <YAxis tickFormatter={(v: number) => formatNumberFa(Math.round(v / 1000000) * 1000000).slice(0, 6)} fontSize={11} width={65} />
                      <Tooltip formatter={(value) => money(Number(value))} labelFormatter={(label) => formatJalaliDate(String(label))} />
                      <Area type="monotone" dataKey="revenue" name="درآمد" stroke="#C74D38" fill="url(#revFill)" strokeWidth={2.5} />
                      <Area type="monotone" dataKey="expense" name="هزینه" stroke="#1E1A14" fill="none" strokeWidth={1.8} strokeDasharray="4 3" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="brand-card p-4">
              <h3 className="mb-4 font-bold">سهم دسته‌بندی‌های فروش</h3>
              {d.categorySales.length === 0 ? <p className="py-12 text-center text-xs text-[var(--text-faint)]">فروشی در این دسته ثبت نشده است.</p> : (
                <div dir="ltr" className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={d.categorySales} dataKey="value" nameKey="name" outerRadius={80} label={(p) => String(p.name)} fontSize={11}>
                        {d.categorySales.map((_, idx) => <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => money(Number(v))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="brand-card p-4">
              <h3 className="mb-4 font-bold">قیف مراحل فروش</h3>
              {d.funnel.length === 0 ? <p className="py-8 text-center text-xs text-[var(--text-faint)]">قیف فروش خالی است.</p> : (
                <div dir="ltr" className="h-56 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.funnel} layout="vertical" margin={{ left: 30 }}>
                      <XAxis type="number" fontSize={11} />
                      <YAxis type="category" dataKey="label" width={100} fontSize={11} orientation="right" />
                      <Tooltip />
                      <Bar dataKey="count" name="تعداد" fill="#C74D38" radius={[4, 4, 4, 4]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="brand-card p-4">
              <h3 className="mb-3 font-bold">عملکرد برترین اعضای تیم</h3>
              {d.topPerformers.length === 0 ? <p className="text-xs text-[var(--text-faint)]">داده‌ای نیست.</p> : (
                <ul className="space-y-2">
                  {d.topPerformers.slice(0, 6).map((p, i) => (
                    <li key={p.memberId} className="flex items-center justify-between rounded-xl bg-[var(--bg-muted)] px-3 py-2 text-xs">
                      <span><strong className="ml-2 text-[var(--accent-primary)]">{toFaDigits(i + 1)}</strong> {p.name} <span className="text-[var(--text-faint)]">({p.jobRoleLabel})</span></span>
                      <span className="font-bold">{toFaDigits(p.xp)} XP</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : null}

      {can("reports.view") ? (
        <div className="brand-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">گزارش‌های ذخیره‌شده من</h3>
          </div>
          {(savedQ.data ?? []).length === 0 ? (
            <p className="text-xs text-[var(--text-faint)]">هنوز گزارش پرتکراری ذخیره نکرده‌اید. از بخش گزارش‌ها، فیلتر دلخواه را ذخیره کنید.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(savedQ.data ?? []).map((s) => {
                const f = asRec(s.filters);
                return (
                  <div key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] p-3">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-right"
                      onClick={() => navigate(`/app/reports?type=${encodeURIComponent(s.reportType)}&from=${encodeURIComponent(asStrVal(f.from))}&to=${encodeURIComponent(asStrVal(f.to))}`)}
                    >
                      <p className="truncate text-sm font-bold hover:text-[var(--accent-primary)]">{s.name}</p>
                      <p className="text-xs text-[var(--text-faint)]">{REPORT_DEFS.find((r) => r.key === s.reportType)?.label || s.reportType}</p>
                    </button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleteSavedId(s.id)} aria-label="حذف گزارش ذخیره‌شده"><Trash2 className="h-4 w-4 text-[var(--danger)]" /></Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}


      <ConfirmModal
        open={deleteSavedId !== null}
        onClose={() => setDeleteSavedId(null)}
        onConfirm={() => deleteSavedId !== null && deleteSavedMut.mutate(tInput({ id: deleteSavedId }))}
        title="حذف گزارش ذخیره‌شده"
        description="فقط تنظیمات ذخیره‌شده گزارش حذف می‌شود و داده‌های کسب‌وکار تغییری نمی‌کنند."
        confirmLabel="حذف"
        danger
        loading={deleteSavedMut.isPending}
      />
    </div>
  );
}

function asStrVal(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export function ReportsView() {
  const { can, tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [searchParams] = useSearchParams();
  const typeParam = searchParams.get("type");
  const fromParam = searchParams.get("from") || undefined;
  const toParam = searchParams.get("to") || undefined;

  const allowedTypes = REPORT_DEFS.filter((r) => can(r.perm));
  const initialType: ReportType = isReportType(typeParam) && allowedTypes.some((r) => r.key === typeParam)
    ? typeParam
    : allowedTypes[0]?.key ?? "sales";

  const [savePreset, setSavePreset] = useState<ReportPreset | null>(null);
  const [saveName, setSaveName] = useState("");
  const [presetKey, setPresetKey] = useState(`${typeParam}-${fromParam}-${toParam}`);
  const [runnerInit, setRunnerInit] = useState({ type: initialType, from: fromParam, to: toParam });

  const savedQ = trpc.analytics.savedReports.useQuery(tInput({}), { enabled: can("reports.view") });
  const saveMut = trpc.analytics.saveReport.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("گزارش پرتکرار ذخیره شد.");
      setSavePreset(null);
      setSaveName("");
      void utils.analytics.savedReports.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="مرکز گزارش‌های تفکیکی" description="گزارش‌های قابل چاپ و خروجی CSV بر پایه تاریخ شمسی، بازه زمانی و مجوزهای نقش شما" />

      {can("reports.view") && (savedQ.data ?? []).length > 0 ? (
        <div className="brand-card flex flex-wrap items-center gap-2 p-3 no-print">
          <span className="text-xs font-bold text-[var(--text-secondary)]">گزارش‌های ذخیره‌شده:</span>
          {(savedQ.data ?? []).map((s) => (
            <Button
              key={s.id}
              size="sm"
              variant="outline"
              onClick={() => {
                const f = asRec(s.filters);
                setPresetKey(String(s.id) + "-" + String(Date.now()));
                setRunnerInit({
                  type: (isReportType(s.reportType) ? s.reportType : initialType),
                  from: asStrVal(f.from) || undefined,
                  to: asStrVal(f.to) || undefined,
                });
              }}
            >
              {s.name}
            </Button>
          ))}
        </div>
      ) : null}

      <ReportRunner
        key={presetKey}
        initialType={runnerInit.type}
        initialFrom={runnerInit.from}
        initialTo={runnerInit.to}
        onSavePreset={(type, from, to) => {
          setSavePreset({ reportType: type, from, to });
          setSaveName("");
        }}
      />

      <Modal
        open={!!savePreset}
        onClose={() => setSavePreset(null)}
        title="ذخیره گزارش پرتکرار"
        footer={
          <>
            <Button variant="outline" onClick={() => setSavePreset(null)}>انصراف</Button>
            <Button
              disabled={saveName.trim().length < 2 || !savePreset}
              loading={saveMut.isPending}
              onClick={() => {
                if (savePreset) saveMut.mutate(tInput({ name: saveName.trim(), reportType: savePreset.reportType || "sales", filters: { from: savePreset.from, to: savePreset.to } }));
              }}
            >
              ذخیره گزارش
            </Button>
          </>
        }
      >
        <Field label="نام گزارش" required>
          <Input value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="مثلاً گزارش فروش ماهانه" />
        </Field>
      </Modal>
    </div>
  );
}

const PAY_METHOD_LABELS: Record<string, string> = { cash: "نقد", card: "کارت", bank: "بانک / ساتنا", online: "آنلاین", wallet: "کیف پول" };
const FIN_STATUS_LABELS: Record<string, string> = { paid: "پرداخت / دریافت شده", pending: "در انتظار تسویه", cancelled: "لغو شده", refunded: "بازپرداخت شده" };

function FinanceFormModal({
  open,
  onClose,
  onSaved,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  categories: { income: string[]; expense: string[] } | undefined;
}) {
  const { tInput, can } = useWorkspace();
  const [type, setType] = useState<"income" | "expense">("income");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState(0);
  const [category, setCategory] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "bank" | "online" | "wallet">("card");
  const [status, setStatus] = useState<"paid" | "pending">("paid");
  const [customerId, setCustomerId] = useState("");
  const [dateKey, setDateKey] = useState(() => tehranDateKey());
  const [notes, setNotes] = useState("");
  const [idem, setIdem] = useState(() => crypto.randomUUID());

  const customersQ = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: open && can("crm.view") });
  const catOptions = type === "income" ? (categories?.income ?? []) : (categories?.expense ?? []);

  // Reset defaults on open via key remount from parent
  const currentCategory = catOptions.includes(category) ? category : (catOptions[0] || "عمومی");

  const mut = trpc.finance.create.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("تراکنش مالی ثبت شد.");
      onSaved();
      onClose();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function submit() {
    if (title.trim().length < 2) return toast.error("عنوان تراکنش الزامی است.");
    if (amount < 1000) return toast.error("مبلغ تراکنش باید حداقل ۱۰۰۰ تومان باشد.");
    mut.mutate(
      tInput({
        type,
        title: title.trim(),
        amount: Math.round(amount),
        category: currentCategory,
        paymentMethod,
        status,
        customerId: customerId ? Number(customerId) : null,
        occurredAt: dateKey ? `${dateKey}T12:00:00+03:30` : undefined,
        notes: notes.trim() || undefined,
        idempotencyKey: idem,
      }),
    );
    setIdem(crypto.randomUUID());
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت تراکنش مالی جدید"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={submit}>ثبت تراکنش</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="نوع تراکنش">
          <Select value={type} onChange={(e) => setType(e.target.value as "income" | "expense")}>
            <option value="income">درآمد (واریز به کسب‌وکار)</option>
            <option value="expense">هزینه (برداشت از کسب‌وکار)</option>
          </Select>
        </Field>
        <Field label="عنوان" required>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === "income" ? "مثلاً دریافت بابت فاکتور ۱۰۲۴" : "مثلاً پرداخت اجاره دفتر"} />
        </Field>
        <Field label="مبلغ" required>
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="دسته‌بندی">
          <Select value={currentCategory} onChange={(e) => setCategory(e.target.value)}>
            {(catOptions.length > 0 ? catOptions : [currentCategory]).map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="روش پرداخت / دریافت">
          <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}>
            {Object.entries(PAY_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="وضعیت تسویه">
          <Select value={status} onChange={(e) => setStatus(e.target.value as "paid" | "pending")}>
            <option value="paid">پرداخت / دریافت شده</option>
            <option value="pending">در انتظار تسویه (طلب / بدهی)</option>
          </Select>
        </Field>
        {can("crm.view") ? (
          <Field label="مشتری مرتبط (اختیاری)">
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">بدون مشتری مشخص</option>
              {(customersQ.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        ) : null}
        <Field label="تاریخ تراکنش (شمسی)">
          <JalaliDatePicker value={dateKey} onChange={setDateKey} />
        </Field>
        <Field label="توضیحات / شماره فاکتور" className="sm:col-span-2">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export function FinanceView() {
  const { tInput, can, isPublicDemo } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();

  const [type, setType] = useState<"all" | "income" | "expense">("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [fromKey, setFromKey] = useState("");
  const [toKey, setToKey] = useState("");
  const [page, setPage] = useState(0);
  const limit = 25;
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteRow, setDeleteRow] = useState<FinanceRow | null>(null);

  const allowed = can("finance.view");
  const query = trpc.finance.list.useQuery(
    tInput({
      type,
      status: status === "all" ? undefined : status,
      q: appliedQ.trim() || undefined,
      from: fromKey || undefined,
      to: toKey || undefined,
      limit,
      offset: page * limit,
    }),
    { enabled: allowed, retry: false },
  );

  const statusMut = trpc.finance.updateStatus.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت تراکنش مالی تغییر کرد.");
      void utils.finance.list.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const deleteMut = trpc.finance.delete.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("تراکنش حذف شد.");
      setDeleteRow(null);
      void utils.finance.list.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  if (!allowed) {
    return (
      <div className="space-y-4">
        <PageHeader title="مالی و تراکنش‌ها" />
        <PermissionNotice title="دسترسی مالی محدود است" description="مشاهده تراکنش‌ها و گزارش‌های مالی فقط برای نقش‌های دارای مجوز «مشاهده مالی» (finance.view) مجاز است. برای سفارش‌ها و صندوق از ماژول فروش استفاده کنید." />
      </div>
    );
  }

  const data = query.data;
  const totals = data?.totals ?? { paidIncome: 0, paidExpense: 0 };
  const totalRows = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / limit));

  const columns: DataColumn<FinanceRow>[] = [
    {
      key: "invoiceNumber",
      header: "شماره و شرح",
      render: (r) => (
        <div>
          <p className="font-bold">{r.title}</p>
          <p className="font-mono text-xs text-[var(--text-faint)]">{r.invoiceNumber || `#${r.id}`}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "نوع / دسته",
      render: (r) => (
        <div className="flex items-center gap-2 text-xs">
          <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${r.type === "income" ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--danger-soft)] text-[var(--danger)]"}`}>
            {r.type === "income" ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
          </span>
          <div>
            <p className="font-bold">{r.type === "income" ? "درآمد" : "هزینه"}</p>
            <p className="text-[var(--text-faint)]">{r.category}</p>
          </div>
        </div>
      ),
    },
    {
      key: "amount",
      header: "مبلغ",
      render: (r) => <span className={`font-black ${r.type === "income" ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{r.type === "expense" ? "−" : ""}{money(r.amount)}</span>,
    },
    {
      key: "paymentMethod",
      header: "روش و مشتری",
      render: (r) => (
        <div className="text-xs">
          <p>{PAY_METHOD_LABELS[r.paymentMethod] || r.paymentMethod}</p>
          {r.customerName ? <p className="text-[var(--text-faint)]">{r.customerName}</p> : null}
        </div>
      ),
    },
    { key: "occurredAt", header: "تاریخ", render: (r) => <span className="whitespace-nowrap text-xs">{formatJalaliDateTime(r.occurredAt)}</span> },
    {
      key: "status",
      header: "وضعیت",
      render: (r) => can("finance.manage") ? (
        <Select
          className="w-32 text-xs"
          value={r.status}
          onChange={(e) => statusMut.mutate(tInput({ id: r.id, status: e.target.value as "paid" | "pending" | "cancelled" | "refunded" }))}
        >
          {Object.entries(FIN_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      ) : <StatusBadge status={r.status} label={FIN_STATUS_LABELS[r.status] || r.status} />,
    },
    {
      key: "actions",
      header: "",
      render: (r) => can("finance.manage") ? (
        <Button size="sm" variant="ghost" onClick={() => setDeleteRow(r)} aria-label="حذف تراکنش"><Trash2 className="h-4 w-4 text-[var(--danger)]" /></Button>
      ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="مالی و دفتر تراکنش‌ها"
        description="درآمدها، هزینه‌ها و مطالبات بر اساس داده واقعی سرور — سفارش‌ها و پرداخت نوبت‌ها نیز پس از تکمیل به‌طور خودکار در اینجا ثبت می‌شوند"
        actions={can("finance.manage") ? (
          <Button disabled={isPublicDemo} onClick={() => setCreateOpen(true)} title={isPublicDemo ? "ثبت تراکنش دستی در دموی عمومی محافظت شده است" : undefined}>
            <Plus className="ml-1 h-4 w-4" /> ثبت تراکنش جدید
          </Button>
        ) : undefined}
      />

      {isPublicDemo ? <p className="rounded-xl bg-[var(--bg-muted)] px-4 py-2 text-xs text-[var(--text-secondary)]">در دموی عمومی تراکنش‌های خودکار فروش و نوبت ثبت می‌شوند، اما ایجاد/حذف دستی تراکنش مالی محافظت شده است. می‌توانید با ورود به حساب نمایشی صنف، دسترسی کامل داشته باشید.</p> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard title="مجموع درآمد دریافت‌شده (بازه)" value={money(totals.paidIncome)} icon={<Wallet className="h-5 w-5" />} />
        <StatCard title="مجموع هزینه پرداخت‌شده (بازه)" value={money(totals.paidExpense)} icon={<Receipt className="h-5 w-5" />} />
        <StatCard title="تراز خالص دریافت و پرداخت" value={money(totals.paidIncome - totals.paidExpense)} icon={<CreditCard className="h-5 w-5" />} />
      </div>

      <div className="brand-card space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            items={[{ key: "all", label: "همه تراکنش‌ها" }, { key: "income", label: "درآمدها" }, { key: "expense", label: "هزینه‌ها" }]}
            value={type}
            onChange={(v) => {
              setType(v as "all" | "income" | "expense");
              setPage(0);
            }}
          />
          <div className="mr-auto flex flex-wrap items-center gap-2">
            <Select value={status} onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }} className="w-36 text-xs">
              <option value="all">همه وضعیت‌ها</option>
              {Object.entries(FIN_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex gap-1.5 lg:col-span-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی عنوان، شماره فاکتور…" onKeyDown={(e) => {
              if (e.key === "Enter") {
                setAppliedQ(q);
                setPage(0);
              }
            }} />
            <Button variant="outline" onClick={() => {
              setAppliedQ(q);
              setPage(0);
            }} aria-label="جستجو"><Search className="h-4 w-4" /></Button>
          </div>
          <JalaliDatePicker value={fromKey} onChange={(v) => {
            setFromKey(v);
            setPage(0);
          }} placeholder="از تاریخ شمسی" />
          <JalaliDatePicker value={toKey} onChange={(v) => {
            setToKey(v);
            setPage(0);
          }} placeholder="تا تاریخ شمسی" />
          <Button variant="ghost" size="sm" onClick={() => {
            setFromKey("");
            setToKey("");
            setQ("");
            setAppliedQ("");
            setPage(0);
          }}>پاک کردن فیلترها</Button>
        </div>
      </div>

      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <>
          <DataTable columns={columns} rows={data?.rows ?? []} empty="تراکنش مالی مطابق فیلترهای انتخابی یافت نشد." />
          {totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>صفحه {toFaDigits(page + 1)} از {toFaDigits(totalPages)} • مجموع {toFaDigits(totalRows)} تراکنش</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>صفحه قبل</Button>
                <Button size="sm" variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>صفحه بعد</Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {createOpen ? (
        <FinanceFormModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onSaved={() => void utils.finance.list.invalidate()}
          categories={data?.categories}
        />
      ) : null}

      <ConfirmModal
        open={!!deleteRow}
        onClose={() => setDeleteRow(null)}
        onConfirm={() => deleteRow && deleteMut.mutate(tInput({ id: deleteRow.id }))}
        title="حذف تراکنش مالی"
        description={`تراکنش «${deleteRow?.title || ""}» به مبلغ ${money(deleteRow?.amount ?? 0)} حذف خواهد شد. آیا مطمئن هستید؟`}
        confirmLabel="حذف تراکنش"
        danger
        loading={deleteMut.isPending}
      />
    </div>
  );
}

const LIMIT_LABELS_FA: Record<string, string> = {
  users: "کاربر تیمی",
  branches: "شعبه",
  storageMb: "مگابایت فضای ذخیره‌سازی",
  aiCalls: "فراخوانی هوش مصنوعی در ماه",
  automations: "گردش‌کار فعال",
  customFields: "فیلد اختصاصی",
  reports: "گزارش ذخیره‌شده",
  integrations: "اتصال فعال",
};

function limitsOf(plan: PlanRow): Record<string, number> {
  const l = asRec(plan.limits);
  const out: Record<string, number> = {};
  for (const k of Object.keys(LIMIT_LABELS_FA)) out[k] = asNum(l[k], 0);
  return out;
}

export function BillingView({ embedded = false }: { embedded?: boolean }) {
  const { tInput, can, isPublicDemo, refreshContext } = useWorkspace();
  const { money } = useCurrency();
  const navigate = useNavigate();
  const utils = trpc.useUtils();

  const canManage = can("settings.manage");
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [gateway, setGateway] = useState<"sandbox" | "zarinpal" | "idpay">("sandbox");
  const [couponCode, setCouponCode] = useState("");
  const [couponResult, setCouponResult] = useState<{ valid: boolean; message: string; percentOff: number; finalAmount?: number } | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const plansQ = trpc.billing.plans.useQuery();
  const currentQ = trpc.billing.current.useQuery(tInput({}), { enabled: canManage });
  const txQ = trpc.billing.transactions.useQuery(tInput({}), { enabled: canManage });

  const checkoutMut = trpc.billing.checkout.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success(`فاکتور ایجاد شد (${money(res.amountToman)}). در حال انتقال به درگاه…`);
      if (res.paymentUrl.startsWith("http")) {
        window.location.href = res.paymentUrl;
      } else {
        navigate(res.paymentUrl);
      }
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const cancelMut = trpc.billing.cancelSubscription.useMutation({
    onSuccess: (res) => {
      toast.success(res.message);
      setCancelOpen(false);
      void utils.billing.current.invalidate();
      void refreshContext();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const plans = (plansQ.data ?? []) as PlanRow[];
  const cur = currentQ.data;
  const currentPlanId = cur?.plan?.id ?? null;
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? null;
  const gateways = cur?.gateways ?? [];
  const gwStatus = (id: string) => gateways.find((g) => g.id === id);

  async function checkCoupon() {
    if (!selectedPlan) return toast.error("ابتدا یک طرح را برای خرید انتخاب کنید.");
    if (!couponCode.trim()) {
      setCouponResult(null);
      return;
    }
    setCouponChecking(true);
    try {
      const res = await utils.billing.validateCoupon.fetch(tInput({ code: couponCode.trim(), planId: selectedPlan.id, billingCycle: cycle }));
      if ("error" in res && res.error) {
        setCouponResult({ valid: false, message: String(res.error), percentOff: 0 });
      } else {
        setCouponResult({ valid: true, message: `کد تخفیف ${res.percentOff}٪ اعمال شد.`, percentOff: res.percentOff, finalAmount: res.amount });
      }
    } catch (e) {
      setCouponResult({ valid: false, message: friendlyError(e), percentOff: 0 });
    } finally {
      setCouponChecking(false);
    }
  }

  function startCheckout(plan: PlanRow) {
    const base = cycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
    if (base <= 0) {
      toast.info("طرح رایگان در مرحله ساخت سازمان قابل انتخاب است و نیازی به پرداخت ندارد.");
      return;
    }
    if (!selectedPlanId || selectedPlanId !== plan.id) setSelectedPlanId(plan.id);
    checkoutMut.mutate(
      tInput({
        planId: plan.id,
        billingCycle: cycle,
        gateway,
        couponCode: couponCode.trim() || undefined,
      }),
    );
  }

  return (
    <div className="space-y-5">
      {!embedded ? (
        <PageHeader
          title="اشتراک، طرح‌ها و صورتحساب"
          description="مدیریت اشتراک سازمان، سقف منابع، کد تخفیف و تاریخچه پرداخت‌ها — تأیید پرداخت فقط پس از استعلام واقعی در سرور انجام می‌شود"
        />
      ) : null}

      {!canManage ? (
        <PermissionNotice
          title="مشاهده و مدیریت اشتراک محدود به مدیر سازمان است"
          description="برای حفظ امنیت مالی سازمان، جزئیات طرح، سقف مصرف و پرداخت اشتراک فقط برای کاربرانی قابل مشاهده و تغییر است که مجوز «مدیریت تنظیمات» (settings.manage) دارند."
        />
      ) : (
        <>
          {isPublicDemo ? <p className="rounded-xl bg-[var(--bg-muted)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">در محیط نمایشی عمومی خرید یا لغو اشتراک انجام نمی‌شود؛ می‌توانید روند انتخاب طرح و فاکتورها را مشاهده کنید.</p> : null}

          {currentQ.isLoading ? <PageLoading /> : currentQ.isError ? queryErrorView(currentQ.error, () => void currentQ.refetch()) : cur ? (
            <div className="brand-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[var(--text-faint)]">وضعیت اشتراک فعلی</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-black">{cur.plan?.nameFa || "بدون طرح فعال"}</h2>
                    <Badge tone={cur.orgStatus === "active" ? "green" : cur.orgStatus === "trialing" ? "amber" : "red"}>
                      {cur.orgStatus === "active" ? "فعال" : cur.orgStatus === "trialing" ? "دوره آزمایشی" : cur.orgStatus === "past_due" ? "نیازمند تسویه" : cur.orgStatus === "cancelled" ? "لغو شده" : cur.orgStatus}
                    </Badge>
                    {cur.subscription ? <span className="text-xs text-[var(--text-faint)]">چرخه: {cur.subscription.billingCycle === "yearly" ? "سالانه" : "ماهانه"}</span> : null}
                  </div>
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">
                    {cur.trialEndsAt ? `پایان دوره آزمایشی: ${formatJalaliDate(cur.trialEndsAt)}` : ""}
                    {cur.currentPeriodEnd ? ` • پایان دوره فعلی: ${formatJalaliDate(cur.currentPeriodEnd)}` : ""}
                  </p>
                </div>
                {cur.orgStatus !== "cancelled" && !isPublicDemo ? (
                  <Button variant="outline" onClick={() => setCancelOpen(true)}>لغو تمدید اشتراک</Button>
                ) : null}
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries(cur.usage).map(([key, u]) => {
                  const pct = u.limit > 0 ? Math.min(100, Math.round((u.used / u.limit) * 100)) : 100;
                  return (
                    <div key={key} className="rounded-xl bg-[var(--bg-muted)] p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">{LIMIT_LABELS_FA[key] || key}</span>
                        <span className="text-[var(--text-faint)]">{toFaDigits(u.used)} / {u.limit > 0 ? toFaDigits(u.limit) : "∞"}</span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                        <div className={`h-full rounded-full ${pct > 85 ? "bg-[var(--danger)]" : "bg-[var(--accent-primary)]"}`} style={{ width: `${u.limit > 0 ? pct : 0}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </>
      )}

      <div className="brand-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="font-bold">انتخاب طرح و پرداخت</h3>
          <p className="text-xs text-[var(--text-faint)]">برای طرح‌های پولی ۱۴ روز دوره آزمایشی رایگان در ثبت سازمان جدید ارائه می‌شود. برای پرداخت در محیط فعلی، مبلغ دقیق قبل از انتقال به درگاه محاسبه و در صفحه بانک نمایش داده می‌شود.</p>
        </div>
        <Tabs
          items={[{ key: "monthly", label: "پرداخت ماهانه" }, { key: "yearly", label: "پرداخت سالانه" }]}
          value={cycle}
          onChange={(v) => {
            setCycle(v as "monthly" | "yearly");
            setCouponResult(null);
          }}
        />
      </div>

      {plansQ.isLoading ? <PageLoading /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((p) => {
            const price = cycle === "yearly" ? p.yearlyPrice : p.monthlyPrice;
            const isCurrent = currentPlanId === p.id;
            const lim = limitsOf(p);
            return (
              <div key={p.id} className={`brand-card flex flex-col p-5 ${isCurrent ? "ring-2 ring-[var(--accent-primary)]" : ""}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black">{p.nameFa}</h3>
                  {isCurrent ? <Badge tone="green">طرح فعلی</Badge> : null}
                </div>
                {p.tagline ? <p className="mt-1 text-xs text-[var(--text-secondary)]">{p.tagline}</p> : null}
                <div className="mt-4">
                  <p className="text-2xl font-black text-[var(--accent-primary)]">{price === 0 ? "رایگان" : money(price, false)}</p>
                  <p className="text-xs text-[var(--text-faint)]">{price === 0 ? "بدون هزینه اشتراک" : cycle === "yearly" ? "مبلغ پرداخت برای چرخه سالانه" : "تومان به ازای ماهانه"}</p>
                </div>
                <ul className="mt-4 space-y-1.5 text-xs text-[var(--text-secondary)]">
                  {asArr<string>(p.features).slice(0, 5).map((f, i) => (
                    <li key={i} className="flex items-start gap-1.5"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" /> {f}</li>
                  ))}
                </ul>
                <div className="mt-4 rounded-xl bg-[var(--bg-muted)] p-2.5 text-[11px] leading-6 text-[var(--text-faint)]">
                  {toFaDigits(lim.users)} کاربر • {toFaDigits(lim.branches)} شعبه • {toFaDigits(lim.aiCalls)} فراخوانی AI • {toFaDigits(lim.automations)} اتوماسیون
                </div>
                <div className="mt-auto pt-4">
                  {canManage && !isPublicDemo && price > 0 ? (
                    <Button className="w-full" variant={isCurrent ? "outline" : "primary"} disabled={checkoutMut.isPending} onClick={() => {
                      setSelectedPlanId(p.id);
                      startCheckout(p);
                    }}>
                      {isCurrent ? "تمدید / پرداخت مجدد طرح" : "انتخاب و ادامه پرداخت"}
                    </Button>
                  ) : (
                    <Button className="w-full" variant="outline" disabled title={price === 0 ? "طرح رایگان در مرحله ثبت سازمان قابل انتخاب است" : undefined}>
                      {price === 0 ? "انتخاب در زمان ثبت سازمان" : isCurrent ? "طرح فعلی شما" : "مشاهده"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canManage ? (
        <div className="brand-card space-y-4 p-5">
          <h3 className="font-bold">تنظیمات پرداخت و کد تخفیف</h3>
          <div className="grid gap-4 lg:grid-cols-3">
            <div>
              <Field label="انتخاب طرح برای محاسبه کد تخفیف">
                <Select
                  value={selectedPlanId ? String(selectedPlanId) : ""}
                  onChange={(e) => {
                    setSelectedPlanId(e.target.value ? Number(e.target.value) : null);
                    setCouponResult(null);
                  }}
                >
                  <option value="">انتخاب طرح پولی…</option>
                  {plans.filter((p) => (cycle === "yearly" ? p.yearlyPrice : p.monthlyPrice) > 0).map((p) => <option key={p.id} value={p.id}>{p.nameFa}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="کد تخفیف / کوپن">
              <div className="flex gap-2">
                <Input dir="ltr" value={couponCode} onChange={(e) => {
                  setCouponCode(e.target.value.toUpperCase());
                  setCouponResult(null);
                }} placeholder="WELCOME20" />
                <Button variant="outline" loading={couponChecking} onClick={() => void checkCoupon()}>بررسی</Button>
              </div>
            </Field>
            <Field label="درگاه پرداخت">
              <Select
                value={gateway}
                onChange={(e) => setGateway(e.target.value as "sandbox" | "zarinpal" | "idpay")}
              >
                <option value="sandbox">درگاه آزمایشی پارامیس (Sandbox — بدون کسر وجه واقعی)</option>
                <option value="zarinpal" disabled={!gwStatus("zarinpal")?.configured}>زرین‌پال {gwStatus("zarinpal")?.configured ? "" : "(پیکربندی نشده در سرور)"}</option>
                <option value="idpay" disabled={!gwStatus("idpay")?.configured}>آیدی‌پی {gwStatus("idpay")?.configured ? "" : "(پیکربندی نشده در سرور)"}</option>
              </Select>
            </Field>
          </div>

          {couponResult ? (
            <p className={`rounded-xl px-4 py-2.5 text-xs ${couponResult.valid ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--danger-soft)] text-[var(--danger)]"}`}>
              {couponResult.message} {couponResult.valid && couponResult.finalAmount !== undefined ? ` مبلغ قابل پرداخت پس از تخفیف: ${money(couponResult.finalAmount)}` : ""}
            </p>
          ) : null}

          {gateway === "sandbox" ? (
            <p className="text-xs leading-6 text-[var(--text-secondary)]">
              درگاه آزمایشی به صفحه «شبیه‌سازی بانک» منتقل می‌کند. حتی در حالت آزمایشی نیز اشتراک شما فقط پس از بازگشت به سرور و تأیید امضای تراکنش سمت سرور فعال می‌شود و هرگز صرفاً بر اساس پارامتر URL پرداخت‌شده تلقی نمی‌شود.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={!selectedPlan || isPublicDemo || checkoutMut.isPending}
              loading={checkoutMut.isPending}
              onClick={() => {
                if (selectedPlan) startCheckout(selectedPlan);
              }}
            >
              <CreditCard className="ml-1 h-4 w-4" /> ثبت فاکتور و رفتن به درگاه {couponResult?.valid ? "(با تخفیف)" : ""}
            </Button>
            {!gwStatus("zarinpal")?.configured || !gwStatus("idpay")?.configured ? (
              <span className="flex items-center gap-1 text-xs text-[var(--text-faint)]"><Lock className="h-3.5 w-3.5" /> درگاه‌های واقعی تا تنظیم ZARINPAL_MERCHANT_ID / IDPAY_API_KEY روی سرور غیرفعال‌اند.</span>
            ) : null}
          </div>
        </div>
      ) : null}

      {canManage ? (
        <div className="brand-card p-4">
          <h3 className="mb-3 font-bold">تاریخچه تراکنش‌ها و فاکتورهای اشتراک</h3>
          {txQ.isLoading ? <PageLoading /> : txQ.isError ? queryErrorView(txQ.error, () => void txQ.refetch()) : (txQ.data ?? []).length === 0 ? (
            <p className="py-4 text-xs text-[var(--text-faint)]">هنوز تراکنش پرداختی ثبت نشده است.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="border-b border-[var(--border-color)] text-[var(--text-faint)]">
                  <tr>
                    <th className="px-3 py-2">فاکتور</th>
                    <th className="px-3 py-2">طرح</th>
                    <th className="px-3 py-2">مبلغ</th>
                    <th className="px-3 py-2">درگاه</th>
                    <th className="px-3 py-2">وضعیت</th>
                    <th className="px-3 py-2">کد پیگیری</th>
                    <th className="px-3 py-2">تاریخ</th>
                  </tr>
                </thead>
                <tbody>
                  {(txQ.data ?? []).map((t) => (
                    <tr key={t.id} className="border-b border-[var(--border-color)] last:border-0">
                      <td className="px-3 py-3 font-mono text-xs">{t.invoiceNumber}</td>
                      <td className="px-3 py-3">{t.planName}</td>
                      <td className="px-3 py-3 font-bold">{money(t.amountToman)}</td>
                      <td className="px-3 py-3">{t.gateway === "sandbox" ? "آزمایشی" : t.gateway === "zarinpal" ? "زرین‌پال" : "آیدی‌پی"}</td>
                      <td className="px-3 py-3">
                        <Badge tone={t.status === "paid" ? "green" : t.status === "pending" ? "amber" : t.status === "refunded" ? "blue" : "red"}>
                          {t.status === "paid" ? "تأیید و پرداخت شده" : t.status === "pending" ? "در انتظار پرداخت" : t.status === "refunded" ? "بازپرداخت شده" : t.status === "failed" ? "ناموفق" : t.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs">{t.refId || "—"}</td>
                      <td className="px-3 py-3 text-xs">{formatJalaliDateTime(t.paidAt || t.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      <ConfirmModal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => cancelMut.mutate(tInput({}))}
        title="لغو تمدید اشتراک"
        description="اشتراک لغو می‌شود و تمدید خودکار متوقف خواهد شد. دسترسی شما تا پایان دوره پرداخت‌شده فعلی حفظ می‌ماند."
        confirmLabel="لغو تمدید اشتراک"
        loading={cancelMut.isPending}
      />
    </div>
  );
}
