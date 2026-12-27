import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { RouterInputs, RouterOutputs } from "@/lib/router-types";
import { Button, Badge, ConfirmModal, DataTable, ErrorBanner, Field, Input, Modal, PageLoading, Textarea, Toggle } from "@/components/common";
import { formatMoneyToman, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { asNum, asRec } from "@/lib/loose";
import { AdminSectionCard, JalaliDateField, statusBadge } from "./adminShared";

type PlanRow = RouterOutputs["admin"]["plans"][number];

const LIMIT_FIELDS: Array<{ key: string; label: string; min: number }> = [
  { key: "users", label: "حداکثر کاربر", min: 1 },
  { key: "branches", label: "حداکثر شعبه", min: 1 },
  { key: "storageMb", label: "فضای ذخیره‌سازی (MB)", min: 100 },
  { key: "aiCalls", label: "سقف AI در ماه", min: 0 },
  { key: "automations", label: "تعداد اتوماسیون", min: 0 },
  { key: "customFields", label: "فیلدهای سفارشی", min: 0 },
  { key: "reports", label: "گزارش‌های تخصصی", min: 0 },
  { key: "integrations", label: "اتصال‌های خارجی", min: 0 },
];

export function AdminPlansSection() {
  const utils = trpc.useUtils();
  const q = trpc.admin.plans.useQuery(undefined, { retry: false });
  const mut = trpc.admin.updatePlan.useMutation();
  const [target, setTarget] = useState<PlanRow | null>(null);

  return (
    <AdminSectionCard title="پلن‌های اشتراک و سقف‌ها" description="قیمت‌ها به تومان است. پلن رایگان (قیمت صفر) در فرآیند ساخت سازمان بدون درگاه فعال می‌شود و پلن‌های پولی دوره آزمایشی ۱۴ روزه دارند.">
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <DataTable
          rows={q.data}
          columns={[
            { key: "name", header: "پلن", render: (p) => <div><p className="font-bold">{p.nameFa}</p><p dir="ltr" className="font-latin text-[11px] text-[var(--text-faint)]">{p.code}</p></div> },
            { key: "monthly", header: "ماهانه", render: (p) => formatMoneyToman(p.monthlyPrice) },
            { key: "yearly", header: "سالانه (کل ۳۶۵ روز)", render: (p) => formatMoneyToman(p.yearlyPrice) },
            { key: "limits", header: "کاربر / شعبه", render: (p) => `${toFaDigits(asNum(asRec(p.limits).users, 0))} کاربر • ${toFaDigits(asNum(asRec(p.limits).branches, 0))} شعبه` },
            { key: "active", header: "فعال", render: (p) => <Badge tone={p.isActive ? "green" : "red"}>{p.isActive ? "فعال" : "غیرفعال"}</Badge> },
            { key: "actions", header: "عملیات", render: (p) => <Button size="sm" variant="outline" onClick={() => setTarget(p)}>ویرایش کامل</Button> },
          ]}
        />
      ) : null}
      {target ? (
        <PlanEditModal
          key={target.id}
          plan={target}
          loading={mut.isPending}
          onClose={() => setTarget(null)}
          onSave={(payload) => mut.mutate(payload, {
            onSuccess: () => { toast.success("پلن به‌روزرسانی شد."); setTarget(null); utils.admin.plans.invalidate(); utils.admin.overview.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}
    </AdminSectionCard>
  );
}

function PlanEditModal({
  plan,
  loading,
  onClose,
  onSave,
}: {
  plan: PlanRow;
  loading: boolean;
  onClose: () => void;
  onSave: (p: RouterInputs["admin"]["updatePlan"]) => void;
}) {
  const rawLimits = asRec(plan.limits);
  const [nameFa, setNameFa] = useState(plan.nameFa);
  const [tagline, setTagline] = useState(plan.tagline || "");
  const [monthlyPrice, setMonthlyPrice] = useState(String(plan.monthlyPrice));
  const [yearlyPrice, setYearlyPrice] = useState(String(plan.yearlyPrice));
  const [limits, setLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(LIMIT_FIELDS.map((f) => [f.key, String(asNum(rawLimits[f.key], f.min))])),
  );
  const [featuresText, setFeaturesText] = useState(() => (Array.isArray(plan.features) ? (plan.features as string[]).join("\n") : ""));
  const [isActive, setIsActive] = useState(plan.isActive);

  const features = featuresText.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 30);
  const parsedMonthly = Number(monthlyPrice);
  const parsedYearly = Number(yearlyPrice);
  const priceValid = Number.isInteger(parsedMonthly) && parsedMonthly >= 0 && Number.isInteger(parsedYearly) && parsedYearly >= 0;
  const limitsValid = LIMIT_FIELDS.every((f) => {
    const v = Number(limits[f.key]);
    return Number.isInteger(v) && v >= f.min;
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="ویرایش پلن اشتراک"
      subtitle={`${plan.nameFa} (${plan.code})`}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button
            disabled={!nameFa.trim() || nameFa.trim().length < 2 || !priceValid || !limitsValid}
            loading={loading}
            onClick={() =>
              onSave({
                id: plan.id,
                nameFa: nameFa.trim(),
                tagline: tagline.trim(),
                monthlyPrice: parsedMonthly,
                yearlyPrice: parsedYearly,
                limits: {
                  users: Number(limits.users),
                  branches: Number(limits.branches),
                  storageMb: Number(limits.storageMb),
                  aiCalls: Number(limits.aiCalls),
                  automations: Number(limits.automations),
                  customFields: Number(limits.customFields),
                  reports: Number(limits.reports),
                  integrations: Number(limits.integrations),
                },
                features,
                isActive,
              })
            }
          >
            ذخیره تغییرات پلن
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="نام فارسی پلن" required><Input value={nameFa} onChange={(e) => setNameFa(e.target.value)} /></Field>
          <Field label="توضیح کوتاه"><Input value={tagline} onChange={(e) => setTagline(e.target.value)} /></Field>
          <Field label="قیمت ماهانه (تومان)" required error={!priceValid ? "مبلغ باید عدد صحیح غیرمنفی باشد." : undefined}>
            <Input type="number" min={0} dir="ltr" value={monthlyPrice} onChange={(e) => setMonthlyPrice(e.target.value)} />
          </Field>
          <Field label="مبلغ کل سالانه / ۳۶۵ روز (تومان)" required>
            <Input type="number" min={0} dir="ltr" value={yearlyPrice} onChange={(e) => setYearlyPrice(e.target.value)} />
          </Field>
        </div>
        <div>
          <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">سقف‌های استفاده</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LIMIT_FIELDS.map((f) => (
              <Field key={f.key} label={f.label}>
                <Input type="number" min={f.min} dir="ltr" value={limits[f.key]} onChange={(e) => setLimits((prev) => ({ ...prev, [f.key]: e.target.value }))} />
              </Field>
            ))}
          </div>
        </div>
        <Field label="امکانات نمایشی در صفحه قیمت (هر خط یک مورد، حداکثر ۳۰ مورد)" hint={`${toFaDigits(features.length)} مورد ثبت می‌شود`}>
          <Textarea rows={5} value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} />
        </Field>
        <Toggle checked={isActive} onChange={setIsActive} label="پلن در صفحه قیمت فعال باشد" />
      </div>
    </Modal>
  );
}

