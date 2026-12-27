import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Clock, ShieldCheck, Stethoscope, Truck, PackageCheck, Banknote, LayoutGrid, List as ListIcon } from "lucide-react";
import type { ModuleDef, ProjectFieldDef } from "@contracts/domain";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useCurrency } from "@/lib/i18n";
import { formatJalaliDate, formatJalaliDateTime, toEnDigits, toFaDigits, toTehranIso } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import {
  Badge,
  Button,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  PermissionNotice,
  Select,
  Textarea,
} from "@/components/common";
import { JalaliDatePicker, MoneyInput } from "@/components/pickers";
import { FileAttachments, StatusBadge, queryErrorView } from "@/components/ModulePrimitives";
import type { ProjectRow } from "@/lib/router-types";
import { asArr, asNum, asRec, asStr } from "@/lib/loose";

const PRIORITY_LABELS: Record<string, string> = { low: "کم", medium: "متوسط", high: "بالا", urgent: "فوری" };

function ProjectFieldsForm({
  fields,
  values,
  onChange,
}: {
  fields: ProjectFieldDef[];
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  if (fields.length === 0) return null;
  return (
    <>
      {fields.map((f) => (
        <Field key={f.key} label={f.label}>
          {f.type === "select" ? (
            <Select value={asStr(values[f.key], "")} onChange={(e) => onChange({ ...values, [f.key]: e.target.value })}>
              <option value="">انتخاب کنید…</option>
              {(f.options ?? []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
            </Select>
          ) : f.type === "date" ? (
            <JalaliDatePicker value={asStr(values[f.key], "")} onChange={(v) => onChange({ ...values, [f.key]: v })} />
          ) : f.type === "number" ? (
            <Input
              type="number"
              value={values[f.key] === undefined || values[f.key] === null ? "" : String(values[f.key])}
              onChange={(e) => onChange({ ...values, [f.key]: e.target.value === "" ? "" : Number(toEnDigits(e.target.value)) })}
            />
          ) : (
            <Input value={asStr(values[f.key], "")} onChange={(e) => onChange({ ...values, [f.key]: e.target.value })} />
          )}
        </Field>
      ))}
    </>
  );
}

function TuitionModal({
  open,
  onClose,
  project,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  project: ProjectRow;
  onSaved: () => void;
}) {
  const { tInput } = useWorkspace();
  const [amount, setAmount] = useState(project.budget || 0);
  const [method, setMethod] = useState<"cash" | "card" | "bank" | "online" | "wallet">("card");
  const [idem] = useState(() => crypto.randomUUID());

  const mut = trpc.finance.create.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("پرداخت در تراکنش‌های مالی ثبت شد.");
      onSaved();
      onClose();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت دریافت مالی / شهریه"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => {
            if (amount < 1000) return toast.error("مبلغ باید حداقل ۱۰۰۰ تومان باشد.");
            mut.mutate(
              tInput({
                type: "income",
                title: `دریافت بابت ${project.title}`,
                amount,
                category: "درآمد پروژه‌ها",
                paymentMethod: method,
                status: "paid",
                customerId: project.customerId ?? null,
                notes: `کد پرونده: ${project.code}`,
                idempotencyKey: idem,
              }),
            );
          }}>ثبت تراکنش</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="مبلغ">
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="روش پرداخت">
          <Select value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            <option value="card">کارت بانکی</option>
            <option value="cash">نقدی</option>
            <option value="bank">انتقال بانکی</option>
            <option value="online">پرداخت آنلاین</option>
            <option value="wallet">کیف پول</option>
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

type ProjectDrawerProps = {
  project: ProjectRow | null;
  onClose: () => void;
  canManage: boolean;
  onChanged: () => void;
};

function ProjectDrawer({ project, onClose, canManage, onChanged }: ProjectDrawerProps) {
  if (!project) return null;
  return <ProjectDrawerContent key={project.id} project={project} onClose={onClose} canManage={canManage} onChanged={onChanged} />;
}

function ProjectDrawerContent({
  project,
  onClose,
  canManage,
  onChanged,
}: {
  project: ProjectRow;
  onClose: () => void;
  canManage: boolean;
  onChanged: () => void;
}) {
  const { tInput, can, template, membersDirectory } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const [progress, setProgress] = useState(project.progress);
  const [cost, setCost] = useState(project.cost ?? 0);
  const [attrs, setAttrs] = useState<Record<string, unknown>>(() => asRec(project.attrs));
  const [minutes, setMinutes] = useState(30);
  const [timeNote, setTimeNote] = useState("");
  const [tuitionOpen, setTuitionOpen] = useState(false);

  const updateMut = trpc.industry.updateProject.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("پرونده بروزرسانی شد.");
      onChanged();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const timeMut = trpc.industry.logProjectTime.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("ساعات کاری ثبت شد.");
      setTimeNote("");
      onChanged();
      void utils.industry.listProjects.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const timeLogs = useMemo(() => asArr<Record<string, unknown>>(asRec(project.attrs).timeLogs), [project.attrs]);
  const ownerName = (id: number | null) => membersDirectory.find((m) => m.id === id)?.displayName ?? "—";

  return (
    <>
      <Modal open={!!project} onClose={onClose} title={project?.title || "جزئیات پرونده"} subtitle={project ? `${project.code} • ${project.customerName || "بدون مشتری"}` : undefined} size="lg">
        {project ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={project.status} label={template.projectStatuses.find((s) => s.key === project.status)?.label || project.status} />
              <Badge tone="amber">اولویت: {PRIORITY_LABELS[project.priority] || project.priority}</Badge>
              <span className="text-xs text-[var(--text-faint)]">مسئول: {ownerName(project.ownerMemberId)}</span>
              {project.dueAt ? <span className="text-xs text-[var(--text-faint)]">• موعد: {formatJalaliDate(project.dueAt)}</span> : null}
            </div>

            <div className="grid gap-3 rounded-xl bg-[var(--bg-muted)] p-4 sm:grid-cols-2">
              <div>بودجه: <strong>{money(project.budget)}</strong></div>
              {can("finance.view") || canManage ? <div>هزینه ثبت‌شده: <strong>{money(project.cost)}</strong></div> : null}
              <div className="sm:col-span-2">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span>پیشرفت</span>
                  <span>{toFaDigits(project.progress)}٪</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div className="h-full bg-[var(--accent-primary)]" style={{ width: `${Math.min(100, project.progress)}%` }} />
                </div>
              </div>
            </div>

            {Object.keys(asRec(project.attrs)).filter((k) => k !== "timeLogs").length > 0 ? (
              <div className="rounded-xl border border-[var(--border-color)] p-3 text-xs">
                <p className="mb-2 font-bold">اطلاعات تکمیلی</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(asRec(project.attrs)).filter(([k]) => k !== "timeLogs").map(([k, v]) => {
                    const label = (template.projectFields ?? []).find((f) => f.key === k)?.label || k;
                    return <p key={k}><span className="text-[var(--text-faint)]">{label}:</span> {typeof v === "object" ? JSON.stringify(v) : String(v ?? "—")}</p>;
                  })}
                </div>
              </div>
            ) : null}

            {canManage ? (
              <div className="space-y-3 rounded-xl border border-[var(--border-color)] p-4">
                <p className="text-sm font-bold">ویرایش وضعیت و اطلاعات</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="وضعیت">
                    <Select value={project.status} onChange={(e) => updateMut.mutate(tInput({ projectId: project.id, status: e.target.value }))}>
                      {template.projectStatuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </Select>
                  </Field>
                  <Field label={`پیشرفت (٪): ${toFaDigits(progress)}`}>
                    <div className="flex items-center gap-3">
                      <input type="range" min={0} max={100} step={5} value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="h-11 flex-1 accent-[var(--accent-primary)]" />
                      <Button size="sm" variant="outline" loading={updateMut.isPending} onClick={() => updateMut.mutate(tInput({ projectId: project.id, progress }))}>ثبت</Button>
                    </div>
                  </Field>
                  <Field label="هزینه انجام‌شده">
                    <MoneyInput value={cost} onChange={setCost} />
                  </Field>
                  <ProjectFieldsForm fields={template.projectFields ?? []} values={attrs} onChange={setAttrs} />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  loading={updateMut.isPending}
                  onClick={() => updateMut.mutate(tInput({ projectId: project.id, cost, attrs }))}
                >
                  ذخیره تغییرات فیلدها و هزینه
                </Button>
              </div>
            ) : null}

            {template.projectKind !== "enrollment" && !template.medicalPrivacy ? (
              <div className="rounded-xl border border-[var(--border-color)] p-4">
                <p className="mb-3 flex items-center gap-1.5 text-sm font-bold"><Clock className="h-4 w-4" /> ثبت زمان کاری</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input type="number" min={5} max={1440} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="sm:w-32" placeholder="دقیقه" />
                  <Input value={timeNote} onChange={(e) => setTimeNote(e.target.value)} placeholder="توضیح کار انجام‌شده…" className="flex-1" />
                  <Button
                    variant="outline"
                    loading={timeMut.isPending}
                    onClick={() => {
                      if (minutes < 5 || minutes > 1440) return toast.error("زمان باید بین ۵ تا ۱۴۴۰ دقیقه باشد.");
                      timeMut.mutate(tInput({ projectId: project.id, minutes, note: timeNote.trim() || undefined }));
                    }}
                  >
                    ثبت زمان
                  </Button>
                </div>
                {timeLogs.length > 0 ? (
                  <ul className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                    {timeLogs.slice(-6).reverse().map((log, i) => (
                      <li key={i}>• {toFaDigits(asNum(log.minutes))} دقیقه {log.note ? `— ${String(log.note)}` : ""} {log.at ? `(${formatJalaliDateTime(String(log.at))})` : ""}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {!template.medicalPrivacy ? (
              <FileAttachments projectId={project.id} />
            ) : null}

            <div className="flex flex-wrap justify-between gap-2">
              {can("finance.manage") && project.customerId ? (
                <Button variant="outline" onClick={() => setTuitionOpen(true)}><Banknote className="ml-1 h-4 w-4" /> ثبت دریافت مالی</Button>
              ) : <span />}
              <Button variant="outline" onClick={onClose}>بستن</Button>
            </div>
          </div>
        ) : null}
      </Modal>
      {tuitionOpen ? <TuitionModal open onClose={() => setTuitionOpen(false)} project={project} onSaved={() => void utils.finance.list.invalidate()} /> : null}
    </>
  );
}

function ProjectFormModal(props: {
  open: boolean;
  onClose: () => void;
  canManage: boolean;
  onSaved: () => void;
  isPurchase: boolean;
}) {
  if (!props.open) return null;
  return <ProjectFormModalInner {...props} />;
}

function ProjectFormModalInner(props: {
  open: boolean;
  onClose: () => void;
  canManage: boolean;
  onSaved: () => void;
  isPurchase: boolean;
}) {
  const { open, onClose, canManage, onSaved, isPurchase } = props;
  const { tInput, can, template, membersDirectory } = useWorkspace();
  const catalogQ = trpc.industry.listCatalog.useQuery(tInput({}), { enabled: open && isPurchase && can("inventory.view") });
  const customersQ = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: open && !isPurchase && can("crm.view") });

  const [title, setTitle] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [ownerMemberId, setOwnerMemberId] = useState("");
  const [priority, setPriority] = useState("medium");
  const [budget, setBudget] = useState(0);
  const [cost, setCost] = useState(0);
  const [dueKey, setDueKey] = useState("");
  const [attrs, setAttrs] = useState<Record<string, unknown>>({});
  const [supplierName, setSupplierName] = useState("");
  const [catalogItemId, setCatalogItemId] = useState("");
  const [quantity, setQuantity] = useState(10);
  const [purchaseNote, setPurchaseNote] = useState("");

  const mut = trpc.industry.createProject.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success(isPurchase ? "سفارش خرید ثبت شد." : `${template.projectNoun} ثبت شد.`);
      onSaved();
      onClose();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function submit() {
    if (title.trim().length < 2) return toast.error("عنوان الزامی است (حداقل ۲ حرف).");
    if (isPurchase && !supplierName.trim()) return toast.error("نام تامین‌کننده را وارد کنید.");
    const mergedAttrs: Record<string, unknown> = isPurchase
      ? { supplierName: supplierName.trim(), catalogItemId: catalogItemId ? Number(catalogItemId) : null, quantity, itemsNote: purchaseNote.trim() }
      : attrs;
    mut.mutate(
      tInput({
        title: title.trim(),
        kind: isPurchase ? "purchase_order" : template.projectKind,
        customerId: !isPurchase && customerId ? Number(customerId) : null,
        ownerMemberId: ownerMemberId ? Number(ownerMemberId) : undefined,
        priority,
        budget,
        cost,
        dueAt: dueKey ? toTehranIso(dueKey, "17:00") : undefined,
        attrs: mergedAttrs,
      }),
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isPurchase ? "ثبت سفارش خرید (PO) جدید" : `ثبت ${template.projectNoun} جدید`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} disabled={!canManage} onClick={submit}>ثبت</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={isPurchase ? "عنوان سفارش خرید" : "عنوان"} required className="sm:col-span-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isPurchase ? "مثلاً خرید ماهانه مواد اولیه از تامین‌کننده الف" : undefined} />
        </Field>
        {isPurchase ? (
          <>
            <Field label="تامین‌کننده" required>
              <Input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="نام شرکت یا فروشنده" />
            </Field>
            <Field label="کالای مرتبط در انبار">
              <Select value={catalogItemId} onChange={(e) => setCatalogItemId(e.target.value)}>
                <option value="">بدون اتصال مستقیم به کالا</option>
                {(catalogQ.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} (موجودی: {toFaDigits(c.stockQty ?? 0)})</option>)}
              </Select>
            </Field>
            <Field label="تعداد / مقدار سفارش">
              <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
            </Field>
            <Field label="برآورد مبلغ خرید">
              <MoneyInput value={budget} onChange={setBudget} />
            </Field>
            <Field label="توضیح اقلام / شرایط تحویل" className="sm:col-span-2">
              <Textarea rows={2} value={purchaseNote} onChange={(e) => setPurchaseNote(e.target.value)} />
            </Field>
          </>
        ) : (
          <>
            {can("crm.view") ? (
              <Field label="مشتری مرتبط">
                <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                  <option value="">بدون مشتری</option>
                  {(customersQ.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
            ) : null}
            <Field label="مسئول اجرا">
              <Select value={ownerMemberId} onChange={(e) => setOwnerMemberId(e.target.value)}>
                <option value="">خودم / پیش‌فرض</option>
                {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
              </Select>
            </Field>
            <Field label="اولویت">
              <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                {Object.entries(PRIORITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="بودجه">
              <MoneyInput value={budget} onChange={setBudget} />
            </Field>
            {can("finance.view") ? (
              <Field label="هزینه اولیه">
                <MoneyInput value={cost} onChange={setCost} />
              </Field>
            ) : null}
            <ProjectFieldsForm fields={template.projectFields ?? []} values={attrs} onChange={setAttrs} />
          </>
        )}
        <Field label={isPurchase ? "تاریخ تحویل موردانتظار" : "موعد تحویل"}>
          <JalaliDatePicker value={dueKey} onChange={setDueKey} />
        </Field>
      </div>
    </Modal>
  );
}

function ReceivePurchaseModal(props: { project: ProjectRow | null; onClose: () => void; onDone: () => void }) {
  if (!props.project) return null;
  return <ReceivePurchaseModalInner key={props.project.id} project={props.project} onClose={props.onClose} onDone={props.onDone} />;
}

function ReceivePurchaseModalInner({
  project,
  onClose,
  onDone,
}: {
  project: ProjectRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const attrs = asRec(project.attrs);
  const [catalogItemId, setCatalogItemId] = useState(() => {
    const cid = asNum(attrs.catalogItemId, 0);
    return cid > 0 ? String(cid) : "";
  });
  const [qty, setQty] = useState(() => Math.max(1, asNum(attrs.quantity, 1)));

  const catalogQ = trpc.industry.listCatalog.useQuery(tInput({}));

  const adjMut = trpc.industry.adjustInventory.useMutation();
  const updMut = trpc.industry.updateProject.useMutation();

  async function receive() {
    if (!project) return;
    const itemId = Number(catalogItemId);
    try {
      if (itemId > 0 && qty > 0) {
        await adjMut.mutateAsync(tInput({ catalogItemId: itemId, delta: Math.round(qty), reason: `رسید سفارش خرید ${project.code}` }));
      }
      const res = await updMut.mutateAsync(tInput({ projectId: project.id, progress: 100, attrs: { receivedAt: new Date().toISOString(), receivedQty: qty } }));
      emitMutationResult(res);
      toast.success(itemId > 0 ? "موجودی انبار افزایش یافت و سفارش خرید تکمیل شد." : "سفارش خرید به وضعیت تکمیل‌شده رفت.");
      void utils.industry.listInventory.invalidate();
      void utils.industry.listCatalog.invalidate();
      onDone();
      onClose();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  }

  return (
    <Modal
      open={!!project}
      onClose={onClose}
      title="رسید کالا به انبار"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={adjMut.isPending || updMut.isPending} onClick={() => void receive()}><PackageCheck className="ml-1 h-4 w-4" /> ثبت ورود و تکمیل</Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-[var(--text-secondary)]">سفارش: <strong>{project?.title}</strong> ({project?.code})</p>
        <Field label="کالای ورودی به انبار">
          <Select value={catalogItemId} onChange={(e) => setCatalogItemId(e.target.value)}>
            <option value="">بدون افزایش موجودی انبار (فقط تکمیل سفارش)</option>
            {(catalogQ.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} (موجودی فعلی: {toFaDigits(c.stockQty ?? 0)})</option>)}
          </Select>
        </Field>
        <Field label="تعداد دریافت‌شده">
          <Input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
        </Field>
      </div>
    </Modal>
  );
}

export function ProjectsView({ moduleDef }: { moduleDef: ModuleDef }) {
  const { tInput, can, template } = useWorkspace();
  const { money } = useCurrency();

  const isMedical = moduleDef.viewConfig?.medicalOnly === "1" || (!!template.medicalPrivacy && moduleDef.view === "projects");
  const isPurchase = moduleDef.key === "purchase_orders" || moduleDef.key.includes("purchase");
  const canViewMedical = !isMedical || can("medical.view");
  const canManageProjects = isPurchase
    ? can("inventory.manage")
    : can("projects.manage") || (!!template.medicalPrivacy && can("medical.manage"));

  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [noteType, setNoteType] = useState<"care_followup" | "reception_clinical_handoff" | "post_care_instruction">("care_followup");
  const [noteSummary, setNoteSummary] = useState("");
  const [receiveProject, setReceiveProject] = useState<ProjectRow | null>(null);

  const projectsQ = trpc.industry.listProjects.useQuery(
    tInput({ kind: isPurchase ? "purchase_order" : undefined, status: statusFilter === "all" ? undefined : statusFilter }),
    { enabled: canViewMedical },
  );
  const customersQ = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: can("crm.view") && (isMedical ? can("medical.view") : !isPurchase) });
  const medicalNotesQ = trpc.industry.listMedicalNotes.useQuery(
    tInput({ customerId: selectedPatientId ?? undefined }),
    { enabled: isMedical && can("medical.view") },
  );

  const noteMut = trpc.industry.createMedicalNote.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("یادداشت بالینی محرمانه ثبت شد.");
      setNoteSummary("");
      void medicalNotesQ.refetch();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const rows = useMemo(() => projectsQ.data ?? [], [projectsQ.data]);
  const selectedProject = rows.find((p) => p.id === selectedId) ?? null;
  const statuses = template.projectStatuses;
  const statusLabel = (key: string) => statuses.find((s) => s.key === key)?.label || key;

  function refreshAll() {
    void projectsQ.refetch();
  }

  if (!canViewMedical) {
    return (
      <div className="space-y-4">
        <PageHeader title={moduleDef.labelFa} description="پرونده‌های بالینی و درمانی" />
        <PermissionNotice
          title="حریم خصوصی بالینی کلینیک"
          description="دسترسی به پرونده‌ها و یادداشت‌های درمانی فقط برای پزشکان و نقش‌های دارای مجوز مشاهده پرونده پزشکی (medical.view) مجاز است. حتی مدیران اداری بدون این مجوز نیز به اطلاعات بالینی دسترسی ندارند."
        />
      </div>
    );
  }

  if (isMedical) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={moduleDef.labelFa}
          description="دسترسی محافظت‌شده به پرونده و یادداشت‌های بالینی — ثبت و مشاهده بر اساس مجوز دقیق نقش انجام می‌شود"
          badge={<Badge tone="green"><ShieldCheck className="ml-1 inline h-3.5 w-3.5" /> محافظت‌شده</Badge>}
        />
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="brand-card space-y-4 p-4">
            <h3 className="flex items-center gap-2 font-bold"><Stethoscope className="h-4 w-4 text-[var(--accent-primary)]" /> انتخاب بیمار / مراجع</h3>
            <Select
              value={selectedPatientId ? String(selectedPatientId) : ""}
              onChange={(e) => setSelectedPatientId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">همه یادداشت‌های مجاز</option>
              {(customersQ.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} {c.phone ? `— ${toFaDigits(c.phone)}` : ""}</option>)}
            </Select>

            {can("medical.manage") ? (
              <div className="space-y-3 border-t border-[var(--border-color)] pt-3">
                <p className="text-xs font-bold text-[var(--text-secondary)]">ثبت یادداشت بالینی جدید</p>
                <Field label="بیمار" required>
                  <Select value={selectedPatientId ? String(selectedPatientId) : ""} onChange={(e) => setSelectedPatientId(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">انتخاب بیمار…</option>
                    {(customersQ.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                <Field label="نوع یادداشت">
                  <Select value={noteType} onChange={(e) => setNoteType(e.target.value as typeof noteType)}>
                    <option value="care_followup">پیگیری درمان و مراقبت</option>
                    <option value="reception_clinical_handoff">انتقال بالینی از پذیرش</option>
                    <option value="post_care_instruction">توصیه‌های بعد از درمان</option>
                  </Select>
                </Field>
                <Field label="خلاصه بالینی" required>
                  <Textarea rows={3} value={noteSummary} onChange={(e) => setNoteSummary(e.target.value)} placeholder="شرح بالینی خلاصه و دقیق…" />
                </Field>
                <Button
                  className="w-full"
                  loading={noteMut.isPending}
                  onClick={() => {
                    if (!selectedPatientId) return toast.error("ابتدا بیمار را انتخاب کنید.");
                    if (noteSummary.trim().length < 4) return toast.error("خلاصه یادداشت باید حداقل ۴ حرف باشد.");
                    noteMut.mutate(tInput({ customerId: selectedPatientId, noteType, summary: noteSummary.trim() }));
                  }}
                >
                  ثبت یادداشت محرمانه
                </Button>
              </div>
            ) : (
              <p className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs leading-6 text-[var(--text-secondary)]">
                نقش شما مجوز مشاهده دارد؛ ثبت یادداشت جدید فقط برای پزشک و مجوز {`medical.manage`} فعال است.
              </p>
            )}
          </div>

          <div className="brand-card p-4 lg:col-span-2">
            <h3 className="mb-3 font-bold">تایم‌لاین یادداشت‌های بالینی</h3>
            {medicalNotesQ.isLoading ? <PageLoading /> : medicalNotesQ.isError ? queryErrorView(medicalNotesQ.error, () => void medicalNotesQ.refetch()) : (
              (medicalNotesQ.data ?? []).length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--text-faint)]">یادداشت بالینی ثبت نشده است.</p>
              ) : (
                <ul className="space-y-3">
                  {(medicalNotesQ.data ?? []).map((n) => (
                    <li key={n.id} className="rounded-xl border border-[var(--border-color)] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-faint)]">
                        <span className="font-bold text-[var(--text-primary)]">{n.title}</span>
                        <span>{formatJalaliDateTime(n.createdAt)}</span>
                      </div>
                      {n.body ? <p className="mt-2 text-sm leading-7">{n.body}</p> : null}
                      {n.outcome ? <p className="mt-1 text-xs text-[var(--text-secondary)]">نتیجه: {n.outcome}</p> : null}
                    </li>
                  ))}
                </ul>
              )
            )}
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold">پرونده‌های درمانی ({toFaDigits(rows.length)})</h3>
            {canManageProjects ? <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> پرونده جدید</Button> : null}
          </div>
          {projectsQ.isLoading ? <PageLoading /> : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((p) => (
                <div key={p.id} className="brand-card p-4">
                  <div className="flex items-start justify-between">
                    <p className="font-bold">{p.title}</p>
                    <StatusBadge status={p.status} label={statusLabel(p.status)} />
                  </div>
                  <p className="mt-2 text-xs text-[var(--text-faint)]">کد: {p.code} • {p.customerName || "—"}</p>
                  <Button className="mt-3 w-full" size="sm" variant="outline" onClick={() => setSelectedId(p.id)}>مشاهده جزئیات پرونده</Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <ProjectFormModal open={createOpen} onClose={() => setCreateOpen(false)} canManage={canManageProjects} onSaved={refreshAll} isPurchase={false} />
        <ProjectDrawer project={selectedProject} onClose={() => setSelectedId(null)} canManage={canManageProjects} onChanged={refreshAll} />
      </div>
    );
  }

  if (isPurchase) {
    return (
      <div className="space-y-4">
        <PageHeader
          title={moduleDef.labelFa}
          description="ثبت سفارش‌های خرید از تامین‌کنندگان و افزایش خودکار موجودی انبار هنگام رسید کالا"
          actions={canManageProjects ? <Button onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> سفارش خرید جدید</Button> : undefined}
        />
        {projectsQ.isLoading ? <PageLoading /> : projectsQ.isError ? queryErrorView(projectsQ.error, () => void projectsQ.refetch()) : rows.length === 0 ? (
          <div className="brand-card p-6 text-center">
            <Truck className="mx-auto h-10 w-10 text-[var(--text-faint)]" />
            <p className="mt-3 font-bold">سفارش خریدی ثبت نشده است</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">سفارش خرید بسازید و پس از تحویل، با یک کلیک موجودی انبار را افزایش دهید.</p>
            {canManageProjects ? <Button className="mt-4" onClick={() => setCreateOpen(true)}>ثبت اولین سفارش خرید</Button> : null}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((p) => {
              const a = asRec(p.attrs);
              return (
                <div key={p.id} className="brand-card flex flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-[var(--text-faint)]">{p.code}</span>
                      <h3 className="font-bold">{p.title}</h3>
                    </div>
                    <StatusBadge status={p.status} label={statusLabel(p.status)} />
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                    <p>تامین‌کننده: <strong>{asStr(a.supplierName, "—")}</strong></p>
                    <p>تعداد سفارش: <strong>{toFaDigits(asNum(a.quantity, 0))}</strong></p>
                    <p>برآورد مبلغ: <strong>{money(p.budget)}</strong></p>
                    {p.dueAt ? <p>موعد تحویل: {formatJalaliDate(p.dueAt)}</p> : null}
                    {a.itemsNote ? <p className="pt-1 text-[var(--text-faint)]">{asStr(a.itemsNote)}</p> : null}
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <Button size="sm" variant="outline" onClick={() => setSelectedId(p.id)}>جزئیات</Button>
                    {can("inventory.manage") && p.progress < 100 ? (
                      <Button size="sm" onClick={() => setReceiveProject(p)}><PackageCheck className="ml-1 h-4 w-4" /> رسید به انبار</Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <ProjectFormModal open={createOpen} onClose={() => setCreateOpen(false)} canManage={canManageProjects} onSaved={refreshAll} isPurchase />
        <ReceivePurchaseModal project={receiveProject} onClose={() => setReceiveProject(null)} onDone={refreshAll} />
        <ProjectDrawer project={selectedProject} onClose={() => setSelectedId(null)} canManage={canManageProjects} onChanged={refreshAll} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={moduleDef.labelFa || template.projectNoun}
        description={`مدیریت ${template.projectNoun}، پیگیری مراحل، پیشرفت و زمان‌بندی بر اساس قالب تخصصی صنعت شما`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-[var(--border-color)] p-1">
              <Button size="sm" variant={viewMode === "board" ? "primary" : "ghost"} onClick={() => setViewMode("board")} aria-label="نمای کانبان"><LayoutGrid className="h-4 w-4" /></Button>
              <Button size="sm" variant={viewMode === "list" ? "primary" : "ghost"} onClick={() => setViewMode("list")} aria-label="نمای فهرست"><ListIcon className="h-4 w-4" /></Button>
            </div>
            {canManageProjects ? <Button onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> {template.projectNoun} جدید</Button> : null}
          </div>
        }
      />

      {viewMode === "list" ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={statusFilter === "all" ? "primary" : "outline"} onClick={() => setStatusFilter("all")}>همه</Button>
          {statuses.map((s) => (
            <Button key={s.key} size="sm" variant={statusFilter === s.key ? "primary" : "outline"} onClick={() => setStatusFilter(s.key)}>{s.label}</Button>
          ))}
        </div>
      ) : null}

      {projectsQ.isLoading ? <PageLoading /> : projectsQ.isError ? queryErrorView(projectsQ.error, () => void projectsQ.refetch()) : (
        viewMode === "board" ? (
          <div className="overflow-x-auto pb-2">
            <div className="flex min-w-max gap-3">
              {statuses.map((st) => {
                const col = rows.filter((p) => p.status === st.key);
                return (
                  <div key={st.key} className="w-72 shrink-0 rounded-2xl bg-[var(--bg-muted)] p-3">
                    <div className="mb-3 flex items-center justify-between px-1">
                      <span className="flex items-center gap-2 text-sm font-bold">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: st.color }} />
                        {st.label}
                      </span>
                      <Badge tone="neutral">{toFaDigits(col.length)}</Badge>
                    </div>
                    <div className="space-y-2.5">
                      {col.map((p) => (
                        <ProjectCard key={p.id} project={p} moneyLabel={money(p.budget)} canManage={canManageProjects} statuses={statuses} onOpen={() => setSelectedId(p.id)} />
                      ))}
                      {col.length === 0 ? <p className="py-6 text-center text-xs text-[var(--text-faint)]">خالی</p> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((p) => (
              <ProjectCard key={p.id} project={p} moneyLabel={money(p.budget)} canManage={canManageProjects} statuses={statuses} onOpen={() => setSelectedId(p.id)} />
            ))}
          </div>
        )
      )}

      <ProjectFormModal open={createOpen} onClose={() => setCreateOpen(false)} canManage={canManageProjects} onSaved={refreshAll} isPurchase={false} />
      <ProjectDrawer project={selectedProject} onClose={() => setSelectedId(null)} canManage={canManageProjects} onChanged={refreshAll} />
    </div>
  );
}

function ProjectCard({
  project,
  moneyLabel,
  canManage,
  statuses,
  onOpen,
}: {
  project: ProjectRow;
  moneyLabel: string;
  canManage: boolean;
  statuses: { key: string; label: string; color: string }[];
  onOpen: () => void;
}) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const updateMut = trpc.industry.updateProject.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت پرونده بروزرسانی شد.");
      void utils.industry.listProjects.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onOpen} className="text-right font-bold leading-6 hover:text-[var(--accent-primary)]">{project.title}</button>
        <Badge tone={project.priority === "high" || project.priority === "urgent" ? "red" : "neutral"}>{PRIORITY_LABELS[project.priority] || project.priority}</Badge>
      </div>
      <p className="mt-1 text-xs text-[var(--text-faint)]">{project.code} {project.customerName ? `• ${project.customerName}` : ""}</p>
      {project.budget > 0 ? <p className="mt-2 text-xs font-bold text-[var(--accent-primary)]">{moneyLabel}</p> : null}
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
        <div className="h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${project.progress}%` }} />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        {canManage ? (
          <Select className="h-11 flex-1 text-xs" value={project.status} onChange={(e) => updateMut.mutate(tInput({ projectId: project.id, status: e.target.value }))}>
            {statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
        ) : (
          <span className="text-xs text-[var(--text-secondary)]">{toFaDigits(project.progress)}٪</span>
        )}
        <Button size="sm" variant="ghost" onClick={onOpen}>جزئیات</Button>
      </div>
    </div>
  );
}
