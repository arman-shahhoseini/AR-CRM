import { useEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { AlertTriangle, Check, Copy, Inbox, Loader2, Lock, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "dark" | "lime";
type ButtonSize = "sm" | "md" | "lg" | "icon";

export function Button({
  variant = "primary",
  size = "md",
  className,
  loading = false,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean }) {
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-[var(--accent-primary)] text-white hover:bg-[#B6341F] dark:hover:bg-[#D95944] shadow-sm",
    secondary: "bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[var(--border-color)]",
    outline: "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)] hover:border-[var(--border-strong)]",
    ghost: "bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-muted)]",
    danger: "bg-[#C0283E] text-white hover:bg-[#A82035]",
    dark: "bg-[#1E1A14] text-[#FCFBF9] hover:bg-[#2E281F]",
    lime: "bg-[var(--accent-soft)] text-[var(--accent-on-soft)] font-extrabold hover:opacity-90",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "min-h-[44px] px-3.5 py-2 text-xs rounded-xl gap-1.5",
    md: "min-h-[44px] px-4 py-2.5 text-sm rounded-xl gap-2",
    lg: "min-h-[50px] px-6 py-3 text-base rounded-2xl gap-2",
    icon: "h-11 w-11 min-h-[44px] min-w-[44px] p-0 rounded-xl",
  };
  return (
    <button
      type={props.type ?? "button"}
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-bold transition-all duration-150 ease-out cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 select-none",
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "purple" | "blue" | "green" | "amber" | "red" | "neutral" | "lime" | "dark";
  className?: string;
}) {
  const tones = {
    purple: "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]",
    blue: "bg-[#E5EFFF] text-[#004DB3] dark:bg-[#172C4D] dark:text-[#8CC0FF]",
    green: "bg-[var(--success-soft)] text-[var(--success)]",
    amber: "bg-[var(--warning-soft)] text-[var(--warning)]",
    red: "bg-[var(--danger-soft)] text-[var(--danger)]",
    neutral: "bg-[var(--bg-muted)] text-[var(--text-secondary)]",
    lime: "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]",
    dark: "bg-[#1E1A14] text-[#FCFBF9]",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold leading-none whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

const inputBase =
  "w-full min-h-[46px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] transition focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-bright)]/20 disabled:bg-[var(--bg-muted)] disabled:text-[var(--text-faint)]";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputBase, className)} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(inputBase, className)} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn(inputBase, "font-medium", className)}>
      {children}
    </select>
  );
}

