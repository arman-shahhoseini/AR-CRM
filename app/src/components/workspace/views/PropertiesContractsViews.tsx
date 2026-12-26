import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Search, Sparkles, MapPin, Percent, FileText, CheckCircle2 } from "lucide-react";
import type { ModuleDef } from "@contracts/domain";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useCurrency } from "@/lib/i18n";
import { formatJalaliDate, toEnDigits, toFaDigits, toTehranIso } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import {
  Badge,
  Button,
  DataTable,
  Drawer,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  Select,
  StatCard,
  Tabs,
  Textarea,
  type DataColumn,
} from "@/components/common";
import { JalaliDatePicker, MoneyInput } from "@/components/pickers";
import { PermissionGate, StatusBadge, queryErrorView } from "@/components/ModulePrimitives";
import type { ContractRow, CustomerRow, PropertyRow } from "@/lib/router-types";
import { asArr } from "@/lib/loose";

const PROPERTY_STATUS_LABELS: Record<string, string> = {
  available: "آماده معامله",
  reserved: "رزرو شده",
  sold: "فروخته شده",
  rented: "اجاره داده شده",
  archived: "بایگانی",
};

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  apartment: "آپارتمان",
  villa: "ویلا",
  commercial: "مغازه / تجاری",
  office: "دفتر کار / اداری",
  land: "زمین",
  warehouse: "انبار / صنعتی",
};

function PropertyFormModal(props: { open: boolean; onClose: () => void; onSaved: () => void }) {
  if (!props.open) return null;
  return <PropertyFormModalInner {...props} />;
}