type TemplateRow = RouterOutputs["admin"]["templates"][number];

export function AdminTemplatesSection() {
  const utils = trpc.useUtils();
  const q = trpc.admin.templates.useQuery(undefined, { retry: false });
  const updateMut = trpc.admin.updateTemplate.useMutation();
  const statusMut = trpc.admin.setTemplateStatus.useMutation();
  const [target, setTarget] = useState<TemplateRow | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const changeStatus = (t: TemplateRow, status: "published" | "deprecated" | "draft") => {
    setBusyKey(`${t.key}-${status}`);
    // Ensure row exists in templateRegistry (setTemplateStatus requires an existing row) via safe upsert first
    updateMut
      .mutateAsync({ templateKey: t.key, nameFa: t.nameFa, taglineFa: t.taglineFa, accent: t.accent })
      .then(() => statusMut.mutateAsync({ templateKey: t.key, status }))
      .then(() => {
        toast.success("وضعیت قالب به‌روزرسانی شد.");
        utils.admin.templates.invalidate();
      })
      .catch((e: unknown) => toast.error(friendlyError(e)))
      .finally(() => setBusyKey(null));
  };

  return (
    <AdminSectionCard title="قالب‌های صنعتی (۱۸ قالب)" description="ویرایش نام نمایشی، شعار و رنگ تأکید و مدیریت وضعیت انتشار قالب در رجیستری.">
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <DataTable
          rows={q.data.map((t) => ({ ...t, id: t.key }))}
          columns={[
            { key: "name", header: "قالب", render: (t) => <div><p className="font-bold">{t.nameFa}</p><p dir="ltr" className="font-latin text-[11px] text-[var(--text-faint)]">{t.key} • نسخه {toFaDigits(t.version)}</p></div> },
            { key: "category", header: "دسته", render: (t) => t.category },
            { key: "accent", header: "رنگ", render: (t) => <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded-full" style={{ backgroundColor: t.accent }} /><span dir="ltr" className="font-latin text-xs">{t.accent}</span></span> },
            { key: "modules", header: "ماژول‌ها", render: (t) => toFaDigits(t.modulesCount) },
            { key: "status", header: "وضعیت", render: (t) => statusBadge(t.status) },
            {
              key: "actions",
              header: "عملیات",
              render: (t) => (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setTarget(t)}>ویرایش</Button>
                  {t.status !== "published" ? <Button size="sm" variant="secondary" disabled={busyKey !== null} onClick={() => changeStatus(t, "published")}>انتشار</Button> : null}
                  {t.status !== "draft" ? <Button size="sm" variant="ghost" disabled={busyKey !== null} onClick={() => changeStatus(t, "draft")}>پیش‌نویس</Button> : null}
                  {t.status !== "deprecated" ? <Button size="sm" variant="danger" disabled={busyKey !== null} onClick={() => changeStatus(t, "deprecated")}>منسوخ</Button> : null}
                </div>
              ),
            },
          ]}
        />
      ) : null}
      {target ? (
        <TemplateEditModal
          key={target.key}
          t={target}
          loading={updateMut.isPending}
          onClose={() => setTarget(null)}
          onSave={(payload) => updateMut.mutate(payload, {
            onSuccess: () => { toast.success("مشخصات قالب ذخیره شد."); setTarget(null); utils.admin.templates.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}
    </AdminSectionCard>
  );
}

function TemplateEditModal({
  t,
  loading,
  onClose,
  onSave,
}: {
  t: TemplateRow;
  loading: boolean;
  onClose: () => void;
  onSave: (p: { templateKey: string; nameFa: string; taglineFa?: string; accent?: string }) => void;
}) {
  const [nameFa, setNameFa] = useState(t.nameFa);
  const [taglineFa, setTaglineFa] = useState(t.taglineFa);
  const [accent, setAccent] = useState(t.accent);
  return (
    <Modal
      open
      onClose={onClose}
      title="ویرایش قالب صنعتی"
      subtitle={`${t.nameEn} — ${t.key}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button disabled={nameFa.trim().length < 2} loading={loading} onClick={() => onSave({ templateKey: t.key, nameFa: nameFa.trim(), taglineFa: taglineFa.trim(), accent: accent.trim() || t.defaultAccent })}>ذخیره</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="نام فارسی قالب" required><Input value={nameFa} onChange={(e) => setNameFa(e.target.value)} /></Field>
        <Field label="شعار و توضیح کوتاه"><Textarea rows={3} value={taglineFa} onChange={(e) => setTaglineFa(e.target.value)} /></Field>
        <Field label="رنگ تأکید (HEX)" hint={`پیش‌فرض قالب: ${t.defaultAccent}`}><Input dir="ltr" value={accent} onChange={(e) => setAccent(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

type CouponRow = RouterOutputs["admin"]["coupons"][number];

export function AdminCouponsSection() {
  const utils = trpc.useUtils();
  const q = trpc.admin.coupons.useQuery(undefined, { retry: false });
  const saveMut = trpc.admin.saveCoupon.useMutation();
  const deleteMut = trpc.admin.deleteCoupon.useMutation();
  const [editTarget, setEditTarget] = useState<CouponRow | null | "new">(null);
  const [deleteTarget, setDeleteTarget] = useState<CouponRow | null>(null);

  return (
    <AdminSectionCard
      title="کدهای تخفیف"
      description="کدهای تخفیف هنگام پرداخت اشتراک در سمت سرور اعتبارسنجی و تعداد استفاده آن‌ها ثبت می‌شود."
      actions={<Button onClick={() => setEditTarget("new")}><Plus className="ml-1 h-4 w-4" />کد تخفیف جدید</Button>}
    >
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <DataTable
          rows={q.data}
          columns={[
            { key: "code", header: "کد", render: (c) => <span dir="ltr" className="font-latin font-black">{c.code}</span> },
            { key: "percent", header: "درصد تخفیف", render: (c) => `${toFaDigits(c.percentOff)}٪` },
            { key: "uses", header: "استفاده", render: (c) => `${toFaDigits(c.usedCount)} از ${c.maxUses === 0 ? "نامحدود" : toFaDigits(c.maxUses)}` },
            { key: "valid", header: "اعتبار تا", render: (c) => (c.validUntil ? formatDate(c.validUntil) : "بدون انقضا") },
            { key: "status", header: "وضعیت", render: (c) => <Badge tone={c.isActive ? "green" : "neutral"}>{c.isActive ? "فعال" : "غیرفعال"}</Badge> },
            {
              key: "actions",
              header: "عملیات",
              render: (c) => (
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setEditTarget(c)}>ویرایش</Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteTarget(c)}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {editTarget ? (
        <CouponModal
          key={editTarget === "new" ? "new" : editTarget.id}
          coupon={editTarget === "new" ? null : editTarget}
          loading={saveMut.isPending}
          onClose={() => setEditTarget(null)}
          onSave={(p) => saveMut.mutate(p, {
            onSuccess: () => { toast.success("کد تخفیف ذخیره شد."); setEditTarget(null); utils.admin.coupons.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="حذف کد تخفیف"
        description={`کد «${deleteTarget?.code}» برای همیشه حذف شود؟`}
        danger
        confirmLabel="حذف کد"
        loading={deleteMut.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMut.mutate({ id: deleteTarget.id }, {
            onSuccess: () => { toast.success("کد تخفیف حذف شد."); setDeleteTarget(null); utils.admin.coupons.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          });
        }}
      />
    </AdminSectionCard>
  );
}

function formatDate(v: Date | string) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat("fa-IR").format(d);
}

function CouponModal({
  coupon,
  loading,
  onClose,
  onSave,
}: {
  coupon: CouponRow | null;
  loading: boolean;
  onClose: () => void;
  onSave: (p: { id?: number; code: string; percentOff: number; maxUses: number; validUntil?: string | null; isActive: boolean }) => void;
}) {
  const [code, setCode] = useState(coupon?.code || "");
  const [percentOff, setPercentOff] = useState(String(coupon?.percentOff ?? 20));
  const [maxUses, setMaxUses] = useState(String(coupon?.maxUses ?? 0));
  const [validIso, setValidIso] = useState(coupon?.validUntil ? new Date(coupon.validUntil).toISOString() : "");
  const [isActive, setIsActive] = useState(coupon?.isActive ?? true);

  const pct = Number(percentOff);
  const uses = Number(maxUses);
  const valid = code.trim().length >= 2 && Number.isInteger(pct) && pct >= 1 && pct <= 100 && Number.isInteger(uses) && uses >= 0;

  return (
    <Modal
      open
      onClose={onClose}
      title={coupon ? "ویرایش کد تخفیف" : "ایجاد کد تخفیف"}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button disabled={!valid} loading={loading} onClick={() => onSave({ id: coupon?.id, code: code.trim().toUpperCase(), percentOff: pct, maxUses: uses, validUntil: validIso || null, isActive })}>ذخیره کد</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="کد تخفیف (لاتین)" required><Input dir="ltr" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="PARAMIS20" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="درصد تخفیف (۱ تا ۱۰۰)" required><Input type="number" min={1} max={100} dir="ltr" value={percentOff} onChange={(e) => setPercentOff(e.target.value)} /></Field>
          <Field label="حداکثر تعداد استفاده (۰ = نامحدود)"><Input type="number" min={0} dir="ltr" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} /></Field>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-secondary)]">{validIso ? `انتخاب‌شده: ${formatDate(validIso)}` : "بدون تاریخ انقضا"}</span>
          {validIso ? <Button size="sm" variant="ghost" onClick={() => setValidIso("")}>حذف تاریخ انقضا</Button> : null}
        </div>
        <JalaliDateField label="تاریخ انقضا (شمسی — اختیاری)" valueIso={validIso} onChangeIso={setValidIso} timeHHmm="23:59" />
        <Toggle checked={isActive} onChange={setIsActive} label="کد فعال باشد" />
      </div>
    </Modal>
  );
}
