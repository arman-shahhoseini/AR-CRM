import { useRef, useState, type ReactNode } from "react";
import { Download, Paperclip, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { Button, ConfirmModal, EmptyState, ErrorBanner, PermissionNotice as PermissionNoticeLocal } from "@/components/common";
import { MoneyInput, JalaliDatePicker } from "@/components/pickers";
import { formatFileSize, friendlyError } from "@/lib/errors";
import { formatJalaliDateTime, toFaDigits } from "@/lib/format";
import type { CustomFieldDef } from "@contracts/domain";

type Tone = "purple" | "blue" | "green" | "amber" | "red" | "neutral" | "lime" | "dark";

const STATUS_MAP: Record<string, { label: string; tone: Tone }> = {
  // orders
  pending: { label: "در انتظار", tone: "amber" },
  preparing: { label: "در حال آماده‌سازی", tone: "blue" },
  served: { label: "سرو شده / آماده تحویل", tone: "purple" },
  completed: { label: "تکمیل‌شده", tone: "green" },
  cancelled: { label: "لغوشده", tone: "red" },
  refunded: { label: "مرجوع‌شده", tone: "neutral" },
  // tasks / bookings
  todo: { label: "انجام‌نشده", tone: "neutral" },
  in_progress: { label: "در حال انجام", tone: "blue" },
  done: { label: "انجام‌شده", tone: "green" },
  scheduled: { label: "برنامه‌ریزی‌شده", tone: "blue" },
  confirmed: { label: "تأییدشده", tone: "purple" },
  no_show: { label: "عدم حضور", tone: "red" },
  // finance
  paid: { label: "پرداخت‌شده", tone: "green" },
  unpaid: { label: "پرداخت‌نشده", tone: "amber" },
  expired: { label: "منقضی‌شده", tone: "neutral" },
  // contracts / projects / properties
  active: { label: "فعال", tone: "green" },
  inactive: { label: "غیرفعال", tone: "neutral" },
  available: { label: "آماده / موجود", tone: "green" },
  reserved: { label: "رزروشده", tone: "amber" },
  sold: { label: "فروخته‌شده", tone: "neutral" },
  rented: { label: "اجاره‌داده‌شده", tone: "neutral" },
  archived: { label: "بایگانی‌شده", tone: "neutral" },
  draft: { label: "پیش‌نویس", tone: "neutral" },
  planning: { label: "برنامه‌ریزی", tone: "neutral" },
  in_review: { label: "در بازبینی", tone: "amber" },
  delayed: { label: "عقب‌افتاده", tone: "red" },
  on_hold: { label: "متوقف", tone: "amber" },
  open: { label: "باز", tone: "blue" },
  lost: { label: "از دست رفته", tone: "red" },
  won: { label: "برده‌شده", tone: "green" },
  failed: { label: "ناموفق", tone: "red" },
  waiting: { label: "در انتظار", tone: "amber" },
  pending_approval: { label: "نیازمند تأیید", tone: "amber" },
  duplicate_skipped: { label: "اجرای تکراری متوقف شد", tone: "neutral" },
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const info = STATUS_MAP[status] || { label: status || "—", tone: "neutral" as Tone };
  return <BadgeLocal tone={info.tone}>{label || info.label}</BadgeLocal>;
}

import { Badge as BadgeLocal } from "@/components/common";

export function PermissionGate({ allow, children, fallback }: { allow: boolean; children: ReactNode; fallback?: ReactNode }) {
  return <>{allow ? children : (fallback ?? null)}</>;
}

const ALLOWED_FILE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/zip": "zip",
};