export function Field({
  label,
  hint,
  required,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="flex items-center gap-1 text-xs font-bold text-[var(--text-primary)]">
        {label}
        {required && <span className="text-[var(--danger)]">*</span>}
      </span>
      {children}
      {hint && !error && <span className="block text-[11px] text-[var(--text-faint)]">{hint}</span>}
      {error && <span className="block text-[11px] font-semibold text-[var(--danger)]">{error}</span>}
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const first = panelRef.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea, button:not([data-close-btn])");
      first?.focus();
    }, 60);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      clearTimeout(t);
    };
  }, [open, onClose]);

  const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[100] flex items-end justify-center bg-[#14110D]/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className={cn(
              "flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-[var(--bg-surface)] shadow-2xl sm:rounded-3xl border border-[var(--border-color)]",
              widths[size],
            )}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-color)] px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-extrabold text-[var(--text-primary)]">{title}</h2>
                {subtitle && <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtitle}</p>}
              </div>
              <button
                type="button"
                data-close-btn
                onClick={onClose}
                aria-label="بستن پنجره"
                className="touch-target flex items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
            {footer && <div className="border-t border-[var(--border-color)] bg-[var(--bg-muted)] px-5 py-3.5 sm:px-6 pb-safe">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[95] bg-[#14110D]/45 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="absolute inset-y-0 left-0 flex w-full max-w-2xl flex-col bg-[var(--bg-surface)] shadow-2xl border-r border-[var(--border-color)]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-color)] px-5 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-[var(--text-primary)]">{title}</h2>
                {subtitle && <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtitle}</p>}
              </div>
              <button type="button" onClick={onClose} aria-label="بستن پنل" className="touch-target flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{children}</div>
            {footer && <div className="border-t border-[var(--border-color)] bg-[var(--bg-muted)] p-4 pb-safe">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "تأیید و اجرا",
  loading = false,
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  danger?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      }
    >
      <div className="flex items-start gap-3 rounded-2xl bg-[var(--bg-muted)] p-4 text-sm leading-relaxed text-[var(--text-primary)]">
        <AlertTriangle className={cn("mt-0.5 h-5 w-5 shrink-0", danger ? "text-[var(--danger)]" : "text-[var(--accent-primary)]")} />
        <p>{description}</p>
      </div>
    </Modal>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
        {icon ?? <Inbox className="h-8 w-8" />}
      </div>
      <h3 className="mt-4 text-base font-extrabold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
      {actionLabel && onAction && <Button className="mt-5" onClick={onAction}>{actionLabel}</Button>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="leading-relaxed">{message}</span>
      </div>
      {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>تلاش مجدد</Button>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-[var(--bg-muted)]", className)} />;
}

export function PageLoading({ label = "در حال بارگذاری داده‌های واقعی..." }: { label?: string }) {
  return (
    <div className="space-y-4 py-2" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
      <p className="text-center text-xs text-[var(--text-faint)]">{label}</p>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  badge,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-black tracking-tight text-[var(--text-primary)] sm:text-2xl">{title}</h1>
          {badge}
        </div>
        {description && <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  title,
  value,
  sub,
  icon,
  accent = "#AD3926",
  onClick,
}: {
  title: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  accent?: string;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn("brand-card w-full p-4 text-right sm:p-5", onClick && "brand-card-hover cursor-pointer")}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-bold text-[var(--text-secondary)]">{title}</span>
        {icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${accent}18`, color: accent }}>
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2 text-xl font-black tracking-tight text-[var(--text-primary)] tabular-fa sm:text-2xl">{value}</div>
      {sub && <div className="mt-1.5 text-xs text-[var(--text-faint)]">{sub}</div>}
    </Tag>
  );
}

export function PermissionNotice({ title = "دسترسی به این ماژول محدود است", description, actionLabel, onAction }: { title?: string; description: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="brand-card mx-auto max-w-xl p-6 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
        <Lock className="h-7 w-7" />
      </div>
      <h2 className="mt-4 text-lg font-black text-[var(--text-primary)]">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
      {actionLabel && onAction && <Button className="mt-5" onClick={onAction}>{actionLabel}</Button>}
    </div>
  );
}

export function Tabs({
  items,
  value,
  onChange,
  className,
}: {
  items: { key: string; label: ReactNode; count?: number }[];
  value: string;
  onChange: (key: string) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("flex flex-wrap items-center gap-1.5 rounded-2xl bg-[var(--bg-muted)] p-1.5", className)}>
      {items.map((it) => {
        const active = it.key === value;
        return (
          <button
            key={it.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.key)}
            className={cn(
              "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all",
              active ? "bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-sm border border-[var(--border-color)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            {it.label}
            {typeof it.count === "number" && <span className={cn("rounded-full px-2 py-0.5 text-[10px]", active ? "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]" : "bg-[var(--border-color)] text-[var(--text-secondary)]")}>{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}) {
  const btn = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-[44px] min-w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className={cn(
          "inline-flex h-7 w-12 items-center rounded-full transition-colors",
          checked ? "bg-[var(--accent-primary)]" : "bg-[var(--border-strong)]",
        )}
      >
        <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "-translate-x-6" : "-translate-x-1")} />
      </span>
    </button>
  );
  if (!label) {
    return (
      <div className="flex min-h-[44px] items-center">
        {btn}
      </div>
    );
  }
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-2.5">
      <div>
        <p className="text-sm font-bold text-[var(--text-primary)]">{label}</p>
        {description && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{description}</p>}
      </div>
      {btn}
    </div>
  );
}

export function CopyButton({ value, label = "کپی" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success("در کلیپ‌بورد کپی شد");
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("کپی خودکار ممکن نبود؛ متن را دستی انتخاب و کپی کنید.");
        }
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "کپی شد" : label}
    </Button>
  );
}

export interface DataColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  hideOnMobileCard?: boolean;
}

/** Responsive RTL data table: full table on md+, clean stacked cards on small screens. */
export function DataTable<T extends { id?: number | string }>({
  columns,
  rows,
  onRowClick,
  empty,
}: {
  columns: DataColumn<T>[];
  rows: T[];
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
}) {
  if (!rows.length) return <>{empty ?? <EmptyState title="موردی ثبت نشده است" description="با ثبت اولین مورد جدید، اطلاعات این بخش اینجا نمایش داده می‌شود." />}</>;
  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] md:block">
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-[var(--border-color)] bg-[var(--bg-muted)]">
              {columns.map((c) => (
                <th key={c.key} scope="col" className="px-4 py-3 text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap">{c.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={r.id ?? i}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cn("border-b border-[var(--border-color)] last:border-b-0 transition", onRowClick && "cursor-pointer hover:bg-[var(--bg-muted)]/70")}
              >
                {columns.map((c) => (
                  <td key={c.key} className="px-4 py-3 align-middle text-[var(--text-primary)]">{c.render(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-2.5 md:hidden">
        {rows.map((r, i) => (
          <div
            key={r.id ?? i}
            onClick={onRowClick ? () => onRowClick(r) : undefined}
            className={cn("brand-card p-4 space-y-2.5", onRowClick && "cursor-pointer active:scale-[0.99]")}
          >
            {columns.filter((c) => !c.hideOnMobileCard).map((c, idx) =>
              idx === 0 ? (
                <div key={c.key} className="font-extrabold text-[var(--text-primary)]">{c.render(r)}</div>
              ) : (
                <div key={c.key} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-[var(--text-faint)] shrink-0">{c.header}</span>
                  <span className="text-left text-[var(--text-primary)]">{c.render(r)}</span>
                </div>
              ),
            )}
          </div>
        ))}
      </div>
    </>
  );
}
