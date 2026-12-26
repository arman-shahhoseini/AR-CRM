import type { ReactNode } from "react";
import { Badge } from "@/components/common";
import { JalaliDatePicker } from "@/components/pickers";
import { Field } from "@/components/common";
import { tehranDateKey, toTehranIso } from "@/lib/format";

export function AdminSectionCard({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="brand-card p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-[var(--text-primary)] sm:text-lg">{title}</h2>
          {description ? <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function SubHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-black text-[var(--text-primary)]">{children}</h3>;
}

export function JalaliDateField({
  label,
  valueIso,
  onChangeIso,
  placeholder,
  withTime,
  timeHHmm = "23:59",
}: {
  label: string;
  valueIso?: string | null;
  onChangeIso: (iso: string) => void;
  placeholder?: string;
  withTime?: boolean;
  timeHHmm?: string;
}) {
  const dateKey = valueIso ? tehranDateKey(valueIso) : "";
  return (
    <Field label={label}>
      <JalaliDatePicker
        value={dateKey}
        placeholder={placeholder}
        onChange={(dk) => {
          if (dk) onChangeIso(toTehranIso(dk, timeHHmm));
        }}
        withTime={withTime}
      />
    </Field>
  );
}

export function statusBadge(value: string) {
  const map: Record<string, { label: string; tone: "green" | "amber" | "red" | "blue" | "neutral" | "purple" }> = {
    active: { label: "فعال", tone: "green" },
    trialing: { label: "آزمایشی", tone: "blue" },
    past_due: { label: "معوقه", tone: "amber" },
    cancelled: { label: "لغوشده", tone: "red" },
    expired: { label: "منقضی", tone: "red" },
    paid: { label: "پرداخت‌شده", tone: "green" },
    pending: { label: "در انتظار", tone: "amber" },
    failed: { label: "ناموفق", tone: "red" },
    refunded: { label: "مستردشده", tone: "purple" },
    published: { label: "منتشرشده", tone: "green" },
    draft: { label: "پیش‌نویس", tone: "amber" },
    deprecated: { label: "منسوخ", tone: "neutral" },
    new: { label: "جدید", tone: "amber" },
    read: { label: "خوانده‌شده", tone: "blue" },
    replied: { label: "پاسخ‌داده‌شده", tone: "green" },
    archived: { label: "بایگانی", tone: "neutral" },
    open: { label: "باز", tone: "amber" },
    answered: { label: "پاسخ‌داده‌شده", tone: "green" },
    closed: { label: "بسته", tone: "neutral" },
    success: { label: "موفق", tone: "green" },
    error: { label: "خطا", tone: "red" },
  };
  const item = map[value] ?? { label: value, tone: "neutral" as const };
  return <Badge tone={item.tone}>{item.label}</Badge>;
}