function PropertyFormModalInner({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { tInput } = useWorkspace();
  const { currency } = useCurrency();
  const [title, setTitle] = useState("");
  const [propertyType, setPropertyType] = useState("apartment");
  const [transactionType, setTransactionType] = useState<"sale" | "rent">("sale");
  const [city, setCity] = useState("تهران");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const [areaSqm, setAreaSqm] = useState(100);
  const [rooms, setRooms] = useState(2);
  const [yearBuilt, setYearBuilt] = useState(1402);
  const [floor, setFloor] = useState("");
  const [price, setPrice] = useState(0);
  const [deposit, setDeposit] = useState(0);
  const [rent, setRent] = useState(0);
  const [amenitiesText, setAmenitiesText] = useState("");
  const [description, setDescription] = useState("");

  const mut = trpc.industry.createProperty.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("فایل ملکی ثبت شد.");
      onSaved();
      onClose();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function submit() {
    if (title.trim().length < 3) return toast.error("عنوان فایل باید حداقل ۳ حرف باشد.");
    if (!district.trim()) return toast.error("محله الزامی است.");
    if (areaSqm < 10) return toast.error("متراژ باید حداقل ۱۰ متر باشد.");
    if (yearBuilt < 1300 || yearBuilt > 1450) return toast.error("سال ساخت باید بین ۱۳۰۰ تا ۱۴۵۰ باشد.");
    if (transactionType === "sale" && price <= 0) return toast.error("قیمت فروش باید بیشتر از صفر باشد.");
    if (transactionType === "rent" && deposit <= 0 && rent <= 0) return toast.error("برای اجاره حداقل مبلغ رهن یا اجاره را وارد کنید.");
    mut.mutate(
      tInput({
        title: title.trim(),
        propertyType,
        transactionType,
        city: city.trim() || "تهران",
        district: district.trim(),
        address: address.trim() || undefined,
        areaSqm: Math.round(areaSqm),
        rooms: Math.round(rooms),
        yearBuilt: Math.round(yearBuilt),
        floor: floor.trim() ? Number(toEnDigits(floor)) || undefined : undefined,
        price: transactionType === "sale" ? price : 0,
        deposit: transactionType === "rent" ? deposit : 0,
        rent: transactionType === "rent" ? rent : 0,
        amenities: amenitiesText.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
        description: description.trim() || undefined,
      }),
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت فایل ملکی جدید"
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={submit}>ثبت فایل</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="عنوان فایل" required className="sm:col-span-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً آپارتمان ۱۲۰ متری نورگیر جنوبی سعادت‌آباد" />
        </Field>
        <Field label="نوع ملک">
          <Select value={propertyType} onChange={(e) => setPropertyType(e.target.value)}>
            {Object.entries(PROPERTY_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="نوع معامله">
          <Select value={transactionType} onChange={(e) => setTransactionType(e.target.value as "sale" | "rent")}>
            <option value="sale">فروش</option>
            <option value="rent">رهن و اجاره</option>
          </Select>
        </Field>
        <Field label="شهر">
          <Input value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
        <Field label="محله" required>
          <Input value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="مثلاً سعادت‌آباد" />
        </Field>
        <Field label="متراژ (متر مربع)" required>
          <Input type="number" min={10} value={areaSqm} onChange={(e) => setAreaSqm(Number(e.target.value))} />
        </Field>
        <Field label="تعداد اتاق">
          <Input type="number" min={0} value={rooms} onChange={(e) => setRooms(Number(e.target.value))} />
        </Field>
        <Field label="سال ساخت (شمسی)">
          <Input type="number" min={1300} max={1450} value={yearBuilt} onChange={(e) => setYearBuilt(Number(e.target.value))} />
        </Field>
        <Field label="طبقه">
          <Input value={floor} onChange={(e) => setFloor(e.target.value)} placeholder="مثلاً ۳" />
        </Field>
        {transactionType === "sale" ? (
          <Field label={`قیمت فروش (${currency === "IRR" ? "ریال" : "تومان"})`} required className="sm:col-span-2">
            <MoneyInput value={price} onChange={setPrice} />
          </Field>
        ) : (
          <>
            <Field label="ودیعه / رهن">
              <MoneyInput value={deposit} onChange={setDeposit} />
            </Field>
            <Field label="اجاره ماهانه">
              <MoneyInput value={rent} onChange={setRent} />
            </Field>
          </>
        )}
        <Field label="امکانات (با ویرگول جدا کنید)" className="sm:col-span-2">
          <Input value={amenitiesText} onChange={(e) => setAmenitiesText(e.target.value)} placeholder="پارکینگ، آسانسور، انباری، بالکن" />
        </Field>
        <Field label="نشانی دقیق" className="sm:col-span-2">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="توضیحات" className="sm:col-span-2">
          <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function SmartMatchModal({
  open,
  onClose,
  properties,
  onOpenProperty,
}: {
  open: boolean;
  onClose: () => void;
  properties: PropertyRow[];
  onOpenProperty: (id: number) => void;
}) {
  const { tInput } = useWorkspace();
  const { money } = useCurrency();
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const customersQ = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: open });
  const matchQ = trpc.industry.matchProperties.useQuery(
    tInput({ customerId: activeId ?? 0 }),
    { enabled: open && !!activeId },
  );

  const propTitle = (id: number) => properties.find((p) => p.id === id)?.title ?? `#${id}`;

  return (
    <Modal open={open} onClose={onClose} title="تطبیق هوشمند فایل با نیاز مشتری" size="lg">
      <div className="space-y-4">
        <p className="text-sm text-[var(--text-secondary)]">
          سیستم بودجه، محله، متراژ و تعداد اتاق‌های خواسته‌شده در پرونده مشتری را با فایل‌های فعال مقایسه می‌کند.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select
            className="flex-1"
            value={customerId ? String(customerId) : ""}
            onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">انتخاب مشتری / متقاضی…</option>
            {((customersQ.data?.rows ?? []) as CustomerRow[]).map((c) => (
              <option key={c.id} value={c.id}>{c.name} {c.phone ? `— ${toFaDigits(c.phone)}` : ""}</option>
            ))}
          </Select>
          <Button disabled={!customerId} loading={matchQ.isFetching} onClick={() => setActiveId(customerId)}>اجرا تطبیق</Button>
        </div>

        {matchQ.data ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs text-[var(--text-secondary)]">
              <p className="font-bold text-[var(--text-primary)]">معیارهای استخراج‌شده از پرونده {matchQ.data.customer?.name}:</p>
              <p className="mt-1 leading-6">
                محله خواسته: {matchQ.data.criteria.reqDistrict || "فرقی نمی‌کند"} • حداقل متراژ: {matchQ.data.criteria.reqArea ? toFaDigits(matchQ.data.criteria.reqArea) + " متر" : "—"} • اتاق: {matchQ.data.criteria.reqRooms ? toFaDigits(matchQ.data.criteria.reqRooms) : "—"}
                {matchQ.data.criteria.reqBudgetMax ? ` • سقف بودجه: ${money(matchQ.data.criteria.reqBudgetMax)}` : ""}
              </p>
            </div>
            {matchQ.data.matches.length === 0 ? (
              <EmptyState title="موردی یافت نشد" description="فایل فعالی در فهرست برای مقایسه وجود ندارد." />
            ) : (
              matchQ.data.matches.map((m) => (
                <div key={m.property.id} className="rounded-xl border border-[var(--border-color)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{m.property.title}</p>
                      <p className="text-xs text-[var(--text-faint)]">{m.property.district} • {toFaDigits(m.property.areaSqm)} متر • {money(m.property.transactionType === "rent" ? m.property.rent : m.property.price)}</p>
                    </div>
                    <Badge tone={m.score >= 70 ? "green" : m.score >= 40 ? "amber" : "neutral"}>{m.fitLabel}</Badge>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <div className="h-full rounded-full bg-[var(--accent-primary)] transition-all" style={{ width: `${Math.min(100, m.score)}%` }} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <ul className="text-xs text-[var(--text-secondary)]">
                      {m.reasons.map((r, i) => <li key={i}>• {r}</li>)}
                    </ul>
                    <Button size="sm" variant="outline" onClick={() => onOpenProperty(m.property.id)}>مشاهده فایل</Button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}
        {!activeId && properties.length === 0 ? (
          <p className="text-xs text-[var(--text-faint)]">نام فایل نمونه: {propTitle(0)}</p>
        ) : null}
      </div>
    </Modal>
  );
}

export function PropertiesView({ moduleDef }: { moduleDef: ModuleDef }) {
  const { tInput, can, refreshContext } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const [q, setQ] = useState("");
  const [transactionType, setTransactionType] = useState(() => {
    const k = moduleDef.viewConfig?.transactionType;
    return k === "sale" || k === "rent" ? k : "all";
  });
  const [status, setStatus] = useState("all");
  const [district, setDistrict] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const query = trpc.industry.listProperties.useQuery(
    tInput({
      transactionType: transactionType === "all" ? undefined : transactionType,
      status: status === "all" ? undefined : status,
      q: q.trim() || undefined,
      district: district.trim() || undefined,
    }),
  );
  const statusMut = trpc.industry.updatePropertyStatus.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت فایل بروزرسانی شد.");
      void utils.industry.listProperties.invalidate();
      void refreshContext();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const rows = useMemo(() => query.data ?? [], [query.data]);
  const districts = useMemo(() => Array.from(new Set(rows.map((p) => p.district).filter((d): d is string => !!d))), [rows]);
  const selected = rows.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        title={moduleDef.labelFa}
        description="مدیریت فایل‌های ملکی، قیمت‌ها و وضعیت معاملات با جستجوی محله و تطبیق نیاز مشتری"
        actions={
          can("properties.manage") ? (
            <>
              <Button variant="outline" onClick={() => setMatchOpen(true)}><Sparkles className="ml-1 h-4 w-4" /> تطبیق هوشمند</Button>
              <Button onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> فایل جدید</Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setMatchOpen(true)}><Sparkles className="ml-1 h-4 w-4" /> تطبیق با مشتری</Button>
          )
        }
      />

      <div className="brand-card grid gap-3 p-3 md:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-[var(--text-faint)]" />
          <Input className="pr-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی عنوان، کد یا نشانی…" />
        </div>
        <Select value={transactionType} onChange={(e) => setTransactionType(e.target.value)}>
          <option value="all">همه معاملات</option>
          <option value="sale">فروش</option>
          <option value="rent">رهن و اجاره</option>
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">همه وضعیت‌ها</option>
          {Object.entries(PROPERTY_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">همه محله‌ها</option>
          {districts.map((d) => <option key={d} value={d}>{d}</option>)}
        </Select>
      </div>

      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : rows.length === 0 ? (
        <EmptyState
          title="فایل ملکی ثبت نشده است"
          description="برای شروع یک فایل فروش یا رهن و اجاره اضافه کنید."
          actionLabel={can("properties.manage") ? "ثبت اولین فایل" : undefined}
          onAction={can("properties.manage") ? () => setCreateOpen(true) : undefined}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => (
            <div key={p.id} className="brand-card brand-card-hover flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-[var(--text-faint)]">{p.code}</span>
                  <h3 className="mt-0.5 font-bold leading-6">{p.title}</h3>
                </div>
                <Badge tone={p.transactionType === "sale" ? "purple" : "blue"}>{p.transactionType === "sale" ? "فروش" : "رهن و اجاره"}</Badge>
              </div>
              <p className="mt-2 flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <MapPin className="h-3.5 w-3.5" /> {p.city}، {p.district} {p.address ? `• ${p.address}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
                <span className="rounded-md bg-[var(--bg-muted)] px-2 py-1">{toFaDigits(p.areaSqm)} متر</span>
                <span className="rounded-md bg-[var(--bg-muted)] px-2 py-1">{toFaDigits(p.rooms)} اتاق</span>
                {p.yearBuilt ? <span className="rounded-md bg-[var(--bg-muted)] px-2 py-1">ساخت {toFaDigits(p.yearBuilt)}</span> : null}
                <span className="rounded-md bg-[var(--bg-muted)] px-2 py-1">{PROPERTY_TYPE_LABELS[p.propertyType] || p.propertyType}</span>
              </div>
              <div className="mt-4 rounded-xl bg-[var(--bg-muted)] p-3">
                {p.transactionType === "sale" ? (
                  <p className="text-base font-black text-[var(--accent-primary)]">{money(p.price)}</p>
                ) : (
                  <div className="space-y-1 text-xs">
                    <p>ودیعه: <strong>{money(p.deposit)}</strong></p>
                    <p>اجاره ماهانه: <strong>{money(p.rent)}</strong></p>
                  </div>
                )}
              </div>
              {asArr<string>(p.amenities).length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {asArr<string>(p.amenities).slice(0, 5).map((a, idx) => (
                    <span key={idx} className="rounded-full border border-[var(--border-color)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">{String(a)}</span>
                  ))}
                </div>
              ) : null}
              <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                <Button size="sm" variant="outline" onClick={() => setSelectedId(p.id)}>جزئیات</Button>
                {can("properties.manage") ? (
                  <Select
                    className="w-36 text-xs"
                    value={p.status}
                    onChange={(e) => statusMut.mutate(tInput({ propertyId: p.id, status: e.target.value as "available" | "reserved" | "sold" | "rented" | "archived" }))}
                  >
                    {Object.entries(PROPERTY_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                ) : (
                  <StatusBadge status={p.status} label={PROPERTY_STATUS_LABELS[p.status]} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <PropertyFormModal open={createOpen} onClose={() => setCreateOpen(false)} onSaved={() => void utils.industry.listProperties.invalidate()} />
      <SmartMatchModal
        open={matchOpen}
        onClose={() => setMatchOpen(false)}
        properties={rows}
        onOpenProperty={(id) => {
          setMatchOpen(false);
          setSelectedId(id);
        }}
      />

      <Drawer open={!!selected} onClose={() => setSelectedId(null)} title={selected?.title || "جزئیات فایل"} subtitle={selected ? `${selected.code} • ${selected.district}` : undefined}>
        {selected ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.status} label={PROPERTY_STATUS_LABELS[selected.status]} />
              <Badge tone="blue">{PROPERTY_TYPE_LABELS[selected.propertyType] || selected.propertyType}</Badge>
              <Badge tone="neutral">{selected.transactionType === "sale" ? "فروش" : "رهن و اجاره"}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-muted)] p-4">
              <div>متراژ: <strong>{toFaDigits(selected.areaSqm)} متر</strong></div>
              <div>تعداد اتاق: <strong>{toFaDigits(selected.rooms)}</strong></div>
              <div>سال ساخت: <strong>{selected.yearBuilt ? toFaDigits(selected.yearBuilt) : "—"}</strong></div>
              <div>طبقه: <strong>{selected.floor ? toFaDigits(selected.floor) : "—"}</strong></div>
              <div className="col-span-2">نشانی: <strong>{selected.city}، {selected.district} {selected.address || ""}</strong></div>
            </div>
            <div className="rounded-xl border border-[var(--border-color)] p-4">
              {selected.transactionType === "sale" ? (
                <p>قیمت کل: <strong className="text-[var(--accent-primary)]">{money(selected.price)}</strong></p>
              ) : (
                <div className="space-y-1">
                  <p>رهن / ودیعه: <strong>{money(selected.deposit)}</strong></p>
                  <p>اجاره ماهانه: <strong>{money(selected.rent)}</strong></p>
                </div>
              )}
            </div>
            {selected.description ? <p className="leading-7 text-[var(--text-secondary)]">{selected.description}</p> : null}
            <div>
              <p className="mb-2 text-xs font-bold text-[var(--text-faint)]">بازدیدها و نوبت‌های ملکی مرتبط</p>
              <PropertyVisitsList propertyId={selected.id} />
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}

function PropertyVisitsList({ propertyId }: { propertyId: number }) {
  const { tInput } = useWorkspace();
  const q = trpc.industry.listBookings.useQuery(tInput({}), { enabled: propertyId > 0 });
  if (q.isLoading) return <p className="text-xs text-[var(--text-faint)]">در حال بارگذاری…</p>;
  if (q.isError) return <p className="text-xs text-[var(--text-faint)]">دسترسی به نوبت‌ها نیست.</p>;
  const rows = (q.data ?? []).filter((b) => b.propertyId === propertyId);
  if (rows.length === 0) return <p className="text-xs text-[var(--text-faint)]">بازدید ثبت‌شده‌ای برای این فایل وجود ندارد.</p>;
  return (
    <ul className="space-y-2">
      {rows.slice(0, 8).map((b) => (
        <li key={b.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-xs">
          <span>{b.customerName} • {formatJalaliDate(b.scheduledAt)}</span>
          <StatusBadge status={b.status} />
        </li>
      ))}
    </ul>
  );
}

function CreateContractModal(props: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  defaultKind: string;
}) {
  if (!props.open) return null;
  return <CreateContractModalInner {...props} />;
}

function CreateContractModalInner(props: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  defaultKind: string;
}) {
  const { open, onClose, onSaved, defaultKind } = props;
  const { tInput, membersDirectory, template } = useWorkspace();
  const { currency } = useCurrency();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState(defaultKind || "service");
  const [customerId, setCustomerId] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [agentMemberId, setAgentMemberId] = useState("");
  const [value, setValue] = useState(0);
  const [ratePercent, setRatePercent] = useState("2.5");
  const [startsAtKey, setStartsAtKey] = useState("");
  const [endsAtKey, setEndsAtKey] = useState("");
  const [notes, setNotes] = useState("");

  const customersQ = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: open });
  const propsQ = trpc.industry.listProperties.useQuery(tInput({}), { enabled: open && !!template.hasProperties });

  const mut = trpc.industry.createContract.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("قرارداد ثبت شد.");
      onSaved();
      onClose();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const rateBps = Math.round((Number(ratePercent) || 0) * 100);
  const commissionPreview = Math.round((value * rateBps) / 10000);

  function submit() {
    if (title.trim().length < 2) return toast.error("عنوان قرارداد الزامی است.");
    if (!agentMemberId) return toast.error("بازاریاب / کارشناس مسئول قرارداد را انتخاب کنید.");
    if (value < 1) return toast.error("مبلغ قرارداد باید بیشتر از صفر باشد.");
    if (!endsAtKey) return toast.error("تاریخ پایان قرارداد را انتخاب کنید.");
    if (rateBps < 0 || rateBps > 10000) return toast.error("نرخ کمیسیون باید بین ۰ تا ۱۰۰ درصد باشد.");
    mut.mutate(
      tInput({
        title: title.trim(),
        kind: kind.trim() || "service",
        customerId: customerId ? Number(customerId) : null,
        propertyId: propertyId ? Number(propertyId) : null,
        agentMemberId: Number(agentMemberId),
        value,
        commissionRate: rateBps,
        startsAt: startsAtKey ? toTehranIso(startsAtKey, "09:00") : undefined,
        endsAt: toTehranIso(endsAtKey, "17:00"),
        notes: notes.trim() || undefined,
      }),
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت قرارداد جدید"
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={submit}>ثبت قرارداد</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="عنوان قرارداد" required className="sm:col-span-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً قرارداد مشاوره سالانه / خرید واحد مسکونی" />
        </Field>
        <Field label="نوع قرارداد">
          <Input value={kind} onChange={(e) => setKind(e.target.value)} placeholder="service / sale / lease" dir="ltr" />
        </Field>
        <Field label="مشتری / طرف قرارداد">
          <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">بدون مشتری مشخص</option>
            {(customersQ.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        {template.hasProperties ? (
          <Field label="فایل ملکی مرتبط">
            <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
              <option value="">بدون فایل ملکی</option>
              {(propsQ.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
            </Select>
          </Field>
        ) : null}
        <Field label="کارشناس / بازاریاب (دریافت‌کننده کمیسیون)" required>
          <Select value={agentMemberId} onChange={(e) => setAgentMemberId(e.target.value)}>
            <option value="">انتخاب عضو تیم…</option>
            {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName} — {m.jobRoleLabel}</option>)}
          </Select>
        </Field>
        <Field label="مبلغ کل قرارداد" required>
          <MoneyInput value={value} onChange={setValue} />
        </Field>
        <Field label="نرخ کمیسیون (٪)" hint="به درصد وارد کنید؛ مثلاً ۲.۵">
          <Input type="number" min={0} max={100} step="0.1" value={ratePercent} onChange={(e) => setRatePercent(e.target.value)} />
        </Field>
        <Field label={`پیش‌نمایش کمیسیون (${currency === "IRR" ? "ریال" : "تومان"})`}>
          <div className="flex min-h-11 items-center rounded-xl bg-[var(--bg-muted)] px-3 font-bold text-[var(--accent-primary)]">{commissionPreview.toLocaleString("fa-IR")}</div>
        </Field>
        <Field label="تاریخ شروع">
          <JalaliDatePicker value={startsAtKey} onChange={setStartsAtKey} />
        </Field>
        <Field label="تاریخ پایان" required>
          <JalaliDatePicker value={endsAtKey} onChange={setEndsAtKey} />
        </Field>
        <Field label="یادداشت" className="sm:col-span-2">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function CommissionsPanel() {
  const { tInput, membersDirectory } = useWorkspace();
  const { money } = useCurrency();
  const summaryQ = trpc.industry.commissionsSummary.useQuery(tInput({}));
  const contractsQ = trpc.industry.listContracts.useQuery(tInput({}));

  if (summaryQ.isLoading) return <PageLoading />;
  if (summaryQ.isError) return queryErrorView(summaryQ.error, () => void summaryQ.refetch());

  const rows = summaryQ.data ?? [];
  const totalCommission = rows.reduce((s, r) => s + r.totalCommission, 0);
  const totalValue = rows.reduce((s, r) => s + r.totalValue, 0);
  const totalCount = rows.reduce((s, r) => s + r.contractCount, 0);
  const nameOf = (id: number | null) => id ? (membersDirectory.find((m) => m.id === id)?.displayName ?? `عضو #${id}`) : "—";
  const activeContracts = (contractsQ.data ?? []).filter((c) => c.status === "active");

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard title="کمیسیون قراردادهای فعال" value={money(totalCommission)} icon={<Percent className="h-5 w-5" />} />
        <StatCard title="ارزش قراردادهای فعال" value={money(totalValue)} icon={<FileText className="h-5 w-5" />} />
        <StatCard title="تعداد قرارداد فعال" value={toFaDigits(totalCount)} icon={<CheckCircle2 className="h-5 w-5" />} />
      </div>
      {rows.length === 0 ? (
        <EmptyState title="هنوز قرارداد فعالی ثبت نشده" description="کمیسیون هر کارشناس پس از ثبت قرارداد فعال اینجا محاسبه می‌شود." />
      ) : (
        <div className="brand-card overflow-hidden p-4">
          <h3 className="mb-3 font-bold">عملکرد کمیسیون کارشناسان (قراردادهای فعال)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="text-xs text-[var(--text-faint)]">
                <tr className="border-b border-[var(--border-color)]">
                  <th className="pb-2">کارشناس</th>
                  <th className="pb-2">تعداد قرارداد</th>
                  <th className="pb-2">ارزش کل</th>
                  <th className="pb-2">کمیسیون</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.memberId} className="border-b border-[var(--border-color)] last:border-0">
                    <td className="py-3 font-medium">{nameOf(r.memberId)}</td>
                    <td className="py-3">{toFaDigits(r.contractCount)}</td>
                    <td className="py-3">{money(r.totalValue)}</td>
                    <td className="py-3 font-bold text-[var(--accent-primary)]">{money(r.totalCommission)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {activeContracts.length > 0 ? (
        <div className="brand-card p-4">
          <h3 className="mb-3 font-bold">قراردادهای فعال</h3>
          <ul className="divide-y divide-[var(--border-color)]">
            {activeContracts.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="font-bold">{c.title}</p>
                  <p className="text-xs text-[var(--text-faint)]">{c.contractNumber} • {nameOf(c.agentMemberId)}</p>
                </div>
                <div className="text-left text-xs">
                  <p>{money(c.value)}</p>
                  <p className="text-[var(--accent-primary)]">کمیسیون: {money(c.commissionAmount)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function ContractsView({ moduleDef }: { moduleDef: ModuleDef }) {
  const { tInput, can } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const isCommissions = moduleDef.viewConfig?.tab === "commissions" || moduleDef.key === "commissions";
  const [tab, setTab] = useState(isCommissions ? "commissions" : "contracts");
  const [status, setStatus] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<ContractRow | null>(null);

  const query = trpc.industry.listContracts.useQuery(tInput({ status: status === "all" ? undefined : status }), { enabled: !isCommissions || tab === "contracts" });
  const customersQ = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: can("crm.view") && tab === "contracts" });
  const updateMut = trpc.industry.updateContractStatus.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت قرارداد تغییر کرد.");
      void utils.industry.listContracts.invalidate();
      void utils.industry.commissionsSummary.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const customerName = (id: number | null) => (customersQ.data?.rows ?? []).find((c) => c.id === id)?.name ?? (id ? `مشتری #${id}` : "—");

  const columns: DataColumn<ContractRow>[] = [
    {
      key: "contractNumber",
      header: "شماره و عنوان",
      render: (c) => (
        <div>
          <p className="font-bold">{c.title}</p>
          <p className="text-xs text-[var(--text-faint)]">{c.contractNumber}</p>
        </div>
      ),
    },
    { key: "customerId", header: "مشتری", render: (c) => customerName(c.customerId) },
    {
      key: "value",
      header: "مبلغ و کمیسیون",
      render: (c) => (
        <div className="text-xs">
          <p className="font-bold">{money(c.value)}</p>
          <p className="text-[var(--accent-primary)]">کمیسیون: {money(c.commissionAmount)}</p>
        </div>
      ),
    },
    {
      key: "endsAt",
      header: "پایان اعتبار",
      render: (c) => <span className="text-xs">{c.endsAt ? formatJalaliDate(c.endsAt) : "—"}</span>,
    },
    { key: "status", header: "وضعیت", render: (c) => <StatusBadge status={c.status} /> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={isCommissions ? "کمیسیون‌ها و قراردادها" : moduleDef.labelFa}
        description={isCommissions ? "گزارش عملکرد کمیسیون کارشناسان و قراردادهای مرتبط" : "مدیریت قراردادهای فروش و خدمات، وضعیت اجرا و کمیسیون‌های تفکیک‌شده"}
        actions={can("contracts.manage") && tab === "contracts" ? <Button onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> قرارداد جدید</Button> : undefined}
      />
      {isCommissions ? (
        <Tabs
          items={[{ key: "commissions", label: "گزارش کمیسیون‌ها" }, { key: "contracts", label: "فهرست قراردادها" }]}
          value={tab}
          onChange={setTab}
        />
      ) : null}

      {tab === "commissions" ? <CommissionsPanel /> : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                ["all", "همه"],
                ["active", "فعال"],
                ["completed", "تکمیل‌شده"],
                ["cancelled", "لغوشده"],
                ["expired", "منقضی"],
              ].map(([k, label]) => (
                <Button key={k} size="sm" variant={status === k ? "primary" : "outline"} onClick={() => setStatus(k)}>{label}</Button>
              ))}
            </div>
          </div>
          {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
            <DataTable columns={columns} rows={query.data ?? []} onRowClick={(c) => setDetail(c)} empty="قراردادی در این وضعیت وجود ندارد." />
          )}
        </>
      )}

      <CreateContractModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          void utils.industry.listContracts.invalidate();
          void utils.industry.commissionsSummary.invalidate();
        }}
        defaultKind="service"
      />

      <Drawer open={!!detail} onClose={() => setDetail(null)} title={detail?.title || "جزئیات قرارداد"} subtitle={detail?.contractNumber}>
        {detail ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detail.status} />
              <Badge tone="neutral">{detail.kind}</Badge>
            </div>
            <div className="space-y-2 rounded-xl bg-[var(--bg-muted)] p-4">
              <p>مشتری: <strong>{customerName(detail.customerId)}</strong></p>
              <p>مبلغ قرارداد: <strong>{money(detail.value)}</strong></p>
              <p>نرخ کمیسیون: <strong>{toFaDigits(detail.commissionRate / 100)}٪</strong></p>
              <p>مبلغ کمیسیون: <strong className="text-[var(--accent-primary)]">{money(detail.commissionAmount)}</strong></p>
              <p>شروع: <strong>{detail.startsAt ? formatJalaliDate(detail.startsAt) : "—"}</strong></p>
              <p>پایان: <strong>{detail.endsAt ? formatJalaliDate(detail.endsAt) : "—"}</strong></p>
            </div>
            {detail.notes ? <p className="text-[var(--text-secondary)]">{detail.notes}</p> : null}
            <PermissionGate allow={can("contracts.manage")}>
              <div className="space-y-2">
                <p className="text-xs font-bold text-[var(--text-faint)]">تغییر وضعیت قرارداد</p>
                <div className="flex flex-wrap gap-2">
                  {(["active", "completed", "cancelled", "expired"] as const).map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant={detail.status === st ? "primary" : "outline"}
                      loading={updateMut.isPending}
                      onClick={() => updateMut.mutate(tInput({ contractId: detail.id, status: st }))}
                    >
                      {st === "active" ? "فعال" : st === "completed" ? "تکمیل‌شده" : st === "cancelled" ? "لغو قرارداد" : "منقضی"}
                    </Button>
                  ))}
                </div>
              </div>
            </PermissionGate>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}