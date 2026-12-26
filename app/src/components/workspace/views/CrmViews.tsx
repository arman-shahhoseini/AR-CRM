import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { Download, Plus, Search, Upload, UserPlus, Sparkles, Phone, Building2, Tag, Clock } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useCurrency } from "@/lib/i18n";
import { formatJalaliDate, formatJalaliDateTime, formatNumberFa, tehranDateKey, toFaDigits, toTehranIso } from "@/lib/format";
import { downloadCsv, friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import { SEGMENT_LABELS } from "@contracts/constants";
import type { CustomFieldDef } from "@contracts/domain";
import {
  Badge,
  Button,
  DataTable,
  Drawer,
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
import { JalaliDatePicker, MoneyInput } from "@/components/pickers";
import { FileAttachments, CustomFieldsInputs, StatusBadge, queryErrorView, validateRequiredCustomFields } from "@/components/ModulePrimitives";
import type { CustomerRow, DealRow } from "@/lib/router-types";

type SegmentKey = "all" | "vip" | "loyal" | "new" | "at_risk" | "lead";

export function CustomersView() {
  const { tInput, can, template, org } = useWorkspace();
  const { money } = useCurrency();
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [segment, setSegment] = useState<SegmentKey>("all");
  const [sort, setSort] = useState<"newest" | "spend" | "name" | "followup">("newest");
  const [mineOnly, setMineOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const openParam = searchParams.get("open");
    if (openParam && Number(openParam) > 0) setSelectedId(Number(openParam));
  }, [searchParams]);

  const listQuery = trpc.crm.listCustomers.useQuery(
    tInput({ q: debouncedQ || undefined, segment, sort, mineOnly, limit: 200 }),
    { retry: false },
  );
  const exportQuery = trpc.crm.exportCustomers.useQuery(tInput(), { enabled: false });

  const closeDrawer = () => {
    setSelectedId(null);
    if (searchParams.get("open")) {
      const next = new URLSearchParams(searchParams);
      next.delete("open");
      setSearchParams(next, { replace: true });
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await exportQuery.refetch();
      const rows = res.data || [];
      downloadCsv(
        `customers-${org.slug}.csv`,
        ["نام", "موبایل", "ایمیل", "شرکت", "شهر", "سگمنت", "منبع", "مبلغ خرید (تومان)", "یادداشت"],
        rows.map((r) => [r.name, r.phone, r.email || "", r.company || "", r.city || "", SEGMENT_LABELS[r.segment] || r.segment, r.source || "", r.totalSpend ?? "", r.notes || ""]),
      );
      toast.success(`${toFaDigits(rows.length)} رکورد مشتری خروجی گرفته شد.`);
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setExporting(false);
    }
  };

  const columns: DataColumn<CustomerRow>[] = [
    {
      key: "name",
      header: "نام مشتری",
      render: (c) => (
        <div>
          <p className="font-bold">{c.name}</p>
          <p className="text-xs text-[var(--text-faint)]">{c.code}{c.company ? ` • ${c.company}` : ""}</p>
        </div>
      ),
    },
    { key: "phone", header: "موبایل", render: (c) => <span dir="ltr" className="font-medium">{toFaDigits(c.phone)}</span> },
    { key: "segment", header: "سگمنت", render: (c) => <Badge tone={c.segment === "vip" ? "purple" : c.segment === "at_risk" ? "red" : "neutral"}>{SEGMENT_LABELS[c.segment] || c.segment}</Badge> },
    {
      key: "spend",
      header: "مجموع خرید",
      render: (c) => (c.spendMasked ? <span className="text-xs text-[var(--text-faint)]">محدودشده</span> : <span>{money(c.totalSpend)}</span>),
    },
    {
      key: "follow",
      header: "پیگیری بعدی",
      render: (c) => (c.nextFollowUpAt ? <span className="text-xs">{formatJalaliDate(c.nextFollowUpAt)}</span> : <span className="text-xs text-[var(--text-faint)]">—</span>),
      hideOnMobileCard: true,
    },
    {
      key: "actions",
      header: "عملیات",
      render: (c) => (
        <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="outline" onClick={() => setSelectedId(c.id)}>پروفایل ۳۶۰°</Button>
          {can("crm.manage") ? (
            <Button size="sm" variant="ghost" onClick={() => { setEditing(c); setFormOpen(true); }}>ویرایش</Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${template.audienceLabel}`}
        description="مدیریت یکپارچه مشتریان، سابقه تعاملات، تگ‌ها و پیگیری‌ها — تمام داده‌ها از سازمان شما خوانده می‌شوند."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" loading={exporting} onClick={() => void handleExport()}>
              <Download className="ml-1.5 h-4 w-4" /> خروجی CSV
            </Button>
            {can("crm.manage") ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                  <Upload className="ml-1.5 h-4 w-4" /> ورود CSV
                </Button>
                <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true); }}>
                  <Plus className="ml-1 h-4 w-4" /> مشتری جدید
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <div className="brand-card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[200px] flex-1">
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">جست‌وجو (نام، موبایل، شرکت)</label>
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی فارسی..." className="pr-9" />
          </div>
        </div>
        <div className="w-40">
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">سگمنت</label>
          <Select value={segment} onChange={(e) => setSegment(e.target.value as SegmentKey)}>
            <option value="all">همه سگمنت‌ها</option>
            <option value="vip">VIP</option>
            <option value="loyal">وفادار</option>
            <option value="new">جدید</option>
            <option value="at_risk">در معرض ریزش</option>
            <option value="lead">سرنخ فروش</option>
          </Select>
        </div>
        <div className="w-40">
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">مرتب‌سازی</label>
          <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="newest">جدیدترین</option>
            <option value="spend">بیشترین خرید</option>
            <option value="name">الفبایی</option>
            <option value="followup">نزدیک‌ترین پیگیری</option>
          </Select>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-xs font-medium">
          <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="h-4 w-4 accent-[var(--accent-primary)]" />
          فقط مشتریان من
        </label>
      </div>

      <p className="text-xs text-[var(--text-secondary)]">
        {listQuery.data ? <>تعداد رکوردها: <strong>{formatNumberFa(listQuery.data.total)}</strong></> : "در حال بارگذاری..."}
      </p>

      {listQuery.isLoading ? (
        <PageLoading />
      ) : listQuery.isError ? (
        queryErrorView(listQuery.error, () => void listQuery.refetch())
      ) : (
        <DataTable
          columns={columns}
          rows={listQuery.data?.rows ?? []}
          onRowClick={(c) => setSelectedId(c.id)}
          empty={
            <EmptyState
              title="مشتری‌ای پیدا نشد"
              description="فیلترهای جست‌وجو را تغییر دهید یا اولین مشتری خود را ثبت کنید."
              actionLabel={can("crm.manage") ? "ثبت مشتری جدید" : undefined}
              onAction={can("crm.manage") ? () => { setEditing(null); setFormOpen(true); } : undefined}
            />
          }
        />
      )}

      <CustomerFormModal open={formOpen} onClose={() => setFormOpen(false)} customer={editing} />
      <CsvImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <Customer360Drawer customerId={selectedId} onClose={closeDrawer} onEdit={(c) => { setEditing(c); setFormOpen(true); }} />
    </div>
  );
}

type CustomerFormModalProps = {
  open: boolean;
  onClose: () => void;
  customer?: CustomerRow | null;
  onSaved?: (id: number) => void;
};

export function CustomerFormModal(props: CustomerFormModalProps) {
  if (!props.open) return null;
  return <CustomerFormModalInner key={props.customer?.id ?? "new"} {...props} />;
}

function CustomerFormModalInner({
  open,
  onClose,
  customer,
  onSaved,
}: CustomerFormModalProps) {
  const { tInput, org, membersDirectory } = useWorkspace();
  const utils = trpc.useUtils();
  const customDefs = useMemo(() => ((org.customFields ?? []) as CustomFieldDef[]).filter((d) => d.entity === "customer"), [org.customFields]);

  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [company, setCompany] = useState(customer?.company ?? "");
  const [city, setCity] = useState(customer?.city ?? "");
  const [segment, setSegment] = useState<SegmentKey>((customer?.segment as SegmentKey) || "new");
  const [source, setSource] = useState(customer?.source ?? "");
  const [tagsText, setTagsText] = useState(Array.isArray(customer?.tags) ? (customer.tags as string[]).join("، ") : "");
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [followKey, setFollowKey] = useState(() => customer?.nextFollowUpAt ? tehranDateKey(customer.nextFollowUpAt) : "");
  const [assigned, setAssigned] = useState(customer?.assignedToMemberId ? String(customer.assignedToMemberId) : "");
  const [customData, setCustomData] = useState<Record<string, unknown>>(((customer?.customData as Record<string, unknown> | null) ?? {}) || {});
  const [err, setErr] = useState<string | null>(null);

  const saveMut = trpc.crm.createCustomer.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("مشتری با موفقیت ثبت شد.");
      void utils.crm.invalidate();
      void utils.analytics.invalidate();
      onClose();
      if (res.id && onSaved) onSaved(res.id);
    },
    onError: (e) => setErr(friendlyError(e)),
  });
  const updateMut = trpc.crm.updateCustomer.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("اطلاعات مشتری به‌روزرسانی شد.");
      void utils.crm.invalidate();
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const submit = () => {
    setErr(null);
    const cfErr = validateRequiredCustomFields(customDefs, customData);
    if (cfErr) { setErr(cfErr); return; }
    if (name.trim().length < 2) { setErr("نام مشتری حداقل ۲ حرف است."); return; }
    if (phone.trim().length < 8) { setErr("شماره موبایل معتبر وارد کنید."); return; }
    const tags = tagsText.split(/[،,]/).map((s) => s.trim()).filter(Boolean);
    if (customer) {
      updateMut.mutate(
        tInput({
          customerId: customer.id,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          company: company.trim(),
          city: city.trim(),
          segment,
          source: source.trim(),
          tags,
          notes,
          nextFollowUpAt: followKey ? toTehranIso(followKey, "10:00") : null,
          assignedToMemberId: assigned ? Number(assigned) : null,
          customData,
        }),
      );
    } else {
      saveMut.mutate(
        tInput({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          company: company.trim(),
          city: city.trim(),
          segment,
          source: source.trim(),
          tags,
          notes,
          nextFollowUpAt: followKey ? toTehranIso(followKey, "10:00") : null,
          assignedToMemberId: assigned ? Number(assigned) : undefined,
          customData,
        }),
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={customer ? "ویرایش اطلاعات مشتری" : "ثبت مشتری جدید"}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button onClick={submit} loading={saveMut.isPending || updateMut.isPending}>ذخیره مشتری</Button>
        </>
      }
    >
      <div className="space-y-4">
        {err ? <ErrorBanner message={err} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="نام و نام خانوادگی" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="شماره موبایل" required>
            <Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09123456789" />
          </Field>
          <Field label="ایمیل (اختیاری)">
            <Input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="شرکت / سازمان">
            <Input value={company} onChange={(e) => setCompany(e.target.value)} />
          </Field>
          <Field label="شهر">
            <Input value={city} onChange={(e) => setCity(e.target.value)} />
          </Field>
          <Field label="سگمنت">
            <Select value={segment} onChange={(e) => setSegment(e.target.value as SegmentKey)}>
              <option value="new">مشتری جدید</option>
              <option value="vip">VIP</option>
              <option value="loyal">وفادار</option>
              <option value="at_risk">در معرض ریزش</option>
              <option value="lead">سرنخ فروش</option>
            </Select>
          </Field>
          <Field label="منبع آشنایی">
            <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="مثلاً اینستاگرام، معرفی..." />
          </Field>
          <Field label="مسئول پیگیری">
            <Select value={assigned} onChange={(e) => setAssigned(e.target.value)}>
              <option value="">بدون مسئول / خودم</option>
              {membersDirectory.map((m) => (
                <option key={m.id} value={m.id}>{m.displayName}</option>
              ))}
            </Select>
          </Field>
          <Field label="تگ‌ها (با ویرگول جدا کنید)">
            <Input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="وفادار، خرید عمده" />
          </Field>
          <Field label="تاریخ پیگیری بعدی">
            <JalaliDatePicker value={followKey} onChange={setFollowKey} />
          </Field>
        </div>
        <Field label="یادداشت">
          <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <CustomFieldsInputs defs={customDefs} values={customData} onChange={setCustomData} />
      </div>
    </Modal>
  );
}

export function Customer360Drawer({
  customerId,
  onClose,
  onEdit,
}: {
  customerId: number | null;
  onClose: () => void;
  onEdit?: (c: CustomerRow) => void;
}) {
  const { tInput, can, org, template, isPublicDemo } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const [tab, setTab] = useState("timeline");
  const [actType, setActType] = useState("call");
  const [actBody, setActBody] = useState("");
  const [actOutcome, setActOutcome] = useState("");
  const [notesDraftState, setNotesDraftState] = useState<{ forId: number; v: string } | null>(null);
  const [followDraftState, setFollowDraftState] = useState<{ forId: number; v: string } | null>(null);
  const [pointsDelta, setPointsDelta] = useState("");
  const [pointsReason, setPointsReason] = useState("");
  const [dealModal, setDealModal] = useState(false);

  const query = trpc.crm.customer360.useQuery(tInput({ customerId: customerId ?? 0 }), {
    enabled: customerId !== null,
    retry: false,
  });

  const notesDraft = notesDraftState && notesDraftState.forId === customerId ? notesDraftState.v : (query.data?.customer.notes ?? "");
  const followDraft = followDraftState && followDraftState.forId === customerId ? followDraftState.v : (query.data?.customer.nextFollowUpAt ? tehranDateKey(query.data.customer.nextFollowUpAt) : "");
  const setNotesDraft = (v: string) => { if (customerId !== null) setNotesDraftState({ forId: customerId, v }); };
  const setFollowDraft = (v: string) => { if (customerId !== null) setFollowDraftState({ forId: customerId, v }); };

  const refresh360 = () => {
    void utils.crm.customer360.invalidate();
    void utils.crm.listCustomers.invalidate();
    void utils.crm.listActivities.invalidate();
  };

  const actMut = trpc.crm.createActivity.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("پیگیری ثبت شد.");
      setActBody("");
      setActOutcome("");
      refresh360();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const updateCustMut = trpc.crm.updateCustomer.useMutation({
    onSuccess: () => {
      toast.success("اطلاعات مشتری ذخیره شد.");
      refresh360();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const loyaltyMut = trpc.industry.adjustLoyalty.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("امتیاز وفاداری به‌روزرسانی شد.");
      setPointsDelta("");
      setPointsReason("");
      refresh360();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const convertMut = trpc.crm.convertLead.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("سرنخ به مشتری فعال تبدیل شد.");
      refresh360();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const c = query.data?.customer;
  const customDefs = ((org.customFields ?? []) as CustomFieldDef[]).filter((d) => d.entity === "customer");

  return (
    <>
      <Drawer
        open={customerId !== null}
        onClose={onClose}
        title={c ? c.name : "پروفایل مشتری"}
        subtitle={c ? `${c.code} • ${SEGMENT_LABELS[c.segment] || c.segment}` : undefined}
        footer={
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              {c?.segment === "lead" && can("crm.manage") ? (
                <Button size="sm" onClick={() => convertMut.mutate(tInput({ customerId: c.id }))} loading={convertMut.isPending}>
                  <Sparkles className="ml-1 h-3.5 w-3.5" /> تبدیل سرنخ به مشتری
                </Button>
              ) : null}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose}>بستن</Button>
              {c && can("crm.manage") && onEdit ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    onEdit({ ...c, spendMasked: false } as CustomerRow);
                  }}
                >
                  ویرایش کامل
                </Button>
              ) : null}
            </div>
          </div>
        }
      >
        {query.isLoading ? (
          <PageLoading />
        ) : query.isError ? (
          queryErrorView(query.error, () => void query.refetch())
        ) : c && query.data ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl bg-[var(--bg-muted)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">موبایل</p>
                <a href={`tel:${c.phone}`} className="mt-1 flex min-h-8 items-center gap-1 text-sm font-bold text-[var(--accent-primary)]" dir="ltr">
                  <Phone className="h-3.5 w-3.5" /> {toFaDigits(c.phone)}
                </a>
              </div>
              <div className="rounded-xl bg-[var(--bg-muted)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">مجموع خرید</p>
                <p className="mt-1 text-sm font-bold">{can("orders.view") ? money(c.totalSpend) : "محدودشده"}</p>
              </div>
              <div className="rounded-xl bg-[var(--bg-muted)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">بازدید / امتیاز</p>
                <p className="mt-1 text-sm font-bold">{toFaDigits(c.visitCount)} بار • {toFaDigits(c.loyaltyPoints)} امتیاز</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
              {c.company ? <span className="flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> {c.company}</span> : null}
              {c.city ? <span>شهر: {c.city}</span> : null}
              {Array.isArray(c.tags) && c.tags.length > 0 ? (
                <span className="flex flex-wrap items-center gap-1">
                  <Tag className="h-3.5 w-3.5" />
                  {(c.tags as string[]).map((t) => <Badge key={t} tone="neutral">{t}</Badge>)}
                </span>
              ) : null}
            </div>

            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { key: "timeline", label: "خط زمانی", count: query.data.activities.length },
                { key: "details", label: "جزئیات و یادداشت" },
                { key: "orders", label: "سفارش‌ها", count: query.data.orders.length },
                { key: "deals", label: "معاملات", count: query.data.deals.length },
                { key: "bookings", label: "نوبت‌ها", count: query.data.bookings.length },
                { key: "tasks", label: "وظایف", count: query.data.tasks.length },
                { key: "loyalty", label: "باشگاه" },
                { key: "files", label: "فایل‌ها" },
                { key: "custom", label: "فیلدهای اختصاصی" },
              ].filter((t) => !(t.key === "deals" && !can("deals.view")) && !(t.key === "orders" && !can("orders.view")) && !(t.key === "bookings" && !can("bookings.view")))}
            />

            {tab === "timeline" ? (
              <div className="space-y-4">
                {can("crm.manage") ? (
                  <div className="space-y-2.5 rounded-2xl border border-[var(--border-color)] p-3.5">
                    <p className="text-xs font-bold">ثبت تعامل جدید</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Select value={actType} onChange={(e) => setActType(e.target.value)}>
                        <option value="call">تماس تلفنی</option>
                        <option value="sms">پیامک</option>
                        <option value="meeting">جلسه حضوری</option>
                        <option value="note">یادداشت داخلی</option>
                        <option value="email">ایمیل</option>
                      </Select>
                      <Input value={actOutcome} onChange={(e) => setActOutcome(e.target.value)} placeholder="نتیجه (مثلاً وعده خرید)" />
                    </div>
                    <Textarea rows={2} value={actBody} onChange={(e) => setActBody(e.target.value)} placeholder="شرح گفت‌وگو یا پیگیری..." />
                    <Button
                      size="sm"
                      disabled={actBody.trim().length < 2}
                      loading={actMut.isPending}
                      onClick={() =>
                        actMut.mutate(
                          tInput({
                            type: actType,
                            title:
                              ({ call: "تماس تلفنی", sms: "ارسال پیامک", meeting: "جلسه با مشتری", note: "یادداشت", email: "ایمیل" } as Record<string, string>)[actType] || "تعامل با مشتری",
                            body: actBody,
                            outcome: actOutcome || undefined,
                            customerId: c.id,
                          }),
                        )
                      }
                    >
                      ثبت در خط زمانی
                    </Button>
                  </div>
                ) : null}

                <ol className="relative space-y-3 border-r-2 border-[var(--border-color)] pr-4">
                  {query.data.activities.length ? (
                    query.data.activities.map((a) => (
                      <li key={a.id} className="relative">
                        <span className="absolute -right-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--accent-primary)]" />
                        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-bold">{a.title}</p>
                            <span className="text-[10px] text-[var(--text-faint)]">{formatJalaliDateTime(a.createdAt)}</span>
                          </div>
                          {a.body ? <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{a.body}</p> : null}
                          {a.outcome ? <Badge className="mt-2" tone="blue">{a.outcome}</Badge> : null}
                        </div>
                      </li>
                    ))
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)]">هنوز تعاملی ثبت نشده است.</p>
                  )}
                </ol>
              </div>
            ) : null}

            {tab === "details" ? (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 text-xs text-[var(--text-secondary)]">
                  <p>ایمیل: <strong className="text-[var(--text-primary)]" dir="ltr">{c.email || "—"}</strong></p>
                  <p>استان: <strong className="text-[var(--text-primary)]">{c.province || "—"}</strong></p>
                  <p>منبع: <strong className="text-[var(--text-primary)]">{c.source || "—"}</strong></p>
                  <p>تاریخ عضویت: <strong className="text-[var(--text-primary)]">{formatJalaliDate(c.createdAt)}</strong></p>
                </div>
                {can("crm.manage") ? (
                  <>
                    <Field label="یادداشت داخلی مشتری">
                      <Textarea rows={3} value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} />
                    </Field>
                    <Button size="sm" variant="secondary" onClick={() => updateCustMut.mutate(tInput({ customerId: c.id, notes: notesDraft }))} loading={updateCustMut.isPending}>
                      ذخیره یادداشت
                    </Button>
                    <div className="border-t border-[var(--border-color)] pt-3">
                      <Field label="زمان پیگیری بعدی">
                        <JalaliDatePicker value={followDraft} onChange={setFollowDraft} />
                      </Field>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="mt-2"
                        onClick={() =>
                          updateCustMut.mutate(
                            tInput({ customerId: c.id, nextFollowUpAt: followDraft ? toTehranIso(followDraft, "10:00") : null }),
                          )
                        }
                      >
                        <Clock className="ml-1 h-3.5 w-3.5" /> ثبت زمان پیگیری
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">{c.notes || "یادداشتی ثبت نشده است."}</p>
                )}
              </div>
            ) : null}

            {tab === "orders" ? (
              <SimpleRecordList
                items={query.data.orders.map((o) => ({
                  id: o.id,
                  title: `سفارش #${o.id} — ${money(o.total)}`,
                  sub: formatJalaliDateTime(o.createdAt),
                  status: o.status,
                }))}
                emptyLabel="سفارشی برای این مشتری ثبت نشده."
              />
            ) : null}

            {tab === "deals" ? (
              <div className="space-y-3">
                {can("deals.manage") ? (
                  <Button size="sm" onClick={() => setDealModal(true)}>+ معامله جدید برای این مشتری</Button>
                ) : null}
                <SimpleRecordList
                  items={query.data.deals.map((d) => ({ id: d.id, title: `${d.title} — ${money(d.value)}`, sub: `مرحله: ${d.stage}`, status: d.stage }))}
                  emptyLabel="معامله‌ای ثبت نشده."
                />
              </div>
            ) : null}

            {tab === "bookings" ? (
              <SimpleRecordList
                items={query.data.bookings.map((b) => ({ id: b.id, title: `${template.bookingNoun} — ${formatJalaliDateTime(b.scheduledAt)}`, sub: b.resourceLabel || "", status: b.status }))}
                emptyLabel="نوبتی ثبت نشده."
              />
            ) : null}

            {tab === "tasks" ? (
              <SimpleRecordList
                items={query.data.tasks.map((t) => ({ id: t.id, title: t.title, sub: `سررسید: ${formatJalaliDate(t.dueAt)}`, status: t.status }))}
                emptyLabel="وظیفه‌ای ثبت نشده."
              />
            ) : null}

            {tab === "loyalty" ? (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[var(--accent-soft)] p-4 text-center">
                  <p className="text-xs text-[var(--accent-on-soft)]">امتیاز باشگاه مشتریان</p>
                  <p className="mt-1 text-2xl font-black text-[var(--accent-on-soft)]">{formatNumberFa(c.loyaltyPoints)}</p>
                </div>
                {can("crm.manage") ? (
                  <div className="space-y-2 rounded-xl border border-[var(--border-color)] p-3">
                    <Field label="تغییر امتیاز (+ افزایش / - کاهش)">
                      <Input dir="ltr" type="number" value={pointsDelta} onChange={(e) => setPointsDelta(e.target.value)} placeholder="100" />
                    </Field>
                    <Field label="دلیل تغییر" required>
                      <Input value={pointsReason} onChange={(e) => setPointsReason(e.target.value)} placeholder="مثلاً هدیه تولد" />
                    </Field>
                    <Button
                      size="sm"
                      disabled={!pointsDelta || pointsReason.trim().length < 2}
                      loading={loyaltyMut.isPending}
                      onClick={() =>
                        loyaltyMut.mutate(tInput({ customerId: c.id, pointsDelta: Number(pointsDelta), reason: pointsReason }))
                      }
                    >
                      ثبت تغییر امتیاز
                    </Button>
                  </div>
                ) : null}
                {query.data.loyalty && query.data.loyalty.length > 0 ? (
                  <div>
                    <p className="mb-2 text-xs font-bold">تاریخچه تراکنش امتیازها</p>
                    <ul className="space-y-1.5">
                      {query.data.loyalty.map((lt) => (
                        <li key={lt.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-xs">
                          <span>{lt.reason}</span>
                          <span className={lt.pointsDelta >= 0 ? "font-bold text-[var(--success)]" : "font-bold text-[var(--danger)]"}>
                            {lt.pointsDelta >= 0 ? "+" : ""}{toFaDigits(lt.pointsDelta)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}

            {tab === "files" ? <FileAttachments customerId={c.id} /> : null}

            {tab === "custom" ? (
              customDefs.length ? (
                <CustomDataEditor
                  key={c.id}
                  defs={customDefs}
                  initial={((c.customData as Record<string, unknown> | null) ?? {}) || {}}
                  disabled={!can("crm.manage") || isPublicDemo}
                  onSave={(cd) => updateCustMut.mutate(tInput({ customerId: c.id, customData: cd }))}
                  saving={updateCustMut.isPending}
                />
              ) : (
                <EmptyState title="فیلد اختصاصی تعریف نشده است" description="از بخش تنظیمات ← سفارشی‌سازی می‌توانید فیلدهای اختصاصی مشتری بسازید." />
              )
            ) : null}
          </div>
        ) : null}
      </Drawer>
      {c ? <QuickDealModal open={dealModal} onClose={() => setDealModal(false)} customerId={c.id} customerName={c.name} /> : null}
    </>
  );
}

function CustomDataEditor({
  defs,
  initial,
  disabled,
  onSave,
  saving,
}: {
  defs: CustomFieldDef[];
  initial: Record<string, unknown>;
  disabled?: boolean;
  onSave: (v: Record<string, unknown>) => void;
  saving?: boolean;
}) {
  const [vals, setVals] = useState(initial);
  return (
    <div className="space-y-3">
      <CustomFieldsInputs defs={defs} values={vals} onChange={setVals} />
      {!disabled ? (
        <Button size="sm" onClick={() => onSave(vals)} loading={saving}>ذخیره فیلدهای اختصاصی</Button>
      ) : null}
    </div>
  );
}

function SimpleRecordList({ items, emptyLabel }: { items: Array<{ id: number; title: string; sub: string; status: string }>; emptyLabel: string }) {
  if (!items.length) return <p className="py-6 text-center text-xs text-[var(--text-secondary)]">{emptyLabel}</p>;
  return (
    <ul className="space-y-2">
      {items.map((it) => (
        <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] p-3">
          <div>
            <p className="text-xs font-bold">{it.title}</p>
            {it.sub ? <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{it.sub}</p> : null}
          </div>
          <StatusBadge status={it.status} />
        </li>
      ))}
    </ul>
  );
}


function parseCsvText(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cur.push(field); field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      cur.push(field); field = "";
      if (cur.some((c) => c.trim() !== "")) rows.push(cur);
      cur = [];
    } else {
      field += ch;
    }
  }
  if (field.length || cur.length) {
    cur.push(field);
    if (cur.some((c) => c.trim() !== "")) rows.push(cur);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => { obj[h] = (r[idx] ?? "").trim(); });
    return obj;
  });
}

function CsvImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, string>>>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [updateExisting, setUpdateExisting] = useState(false);
  const [summary, setSummary] = useState<{ inserted?: number; updated?: number; skipped?: number; errors?: Array<{ row: number; reason: string }>; message?: string } | null>(null);
  const [parseErr, setParseErr] = useState<string | null>(null);

  const guessField = (h: string) => {
    const l = h.toLowerCase();
    if (l.includes("نام") || l.includes("name")) return "name";
    if (l.includes("موبایل") || l.includes("تلفن") || l.includes("phone") || l.includes("mobile")) return "phone";
    if (l.includes("ایمیل") || l.includes("email")) return "email";
    if (l.includes("شرکت") || l.includes("company")) return "company";
    if (l.includes("شهر") || l.includes("city")) return "city";
    if (l.includes("یادداشت") || l.includes("note")) return "notes";
    if (l.includes("سگمنت") || l.includes("segment")) return "segment";
    return "";
  };

  const handleFile = (file: File | undefined) => {
    setParseErr(null);
    setSummary(null);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCsvText(String(reader.result || ""));
      if (!parsed.length) {
        setParseErr("فایل CSV خالی است یا فقط سطر عنوان دارد (کدگذاری UTF-8).");
        return;
      }
      const hs = Object.keys(parsed[0]);
      setHeaders(hs);
      setRows(parsed.slice(0, 1000));
      const m: Record<string, string> = {};
      hs.forEach((h) => { m[h] = guessField(h); });
      setMapping(m);
    };
    reader.onerror = () => setParseErr("خواندن فایل CSV ناموفق بود.");
    reader.readAsText(file, "utf-8");
  };

  const mut = trpc.crm.importCsv.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      setSummary(res as typeof summary);
      void utils.crm.invalidate();
      void utils.analytics.invalidate();
    },
    onError: (e) => setParseErr(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ورود گروهی مشتریان از فایل CSV"
      subtitle="فرمت UTF-8 با سطر عنوان؛ حداکثر ۱٬۰۰۰ رکورد در هر بار"
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>بستن</Button>
          {rows.length > 0 && !summary ? (
            <Button loading={mut.isPending} onClick={() => mut.mutate(tInput({ rows, mapping, updateExisting }))}>
              شروع ورود {toFaDigits(rows.length)} رکورد
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs text-[var(--text-secondary)]">
          <p className="font-bold text-[var(--text-primary)]">ستون‌های پشتیبانی‌شده: نام، موبایل، ایمیل، شرکت، شهر، یادداشت، سگمنت</p>
          <p className="mt-1">شماره موبایل باید معتبر (۰۹...) باشد. شماره‌های تکراری طبق تنظیم زیر رد یا به‌روزرسانی می‌شوند.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={(e) => handleFile(e.target.files?.[0])}
            className="block min-h-11 text-xs file:ml-3 file:rounded-xl file:border-0 file:bg-[var(--accent-primary)] file:px-4 file:py-2.5 file:text-xs file:font-bold file:text-white"
          />
          <Button size="sm" variant="ghost" onClick={() => downloadCsv("sample-customers.csv", ["نام", "موبایل", "شهر"], [["سارا احمدی", "09123456789", "تهران"]])}>
            دانلود فایل نمونه
          </Button>
        </div>
        {parseErr ? <ErrorBanner message={parseErr} /> : null}
        {headers.length > 0 && rows.length > 0 ? (
          <>
            <p className="text-xs font-bold">تطبیق ستون‌های فایل با فیلدهای پارامیس:</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {headers.map((h) => (
                <div key={h} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] px-3 py-2 text-xs">
                  <span className="font-medium">{h}</span>
                  <Select value={mapping[h] || ""} onChange={(e) => setMapping({ ...mapping, [h]: e.target.value })} className="min-h-10 w-36 text-xs">
                    <option value="">(نادیده گرفتن)</option>
                    <option value="name">نام مشتری *</option>
                    <option value="phone">موبایل *</option>
                    <option value="email">ایمیل</option>
                    <option value="company">شرکت</option>
                    <option value="city">شهر</option>
                    <option value="notes">یادداشت</option>
                    <option value="segment">سگمنت</option>
                  </Select>
                </div>
              ))}
            </div>
            <label className="flex min-h-11 items-center gap-2 text-xs font-medium">
              <input type="checkbox" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} className="h-4 w-4 accent-[var(--accent-primary)]" />
              اگر شماره موبایل قبلاً ثبت شده است، اطلاعات مشتری موجود به‌روزرسانی شود
            </label>
          </>
        ) : null}
        {summary ? (
          <div className="space-y-2 rounded-xl border border-[var(--border-color)] p-3 text-xs">
            <p className="font-bold text-[var(--success)]">
              نتیجه ورود فایل: {toFaDigits(summary.inserted ?? 0)} افزوده‌شده، {toFaDigits(summary.updated ?? 0)} به‌روزرسانی‌شده، {toFaDigits(summary.skipped ?? 0)} تکراری/ردشده.
            </p>
            {summary.errors && summary.errors.length > 0 ? (
              <ul className="max-h-40 list-disc space-y-1 overflow-y-auto pr-4 text-[var(--danger)]">
                {summary.errors.slice(0, 20).map((er, i) => (
                  <li key={i}>سطر {toFaDigits(er.row)}: {er.reason}</li>
                ))}
              </ul>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => { setRows([]); setHeaders([]); setSummary(null); }}>
              ورود فایل دیگر
            </Button>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

export function LeadsView() {
  const { tInput, can } = useWorkspace();
  const utils = trpc.useUtils();
  const [q, setQ] = useState("");
  const [modal, setModal] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const listQuery = trpc.crm.listCustomers.useQuery(tInput({ segment: "lead", q: q || undefined, limit: 200 }), { retry: false });
  const convertMut = trpc.crm.convertLead.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("سرنخ با موفقیت به مشتری تبدیل شد.");
      void utils.crm.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const rows = listQuery.data?.rows ?? [];
  const columns: DataColumn<CustomerRow>[] = [
    { key: "name", header: "نام سرنخ", render: (c) => <div><p className="font-bold">{c.name}</p>{c.company ? <p className="text-xs text-[var(--text-secondary)]">{c.company}</p> : null}</div> },
    { key: "phone", header: "موبایل", render: (c) => <span dir="ltr">{toFaDigits(c.phone)}</span> },
    { key: "source", header: "منبع", render: (c) => c.source || "—", hideOnMobileCard: true },
    { key: "created", header: "تاریخ ثبت", render: (c) => formatJalaliDate(c.createdAt), hideOnMobileCard: true },
    {
      key: "actions",
      header: "عملیات",
      render: (c) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="outline" onClick={() => setSelectedId(c.id)}>جزئیات</Button>
          {can("crm.manage") || can("deals.manage") ? (
            <Button size="sm" loading={convertMut.isPending} onClick={() => convertMut.mutate(tInput({ customerId: c.id }))}>
              تبدیل به مشتری
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="سرنخ‌های فروش (Leads)"
        description="سرنخ‌های ورودی را ثبت، پیگیری و به مشتریان واقعی یا معاملات تبدیل کنید."
        actions={can("deals.manage") || can("crm.manage") ? <Button onClick={() => setModal(true)}><UserPlus className="ml-1 h-4 w-4" /> ثبت سرنخ جدید</Button> : undefined}
      />
      <div className="max-w-sm">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی سرنخ..." />
      </div>
      {listQuery.isLoading ? <PageLoading /> : listQuery.isError ? queryErrorView(listQuery.error, () => void listQuery.refetch()) : (
        <DataTable
          columns={columns}
          rows={rows}
          onRowClick={(c) => setSelectedId(c.id)}
          empty={<EmptyState title="سرنخی ثبت نشده است" description="با دکمه ثبت سرنخ جدید شروع کنید." actionLabel={can("deals.manage") ? "ثبت سرنخ" : undefined} onAction={() => setModal(true)} />}
        />
      )}
      <LeadCreateModal open={modal} onClose={() => setModal(false)} />
      <Customer360Drawer customerId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}

function LeadCreateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [value, setValue] = useState(0);
  const [source, setSource] = useState("سایت و فرم تماس");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.crm.createLead.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("سرنخ جدید ثبت شد.");
      void utils.crm.invalidate();
      onClose();
      setName(""); setPhone(""); setCompany(""); setValue(0); setNotes("");
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت سرنخ فروش جدید"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => { setErr(null); mut.mutate(tInput({ name, phone, company: company || undefined, estimatedValue: value, source: source || undefined, notes: notes || undefined })); }}>ثبت سرنخ</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <Field label="نام سرنخ" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="شماره موبایل" required><Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09123456789" /></Field>
        <Field label="شرکت"><Input value={company} onChange={(e) => setCompany(e.target.value)} /></Field>
        <Field label="ارزش تخمینی معامله (تومان)"><MoneyInput value={value} onChange={setValue} /></Field>
        <Field label="منبع"><Input value={source} onChange={(e) => setSource(e.target.value)} /></Field>
        <Field label="یادداشت"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export function DealsView() {
  const { tInput, can, org, template, membersDirectory } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<"kanban" | "list">("kanban");
  const [q, setQ] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [lostTarget, setLostTarget] = useState<{ deal: DealRow; stage: string } | null>(null);
  const [lostReason, setLostReason] = useState("");
  const [dragId, setDragId] = useState<number | null>(null);
  const [stageFilter, setStageFilter] = useState("all");

  const stages = org.pipelineStages?.length ? org.pipelineStages : template.pipelineStages;

  const listQuery = trpc.crm.listDeals.useQuery(tInput({ q: q || undefined }), { retry: false });

  const moveMut = trpc.crm.moveDeal.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("مرحله معامله تغییر کرد.");
      setLostTarget(null);
      setLostReason("");
      void utils.crm.listDeals.invalidate();
      void utils.crm.listActivities.invalidate();
      void utils.analytics.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const requestMove = (deal: DealRow, nextStage: string) => {
    if (nextStage === deal.stage) return;
    if (nextStage === "lost") {
      setLostTarget({ deal, stage: nextStage });
      setLostReason("");
      return;
    }
    moveMut.mutate(tInput({ dealId: deal.id, stage: nextStage }));
  };

  const deals = listQuery.data ?? [];
  const filtered = stageFilter === "all" ? deals : deals.filter((d) => d.stage === stageFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        title="قیف فروش و معاملات"
        description="معاملات را بین مراحل بکشید یا از فهرست تغییر مرحله (مناسب موبایل و صفحه‌کلید) استفاده کنید."
        badge={<Badge tone="purple">{formatNumberFa(deals.length)} معامله</Badge>}
        actions={
          <div className="flex flex-wrap gap-2">
            <Tabs
              items={[{ key: "kanban", label: "برد کانبان" }, { key: "list", label: "فهرست" }]}
              value={mode}
              onChange={(v) => setMode(v as "kanban" | "list")}
            />
            {can("deals.manage") ? (
              <Button onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> معامله جدید</Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی عنوان معامله..." className="max-w-xs" />
        {mode === "list" ? (
          <Select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="max-w-xs">
            <option value="all">همه مراحل</option>
            {stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
        ) : null}
      </div>

      {listQuery.isLoading ? (
        <PageLoading />
      ) : listQuery.isError ? (
        queryErrorView(listQuery.error, () => void listQuery.refetch())
      ) : mode === "kanban" ? (
        <div className="flex gap-3 overflow-x-auto pb-4" dir="rtl">
          {stages.map((st) => {
            const items = deals.filter((d) => d.stage === st.key);
            const sum = items.reduce((s, d) => s + d.value, 0);
            return (
              <div
                key={st.key}
                onDragOver={(e) => { if (dragId !== null) e.preventDefault(); }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId !== null) {
                    const d = deals.find((x) => x.id === dragId);
                    if (d) requestMove(d, st.key);
                    setDragId(null);
                  }
                }}
                className="flex w-[275px] shrink-0 flex-col rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)]/60 p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: st.color }} />
                    <h3 className="text-xs font-bold">{st.label}</h3>
                  </div>
                  <Badge tone="neutral">{toFaDigits(items.length)}</Badge>
                </div>
                <p className="mb-3 text-[11px] text-[var(--text-secondary)]">{money(sum)}</p>
                <div className="space-y-2.5">
                  {items.map((d) => (
                    <div
                      key={d.id}
                      draggable={can("deals.manage")}
                      onDragStart={() => setDragId(d.id)}
                      onDragEnd={() => setDragId(null)}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 shadow-sm"
                    >
                      <p className="text-xs font-bold leading-relaxed">{d.title}</p>
                      {d.customerName ? <p className="mt-1 text-[11px] text-[var(--text-secondary)]">مشتری: {d.customerName}</p> : null}
                      <p className="mt-2 text-xs font-black text-[var(--accent-primary)]">{money(d.value)}</p>
                      {d.lostReason ? <p className="mt-1 text-[10px] text-[var(--danger)]">علت از دست رفتن: {d.lostReason}</p> : null}
                      {d.expectedCloseAt ? <p className="mt-1 text-[10px] text-[var(--text-faint)]">بستن مورد انتظار: {formatJalaliDate(d.expectedCloseAt)}</p> : null}
                      {can("deals.manage") ? (
                        <div className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--border-color)] pt-2">
                          <span className="text-[10px] text-[var(--text-faint)]">انتقال به:</span>
                          <Select
                            value={d.stage}
                            onChange={(e) => requestMove(d, e.target.value)}
                            className="min-h-10 flex-1 text-xs"
                            aria-label={`تغییر مرحله ${d.title}`}
                          >
                            {stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                          </Select>
                        </div>
                      ) : null}
                    </div>
                  ))}
                  {!items.length ? <p className="py-6 text-center text-[11px] text-[var(--text-faint)]">معامله‌ای در این مرحله نیست</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <DataTable
          rows={filtered}
          columns={[
            { key: "title", header: "عنوان معامله", render: (d) => <div><p className="font-bold">{d.title}</p>{d.customerName ? <p className="text-xs text-[var(--text-secondary)]">{d.customerName}</p> : null}</div> },
            { key: "value", header: "ارزش", render: (d) => money(d.value) },
            {
              key: "stage",
              header: "مرحله",
              render: (d) =>
                can("deals.manage") ? (
                  <Select value={d.stage} onChange={(e) => requestMove(d, e.target.value)} className="min-h-10 w-40 text-xs" aria-label="مرحله معامله">
                    {stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </Select>
                ) : (
                  <Badge tone="blue">{stages.find((s) => s.key === d.stage)?.label || d.stage}</Badge>
                ),
            },
            { key: "close", header: "بستن مورد انتظار", render: (d) => (d.expectedCloseAt ? formatJalaliDate(d.expectedCloseAt) : "—"), hideOnMobileCard: true },
          ]}
        />
      )}

      <CreateDealModal open={createOpen} onClose={() => setCreateOpen(false)} stages={stages} membersDirectory={membersDirectory} />

      <Modal
        open={lostTarget !== null}
        onClose={() => setLostTarget(null)}
        title="ثبت علت از دست رفتن معامله"
        footer={
          <>
            <Button variant="outline" onClick={() => setLostTarget(null)}>انصراف</Button>
            <Button
              variant="danger"
              loading={moveMut.isPending}
              onClick={() => {
                if (!lostTarget) return;
                moveMut.mutate(tInput({ dealId: lostTarget.deal.id, stage: "lost", lostReason: lostReason || "عدم توافق" }));
              }}
            >
              ثبت معامله ناموفق
            </Button>
          </>
        }
      >
        <p className="mb-3 text-xs text-[var(--text-secondary)]">تحلیل علت باخت معامله به تیم فروش کمک می‌کند نرخ تبدیل را بهبود بدهد.</p>
        <Field label="علت اصلی (قیمت، تأخیر، رقبا و...)" required>
          <Textarea rows={3} value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder="مثلاً شرایط قیمت با بودجه مشتری هماهنگ نبود" />
        </Field>
      </Modal>
    </div>
  );
}

function CreateDealModal({
  open,
  onClose,
  stages,
  membersDirectory,
}: {
  open: boolean;
  onClose: () => void;
  stages: Array<{ key: string; label: string; color: string; probability: number }>;
  membersDirectory: Array<{ id: number; displayName: string }>;
}) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [title, setTitle] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [value, setValue] = useState(0);
  const [stage, setStage] = useState(stages[0]?.key || "lead");
  const [probDraft, setProbDraft] = useState<number | null>(null);
  const probability = probDraft ?? (stages.find((s) => s.key === stage)?.probability ?? stages[0]?.probability ?? 20);
  const [closeKey, setCloseKey] = useState("");
  const [assignee, setAssignee] = useState("");
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const custQuery = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: open });


  const mut = trpc.crm.createDeal.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("معامله جدید ساخته شد.");
      void utils.crm.listDeals.invalidate();
      void utils.analytics.invalidate();
      onClose();
      setTitle(""); setValue(0); setNotes("");
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ساخت معامله جدید"
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button
            loading={mut.isPending}
            onClick={() => {
              setErr(null);
              mut.mutate(
                tInput({
                  title,
                  customerId: customerId ? Number(customerId) : null,
                  value,
                  stage,
                  probability,
                  expectedCloseAt: closeKey ? toTehranIso(closeKey, "17:00") : null,
                  assignedToMemberId: assignee ? Number(assignee) : undefined,
                  source: source || undefined,
                  notes: notes || undefined,
                }),
              );
            }}
          >
            ثبت معامله
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <Field label="عنوان معامله" required><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً خرید بسته خدماتی سالانه" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="مشتری مرتبط">
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">انتخاب مشتری...</option>
              {(custQuery.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({toFaDigits(c.phone)})</option>)}
            </Select>
          </Field>
          <Field label="ارزش معامله (تومان)" required><MoneyInput value={value} onChange={setValue} /></Field>
          <Field label="مرحله قیف">
            <Select value={stage} onChange={(e) => { setStage(e.target.value); setProbDraft(null); }}>
              {stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </Select>
          </Field>
          <Field label="احتمال موفقیت (٪)">
            <Input type="number" min={0} max={100} value={probability} onChange={(e) => setProbDraft(Math.max(0, Math.min(100, Number(e.target.value))))} />
          </Field>
          <Field label="تاریخ بستن مورد انتظار">
            <JalaliDatePicker value={closeKey} onChange={setCloseKey} />
          </Field>
          <Field label="مسئول فروش">
            <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">خودم</option>
              {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
            </Select>
          </Field>
          <Field label="منبع معامله"><Input value={source} onChange={(e) => setSource(e.target.value)} /></Field>
        </div>
        <Field label="یادداشت"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function QuickDealModal(props: { open: boolean; onClose: () => void; customerId: number; customerName: string }) {
  if (!props.open) return null;
  return <QuickDealModalInner key={props.customerId} {...props} />;
}

function QuickDealModalInner({ open, onClose, customerId, customerName }: { open: boolean; onClose: () => void; customerId: number; customerName: string }) {
  const { tInput, template } = useWorkspace();
  const utils = trpc.useUtils();
  const [title, setTitle] = useState(`معامله ${customerName}`);
  const [value, setValue] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.crm.createDeal.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("معامله ثبت شد.");
      void utils.crm.listDeals.invalidate();
      void utils.crm.customer360.invalidate();
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="معامله جدید برای مشتری"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => mut.mutate(tInput({ title, value, customerId, stage: template.pipelineStages[0]?.key || "lead" }))}>ثبت</Button>
        </>
      }
    >
      {err ? <div className="mb-3"><ErrorBanner message={err} /></div> : null}
      <Field label="عنوان" required><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="ارزش (تومان)" required className="mt-3"><MoneyInput value={value} onChange={setValue} /></Field>
    </Modal>
  );
}
