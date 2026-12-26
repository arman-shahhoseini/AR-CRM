import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { Plus, Star, Repeat, Banknote, PackagePlus, Truck, CalendarDays } from "lucide-react";
import type { ModuleDef } from "@contracts/domain";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useCurrency } from "@/lib/i18n";
import { formatJalaliDate, formatJalaliDateTime, formatTimeFa, tehranDateKey, toFaDigits, toTehranIso } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  Select,
  Tabs,
  Textarea,
  type DataColumn,
} from "@/components/common";
import { JalaliDatePicker, JalaliMonthCalendar, MoneyInput } from "@/components/pickers";
import { StatusBadge, queryErrorView } from "@/components/ModulePrimitives";
import { Customer360Drawer } from "./CrmViews";
import type { BookingRow, CustomerRow } from "@/lib/router-types";

const BOOKING_STATUS_FA: Record<string, string> = {
  scheduled: "ثبت‌شده",
  confirmed: "تأییدشده",
  completed: "انجام‌شده",
  cancelled: "لغوشده",
  no_show: "عدم حضور",
};
const PAY_METHOD_FA: Record<string, string> = { cash: "نقدی", card: "کارتخوان", bank: "انتقال بانکی", online: "آنلاین", wallet: "کیف پول" };

export function BookingsView({ moduleDef }: { moduleDef: ModuleDef }) {
  const { tInput, can, template, membersDirectory } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const [searchParams, setSearchParams] = useSearchParams();
  const cfgKind = moduleDef.viewConfig?.kind;

  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [statusFilter, setStatusFilter] = useState("all");
  const [staffFilter, setStaffFilter] = useState("");
  const [calendarDay, setCalendarDay] = useState(tehranDateKey(new Date()));
  const [createOpen, setCreateOpen] = useState(() => searchParams.get("new") === "1");
  const [payTarget, setPayTarget] = useState<BookingRow | null>(null);
  const [customerDrawerId, setCustomerDrawerId] = useState<number | null>(null);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const query = trpc.industry.listBookings.useQuery(
    tInput({
      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      ...(staffFilter ? { staffMemberId: Number(staffFilter) } : {}),
      ...(cfgKind ? { kind: cfgKind } : {}),
    }),
    { retry: false },
  );

  const updateStatusMut = trpc.industry.updateBookingStatus.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت نوبت به‌روزرسانی شد.");
      void utils.industry.listBookings.invalidate();
      void utils.finance.list.invalidate();
      void utils.analytics.dashboard.invalidate();
      void utils.gamification.overview.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const repeatMut = trpc.industry.repeatBooking.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("نوبت تکراری برای بازه بعد ایجاد شد.");
      void utils.industry.listBookings.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const staffMap = useMemo(() => new Map(membersDirectory.map((m) => [m.id, m.displayName])), [membersDirectory]);
  const rows = useMemo(() => query.data ?? [], [query.data]);

  const markers = useMemo(() => {
    const m: Record<string, { count: number }> = {};
    rows.forEach((b) => {
      const k = tehranDateKey(b.scheduledAt);
      m[k] = { count: (m[k]?.count ?? 0) + 1 };
    });
    return m;
  }, [rows]);

  const canPay = can("bookings.manage") || can("finance.manage");

  const columns: DataColumn<BookingRow>[] = [
    {
      key: "when",
      header: "تاریخ و ساعت",
      render: (b) => (
        <div>
          <p className="font-bold">{formatJalaliDate(b.scheduledAt)}</p>
          <p className="text-xs font-normal text-[var(--accent-primary)]">ساعت {formatTimeFa(b.scheduledAt)} ({toFaDigits(b.durationMinutes ?? 30)} دقیقه)</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "مشتری / مراجع",
      render: (b) => (
        <div>
          <button type="button" onClick={() => b.customerId && setCustomerDrawerId(b.customerId)} className="text-right font-bold hover:text-[var(--accent-primary)]">
            {b.customerName}
          </button>
          {b.customerPhone ? <p className="text-xs text-[var(--text-secondary)]" dir="ltr">{toFaDigits(b.customerPhone)}</p> : null}
        </div>
      ),
    },
    {
      key: "staff",
      header: "مسئول / منبع",
      render: (b) => (
        <div className="text-xs">
          <p>{b.staffMemberId ? staffMap.get(b.staffMemberId) || `عضو #${b.staffMemberId}` : "—"}</p>
          {b.resourceLabel ? <p className="text-[var(--text-faint)]">{b.resourceLabel}</p> : null}
          {b.partySize && template.hasTables ? <p className="text-[var(--text-faint)]">{toFaDigits(b.partySize)} نفر</p> : null}
        </div>
      ),
      hideOnMobileCard: true,
    },
    {
      key: "amount",
      header: "مبلغ و پرداخت",
      render: (b) => (
        <div className="space-y-1">
          <p className="font-bold">{money(b.amount ?? 0)}</p>
          <Badge tone={b.paymentStatus === "paid" ? "green" : "amber"}>
            {b.paymentStatus === "paid" ? "پرداخت‌شده" : "پرداخت‌نشده"}
          </Badge>
        </div>
      ),
    },
    {
      key: "status",
      header: "وضعیت",
      render: (b) =>
        can("bookings.manage") ? (
          <Select
            value={b.status}
            onChange={(e) => updateStatusMut.mutate(tInput({ bookingId: b.id, status: e.target.value as "scheduled" | "confirmed" | "completed" | "cancelled" | "no_show" }))}
            className="min-h-10 w-32 text-xs"
            aria-label="وضعیت نوبت"
          >
            {Object.entries(BOOKING_STATUS_FA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        ) : (
          <StatusBadge status={b.status} label={BOOKING_STATUS_FA[b.status] || b.status} />
        ),
    },
    {
      key: "actions",
      header: "عملیات",
      render: (b) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          {canPay && b.paymentStatus !== "paid" && b.status !== "cancelled" ? (
            <Button size="sm" onClick={() => setPayTarget(b)}><Banknote className="ml-1 h-3.5 w-3.5" /> دریافت وجه</Button>
          ) : null}
          {can("bookings.manage") && b.status !== "completed" ? (
            <Button
              size="sm"
              variant="secondary"
              loading={updateStatusMut.isPending}
              onClick={() => updateStatusMut.mutate(tInput({ bookingId: b.id, status: "completed", recordPayment: b.paymentStatus !== "paid", paymentMethod: "card" }))}
              title="تکمیل نوبت و ثبت خودکار پرداخت در صورت پرداخت‌نشده"
            >
              تکمیل + تسویه
            </Button>
          ) : null}
          {can("bookings.manage") ? (
            <Button size="sm" variant="ghost" onClick={() => repeatMut.mutate(tInput({ bookingId: b.id, daysLater: 7 }))} title="ثبت تکرار هفته بعد">
              <Repeat className="ml-1 h-3.5 w-3.5" /> تکرار هفته‌ای
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={moduleDef.labelFa || template.bookingNoun}
        description={`مدیریت ${template.bookingNoun} با جلوگیری خودکار از هم‌پوشانی زمان کارکنان، ثبت پرداخت و تکرار نوبت‌ها.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              items={[{ key: "list", label: "فهرست" }, { key: "calendar", label: "تقویم شمسی" }]}
              value={viewMode}
              onChange={(v) => setViewMode(v as "list" | "calendar")}
            />
            {can("bookings.manage") ? (
              <Button onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> ثبت {template.bookingNoun}</Button>
            ) : null}
          </div>
        }
      />

      <div className="brand-card flex flex-wrap items-center gap-3 p-4">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
          <option value="all">همه وضعیت‌ها</option>
          {Object.entries(BOOKING_STATUS_FA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} className="w-48">
          <option value="">همه اعضا / پزشکان / مشاوران</option>
          {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName} ({m.jobRoleLabel})</option>)}
        </Select>
        <p className="text-xs text-[var(--text-secondary)]">مجموع رکوردها: <strong>{toFaDigits(rows.length)}</strong></p>
      </div>

      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : viewMode === "list" ? (
        <DataTable
          columns={columns}
          rows={rows}
          empty={<EmptyState title={`${template.bookingNoun}ی در این فیلتر ثبت نشده`} description="با دکمه ثبت جدید یک نوبت/رزرو بسازید." actionLabel={can("bookings.manage") ? "ثبت جدید" : undefined} onAction={() => setCreateOpen(true)} />}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <JalaliMonthCalendar selectedDateKey={calendarDay} onSelectDate={setCalendarDay} markers={markers} />
          </div>
          <div className="brand-card p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
              <CalendarDays className="h-4 w-4 text-[var(--accent-primary)]" /> {formatJalaliDate(`${calendarDay}T12:00:00+03:30`)}
            </h3>
            <div className="space-y-2">
              {rows.filter((b) => tehranDateKey(b.scheduledAt) === calendarDay).map((b) => (
                <div key={b.id} className="rounded-xl border border-[var(--border-color)] p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold">{b.customerName}</p>
                    <span className="text-xs font-bold text-[var(--accent-primary)]">ساعت {formatTimeFa(b.scheduledAt)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={b.status} label={BOOKING_STATUS_FA[b.status]} />
                    {canPay && b.paymentStatus !== "paid" ? (
                      <Button size="sm" onClick={() => setPayTarget(b)}>پرداخت</Button>
                    ) : (
                      <Badge tone={b.paymentStatus === "paid" ? "green" : "neutral"}>{b.paymentStatus === "paid" ? "پرداخت‌شده" : "—"}</Badge>
                    )}
                  </div>
                </div>
              ))}
              {!rows.some((b) => tehranDateKey(b.scheduledAt) === calendarDay) ? <p className="py-6 text-center text-xs text-[var(--text-secondary)]">موردی در این روز نیست.</p> : null}
            </div>
          </div>
        </div>
      )}

      {createOpen ? <CreateBookingModal open onClose={() => setCreateOpen(false)} kind={cfgKind || template.bookingKind} /> : null}
      {payTarget ? <BookingPaymentModal key={payTarget.id} booking={payTarget} onClose={() => setPayTarget(null)} /> : null}
      <Customer360Drawer customerId={customerDrawerId} onClose={() => setCustomerDrawerId(null)} />
    </div>
  );
}

function CreateBookingModal({ open, onClose, kind }: { open: boolean; onClose: () => void; kind: string }) {
  const { tInput, template, membersDirectory } = useWorkspace();
  const utils = trpc.useUtils();
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [staffMemberId, setStaffMemberId] = useState("");
  const [catalogItemId, setCatalogItemId] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [dateKey, setDateKey] = useState(tehranDateKey(new Date()));
  const [time, setTime] = useState("11:00");
  const [duration, setDuration] = useState(45);
  const [partySize, setPartySize] = useState(2);
  const [resourceLabel, setResourceLabel] = useState("");
  const [amount, setAmount] = useState(0);
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const custQuery = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: open });
  const catQuery = trpc.industry.listCatalog.useQuery(tInput({ availableOnly: true }), { enabled: open && !template.hasProperties });
  const propQuery = trpc.industry.listProperties.useQuery(tInput({}), { enabled: open && !!template.hasProperties });

  const effectiveStaffMemberId = staffMemberId || (membersDirectory[0] ? String(membersDirectory[0].id) : "");

  const selectService = (idStr: string) => {
    setCatalogItemId(idStr);
    const svc = (catQuery.data ?? []).find((c) => String(c.id) === idStr);
    if (svc) {
      setAmount(svc.price);
      if ((svc.durationMinutes ?? 0) >= 10) setDuration(svc.durationMinutes ?? 45);
    }
  };

  const mut = trpc.industry.createBooking.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success(`${template.bookingNoun} با موفقیت ثبت شد.`);
      void utils.industry.listBookings.invalidate();
      void utils.industry.tablesState.invalidate();
      void utils.crm.calendarEvents.invalidate();
      setCustomerName(""); setCustomerPhone(""); setNotes(""); setResourceLabel("");
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const handleSubmit = () => {
    setErr(null);
    if (!effectiveStaffMemberId) { setErr("انتخاب مسئول / پرسنل الزامی است."); return; }
    if (!customerId && customerName.trim().length < 2) { setErr("نام مشتری را وارد کنید یا مشتری موجود را انتخاب کنید."); return; }
    if (!dateKey) { setErr("تاریخ را انتخاب کنید."); return; }
    mut.mutate(
      tInput({
        customerId: customerId ? Number(customerId) : null,
        customerName: customerName || undefined,
        customerPhone: customerPhone || undefined,
        staffMemberId: Number(effectiveStaffMemberId),
        catalogItemId: catalogItemId ? Number(catalogItemId) : null,
        propertyId: propertyId ? Number(propertyId) : null,
        scheduledAt: toTehranIso(dateKey, time || "10:00"),
        durationMinutes: Math.max(10, duration),
        partySize,
        resourceLabel: resourceLabel || undefined,
        amount,
        notes: notes || undefined,
        kind,
      }),
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`ثبت ${template.bookingNoun}`}
      subtitle="در صورت هم‌پوشانی زمان با نوبت دیگر همان عضو، سرور جلوی ثبت را می‌گیرد."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={handleSubmit}>ثبت نهایی</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <Field label="مشتری موجود (اختیاری — یا نام دستی زیر را وارد کنید)">
          <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">ورود نام جدید / مهمان آزاد</option>
            {(custQuery.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({toFaDigits(c.phone)})</option>)}
          </Select>
        </Field>
        {!customerId ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="نام مشتری / مهمان" required><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></Field>
            <Field label="شماره موبایل"><Input dir="ltr" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="0912..." /></Field>
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={template.key === "clinic" ? "پزشک" : template.key === "real-estate" ? "مشاور مسئول" : "پرسنل / ارائه‌دهنده"} required>
            <Select value={effectiveStaffMemberId} onChange={(e) => setStaffMemberId(e.target.value)}>
              {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName} — {m.jobRoleLabel}</option>)}
            </Select>
          </Field>
          {template.hasProperties ? (
            <Field label="ملک موردنظر بازدید">
              <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                <option value="">بدون ملک خاص</option>
                {(propQuery.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title.slice(0, 35)}</option>)}
              </Select>
            </Field>
          ) : (
            <Field label={`انتخاب از ${template.catalogNoun} (اختیاری)`}>
              <Select value={catalogItemId} onChange={(e) => selectService(e.target.value)}>
                <option value="">بدون انتخاب خدمت مشخص</option>
                {(catQuery.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({toFaDigits(c.price)} تومان)</option>)}
              </Select>
            </Field>
          )}
        </div>
        <Field label="تاریخ و ساعت شمسی" required>
          <JalaliDatePicker value={dateKey} onChange={setDateKey} withTime time={time} onTimeChange={setTime} required />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="مدت زمان (دقیقه)"><Input type="number" min={10} value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></Field>
          {template.hasTables ? <Field label="تعداد نفرات"><Input type="number" min={1} value={partySize} onChange={(e) => setPartySize(Number(e.target.value))} /></Field> : null}
          <Field label="میز / اتاق / منبع"><Input value={resourceLabel} onChange={(e) => setResourceLabel(e.target.value)} placeholder={template.hasTables ? "مثلاً میز ۴" : "اختیاری"} /></Field>
          <Field label="مبلغ نوبت / رزرو (تومان)"><MoneyInput value={amount} onChange={setAmount} /></Field>
        </div>
        <Field label="یادداشت"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="توضیحات تکمیلی..." /></Field>
      </div>
    </Modal>
  );
}

function BookingPaymentModal({ booking, onClose }: { booking: BookingRow; onClose: () => void }) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [amount, setAmount] = useState(booking.amount ?? 0);
  const [method, setMethod] = useState("card");
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.industry.recordBookingPayment.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      if (res.alreadyPaid) toast.info("این نوبت قبلاً پرداخت شده بود؛ تراکنش تکراری ثبت نشد.");
      else toast.success(`پرداخت به مبلغ ${toFaDigits(res.amount)} تومان ثبت و در امور مالی درج شد.`);
      void utils.industry.listBookings.invalidate();
      void utils.finance.list.invalidate();
      void utils.analytics.invalidate();
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={`ثبت پرداخت — ${booking?.customerName || ""}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => booking && mut.mutate(tInput({ bookingId: booking.id, amount: amount >= 1000 ? amount : undefined, paymentMethod: method }))}>ثبت پرداخت در سرور</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <p className="text-xs text-[var(--text-secondary)]">در صورت خالی گذاشتن یا زدن مبلغ کمتر از ۱٬۰۰۰، کل مبلغ نوبت ({moneyLabel(booking?.amount)}) دریافت می‌شود. تراکنش‌ها idempotent هستند و دوباره‌کاری باعث ثبت دو فاکتور نمی‌شود.</p>
        <Field label="مبلغ دریافتی (تومان)"><MoneyInput value={amount} onChange={setAmount} /></Field>
        <Field label="روش پرداخت">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {Object.entries(PAY_METHOD_FA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

function moneyLabel(v?: number | null): string {
  return `${toFaDigits(v ?? 0)} تومان`;
}

export function InventoryView({ moduleDef }: { moduleDef: ModuleDef }) {
  const { tInput, can, template } = useWorkspace();
  const initialTab = moduleDef.viewConfig?.tab === "suppliers" ? "suppliers" : "stock";
  const [tab, setTab] = useState(initialTab);
  const [q, setQ] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [adjustItem, setAdjustItem] = useState<{ id: number; name: string; stockQty: number } | null>(null);
  const [supplierModal, setSupplierModal] = useState(false);

  const query = trpc.industry.listInventory.useQuery(tInput(), { retry: false });

  const lowCount = (query.data?.items ?? []).filter((i) => (i.stockQty ?? 0) <= (i.reorderPoint ?? 0)).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={moduleDef.labelFa || "مدیریت انبار و موجودی"}
        description="کنترل موجودی کالاها، ثبت ورود و خروج با دلیل، هشدار نقطه سفارش و فهرست تأمین‌کنندگان."
        actions={can("inventory.manage") && tab === "suppliers" ? <Button onClick={() => setSupplierModal(true)}><Plus className="ml-1 h-4 w-4" /> تأمین‌کننده جدید</Button> : undefined}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "stock", label: "موجودی کالاها", count: query.data?.items.length },
          { key: "movements", label: "گردش انبار", count: query.data?.movements.length },
          { key: "suppliers", label: "تأمین‌کنندگان", count: query.data?.suppliers.length },
        ]}
      />

      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : query.data ? (
        tab === "stock" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی کالا یا SKU..." className="max-w-xs" />
                <label className="flex min-h-11 items-center gap-2 text-xs font-medium">
                  <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} className="h-4 w-4 accent-[var(--accent-primary)]" />
                  فقط کالاهای رو به اتمام ({toFaDigits(lowCount)})
                </label>
              </div>
              <Badge tone={lowCount > 0 ? "amber" : "green"}>{lowCount > 0 ? `${toFaDigits(lowCount)} کالا نیاز به شارژ دارد` : "موجودی همه کالاها سالم است"}</Badge>
            </div>

            <DataTable
              rows={query.data.items.filter((i) => (!q || i.name.includes(q) || (i.sku || "").includes(q)) && (!lowOnly || (i.stockQty ?? 0) <= (i.reorderPoint ?? 0)))}
              columns={[
                { key: "name", header: "کالا", render: (i) => <div><p className="font-bold">{i.name}</p>{i.sku ? <p className="text-xs text-[var(--text-faint)]" dir="ltr">{i.sku}</p> : null}</div> },
                { key: "cat", header: "دسته", render: (i) => i.category, hideOnMobileCard: true },
                {
                  key: "stock",
                  header: "موجودی فعلی",
                  render: (i) => {
                    const low = (i.stockQty ?? 0) <= (i.reorderPoint ?? 0);
                    return <Badge tone={low ? "red" : "green"}>{toFaDigits(i.stockQty ?? 0)} {i.unit || "عدد"}</Badge>;
                  },
                },
                { key: "reorder", header: "حد سفارش", render: (i) => toFaDigits(i.reorderPoint ?? 0), hideOnMobileCard: true },
                {
                  key: "act",
                  header: "عملیات",
                  render: (i) =>
                    can("inventory.manage") ? (
                      <Button size="sm" variant="outline" onClick={() => setAdjustItem({ id: i.id, name: i.name, stockQty: i.stockQty ?? 0 })}>
                        <PackagePlus className="ml-1 h-3.5 w-3.5" /> ورود / خروج
                      </Button>
                    ) : <span className="text-xs text-[var(--text-faint)]">فقط مشاهده</span>,
                },
              ]}
            />
          </div>
        ) : tab === "movements" ? (
          <DataTable
            rows={query.data.movements}
            columns={[
              { key: "item", header: "کالا", render: (m) => <span className="font-bold">{query.data!.items.find((x) => x.id === m.catalogItemId)?.name || `کالا #${m.catalogItemId}`}</span> },
              { key: "delta", header: "تغییر", render: (m) => <span className={m.delta >= 0 ? "font-bold text-[var(--success)]" : "font-bold text-[var(--danger)]"} dir="ltr">{m.delta >= 0 ? "+" : ""}{toFaDigits(m.delta)}</span> },
              { key: "bal", header: "موجودی پس از تغییر", render: (m) => toFaDigits(m.balanceAfter), hideOnMobileCard: true },
              { key: "reason", header: "دلیل", render: (m) => m.reason },
              { key: "date", header: "زمان", render: (m) => formatJalaliDateTime(m.createdAt), hideOnMobileCard: true },
            ]}
            empty={<EmptyState title="تراکنش انباری ثبت نشده" description="تغییرات موجودی در این جدول ثبت می‌شوند." />}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {query.data.suppliers.map((s) => (
              <div key={s.id} className="brand-card p-4">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 font-bold"><Truck className="h-4 w-4 text-[var(--accent-primary)]" /> {s.name}</p>
                  {s.category ? <Badge tone="neutral">{s.category}</Badge> : null}
                </div>
                <p className="mt-2 text-xs text-[var(--text-secondary)]" dir="ltr">{toFaDigits(s.phone)}</p>
                {s.contactName ? <p className="mt-1 text-xs text-[var(--text-secondary)]">رابط: {s.contactName}</p> : null}
                <p className="mt-1 text-xs text-[var(--text-secondary)]">زمان تأمین: {toFaDigits(s.leadTimeDays ?? 3)} روز</p>
              </div>
            ))}
            {!query.data.suppliers.length ? <div className="sm:col-span-2 lg:col-span-3"><EmptyState title="تأمین‌کننده‌ای ثبت نشده" description={template.nameFa + " — برای ثبت تأمین‌کننده از دکمه بالا استفاده کنید."} /></div> : null}
          </div>
        )
      ) : null}

      {adjustItem ? <AdjustModal key={adjustItem.id} item={adjustItem} onClose={() => setAdjustItem(null)} /> : null}
      <SupplierModal open={supplierModal} onClose={() => setSupplierModal(false)} />
    </div>
  );
}

function AdjustModal({ item, onClose }: { item: { id: number; name: string; stockQty: number }; onClose: () => void }) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [delta, setDelta] = useState("10");
  const [reason, setReason] = useState("شارژ موجودی انبار");
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.industry.adjustInventory.useMutation({
    onSuccess: (res) => {
      toast.success(`موجودی جدید ثبت شد: ${toFaDigits(res.balanceAfter)} عدد.`);
      void utils.industry.listInventory.invalidate();
      void utils.industry.listCatalog.invalidate();
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={item ? `تغییر موجودی «${item.name}»` : "تغییر موجودی"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => item && mut.mutate(tInput({ catalogItemId: item.id, delta: Number(delta), reason }))}>ثبت در انبار</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <p className="text-xs">موجودی فعلی: <strong>{toFaDigits(item?.stockQty ?? 0)}</strong></p>
        <div className="flex flex-wrap gap-2">
          {[1, 5, 10, 50].map((n) => <Button key={n} size="sm" variant="secondary" onClick={() => { setDelta(String(n)); setReason("ورود خرید انبار"); }}>+{toFaDigits(n)} ورود</Button>)}
          {[1, 5].map((n) => <Button key={n} size="sm" variant="outline" onClick={() => { setDelta(String(-n)); setReason("برداشت / مصرف انبار"); }}>-{toFaDigits(n)} خروج</Button>)}
        </div>
        <Field label="مقدار دقیق تغییر (مثبت یا منفی)" required><Input dir="ltr" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} /></Field>
        <Field label="دلیل" required><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function SupplierModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [contactName, setContactName] = useState("");
  const [category, setCategory] = useState("");
  const [leadTime, setLeadTime] = useState(3);
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.industry.createSupplier.useMutation({
    onSuccess: () => {
      toast.success("تأمین‌کننده ثبت شد.");
      void utils.industry.listInventory.invalidate();
      onClose();
      setName(""); setPhone(""); setContactName("");
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت تأمین‌کننده جدید"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => { setErr(null); mut.mutate(tInput({ name, phone, contactName: contactName || undefined, category: category || undefined, leadTimeDays: leadTime })); }}>ثبت</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <Field label="نام شرکت / تأمین‌کننده" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="شماره تماس" required><Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="021... یا 0912..." /></Field>
        <Field label="نام رابط"><Input value={contactName} onChange={(e) => setContactName(e.target.value)} /></Field>
        <Field label="دسته کالا"><Input value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
        <Field label="مدت زمان تأمین (روز)"><Input type="number" min={0} value={leadTime} onChange={(e) => setLeadTime(Number(e.target.value))} /></Field>
      </div>
    </Modal>
  );
}

export function LoyaltyView() {
  const { tInput, can, template } = useWorkspace();
  const utils = trpc.useUtils();
  const [q, setQ] = useState("");
  const [adjustTarget, setAdjustTarget] = useState<CustomerRow | null>(null);
  const [drawerId, setDrawerId] = useState<number | null>(null);

  const query = trpc.crm.listCustomers.useQuery(tInput({ q: q || undefined, limit: 300 }), { retry: false });
  const rows = useMemo(() => [...(query.data?.rows ?? [])].sort((a, b) => b.loyaltyPoints - a.loyaltyPoints), [query.data]);
  const totalPoints = rows.reduce((s, c) => s + c.loyaltyPoints, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="باشگاه مشتریان و امتیاز وفاداری"
        description={`مدیریت امتیاز وفاداری ${template.audienceLabel}؛ تغییرات دستی با ثبت دلیل و تاریخچه انجام می‌شوند.`}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="brand-card p-4"><p className="text-xs text-[var(--text-secondary)]">اعضای دارای امتیاز</p><p className="mt-2 text-2xl font-black">{toFaDigits(rows.filter((r) => r.loyaltyPoints > 0).length)}</p></div>
        <div className="brand-card p-4"><p className="text-xs text-[var(--text-secondary)]">مجموع امتیازهای فعال</p><p className="mt-2 text-2xl font-black text-[var(--accent-primary)]">{toFaDigits(totalPoints)}</p></div>
        <div className="brand-card p-4"><p className="text-xs text-[var(--text-secondary)]">میانگین امتیاز هر مشتری</p><p className="mt-2 text-2xl font-black">{toFaDigits(rows.length ? Math.round(totalPoints / rows.length) : 0)}</p></div>
      </div>
      <div className="max-w-xs"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی مشتری..." /></div>
      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <DataTable
          rows={rows}
          columns={[
            { key: "name", header: "مشتری", render: (c) => <button type="button" className="font-bold hover:text-[var(--accent-primary)]" onClick={() => setDrawerId(c.id)}>{c.name}</button> },
            { key: "phone", header: "موبایل", render: (c) => <span dir="ltr">{toFaDigits(c.phone)}</span>, hideOnMobileCard: true },
            { key: "points", header: "امتیاز وفاداری", render: (c) => <Badge tone="purple">{toFaDigits(c.loyaltyPoints)} امتیاز</Badge> },
            {
              key: "act",
              header: "عملیات",
              render: (c) => can("crm.manage") ? <Button size="sm" variant="outline" onClick={() => setAdjustTarget(c)}>تغییر امتیاز</Button> : null,
            },
          ]}
        />
      )}
      {adjustTarget ? <LoyaltyAdjustModal key={adjustTarget.id} customer={adjustTarget} onClose={() => { setAdjustTarget(null); void utils.crm.listCustomers.invalidate(); }} /> : null}
      <Customer360Drawer customerId={drawerId} onClose={() => setDrawerId(null)} />
    </div>
  );
}

function LoyaltyAdjustModal({ customer, onClose }: { customer: CustomerRow; onClose: () => void }) {
  const { tInput } = useWorkspace();
  const [delta, setDelta] = useState("100");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.industry.adjustLoyalty.useMutation({
    onSuccess: (res) => { emitMutationResult(res); toast.success("امتیاز وفاداری به‌روزرسانی شد."); onClose(); },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={`امتیاز وفاداری — ${customer?.name || ""}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => { setErr(null); if (customer) mut.mutate(tInput({ customerId: customer.id, pointsDelta: Number(delta), reason })); }}>ثبت تغییر</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <Field label="تغییر امتیاز (+ یا -)" required><Input dir="ltr" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} /></Field>
        <Field label="دلیل (الزامی)" required><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثلاً جایزه خرید سوم" /></Field>
      </div>
    </Modal>
  );
}

export function PromotionsView() {
  const { tInput, can } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const [modal, setModal] = useState(false);
  const [todayKey] = useState(() => tehranDateKey());

  const query = trpc.industry.listPromotions.useQuery(tInput(), { retry: false });

  return (
    <div className="space-y-5">
      <PageHeader
        title="تخفیف، پروموشن و کمپین‌ها"
        description="کدهای تخفیف و جشنواره‌های فروش با تاریخ انقضای دقیق شمسی."
        actions={can("catalog.manage") ? <Button onClick={() => setModal(true)}><Plus className="ml-1 h-4 w-4" /> کمپین جدید</Button> : undefined}
      />
      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(query.data ?? []).map((p) => {
            const expired = p.endsAt ? tehranDateKey(p.endsAt) < todayKey : false;
            return (
              <div key={p.id} className="brand-card p-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-[var(--bg-muted)] px-3 py-1 font-mono text-sm font-black text-[var(--accent-primary)]" dir="ltr">{p.code}</span>
                  <Badge tone={expired ? "neutral" : p.isActive ? "green" : "amber"}>{expired ? "منقضی" : p.isActive ? "فعال" : "غیرفعال"}</Badge>
                </div>
                <h3 className="mt-3 font-bold">{p.title}</h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {p.kind === "percent" || p.discountPercent > 0 ? `تخفیف ${toFaDigits(p.discountPercent)} درصدی` : `تخفیف ${money(p.discountAmount)}`}
                </p>
                <div className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                  <p>استفاده‌شده: {toFaDigits(p.usedCount)} از {p.maxUses ? toFaDigits(p.maxUses) : "نامحدود"}</p>
                  {p.minOrderAmount > 0 ? <p>حداقل مبلغ سفارش: {money(p.minOrderAmount)}</p> : null}
                  <p>اعتبار تا: {formatJalaliDate(p.endsAt)}</p>
                </div>
              </div>
            );
          })}
          {!query.data?.length ? <div className="md:col-span-2 lg:col-span-3"><EmptyState title="کمپینی تعریف نشده" description="با دکمه کمپین جدید اولین کد تخفیف خود را بسازید." /></div> : null}
        </div>
      )}
      <PromotionModal open={modal} onClose={() => setModal(false)} onSaved={() => void utils.industry.listPromotions.invalidate()} />
    </div>
  );
}

function PromotionModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { tInput } = useWorkspace();
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [kind, setKind] = useState("percent");
  const [percent, setPercent] = useState(15);
  const [amount, setAmount] = useState(0);
  const [maxUses, setMaxUses] = useState(100);
  const [minOrder, setMinOrder] = useState(0);
  const [endsKey, setEndsKey] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.industry.createPromotion.useMutation({
    onSuccess: (res) => { emitMutationResult(res); toast.success("کمپین تخفیف ساخته شد."); onSaved(); onClose(); },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ساخت کمپین تخفیف"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button
            loading={mut.isPending}
            onClick={() => {
              setErr(null);
              if (!endsKey) { setErr("تاریخ پایان کمپین را انتخاب کنید."); return; }
              mut.mutate(tInput({ title, code: code.toUpperCase(), kind, discountPercent: kind === "percent" ? percent : 0, discountAmount: kind === "percent" ? 0 : amount, maxUses, minOrderAmount: minOrder, endsAt: toTehranIso(endsKey, "23:59") }));
            }}
          >
            ساخت کمپین
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <Field label="عنوان کمپین" required><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="جشنواره زمستانه" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="کد تخفیف (لاتین)" required><Input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="WINTER20" /></Field>
          <Field label="نوع تخفیف">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="percent">درصدی</option>
              <option value="amount">مبلغ ثابت</option>
            </Select>
          </Field>
          {kind === "percent" ? <Field label="درصد تخفیف"><Input type="number" min={0} max={100} value={percent} onChange={(e) => setPercent(Number(e.target.value))} /></Field> : <Field label="مبلغ تخفیف (تومان)"><MoneyInput value={amount} onChange={setAmount} /></Field>}
          <Field label="حداکثر تعداد استفاده"><Input type="number" min={0} value={maxUses} onChange={(e) => setMaxUses(Number(e.target.value))} /></Field>
          <Field label="حداقل مبلغ سفارش (تومان)"><MoneyInput value={minOrder} onChange={setMinOrder} /></Field>
        </div>
        <Field label="تاریخ پایان اعتبار (شمسی)" required><JalaliDatePicker value={endsKey} onChange={setEndsKey} required /></Field>
      </div>
    </Modal>
  );
}

export function FeedbackView() {
  const { tInput, can } = useWorkspace();
  const utils = trpc.useUtils();
  const [createOpen, setCreateOpen] = useState(false);
  const [replyFor, setReplyFor] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");

  const query = trpc.industry.listFeedback.useQuery(tInput(), { retry: false });
  const replyMut = trpc.industry.respondFeedback.useMutation({
    onSuccess: () => {
      toast.success("پاسخ شما ثبت شد.");
      setReplyFor(null);
      setReplyText("");
      void utils.industry.listFeedback.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const items = query.data ?? [];
  const avg = items.length ? (items.reduce((s, f) => s + f.rating, 0) / items.length).toFixed(1) : "0";

  return (
    <div className="space-y-5">
      <PageHeader
        title="نظرات و رضایت مشتریان"
        description="پایش امتیاز رضایت و پاسخ‌گویی به بازخوردها برای بهبود کیفیت خدمات."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> ثبت نظر مشتری</Button>}
      />

      <div className="brand-card flex flex-wrap items-center gap-6 p-4">
        <div>
          <p className="text-xs text-[var(--text-secondary)]">میانگین رضایت</p>
          <p className="text-2xl font-black text-[var(--accent-primary)]">{toFaDigits(avg)} از ۵</p>
        </div>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star key={s} className={`h-5 w-5 ${items.length && Number(avg) >= s - 0.25 ? "fill-amber-400 text-amber-400" : "text-[var(--border-color)]"}`} />
          ))}
        </div>
        <p className="text-xs text-[var(--text-secondary)]">تعداد کل نظرات: <strong>{toFaDigits(items.length)}</strong></p>
      </div>

      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((f) => (
            <div key={f.id} className="brand-card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <p className="font-bold">{f.customerName || "مشتری"}</p>
                <div className="flex" dir="ltr">
                  {[1, 2, 3, 4, 5].map((s) => <Star key={s} className={`h-4 w-4 ${s <= f.rating ? "fill-amber-400 text-amber-400" : "text-[var(--border-color)]"}`} />)}
                </div>
              </div>
              <p className="text-xs leading-relaxed">{f.comment}</p>
              {f.response ? (
                <div className="rounded-xl bg-[var(--accent-soft)]/40 p-3 text-xs">
                  <p className="font-bold text-[var(--accent-on-soft)]">پاسخ کسب‌وکار:</p>
                  <p className="mt-1">{f.response}</p>
                </div>
              ) : null}
              <div className="flex items-center justify-between text-[11px] text-[var(--text-faint)]">
                <span>{formatJalaliDate(f.createdAt)} • کانال: {f.channel}</span>
                {can("crm.manage") ? (
                  <Button size="sm" variant="outline" onClick={() => { setReplyFor(f.id); setReplyText(f.response || ""); }}>
                    {f.response ? "ویرایش پاسخ" : "ثبت پاسخ"}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
          {!items.length ? <div className="md:col-span-2"><EmptyState title="نظری ثبت نشده است" description="نظرات ثبت‌شده مشتریان اینجا نمایش داده می‌شوند." /></div> : null}
        </div>
      )}

      <Modal
        open={replyFor !== null}
        onClose={() => setReplyFor(null)}
        title="پاسخ به نظر مشتری"
        footer={
          <>
            <Button variant="outline" onClick={() => setReplyFor(null)}>انصراف</Button>
            <Button loading={replyMut.isPending} onClick={() => replyFor && replyMut.mutate(tInput({ feedbackId: replyFor, response: replyText }))}>ارسال پاسخ</Button>
          </>
        }
      >
        <Textarea rows={3} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="با تشکر از بازخورد شما..." />
      </Modal>

      <FeedbackCreateModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}

function FeedbackCreateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [customerName, setCustomerName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.industry.createFeedback.useMutation({
    onSuccess: () => {
      toast.success("نظر ثبت شد.");
      void utils.industry.listFeedback.invalidate();
      onClose();
      setComment(""); setCustomerName("");
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت بازخورد مشتری"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => { setErr(null); mut.mutate(tInput({ customerName: customerName || undefined, rating, comment })); }}>ثبت نظر</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <Field label="نام مشتری"><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></Field>
        <Field label="امتیاز رضایت">
          <Select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{toFaDigits(n)} ستاره</option>)}
          </Select>
        </Field>
        <Field label="متن نظر" required><Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