export function FileAttachments({
  taskId,
  customerId,
  projectId,
  title = "فایل‌ها و پیوست‌ها",
}: {
  taskId?: number;
  customerId?: number;
  projectId?: number;
  title?: string;
}) {
  const { orgId, isPublicDemo, user } = useWorkspace();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const utils = trpc.useUtils();

  const listQuery = trpc.files.list.useQuery(
    { orgId: orgId!, ...(taskId ? { taskId } : {}), ...(customerId ? { customerId } : {}), ...(projectId ? { projectId } : {}) },
    { enabled: !!orgId && !!(taskId || customerId || projectId), retry: false },
  );
  const uploadMut = trpc.files.upload.useMutation({
    onSuccess: () => {
      toast.success("فایل با موفقیت ذخیره شد.");
      setError(null);
      void utils.files.list.invalidate();
    },
    onError: (e) => setError(friendlyError(e)),
  });
  const removeMut = trpc.files.remove.useMutation({
    onSuccess: () => {
      toast.success("فایل حذف شد.");
      setDeleteId(null);
      void utils.files.list.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const handleFile = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    const mime = file.type || "application/octet-stream";
    if (!ALLOWED_FILE_TYPES[mime]) {
      setError("فرمت فایل مجاز نیست. فرمت‌های مجاز: JPG، PNG، WebP، PDF، TXT، CSV، XLSX، DOCX و ZIP.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError("حجم فایل نباید بیشتر از ۱۵ مگابایت باشد.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      uploadMut.mutate({
        orgId: orgId!,
        name: file.name.slice(0, 250),
        contentBase64: base64,
        contentType: mime,
        taskId: taskId ?? null,
        customerId: customerId ?? null,
        projectId: projectId ?? null,
      });
    };
    reader.onerror = () => setError("خواندن فایل در مرورگر با خطا مواجه شد.");
    reader.readAsDataURL(file);
  };

  const canUpload = !isPublicDemo && !!user && !uploadMut.isPending;

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-bold">
          <Paperclip className="h-4 w-4 text-[var(--accent-primary)]" />
          {title}
          {listQuery.data ? <span className="text-xs font-normal text-[var(--text-faint)]">({toFaDigits(listQuery.data.rows.length)})</span> : null}
        </h4>
        {canUpload ? (
          <>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button size="sm" variant="outline" loading={uploadMut.isPending} onClick={() => inputRef.current?.click()}>
              <Upload className="ml-1 h-4 w-4" />
              آپلود فایل
            </Button>
          </>
        ) : null}
      </div>

      {isPublicDemo || !user ? (
        <p className="text-xs text-[var(--text-secondary)]">
          {isPublicDemo ? "آپلود فایل در محیط دموی عمومی غیرفعال است؛ با ساخت فضای کاری خودتان فایل‌های واقعی بارگذاری کنید." : "برای آپلود فایل وارد حساب کاربری خود شوید."}
        </p>
      ) : null}
      {error ? <ErrorBanner message={error} /> : null}
      {listQuery.isError ? <ErrorBanner message={friendlyError(listQuery.error)} /> : null}

      {listQuery.data && listQuery.data.rows.length > 0 ? (
        <ul className="space-y-2">
          {listQuery.data.rows.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-muted)] px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{f.name}</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {formatFileSize(f.size)} • {formatJalaliDateTime(f.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {f.url ? (
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--accent-primary)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    دانلود
                  </a>
                ) : (
                  <span className="text-xs text-[var(--text-faint)]">لینک موقتاً در دسترس نیست</span>
                )}
                {f.canDelete && user ? (
                  <button
                    type="button"
                    onClick={() => setDeleteId(f.id)}
                    className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    aria-label={`حذف ${f.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : !listQuery.isLoading ? (
        <EmptyState title="فایلی پیوست نشده است" description="با دکمه آپلود فایل، فاکتورها یا مدارک مرتبط را ذخیره کنید." />
      ) : null}

      <ConfirmModal
        open={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) removeMut.mutate({ orgId: orgId!, fileId: deleteId });
        }}
        title="حذف فایل پیوست"
        description="آیا از حذف این فایل اطمینان دارید؟ این عمل قابل بازگشت نیست."
        confirmLabel="حذف فایل"
        danger
        loading={removeMut.isPending}
      />
    </div>
  );
}

export function CustomFieldsInputs({
  defs,
  values,
  onChange,
}: {
  defs: CustomFieldDef[];
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  if (!defs.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {defs.map((d) => {
        const val = values[d.key];
        return (
          <div key={d.id || d.key} className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              {d.label}
              {d.required ? <span className="mr-1 text-[var(--danger)]">*</span> : null}
            </label>
            {d.type === "select" ? (
              <select
                value={String(val ?? "")}
                onChange={(e) => onChange({ ...values, [d.key]: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="">انتخاب کنید...</option>
                {(d.options ?? []).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : d.type === "checkbox" ? (
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) => onChange({ ...values, [d.key]: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
                {d.placeholder || "فعال"}
              </label>
            ) : d.type === "date" ? (
              <JalaliDatePicker value={String(val ?? "")} onChange={(dk) => onChange({ ...values, [d.key]: dk })} />
            ) : d.type === "currency" || d.type === "number" ? (
              <MoneyInput value={Number(val || 0)} onChange={(n) => onChange({ ...values, [d.key]: n })} placeholder={d.placeholder} />
            ) : (
              <input
                type={d.type === "email" ? "email" : d.type === "phone" ? "tel" : "text"}
                dir={d.type === "email" || d.type === "phone" ? "ltr" : "rtl"}
                value={String(val ?? "")}
                placeholder={d.placeholder}
                onChange={(e) => onChange({ ...values, [d.key]: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 text-sm"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function validateRequiredCustomFields(defs: CustomFieldDef[], values: Record<string, unknown>): string | null {
  for (const d of defs) {
    if (!d.required) continue;
    const v = values[d.key];
    if (v === undefined || v === null || v === "" || v === false) return `فیلد «${d.label}» الزامی است.`;
  }
  return null;
}

export function queryErrorView(error: unknown, onRetry?: () => void): ReactNode {
  const e = error as { message?: string; data?: { code?: string } } | null;
  const code = e?.data?.code;
  if (code === "FORBIDDEN" || code === "UNAUTHORIZED") {
    return <PermissionNoticeLocal description={friendlyError(error)} />;
  }
  return <ErrorBanner message={friendlyError(error, "خطا در دریافت اطلاعات از سرور")} onRetry={onRetry} />;
}
