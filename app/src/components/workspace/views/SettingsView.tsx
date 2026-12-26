import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Plus, Trash2, ArrowUp, ArrowDown, KeyRound, ShieldCheck, Bell, Palette, User, Building2, SlidersHorizontal, Layers, Plug, CreditCard, ScrollText, Webhook, Download } from "lucide-react";
import type { CustomFieldDef, CustomFieldType, PipelineStage } from "@contracts/domain";
import { IRAN_PROVINCES } from "@contracts/constants";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/lib/i18n";
import { formatJalaliDate, formatJalaliDateTime, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import { usePwaInstall } from "@/components/PwaManager";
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
  Select,
  Tabs,
  Textarea,
  Toggle,
  type DataColumn,
} from "@/components/common";
import { queryErrorView } from "@/components/ModulePrimitives";
import { BillingView } from "./AnalyticsFinanceViews";
import { asBool, asRec, asStr } from "@/lib/loose";
import type { RouterOutputs } from "@/lib/router-types";

function PasswordResetHelper() {
  const { user } = useAuth();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const mut = trpc.auth.forgotPassword.useMutation({
    onSuccess: (res) => {
      setPreviewUrl(res.resetPreviewUrl ?? null);
      toast.success(res.message);
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-color)] p-4">
      <p className="font-bold text-sm">تغییر رمز عبور</p>
      <p className="text-xs leading-6 text-[var(--text-secondary)]">
        برای تغییر رمز عبور، یک لینک بازیابی امن صادر می‌شود. اگر سرویس ایمیل (SMTP) روی سرور پیکربندی نشده باشد، به‌جای ارسال ایمیل، لینک بازیابی همین‌جا برای شما نمایش داده می‌شود.
      </p>
      <Button
        variant="outline"
        disabled={!user?.email}
        loading={mut.isPending}
        onClick={() => {
          if (user?.email) mut.mutate({ email: user.email });
        }}
      >
        <KeyRound className="ml-1 h-4 w-4" /> صدور لینک تغییر رمز عبور
      </Button>
      {previewUrl ? (
        <div className="rounded-xl bg-[var(--accent-soft)] p-3 text-xs text-[var(--accent-on-soft)]">
          <p className="mb-2 font-bold">لینک بازیابی (حالت نمایش آزمایشی — ایمیل ارسال نشده است):</p>
          <a href={previewUrl} className="break-all font-bold underline">{previewUrl}</a>
        </div>
      ) : null}
    </div>
  );
}

function PersonalProfileTab() {
  const { user } = useAuth();
  const { realMember } = useWorkspace();
  const [verifyPreview, setVerifyPreview] = useState<string | null>(null);

  const resendMut = trpc.auth.resendVerification.useMutation({
    onSuccess: (res) => {
      setVerifyPreview(res.verificationPreviewUrl ?? null);
      toast.success(res.emailDeliveryNote || "لینک تأیید ایمیل صادر شد.");
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-4">
      <div className="brand-card p-5">
        <h3 className="mb-4 font-bold">اطلاعات حساب کاربری</h3>
        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <div className="rounded-xl bg-[var(--bg-muted)] p-3"><span className="text-xs text-[var(--text-faint)]">نام</span><p className="mt-1 font-bold">{user?.name || "—"}</p></div>
          <div className="rounded-xl bg-[var(--bg-muted)] p-3"><span className="text-xs text-[var(--text-faint)]">ایمیل</span><p className="mt-1 font-bold" dir="ltr">{user?.email || "—"}</p></div>
          <div className="rounded-xl bg-[var(--bg-muted)] p-3"><span className="text-xs text-[var(--text-faint)]">شماره موبایل</span><p className="mt-1 font-bold">{user?.phone ? toFaDigits(user.phone) : "ثبت نشده"}</p></div>
          <div className="rounded-xl bg-[var(--bg-muted)] p-3"><span className="text-xs text-[var(--text-faint)]">تاریخ عضویت</span><p className="mt-1 font-bold">{user?.createdAt ? formatJalaliDate(user.createdAt) : "—"}</p></div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {user?.emailVerified ? <Badge tone="green"><ShieldCheck className="ml-1 inline h-3.5 w-3.5" /> ایمیل تأیید شده</Badge> : <Badge tone="amber">ایمیل هنوز تأیید نشده</Badge>}
          {user?.email && !user.emailVerified ? (
            <Button size="sm" variant="outline" loading={resendMut.isPending} onClick={() => resendMut.mutate()}>ارسال / صدور لینک تأیید ایمیل</Button>
          ) : null}
        </div>
        {verifyPreview ? (
          <div className="mt-3 rounded-xl bg-[var(--accent-soft)] p-3 text-xs text-[var(--accent-on-soft)]">
            <p className="mb-1 font-bold">لینک تأیید ایمیل (نمایش آزمایشی — SMTP پیکربندی نشده و ایمیلی ارسال نشده است):</p>
            <a href={verifyPreview} className="break-all font-bold underline">{verifyPreview}</a>
          </div>
        ) : null}
      </div>

      <div className="brand-card p-5">
        <h3 className="mb-3 font-bold">نقش و عضویت شما در این سازمان</h3>
        <p className="text-sm leading-8 text-[var(--text-secondary)]">
          نام نمایشی: <strong className="text-[var(--text-primary)]">{realMember.displayName}</strong> • سمت: <strong className="text-[var(--text-primary)]">{realMember.jobRoleLabel}</strong>
          {realMember.teamName ? ` • تیم: ${realMember.teamName}` : ""}
          {realMember.branchName ? ` • شعبه: ${realMember.branchName}` : ""}
        </p>
        <p className="mt-2 text-xs text-[var(--text-faint)]">تغییر نقش، سمت سازمانی و شعبه عضو توسط مدیر سازمان از بخش «تیم و سازمان» انجام می‌شود.</p>
      </div>

      <PasswordResetHelper />
    </div>
  );
}

function AppearanceTab() {
  const { theme, setTheme } = useTheme();
  const { currency, setCurrency } = useCurrency();
  const { canInstall, promptInstall } = usePwaInstall();

  return (
    <div className="space-y-4">
      <div className="brand-card space-y-5 p-5">
        <div>
          <h3 className="mb-3 flex items-center gap-2 font-bold"><Palette className="h-4 w-4" /> پوسته و تم برنامه</h3>
          <div className="grid grid-cols-3 gap-3">
            {[
              { key: "light", label: "روشن (کاغذی گرم)" },
              { key: "dark", label: "تاریک" },
              { key: "system", label: "خودکار (سیستم)" },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTheme(opt.key)}
                className={`min-h-14 rounded-2xl border p-3 text-sm font-bold transition ${theme === opt.key ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]" : "border-[var(--border-color)] hover:bg-[var(--bg-muted)]"}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--border-color)] pt-4">
          <h3 className="mb-3 font-bold">واحد نمایش پول</h3>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setCurrency("IRT")} className={`min-h-14 rounded-2xl border p-3 font-bold ${currency === "IRT" ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]" : "border-[var(--border-color)]"}`}>
              تومان (IRT)
            </button>
            <button type="button" onClick={() => setCurrency("IRR")} className={`min-h-14 rounded-2xl border p-3 font-bold ${currency === "IRR" ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]" : "border-[var(--border-color)]"}`}>
              ریال (IRR)
            </button>
          </div>
          <p className="mt-2 text-xs text-[var(--text-faint)]">تغییر واحد پول فقط روی نمایش برای دستگاه شما اثر می‌گذارد و مبالغ ثبت‌شده در دیتابیس دست‌نخورده باقی می‌مانند.</p>
        </div>

        <div className="border-t border-[var(--border-color)] pt-4">
          <h3 className="mb-2 font-bold">تقویم و زبان</h3>
          <p className="text-xs leading-6 text-[var(--text-secondary)]">رابط کاربری کاملاً راست‌به‌چپ (فارسی)، اعداد فارسی و تقویم جلالی با منطقه زمانی تهران پیش‌فرض است.</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-muted)] p-4">
          <div>
            <p className="font-bold text-sm">نصب پارامیس به‌عنوان اپلیکیشن (PWA)</p>
            <p className="text-xs text-[var(--text-secondary)]">{canInstall ? "برنامه آماده نصب روی دسکتاپ یا موبایل است." : "اگر دکمه نصب غیرفعال است، از منوی مرورگر گزینه «Add to Home screen / Install app» را انتخاب کنید."}</p>
          </div>
          <Button variant="outline" disabled={!canInstall} onClick={() => void promptInstall()}>
            <Download className="ml-1 h-4 w-4" /> نصب اپلیکیشن
          </Button>
        </div>
      </div>
    </div>
  );
}

const NOTIF_ITEMS: { key: string; label: string; desc: string }[] = [
  { key: "inApp", label: "اعلان‌های داخل برنامه", desc: "نمایش اعلان در زنگوله بالای فضای کاری" },
  { key: "tasks", label: "وظایف و پیگیری‌ها", desc: "وظایف محول‌شده و تغییر وضعیت آن‌ها" },
  { key: "missions", label: "ماموریت‌ها", desc: "پیشرفت و تکمیل ماموریت‌های فردی و تیمی" },
  { key: "achievements", label: "دستاوردها و XP", desc: "کسب نشان، ارتقای سطح و پاداش‌ها" },
  { key: "automation", label: "اتوماسیون‌ها", desc: "نتیجه اجرای گردش‌کارها و درخواست‌های تأیید" },
  { key: "payments", label: "پرداخت‌ها و مالی", desc: "پرداخت نوبت‌ها، سفارش‌ها و اشتراک" },
  { key: "sms", label: "اعلان پیامکی (در صورت پیکربندی پیامک)", desc: "ارسال پیامک برای رویدادهای مهم در صورت فعال بودن سرویس پیامک" },
  { key: "email", label: "اعلان ایمیلی (در صورت پیکربندی SMTP)", desc: "ایمیل اطلاع‌رسانی در صورت فعال بودن سرویس ایمیل سرور" },
];

function NotificationPrefsTab() {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const prefsQ = trpc.notifications.prefs.useQuery(tInput({}));
  const mut = trpc.notifications.updatePrefs.useMutation({
    onSuccess: () => {
      toast.success("تنظیمات اعلان ذخیره شد.");
      void utils.notifications.prefs.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const raw = asRec(prefsQ.data);
  const valueOf = (key: string) => asBool(raw[key], key !== "sms" && key !== "email");

  return (
    <div className="brand-card space-y-3 p-5">
      <h3 className="flex items-center gap-2 font-bold"><Bell className="h-4 w-4" /> ترجیحات اعلان شخصی</h3>
      <p className="text-xs text-[var(--text-faint)]">این تنظیمات برای حساب شما ذخیره می‌شوند. ارسال پیامک و ایمیل علاوه بر این تنظیمات، نیازمند پیکربندی سرویس مربوطه است.</p>
      {prefsQ.isLoading ? <PageLoading /> : (
        <div className="divide-y divide-[var(--border-color)]">
          {NOTIF_ITEMS.map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="text-sm font-bold">{item.label}</p>
                <p className="text-xs text-[var(--text-faint)]">{item.desc}</p>
              </div>
              <Toggle checked={valueOf(item.key)} onChange={(v) => mut.mutate(tInput({ prefs: { [item.key]: v } }))} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SecurityTab() {
  const { user, logout } = useAuth();
  return (
    <div className="space-y-4">
      <div className="brand-card space-y-3 p-5 text-sm">
        <h3 className="font-bold">نشست و امنیت حساب</h3>
        <p className="text-xs leading-6 text-[var(--text-secondary)]">
          نشست شما با کوکی امن HttpOnly و SameSite نگهداری می‌شود و رمزهای عبور با الگوریتم scrypt و salt تصادفی هش می‌شوند. خروج از حساب کوکی نشست را بلافاصله پاک می‌کند.
        </p>
        {user?.role === "admin" ? (
          <div className="rounded-xl bg-[var(--accent-soft)] p-3 text-xs text-[var(--accent-on-soft)]">
            شما نقش مدیر پلتفرم (Super Admin) دارید. <Link to="/admin" className="font-bold underline">ورود به کنسول مدیریت کل پلتفرم</Link>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button variant="danger" onClick={() => void logout()}>خروج از حساب کاربری</Button>
        </div>
      </div>
      <PasswordResetHelper />
    </div>
  );
}

function OrgSettingsTab() {
  const { org, tInput, refreshContext, isPublicDemo } = useWorkspace();
  const utils = trpc.useUtils();
  const [name, setName] = useState(org.name);
  const [province, setProvince] = useState(org.province || "تهران");
  const [city, setCity] = useState(org.city || "");
  const [address, setAddress] = useState(org.address || "");
  const [currency, setCurrency] = useState<"IRT" | "IRR">(org.currency === "IRR" ? "IRR" : "IRT");
  const [calendar, setCalendar] = useState<"jalali" | "gregorian">(org.calendar === "gregorian" ? "gregorian" : "jalali");
  const [accentColor, setAccentColor] = useState(org.accentColor || "#C74D38");
  const [logoText, setLogoText] = useState(asStr(asRec(org.settings).logoText, ""));


  const mut = trpc.orgs.updateSettings.useMutation({
    onSuccess: async (res) => {
      emitMutationResult(res);
      toast.success("تنظیمات سازمان ذخیره شد.");
      await refreshContext();
      void utils.orgs.myOrgs.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="brand-card space-y-4 p-5">
      <h3 className="flex items-center gap-2 font-bold"><Building2 className="h-4 w-4" /> اطلاعات پایه سازمان</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="نام کسب‌وکار / سازمان" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="عنوان کوتاه لوگو (اختیاری)">
          <Input value={logoText} onChange={(e) => setLogoText(e.target.value)} placeholder={name.slice(0, 12)} />
        </Field>
        <Field label="استان">
          <Select value={province} onChange={(e) => setProvince(e.target.value)}>
            {IRAN_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
        </Field>
        <Field label="شهر">
          <Input value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
        <Field label="واحد پول پیش‌فرض سازمان">
          <Select value={currency} onChange={(e) => setCurrency(e.target.value as "IRT" | "IRR")}>
            <option value="IRT">تومان</option>
            <option value="IRR">ریال</option>
          </Select>
        </Field>
        <Field label="تقویم سازمان">
          <Select value={calendar} onChange={(e) => setCalendar(e.target.value as "jalali" | "gregorian")}>
            <option value="jalali">جلالی (شمسی)</option>
            <option value="gregorian">میلادی</option>
          </Select>
        </Field>
        <Field label="رنگ اصلی برند سازمان">
          <div className="flex items-center gap-2">
            <input type="color" value={/^#[0-9A-Fa-f]{6}$/.test(accentColor) ? accentColor : "#C74D38"} onChange={(e) => setAccentColor(e.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border border-[var(--border-color)] bg-transparent p-1" aria-label="انتخاب رنگ" />
            <Input dir="ltr" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
          </div>
        </Field>
        <Field label="نشانی" className="sm:col-span-2">
          <Textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <p className="text-xs text-[var(--text-faint)]">کد سازمان: {org.slug} • صنعت پایه: {org.industry}</p>
        <Button
          loading={mut.isPending}
          disabled={isPublicDemo || name.trim().length < 2 || !/^#[0-9A-Fa-f]{6}$/.test(accentColor)}
          onClick={() => mut.mutate(tInput({ name: name.trim(), province, city: city.trim(), address: address.trim(), currency, calendar, accentColor, logoText: logoText.trim() }))}
        >
          ذخیره تنظیمات سازمان
        </Button>
      </div>
    </div>
  );
}

function BranchesTab() {
  const { tInput, can, refreshContext } = useWorkspace();
  const utils = trpc.useUtils();
  const q = trpc.team.listBranches.useQuery(tInput({}));
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<number | undefined>(undefined);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const createMut = trpc.team.createBranch.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("شعبه جدید ثبت شد.");
      setModalOpen(false);
      void utils.team.listBranches.invalidate();
      void refreshContext();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const updateMut = trpc.team.updateBranch.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("اطلاعات شعبه بروزرسانی شد.");
      setModalOpen(false);
      void utils.team.listBranches.invalidate();
      void refreshContext();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const deleteMut = trpc.team.deleteBranch.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("شعبه حذف شد.");
      setDeleteId(null);
      void utils.team.listBranches.invalidate();
      void refreshContext();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--text-secondary)]">مدیریت شعب فیزیکی سازمان و اطلاعات تماس آن‌ها.</p>
        {can("team.manage") ? (
          <Button onClick={() => {
            setEditId(undefined);
            setName("");
            setCity("");
            setAddress("");
            setPhone("");
            setModalOpen(true);
          }}><Plus className="ml-1 h-4 w-4" /> افزودن شعبه</Button>
        ) : null}
      </div>
      {q.isLoading ? <PageLoading /> : q.isError ? queryErrorView(q.error, () => void q.refetch()) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(q.data ?? []).map((b) => (
            <div key={b.id} className="brand-card p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{b.name}</h3>
                {b.isMain ? <Badge tone="green">شعبه اصلی</Badge> : null}
              </div>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{b.city || "—"} {b.address ? `• ${b.address}` : ""}</p>
              {b.phone ? <p className="mt-1 text-xs text-[var(--text-faint)]">{toFaDigits(b.phone)}</p> : null}
              {can("team.manage") ? (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => {
                    setEditId(b.id);
                    setName(b.name);
                    setCity(b.city || "");
                    setAddress(b.address || "");
                    setPhone(b.phone || "");
                    setModalOpen(true);
                  }}>ویرایش</Button>
                  {!b.isMain ? <Button size="sm" variant="ghost" onClick={() => setDeleteId(b.id)}><Trash2 className="h-4 w-4 text-[var(--danger)]" /></Button> : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? "ویرایش شعبه" : "شعبه جدید"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>انصراف</Button>
            <Button loading={createMut.isPending || updateMut.isPending} onClick={() => {
              if (name.trim().length < 2) return toast.error("نام شعبه الزامی است.");
              if (editId) updateMut.mutate(tInput({ branchId: editId, name: name.trim(), city: city.trim(), address: address.trim(), phone: phone.trim() }));
              else createMut.mutate(tInput({ name: name.trim(), city: city.trim() || undefined, address: address.trim() || undefined, phone: phone.trim() || undefined }));
            }}>ذخیره</Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="نام شعبه" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="شهر"><Input value={city} onChange={(e) => setCity(e.target.value)} /></Field>
          <Field label="نشانی" className="sm:col-span-2"><Input value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
          <Field label="تلفن تماس"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        </div>
      </Modal>

      <ConfirmModal
        open={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId !== null && deleteMut.mutate(tInput({ branchId: deleteId }))}
        title="حذف شعبه"
        description="شعبه از فهرست حذف می‌شود. این عمل روی رکوردهای مالی ثبت‌شده اثر بازنویسی ندارد."
        confirmLabel="حذف شعبه"
        danger
        loading={deleteMut.isPending}
      />
    </div>
  );
}

const CUSTOM_FIELD_TYPES: { value: CustomFieldType; label: string }[] = [
  { value: "text", label: "متن کوتاه" },
  { value: "number", label: "عدد" },
  { value: "date", label: "تاریخ" },
  { value: "select", label: "انتخاب از لیست" },
  { value: "multiselect", label: "چند انتخابی" },
  { value: "checkbox", label: "چک‌باکس" },
  { value: "currency", label: "مبلغ پولی" },
  { value: "phone", label: "شماره تماس" },
  { value: "email", label: "ایمیل" },
  { value: "relation", label: "ارتباط" },
];

function CustomizationTab() {
  const { org, template, tInput, refreshContext, isPublicDemo } = useWorkspace();
  const [sub, setSub] = useState("modules");
  const [enabled, setEnabled] = useState<string[]>(org.enabledModules ?? []);
  const [hidden, setHidden] = useState<string[]>(org.hiddenModules ?? []);
  const [navOrder, setNavOrder] = useState<string[]>(org.navOrder ?? []);
  const [stages, setStages] = useState<PipelineStage[]>(org.pipelineStages?.length ? org.pipelineStages : template.pipelineStages);
  const [fields, setFields] = useState<CustomFieldDef[]>(org.customFields ?? []);


  const saveMut = trpc.orgs.saveCustomization.useMutation({
    onSuccess: async (res) => {
      emitMutationResult(res);
      toast.success("سفارشی‌سازی فضای کاری ذخیره و اعمال شد.");
      await refreshContext();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const orderedModules = useMemo(() => {
    const list = [...template.modules];
    list.sort((a, b) => {
      const ia = navOrder.indexOf(a.key);
      const ib = navOrder.indexOf(b.key);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return list;
  }, [template.modules, navOrder]);

  function moveModule(key: string, dir: -1 | 1) {
    const keys = orderedModules.map((m) => m.key);
    const idx = keys.indexOf(key);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= keys.length) return;
    const next = [...keys];
    [next[idx], next[swap]] = [next[swap], next[idx]];
    setNavOrder(next);
  }

  return (
    <div className="space-y-4">
      <Tabs
        items={[{ key: "modules", label: "ماژول‌ها و چیدمان منو" }, { key: "pipeline", label: "مراحل قیف فروش" }, { key: "fields", label: "فیلدهای اختصاصی" }]}
        value={sub}
        onChange={setSub}
      />

      {sub === "modules" ? (
        <div className="brand-card space-y-3 p-5">
          <p className="text-xs leading-6 text-[var(--text-secondary)]">
            ماژول‌های غیرفعال یا مخفی از منوی فضای کاری حذف می‌شوند. دسترسی نقش‌های کاربران همچنان توسط سرور بررسی می‌شود (پنهان‌کردن ماژول به‌تنهایی جایگزین کنترل مجوز نیست). داشبورد همیشه فعال باقی می‌ماند.
          </p>
          <div className="divide-y divide-[var(--border-color)]">
            {orderedModules.map((m, idx) => {
              const isDashboard = m.view === "dashboard" || m.key === "dashboard";
              const isOn = isDashboard || (enabled.length === 0 ? m.defaultEnabled : enabled.includes(m.key));
              return (
                <div key={m.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex flex-col">
                      <Button size="icon" variant="ghost" disabled={idx === 0} onClick={() => moveModule(m.key, -1)} aria-label="بالا بردن در منو"><ArrowUp className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" disabled={idx === orderedModules.length - 1} onClick={() => moveModule(m.key, 1)} aria-label="پایین بردن در منو"><ArrowDown className="h-3.5 w-3.5" /></Button>
                    </div>
                    <div>
                      <p className="text-sm font-bold">{m.labelFa}</p>
                      <p className="text-xs text-[var(--text-faint)]">{m.descriptionFa || m.path}</p>
                    </div>
                  </div>
                  <Toggle
                    checked={isOn}
                    disabled={isDashboard}
                    label={isDashboard ? "همیشه فعال" : isOn ? "فعال" : "غیرفعال"}
                    onChange={(v) => {
                      const baseEnabled = enabled.length === 0 ? template.modules.filter((x) => x.defaultEnabled).map((x) => x.key) : [...enabled];
                      if (v) {
                        setEnabled(Array.from(new Set([...baseEnabled, m.key])));
                        setHidden(hidden.filter((k) => k !== m.key));
                      } else {
                        setEnabled(baseEnabled.filter((k) => k !== m.key));
                        if (!hidden.includes(m.key)) setHidden([...hidden, m.key]);
                      }
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {sub === "pipeline" ? (
        <div className="brand-card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">مراحل قیف معاملات (CRM)</h3>
            <Button size="sm" variant="outline" onClick={() => setStages([...stages, { key: `stage_${Date.now().toString(36)}`, label: "مرحله جدید", color: "#C74D38", probability: 50 }])}>
              <Plus className="ml-1 h-4 w-4" /> افزودن مرحله
            </Button>
          </div>
          {stages.map((st, idx) => (
            <div key={`${st.key}-${idx}`} className="grid gap-2 rounded-xl bg-[var(--bg-muted)] p-3 sm:grid-cols-5">
              <Input value={st.label} onChange={(e) => setStages(stages.map((s, i) => i === idx ? { ...s, label: e.target.value } : s))} placeholder="عنوان مرحله" />
              <Input dir="ltr" value={st.key} onChange={(e) => setStages(stages.map((s, i) => i === idx ? { ...s, key: e.target.value.replace(/\s+/g, "_") } : s))} placeholder="key" />
              <input type="color" value={st.color || "#C74D38"} onChange={(e) => setStages(stages.map((s, i) => i === idx ? { ...s, color: e.target.value } : s))} className="h-11 w-full rounded-lg border border-[var(--border-color)] p-1" aria-label="رنگ مرحله" />
              <Input type="number" min={0} max={100} value={st.probability} onChange={(e) => setStages(stages.map((s, i) => i === idx ? { ...s, probability: Number(e.target.value) } : s))} placeholder="احتمال ٪" />
              <Button variant="ghost" disabled={stages.length <= 1} onClick={() => setStages(stages.filter((_, i) => i !== idx))}>حذف</Button>
            </div>
          ))}
        </div>
      ) : null}

      {sub === "fields" ? (
        <div className="brand-card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">فیلدهای سفارشی داده‌ها</h3>
            <Button size="sm" variant="outline" onClick={() => setFields([...fields, { id: `cf_${Date.now().toString(36)}`, entity: "customer", key: `field_${fields.length + 1}`, label: "فیلد جدید", type: "text", required: false }])}>
              <Plus className="ml-1 h-4 w-4" /> افزودن فیلد
            </Button>
          </div>
          {fields.length === 0 ? <p className="text-xs text-[var(--text-faint)]">فیلد اختصاصی تعریف نشده است.</p> : null}
          {fields.map((f, idx) => (
            <div key={f.id} className="space-y-2 rounded-xl border border-[var(--border-color)] p-3">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="عنوان فیلد"><Input value={f.label} onChange={(e) => setFields(fields.map((x, i) => i === idx ? { ...x, label: e.target.value } : x))} /></Field>
                <Field label="کلید انگلیسی (key)"><Input dir="ltr" value={f.key} onChange={(e) => setFields(fields.map((x, i) => i === idx ? { ...x, key: e.target.value.replace(/[^a-zA-Z0-9_]/g, "") } : x))} /></Field>
                <Field label="موجودیت">
                  <Select value={f.entity} onChange={(e) => setFields(fields.map((x, i) => i === idx ? { ...x, entity: e.target.value as CustomFieldDef["entity"] } : x))}>
                    <option value="customer">مشتری</option>
                    <option value="property">ملک</option>
                    <option value="project">پروژه / پرونده</option>
                    <option value="catalog">کالا / خدمت</option>
                  </Select>
                </Field>
                <Field label="نوع فیلد">
                  <Select value={f.type} onChange={(e) => setFields(fields.map((x, i) => i === idx ? { ...x, type: e.target.value as CustomFieldType } : x))}>
                    {CUSTOM_FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </Select>
                </Field>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Toggle checked={!!f.required} onChange={(v) => setFields(fields.map((x, i) => i === idx ? { ...x, required: v } : x))} label="الزامی" />
                <Button size="sm" variant="ghost" onClick={() => setFields(fields.filter((_, i) => i !== idx))}>حذف فیلد</Button>
              </div>
              {f.type === "select" || f.type === "multiselect" ? (
                <Field label="گزینه‌ها (با ویرگول جدا کنید)">
                  <Input value={(f.options ?? []).join("، ")} onChange={(e) => setFields(fields.map((x, i) => i === idx ? { ...x, options: e.target.value.split(/[،,]/).map((s) => s.trim()).filter(Boolean) } : x))} />
                </Field>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-3">
        <Button loading={saveMut.isPending} disabled={isPublicDemo} onClick={() => saveMut.mutate(tInput({
          enabledModules: enabled.length === 0 ? Array.from(new Set(["dashboard", ...template.modules.filter((m) => m.defaultEnabled).map((m) => m.key)])) : Array.from(new Set(["dashboard", ...enabled])),
          hiddenModules: hidden,
          navOrder,
          pipelineStages: stages.filter((s) => s.key.trim() && s.label.trim()),
          customFields: fields.filter((f) => f.key.trim() && f.label.trim()),
        }))}>
          ذخیره سفارشی‌سازی
        </Button>
        {isPublicDemo ? <span className="text-xs text-[var(--text-faint)]">سفارشی‌سازی در دموی عمومی فقط برای حساب مدیر نمایشی باز است.</span> : null}
      </div>
    </div>
  );
}

function TemplatesTab() {
  const { tInput, template, isPublicDemo, refreshContext } = useWorkspace();
  const utils = trpc.useUtils();
  const templatesQ = trpc.orgs.listTemplates.useQuery();
  const [installKey, setInstallKey] = useState<string | null>(null);
  const [removeSampleOpen, setRemoveSampleOpen] = useState(false);

  const installMut = trpc.orgs.installTemplate.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("قالب صنعتی با موفقیت ادغام شد (ماژول‌های جدید اضافه شدند و سفارشی‌سازی فعلی شما حفظ شد).");
      setInstallKey(null);
      void refreshContext();
      void utils.industry.listCatalog.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const removeSampleMut = trpc.orgs.removeSampleData.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("داده‌های نمونه اولیه حذف شدند؛ داده‌های واقعی ثبت‌شده توسط شما حفظ شدند.");
      setRemoveSampleOpen(false);
      void refreshContext();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-4">
      <div className="brand-card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="text-xs text-[var(--text-faint)]">قالب فعال فضای کاری</p>
          <h3 className="text-lg font-black">{template.nameFa} — {template.nameEn}</h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{template.descriptionFa}</p>
        </div>
        <Button variant="danger" onClick={() => setRemoveSampleOpen(true)} disabled={isPublicDemo}>حذف داده‌های نمونه اولیه</Button>
      </div>

      <div className="brand-card space-y-3 p-5">
        <h3 className="font-bold">نصب / ادغام قالب صنعت دیگر</h3>
        <p className="text-xs leading-6 text-[var(--text-secondary)]">
          با نصب یک قالب دیگر، ماژول‌ها و فیلدهای مکمل آن صنعت به سازمان شما اضافه می‌شوند و سفارشی‌سازی‌هایی که قبلاً کرده‌اید بازنویسی نمی‌شوند. داده‌های موجود مشتریان و سفارش‌ها حذف نمی‌شوند.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(templatesQ.data ?? []).map((t) => (
            <div key={t.key} className={`rounded-xl border p-3 ${t.key === template.key ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]" : "border-[var(--border-color)]"}`}>
              <p className="font-bold text-sm">{t.nameFa}</p>
              <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{t.taglineFa}</p>
              <Button
                className="mt-3 w-full"
                size="sm"
                variant="outline"
                disabled={t.key === template.key || isPublicDemo}
                onClick={() => setInstallKey(t.key)}
              >
                {t.key === template.key ? "قالب فعلی" : "نصب / ادغام این قالب"}
              </Button>
            </div>
          ))}
        </div>
      </div>

      <ConfirmModal
        open={installKey !== null}
        onClose={() => setInstallKey(null)}
        onConfirm={() => installKey && installMut.mutate(tInput({ templateKey: installKey }))}
        title="نصب و ادغام قالب صنعتی"
        description="ماژول‌ها و گردش‌کارهای قالب انتخاب‌شده به سازمان اضافه می‌شوند. سفارشی‌سازی‌های فعلی شما حفظ می‌شود."
        confirmLabel="ادغام قالب"
        loading={installMut.isPending}
      />
      <ConfirmModal
        open={removeSampleOpen}
        onClose={() => setRemoveSampleOpen(false)}
        onConfirm={() => removeSampleMut.mutate(tInput({}))}
        title="حذف داده‌های نمونه"
        description="فقط رکوردهایی که هنگام راه‌اندازی با برچسب نمونه (Sample) ساخته شدند حذف می‌شوند و اطلاعات واقعی شما حفظ می‌گردد."
        confirmLabel="حذف داده‌های نمونه"
        danger
        loading={removeSampleMut.isPending}
      />
    </div>
  );
}

type ProviderInfo = RouterOutputs["integrations"]["list"]["providers"][number];



function ProviderCard({ provider, onChanged }: { provider: ProviderInfo; onChanged: () => void }) {
  const { tInput } = useWorkspace();
  const [creds, setCreds] = useState<Record<string, string>>({});
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);


  const saveMut = trpc.integrations.saveConfig.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("اطلاعات اتصال ذخیره شد.");
      setCreds({});
      onChanged();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const testMut = trpc.integrations.testConnection.useMutation({
    onSuccess: (res) => {
      setTestMsg({ ok: res.ok, text: res.message });
      onChanged();
    },
    onError: (e) => {
      setTestMsg({ ok: false, text: friendlyError(e) });
      onChanged();
    },
  });

  return (
    <div className="brand-card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">{provider.name}</h3>
        <Badge tone={provider.status === "connected" ? "green" : provider.status === "error" ? "red" : "neutral"}>
          {provider.status === "connected" ? "متصل" : provider.status === "error" ? "خطا در اتصال" : "پیکربندی نشده"}
        </Badge>
      </div>
      <p className="text-xs leading-6 text-[var(--text-secondary)]">{provider.description}</p>

      {Object.keys(provider.maskedCredentials).length > 0 ? (
        <div className="rounded-lg bg-[var(--bg-muted)] p-2.5 text-xs">
          <p className="mb-1 text-[var(--text-faint)]">مقادیر ذخیره‌شده (مخفی‌شده):</p>
          {Object.entries(provider.maskedCredentials).map(([k, v]) => (
            <p key={k} className="font-mono text-[11px]" dir="ltr">{k}: {v}</p>
          ))}
        </div>
      ) : null}

      {provider.fields.length === 0 ? (
        <div className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs leading-6 text-[var(--text-secondary)]">
          این درگاه برای امنیت حداکثری فقط از طریق متغیر محیطی سرور پیکربندی می‌شود ({provider.id === "zarinpal" ? "ZARINPAL_MERCHANT_ID" : "IDPAY_API_KEY"}). کلید پرداخت هرگز از مرورگر ثبت نمی‌شود.
        </div>
      ) : (
        <div className="space-y-2">
          {provider.fields.map((f) => (
            <Field key={f.key} label={f.label} required={!f.optional}>
              <Input
                type={f.secret ? "password" : "text"}
                dir="ltr"
                autoComplete="off"
                value={creds[f.key] || ""}
                onChange={(e) => setCreds({ ...creds, [f.key]: e.target.value })}
                placeholder={provider.maskedCredentials[f.key] ? `ذخیره‌شده: ${provider.maskedCredentials[f.key]}` : f.placeholder}
              />
            </Field>
          ))}
        </div>
      )}

      {provider.lastError ? <p className="text-xs text-[var(--danger)]">آخرین خطا: {provider.lastError}</p> : null}
      {testMsg ? (
        <p className={`rounded-xl px-3 py-2 text-xs ${testMsg.ok ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--danger-soft)] text-[var(--danger)]"}`}>{testMsg.text}</p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {provider.fields.length > 0 ? (
          <Button size="sm" loading={saveMut.isPending} onClick={() => {
            const clean: Record<string, string> = {};
            for (const [k, v] of Object.entries(creds)) {
              if (v.trim()) clean[k] = v.trim();
            }
            saveMut.mutate(tInput({ provider: provider.id, credentials: clean }));
          }}>ذخیره اطلاعات</Button>
        ) : null}
        <Button size="sm" variant="outline" loading={testMut.isPending} onClick={() => {
          setTestMsg(null);
          testMut.mutate(tInput({ provider: provider.id }));
        }}>تست واقعی اتصال</Button>
      </div>
      {provider.lastCheckedAt ? <p className="text-[11px] text-[var(--text-faint)]">آخرین بررسی: {formatJalaliDateTime(provider.lastCheckedAt)}</p> : null}
    </div>
  );
}

const WEBHOOK_EVENT_OPTIONS = [
  { key: "customer.created", label: "مشتری جدید" },
  { key: "order.created", label: "سفارش جدید" },
  { key: "order.completed", label: "تکمیل سفارش" },
  { key: "booking.created", label: "نوبت جدید" },
  { key: "payment.paid", label: "پرداخت تأییدشده" },
  { key: "workflow.webhook", label: "رویداد گردش‌کار" },
];

const API_SCOPES = ["customers:read", "customers:write", "orders:read", "orders:write"] as const;

function IntegrationsTab() {
  const { tInput, can, isPublicDemo } = useWorkspace();
  const utils = trpc.useUtils();
  const canManageIntegrations = can("integrations.manage");
  const [sub, setSub] = useState("providers");

  const listQ = trpc.integrations.list.useQuery(tInput({}));
  const logsQ = trpc.integrations.logs.useQuery(tInput({}), { enabled: canManageIntegrations && (sub === "logs" || sub === "providers") });
  const commQ = trpc.integrations.communicationLogs.useQuery(tInput({}), { enabled: sub === "messages" });
  const apiKeysQ = trpc.integrations.listApiKeys.useQuery(tInput({}), { enabled: canManageIntegrations && sub === "api" });
  const webhooksQ = trpc.integrations.listWebhooks.useQuery(tInput({}), { enabled: canManageIntegrations && sub === "webhooks" });

  const refreshIntegrations = () => {
    void utils.integrations.list.invalidate();
    void utils.integrations.logs.invalidate();
  };

  // Test message state
  const [msgChannel, setMsgChannel] = useState<"sms" | "telegram" | "email" | "internal">("internal");
  const [msgRecipient, setMsgRecipient] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [msgResult, setMsgResult] = useState<string | null>(null);
  const sendMsgMut = trpc.integrations.sendTestMessage.useMutation({
    onSuccess: (res) => {
      const r = asRec(res);
      const statusText = asStr(r.status, "") || asStr(r.smsStatus, "");
      const messageText = asStr(r.message, "") || asStr(r.detail, "");
      setMsgResult(messageText || `نتیجه ارسال ثبت شد. ${statusText ? `وضعیت: ${statusText}` : ""}`);
      toast.success("نتیجه ارسال پیام بررسی شد.");
      void utils.integrations.communicationLogs.invalidate();
      void utils.integrations.logs.invalidate();
    },
    onError: (e) => {
      setMsgResult(friendlyError(e));
      toast.error(friendlyError(e));
      void utils.integrations.communicationLogs.invalidate();
    },
  });

  // API key state
  const [apiModal, setApiModal] = useState(false);
  const [apiName, setApiName] = useState("");
  const [apiScopes, setApiScopes] = useState<string[]>(["customers:read"]);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [revokeKeyId, setRevokeKeyId] = useState<number | null>(null);
  const createKeyMut = trpc.integrations.createApiKey.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      setCreatedKey(res.apiKey);
      setApiModal(false);
      setApiName("");
      void utils.integrations.listApiKeys.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const revokeKeyMut = trpc.integrations.revokeApiKey.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("کلید API باطل شد.");
      setRevokeKeyId(null);
      void utils.integrations.listApiKeys.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  // Webhook state
  const [hookModal, setHookModal] = useState(false);
  const [hookUrl, setHookUrl] = useState("");
  const [hookSecret, setHookSecret] = useState("");
  const [hookEvents, setHookEvents] = useState<string[]>(["customer.created"]);
  const [deleteHookId, setDeleteHookId] = useState<number | null>(null);
  const createHookMut = trpc.integrations.createWebhook.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وب‌هوک ثبت شد.");
      setHookModal(false);
      setHookUrl("");
      setHookSecret("");
      void utils.integrations.listWebhooks.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const toggleHookMut = trpc.integrations.toggleWebhook.useMutation({
    onSuccess: () => void utils.integrations.listWebhooks.invalidate(),
    onError: (e) => toast.error(friendlyError(e)),
  });
  const testHookMut = trpc.integrations.testWebhook.useMutation({
    onSuccess: (res) => {
      const r = asRec(res);
      toast.success(asStr(r.message, "وب‌هوک آزمایشی ارسال شد؛ نتیجه در تاریخچه تحویل‌ها قابل مشاهده است."));
      void utils.integrations.listWebhooks.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const deleteHookMut = trpc.integrations.deleteWebhook.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وب‌هوک حذف شد.");
      setDeleteHookId(null);
      void utils.integrations.listWebhooks.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const canIntegrate = canManageIntegrations && !isPublicDemo;

  return (
    <div className="space-y-4">
      <Tabs
        items={[
          { key: "providers", label: "سرویس‌ها و درگاه‌ها" },
          { key: "messages", label: "ارسال پیام آزمایشی" },
          ...(canManageIntegrations ? [{ key: "api", label: "کلیدهای API و REST" }, { key: "webhooks", label: "وب‌هوک‌های خروجی" }, { key: "logs", label: "لاگ اتصالات" }] : []),
        ]}
        value={sub}
        onChange={setSub}
      />

      {isPublicDemo ? <p className="rounded-xl bg-[var(--bg-muted)] px-4 py-2 text-xs text-[var(--text-secondary)]">برای حفظ امنیت دموهای مشترک، تغییر تنظیمات اتصالات، کلیدها و وب‌هوک‌ها در دموی عمومی غیرفعال است.</p> : null}

      {sub === "providers" ? (
        listQ.isLoading ? <PageLoading /> : listQ.isError ? queryErrorView(listQ.error, () => void listQ.refetch()) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(listQ.data?.providers ?? []).map((p) => <ProviderCard key={p.id} provider={p} onChanged={refreshIntegrations} />)}
          </div>
        )
      ) : null}

      {sub === "messages" ? (
        <div className="space-y-4">
          <div className="brand-card space-y-3 p-5">
            <h3 className="font-bold">ارسال پیام آزمایشی / داخلی</h3>
            <p className="text-xs leading-6 text-[var(--text-secondary)]">
              برای ارسال پیامک، پیامک باید در «کاوه‌نگار» یا «ملی‌پیامک» پیکربندی شده باشد. کانال «اعلان داخلی» بدون سرویس خارجی، پیام واقعی را در اعلان‌های داخل برنامه درج می‌کند. وضعیت واقعی هر ارسال در جدول پایین ثبت می‌شود.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="کانال ارسال">
                <Select value={msgChannel} onChange={(e) => setMsgChannel(e.target.value as typeof msgChannel)}>
                  <option value="internal">اعلان داخلی برنامه</option>
                  <option value="sms">پیامک (SMS)</option>
                  <option value="telegram">پیام تلگرام</option>
                  <option value="email">ایمیل</option>
                </Select>
              </Field>
              <Field label={msgChannel === "internal" ? "نام یا مشخصه عضو گیرنده" : msgChannel === "email" ? "نشانی ایمیل گیرنده" : "شماره / شناسه گیرنده"} required>
                <Input value={msgRecipient} onChange={(e) => setMsgRecipient(e.target.value)} dir={msgChannel === "email" ? "ltr" : "rtl"} placeholder={msgChannel === "sms" ? "0912xxxxxxx" : msgChannel === "internal" ? "نام عضو یا all" : undefined} />
              </Field>
            </div>
            <Field label="متن پیام" required>
              <Textarea rows={2} value={msgBody} onChange={(e) => setMsgBody(e.target.value)} />
            </Field>
            <Button disabled={!canIntegrate} loading={sendMsgMut.isPending} onClick={() => {
              setMsgResult(null);
              sendMsgMut.mutate(tInput({ channel: msgChannel, recipient: msgRecipient.trim(), message: msgBody.trim() }));
            }}>ارسال واقعی و ثبت نتیجه</Button>
            {msgResult ? <p className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs leading-6">{msgResult}</p> : null}
          </div>

          <div className="brand-card p-4">
            <h3 className="mb-3 font-bold">تاریخچه پیام‌های ارسالی سازمان</h3>
            {commQ.isLoading ? <PageLoading /> : (commQ.data ?? []).length === 0 ? <p className="text-xs text-[var(--text-faint)]">پیامی ثبت نشده است.</p> : (
              <div className="space-y-2">
                {(commQ.data ?? []).map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-muted)] p-3 text-xs">
                    <div>
                      <p className="font-bold">{c.message}</p>
                      <p className="text-[var(--text-faint)]">کانال: {c.channel} • گیرنده: {c.recipient} • سرویس: {c.provider}</p>
                    </div>
                    <div className="text-left">
                      <Badge tone={c.status === "sent" || c.status === "delivered" ? "green" : c.status === "failed" || c.status === "error" ? "red" : "amber"}>{c.status}</Badge>
                      <p className="mt-1 text-[10px] text-[var(--text-faint)]">{formatJalaliDateTime(c.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {sub === "api" && canManageIntegrations ? (
        <div className="space-y-4">
          {createdKey ? (
            <div className="rounded-2xl border-2 border-[var(--accent-primary)] bg-[var(--accent-soft)] p-5 text-[var(--accent-on-soft)]">
              <p className="font-bold">کلید API جدید ساخته شد — فقط همین یک‌بار نمایش داده می‌شود</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="block flex-1 break-all rounded-xl bg-[var(--bg-surface)] p-3 font-mono text-sm" dir="ltr">{createdKey}</code>
                <Button size="sm" onClick={() => {
                  void navigator.clipboard.writeText(createdKey).then(() => toast.success("کلید کپی شد."));
                }}>کپی کلید</Button>
              </div>
              <p className="mt-2 text-xs">این کلید در دیتابیس فقط به‌صورت هش ذخیره می‌شود و پس از بستن این پیام دیگر قابل بازیابی نیست.</p>
              <Button className="mt-2" size="sm" variant="outline" onClick={() => setCreatedKey(null)}>بستن نمایش کلید</Button>
            </div>
          ) : null}

          <div className="brand-card space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">کلیدهای دسترسی API</h3>
              <Button size="sm" onClick={() => setApiModal(true)} disabled={isPublicDemo}><Plus className="ml-1 h-4 w-4" /> ساخت کلید جدید</Button>
            </div>
            {(apiKeysQ.data ?? []).length === 0 ? <p className="text-xs text-[var(--text-faint)]">کلید API ساخته نشده است.</p> : (
              <div className="divide-y divide-[var(--border-color)]">
                {(apiKeysQ.data ?? []).map((k) => (
                  <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <p className="font-bold">{k.name} {k.revokedAt ? <Badge tone="red">باطل شده</Badge> : <Badge tone="green">فعال</Badge>}</p>
                      <p className="text-xs text-[var(--text-faint)]" dir="ltr">{k.prefix}•••• • {k.scopes.join(", ")}</p>
                    </div>
                    {!k.revokedAt ? <Button size="sm" variant="outline" onClick={() => setRevokeKeyId(k.id)}>ابطال کلید</Button> : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="brand-card space-y-2 p-5 text-xs">
            <h3 className="text-sm font-bold">مستندات سریع REST API (<code dir="ltr">/api/v1</code>)</h3>
            <p className="leading-6 text-[var(--text-secondary)]">تمام درخواست‌ها باید هدر <code dir="ltr">Authorization: Bearer &lt;API_KEY&gt;</code> داشته باشند. داده‌ها فقط در محدوده سازمان صادرکننده کلید قابل دسترسی‌اند.</p>
            <ul className="list-disc space-y-1 pr-5 leading-6 text-[var(--text-secondary)]">
              <li><code dir="ltr">GET /api/v1/customers?limit=50&amp;offset=0</code> — دریافت مشتریان (سکوپ <code dir="ltr">customers:read</code>)</li>
              <li><code dir="ltr">POST /api/v1/customers</code> — ثبت مشتری جدید با JSON (<code dir="ltr">{"name, phone, email, notes"}</code> — سکوپ <code dir="ltr">customers:write</code>)</li>
              <li><code dir="ltr">GET /api/v1/orders?limit=50</code> — دریافت سفارش‌ها (سکوپ <code dir="ltr">orders:read</code>)</li>
              <li><code dir="ltr">POST /api/v1/orders</code> — ثبت سفارش جدید با اقلام (سکوپ <code dir="ltr">orders:write</code>)</li>
            </ul>
          </div>
        </div>
      ) : null}

      {sub === "webhooks" && canManageIntegrations ? (
        <div className="space-y-4">
          <div className="brand-card space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-bold"><Webhook className="h-4 w-4" /> وب‌هوک‌های خروجی سازمان</h3>
              <Button size="sm" onClick={() => setHookModal(true)} disabled={isPublicDemo}><Plus className="ml-1 h-4 w-4" /> افزودن وب‌هوک</Button>
            </div>
            <p className="text-xs text-[var(--text-faint)]">نشانی‌های localhost و IP خصوصی به دلیل محافظت SSRF مجاز نیستند. امضای HMAC با Secret وب‌هوک ارسال می‌شود.</p>
            {(webhooksQ.data?.webhooks ?? []).length === 0 ? <p className="text-xs text-[var(--text-faint)]">وب‌هوکی ثبت نشده است.</p> : (
              <div className="divide-y divide-[var(--border-color)]">
                {(webhooksQ.data?.webhooks ?? []).map((w) => (
                  <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono font-bold" dir="ltr">{w.url}</p>
                      <div className="mt-1 flex flex-wrap gap-1">{asArrStrings(w.events).map((ev) => <Badge key={ev} tone="neutral">{ev}</Badge>)}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Toggle checked={w.isActive} onChange={(v) => toggleHookMut.mutate(tInput({ id: w.id, active: v }))} label={w.isActive ? "فعال" : "غیرفعال"} />
                      <Button size="sm" variant="outline" loading={testHookMut.isPending} onClick={() => testHookMut.mutate(tInput({ id: w.id }))}>ارسال تست</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDeleteHookId(w.id)} aria-label="حذف وب‌هوک"><Trash2 className="h-4 w-4 text-[var(--danger)]" /></Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="brand-card space-y-2 p-4">
            <h3 className="font-bold text-sm">تاریخچه تحویل وب‌هوک‌ها</h3>
            {(webhooksQ.data?.deliveries ?? []).length === 0 ? <p className="text-xs text-[var(--text-faint)]">تحویلی ثبت نشده است.</p> : (
              <div className="space-y-1.5 text-xs">
                {(webhooksQ.data?.deliveries ?? []).slice(0, 20).map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between rounded-lg bg-[var(--bg-muted)] px-3 py-2">
                    <span>{d.eventType} • کد پاسخ: {d.statusCode || "—"}</span>
                    <div className="flex items-center gap-2">
                      <Badge tone={d.success ? "green" : "red"}>{d.success ? "موفق" : "ناموفق"}</Badge>
                      <span className="text-[10px] text-[var(--text-faint)]">{formatJalaliDateTime(d.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {sub === "logs" && canManageIntegrations ? (
        <div className="brand-card p-4">
          {logsQ.isLoading ? <PageLoading /> : (logsQ.data ?? []).length === 0 ? <p className="text-xs text-[var(--text-faint)]">لاگی ثبت نشده است.</p> : (
            <div className="space-y-2">
              {(logsQ.data ?? []).map((l) => (
                <div key={l.id} className="rounded-xl border border-[var(--border-color)] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{l.provider} / {l.action}</span>
                    <div className="flex items-center gap-2">
                      <Badge tone={l.status === "success" || l.status === "connected" ? "green" : "red"}>{l.status}</Badge>
                      <span className="text-[10px] text-[var(--text-faint)]">{formatJalaliDateTime(l.createdAt)}</span>
                    </div>
                  </div>
                  {l.responseSummary ? <p className="mt-1 text-[var(--text-secondary)]">{l.responseSummary}</p> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <Modal
        open={apiModal}
        onClose={() => setApiModal(false)}
        title="ساخت کلید API جدید"
        footer={
          <>
            <Button variant="outline" onClick={() => setApiModal(false)}>انصراف</Button>
            <Button loading={createKeyMut.isPending} onClick={() => {
              if (apiName.trim().length < 2) return toast.error("نام کلید الزامی است.");
              if (apiScopes.length === 0) return toast.error("حداقل یک سطح دسترسی انتخاب کنید.");
              createKeyMut.mutate(tInput({ name: apiName.trim(), scopes: apiScopes.filter((s): s is (typeof API_SCOPES)[number] => (API_SCOPES as readonly string[]).includes(s)) }));
            }}>ساخت کلید</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="نام کلید (مثلاً اتصال حسابداری)" required><Input value={apiName} onChange={(e) => setApiName(e.target.value)} /></Field>
          <Field label="سطوح دسترسی (Scopes)">
            <div className="space-y-2">
              {API_SCOPES.map((s) => (
                <label key={s} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                    checked={apiScopes.includes(s)}
                    onChange={(e) => setApiScopes(e.target.checked ? [...apiScopes, s] : apiScopes.filter((x) => x !== s))}
                  />
                  <code dir="ltr">{s}</code>
                </label>
              ))}
            </div>
          </Field>
        </div>
      </Modal>

      <ConfirmModal
        open={revokeKeyId !== null}
        onClose={() => setRevokeKeyId(null)}
        onConfirm={() => revokeKeyId !== null && revokeKeyMut.mutate(tInput({ id: revokeKeyId }))}
        title="ابطال کلید API"
        description="پس از ابطال، هر سیستم خارجی که از این کلید استفاده می‌کند بلافاصله دسترسی خود را از دست خواهد داد."
        confirmLabel="ابطال کلید"
        danger
        loading={revokeKeyMut.isPending}
      />

      <Modal
        open={hookModal}
        onClose={() => setHookModal(false)}
        title="ثبت وب‌هوک خروجی جدید"
        footer={
          <>
            <Button variant="outline" onClick={() => setHookModal(false)}>انصراف</Button>
            <Button loading={createHookMut.isPending} onClick={() => {
              if (!hookUrl.trim().startsWith("http")) return toast.error("آدرس وب‌هوک باید با http یا https شروع شود.");
              if (hookEvents.length === 0) return toast.error("حداقل یک رویداد انتخاب کنید.");
              createHookMut.mutate(tInput({ url: hookUrl.trim(), events: hookEvents, secret: hookSecret.trim() || undefined }));
            }}>ثبت وب‌هوک</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="نشانی URL مقصد" required>
            <Input dir="ltr" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} placeholder="https://example.com/api/paramis-hook" />
          </Field>
          <Field label="Secret امضای HMAC (اختیاری — در صورت خالی بودن خودکار ساخته می‌شود)">
            <Input dir="ltr" value={hookSecret} onChange={(e) => setHookSecret(e.target.value)} />
          </Field>
          <Field label="رویدادهای مشترک">
            <div className="grid gap-2 sm:grid-cols-2">
              {WEBHOOK_EVENT_OPTIONS.map((ev) => (
                <label key={ev.key} className="flex items-center gap-2 rounded-lg bg-[var(--bg-muted)] p-2 text-xs">
                  <input type="checkbox" checked={hookEvents.includes(ev.key)} onChange={(e) => setHookEvents(e.target.checked ? [...hookEvents, ev.key] : hookEvents.filter((x) => x !== ev.key))} className="h-4 w-4 accent-[var(--accent-primary)]" />
                  <span>{ev.label} (<code dir="ltr">{ev.key}</code>)</span>
                </label>
              ))}
            </div>
          </Field>
        </div>
      </Modal>

      <ConfirmModal
        open={deleteHookId !== null}
        onClose={() => setDeleteHookId(null)}
        onConfirm={() => deleteHookId !== null && deleteHookMut.mutate(tInput({ id: deleteHookId }))}
        title="حذف وب‌هوک"
        description="وب‌هوک حذف می‌شود و رویدادهای بعدی به این نشانی ارسال نخواهند شد."
        confirmLabel="حذف"
        danger
        loading={deleteHookMut.isPending}
      />
    </div>
  );
}

function asArrStrings(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map(String);
}

function AuditLogsTab() {
  const { tInput } = useWorkspace();
  const q = trpc.orgs.auditLogs.useQuery(tInput({ limit: 100 }));
  type AuditRow = NonNullable<typeof q.data>[number];
  const columns: DataColumn<AuditRow>[] = [
    { key: "action", header: "عملیات", render: (r) => <span className="font-mono text-xs font-bold">{r.action}</span> },
    { key: "actorName", header: "انجام‌دهنده", render: (r) => r.actorName || "سیستم / کاربر خارجی" },
    { key: "summary", header: "خلاصه", render: (r) => <span className="text-xs">{r.summary || "—"}</span> },
    { key: "createdAt", header: "زمان", render: (r) => <span className="whitespace-nowrap text-xs">{formatJalaliDateTime(r.createdAt)}</span> },
  ];
  if (q.isLoading) return <PageLoading />;
  if (q.isError) return queryErrorView(q.error, () => void q.refetch());
  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--text-secondary)]">تمام تغییرات حساس سازمان، عملیات مالی، ورود و خروج، تغییر نقش‌ها و مدیریت دسترسی‌ها در این دفتر غیرقابل جعل ثبت می‌شوند.</p>
      <DataTable columns={columns} rows={q.data ?? []} empty="موردی در لاگ حسابرسی نیست." />
    </div>
  );
}

export function SettingsView() {
  const { can, isPublicDemo, org } = useWorkspace();
  const isAdmin = can("settings.manage");
  const [searchParams, setSearchParams] = useSearchParams();

  const personalTabs = [
    { key: "profile", label: "حساب و پروفایل", icon: <User className="h-4 w-4" /> },
    { key: "appearance", label: "ظاهر و تم", icon: <Palette className="h-4 w-4" /> },
    { key: "notifications", label: "اعلان‌ها", icon: <Bell className="h-4 w-4" /> },
    { key: "security", label: "امنیت و نشست", icon: <ShieldCheck className="h-4 w-4" /> },
  ];
  const adminTabs = isAdmin
    ? [
        { key: "org", label: "سازمان", icon: <Building2 className="h-4 w-4" /> },
        { key: "branches", label: "شعب", icon: <Building2 className="h-4 w-4" /> },
        { key: "customization", label: "سفارشی‌سازی", icon: <SlidersHorizontal className="h-4 w-4" /> },
        { key: "templates", label: "قالب صنعت", icon: <Layers className="h-4 w-4" /> },
        { key: "integrations", label: "اتصالات و API", icon: <Plug className="h-4 w-4" /> },
        { key: "billing", label: "اشتراک و صورتحساب", icon: <CreditCard className="h-4 w-4" /> },
        { key: "audit", label: "حسابرسی", icon: <ScrollText className="h-4 w-4" /> },
      ]
    : [];

  const allItems = [...adminTabs, ...personalTabs];
  const requestedTab = searchParams.get("tab") || "profile";
  const tab = allItems.some((t) => t.key === requestedTab) ? requestedTab : "profile";

  const onTabChange = (k: string) => {
    const next = new URLSearchParams(searchParams);
    if (k === "profile") next.delete("tab");
    else next.set("tab", k);
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="تنظیمات و پیکربندی"
        description="تنظیمات شخصی برای همه اعضا در دسترس است؛ تنظیمات سازمان، شعب، اتصالات و اشتراک فقط برای مدیران با مجوز تنظیمات نمایش داده می‌شوند."
      />
      <Tabs items={allItems.map((t) => ({ key: t.key, label: t.label }))} value={tab} onChange={onTabChange} />
      {isPublicDemo && isAdmin && tab !== "profile" && tab !== "appearance" && tab !== "notifications" ? (
        <p className="rounded-xl bg-[var(--bg-muted)] px-4 py-2 text-xs text-[var(--text-secondary)]">برای مشاهده دقیق و تغییر تنظیمات در یک فضای اختصاصی، می‌توانید حساب آزمایشی صنف را از دکمه بالا وارد کنید.</p>
      ) : null}

      {tab === "profile" ? <PersonalProfileTab /> : null}
      {tab === "appearance" ? <AppearanceTab /> : null}
      {tab === "notifications" ? <NotificationPrefsTab /> : null}
      {tab === "security" ? <SecurityTab /> : null}
      {isAdmin && tab === "org" ? <OrgSettingsTab key={`${org.id}-${org.name}-${org.province}-${org.city}-${org.address}-${org.currency}-${org.calendar}-${org.accentColor}-${asStr(asRec(org.settings).logoText, "")}`} /> : null}
      {isAdmin && tab === "branches" ? <BranchesTab /> : null}
      {isAdmin && tab === "customization" ? <CustomizationTab key={`${org.id}-${(org.enabledModules ?? []).join(",")}-${(org.hiddenModules ?? []).join(",")}-${(org.navOrder ?? []).join(",")}-${JSON.stringify(org.pipelineStages ?? [])}-${JSON.stringify(org.customFields ?? [])}`} /> : null}
      {isAdmin && tab === "templates" ? <TemplatesTab /> : null}
      {isAdmin && tab === "integrations" ? <IntegrationsTab /> : null}
      {isAdmin && tab === "billing" ? <BillingView embedded /> : null}
      {isAdmin && tab === "audit" ? <AuditLogsTab /> : null}
    </div>
  );
}
