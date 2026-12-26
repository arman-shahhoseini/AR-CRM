import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  JALALI_MONTHS,
  WEEKDAYS_FA,
  WEEKDAYS_SHORT_FA,
  formatJalaliDate,
  getTodayJalali,
  isValidJalali,
  jalaliDateKey,
  jalaliMonthGrid,
  parseMoneyInput,
  shiftJalaliMonth,
  tehranDateKey,
  toEnDigits,
  toFaDigits,
  toJalaliParts,
} from "@/lib/format";
import { useCurrency } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function parseJalaliText(raw: string): string | null {
  const clean = toEnDigits(raw).trim().replace(/\./g, "/").replace(/-/g, "/");
  if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(clean)) {
    const [jy, jm, jd] = clean.split("/").map(Number);
    if (isValidJalali(jy, jm, jd)) return jalaliDateKey(jy, jm, jd);
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const d = new Date(`${clean}T12:00:00+03:30`);
    if (!Number.isNaN(d.getTime())) return clean;
  }
  return null;
}

export function JalaliDatePicker({
  value,
  onChange,
  withTime = false,
  time = "09:00",
  onTimeChange,
  placeholder = "انتخاب تاریخ شمسی",
  required = false,
  disabled = false,
}: {
  value?: string;
  onChange: (dateKey: string) => void;
  withTime?: boolean;
  time?: string;
  onTimeChange?: (t: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const initialJ = value ? toJalaliParts(new Date(`${value}T12:00:00+03:30`)) : getTodayJalali();
  const [viewOverride, setViewOverride] = useState<{ forValue: string | undefined; v: { jy: number; jm: number } } | null>(null);
  const baseView = value ? toJalaliParts(new Date(`${value}T12:00:00+03:30`)) : initialJ;
  const view = viewOverride && viewOverride.forValue === value ? viewOverride.v : { jy: baseView.jy, jm: baseView.jm };
  const setView = (next: { jy: number; jm: number }) => setViewOverride({ forValue: value, v: next });
  const [text, setText] = useState("");
  const [textErr, setTextErr] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const viewJy = view.jy;
  const viewJm = view.jm;
  const cells = useMemo(() => jalaliMonthGrid(viewJy, viewJm), [viewJy, viewJm]);
  const todayKey = tehranDateKey(new Date());

  return (
    <div className="relative space-y-2" ref={boxRef}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-h-11 flex-1 items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] disabled:opacity-60"
          aria-expanded={open}
        >
          <span className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-[var(--accent-primary)]" />
            {value ? formatJalaliDate(`${value}T12:00:00+03:30`, { withMonthName: true }) : <span className="text-[var(--text-faint)]">{placeholder}</span>}
          </span>
          {value && !required && !disabled ? (
            <span
              role="button"
              tabIndex={0}
              aria-label="پاک کردن تاریخ"
              className="rounded-full p-1 text-[var(--text-faint)] hover:bg-[var(--bg-muted)]"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange("");
                }
              }}
            >
              <X className="h-3.5 w-3.5" />
            </span>
          ) : null}
        </button>
        {withTime ? (
          <div className="flex items-center gap-1.5">
            <input
              type="time"
              dir="ltr"
              value={time}
              disabled={disabled}
              onChange={(e) => onTimeChange?.(e.target.value || "09:00")}
              className="min-h-11 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              aria-label="ساعت"
            />
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const parsed = parseJalaliText(text);
              if (parsed) {
                onChange(parsed);
                setText("");
                setTextErr("");
              } else {
                setTextErr("قالب تاریخ شمسی مثل ۱۴۰۴/۱۰/۰۵ وارد کنید.");
              }
            }
          }}
          placeholder="یا تایپ کنید: ۱۴۰۴/۱۰/۰۵"
          className="min-h-10 w-full max-w-[210px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
          aria-label="ورود دستی تاریخ شمسی"
        />
        {text ? (
          <button
            type="button"
            onClick={() => {
              const parsed = parseJalaliText(text);
              if (parsed) {
                onChange(parsed);
                setText("");
                setTextErr("");
              } else {
                setTextErr("تاریخ نامعتبر است؛ نمونه: ۱۴۰۴/۱۰/۰۵");
              }
            }}
            className="min-h-10 rounded-lg bg-[var(--bg-muted)] px-3 text-xs font-medium text-[var(--text-primary)]"
          >
            ثبت تاریخ تایپی
          </button>
        ) : null}
      </div>
      {textErr ? <p className="text-xs text-[var(--danger)]">{textErr}</p> : null}

      {open ? (
        <div className="absolute z-40 mt-1 w-[300px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setView(shiftJalaliMonth(view.jy, view.jm, -1))}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-color)] hover:bg-[var(--bg-muted)]"
              aria-label="ماه قبل"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="text-sm font-bold">
              {JALALI_MONTHS[view.jm - 1]} {toFaDigits(view.jy)}
            </div>
            <button
              type="button"
              onClick={() => setView(shiftJalaliMonth(view.jy, view.jm, 1))}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-color)] hover:bg-[var(--bg-muted)]"
              aria-label="ماه بعد"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--text-faint)]">
            {WEEKDAYS_SHORT_FA.map((d, i) => (
              <div key={i} title={WEEKDAYS_FA[i]} className={i === 6 ? "text-[var(--accent-primary)]" : ""}>
                {d}
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => {
                  onChange(c.dateKey);
                  setView({ jy: c.jy, jm: c.jm });
                  setOpen(false);
                }}
                className={cn(
                  "flex h-9 items-center justify-center rounded-lg text-xs transition",
                  !c.inMonth && "opacity-40",
                  c.isFriday && "text-[var(--accent-primary)]",
                  c.dateKey === value ? "bg-[var(--accent-primary)] font-bold text-white" : "hover:bg-[var(--bg-muted)]",
                  c.isToday && c.dateKey !== value && "ring-1 ring-[var(--accent-primary)]",
                )}
              >
                {toFaDigits(c.jd)}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[var(--border-color)] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(todayKey);
                setOpen(false);
              }}
              className="min-h-10 rounded-lg px-3 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
            >
              امروز ({formatJalaliDate(new Date(), { withYear: false })})
            </button>
            <button type="button" onClick={() => setOpen(false)} className="min-h-10 rounded-lg px-3 text-xs text-[var(--text-secondary)]">
              بستن
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function JalaliMonthCalendar({
  selectedDateKey,
  onSelectDate,
  markers = {},
  onMonthRangeChange,
}: {
  selectedDateKey: string;
  onSelectDate: (dateKey: string) => void;
  markers?: Record<string, { count: number; labels?: string[]; color?: string }>;
  onMonthRangeChange?: (fromKey: string, toKey: string) => void;
}) {
  const initJ = toJalaliParts(new Date(`${selectedDateKey || tehranDateKey(new Date())}T12:00:00+03:30`));
  const [view, setView] = useState({ jy: initJ.jy, jm: initJ.jm });
  const cells = useMemo(() => jalaliMonthGrid(view.jy, view.jm), [view]);

  useEffect(() => {
    const inMonth = cells.filter((c) => c.inMonth);
    if (inMonth.length && onMonthRangeChange) {
      onMonthRangeChange(inMonth[0].dateKey, inMonth[inMonth.length - 1].dateKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.jy, view.jm]);

  return (
    <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setView(shiftJalaliMonth(view.jy, view.jm, -1))}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-color)] hover:bg-[var(--bg-muted)]"
            aria-label="ماه قبل"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const t = getTodayJalali();
              setView({ jy: t.jy, jm: t.jm });
              onSelectDate(tehranDateKey(new Date()));
            }}
            className="min-h-11 rounded-xl px-3 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
          >
            امروز
          </button>
          <button
            type="button"
            onClick={() => setView(shiftJalaliMonth(view.jy, view.jm, 1))}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-color)] hover:bg-[var(--bg-muted)]"
            aria-label="ماه بعد"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
        <h3 className="text-base font-bold">
          {JALALI_MONTHS[view.jm - 1]} {toFaDigits(view.jy)}
        </h3>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[var(--text-secondary)]">
        {WEEKDAYS_FA.map((d) => (
          <div key={d} className="py-2">
            <span className="hidden sm:inline">{d}</span>
            <span className="sm:hidden">{d.slice(0, 1)}</span>
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((c) => {
          const m = markers[c.dateKey];
          const selected = c.dateKey === selectedDateKey;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onSelectDate(c.dateKey)}
              className={cn(
                "flex min-h-14 flex-col items-center justify-start gap-1 rounded-xl border p-1.5 text-xs transition sm:min-h-20 sm:p-2",
                c.inMonth ? "border-transparent bg-[var(--bg-surface)]" : "border-transparent bg-[var(--bg-muted)]/50 opacity-45",
                c.isFriday && "text-[var(--accent-primary)]",
                selected && "border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]",
                !selected && "hover:border-[var(--border-color)] hover:bg-[var(--bg-muted)]",
                c.isToday && !selected && "ring-1 ring-[var(--accent-primary)]/50",
              )}
            >
              <span className="font-bold">{toFaDigits(c.jd)}</span>
              {m && m.count > 0 ? (
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: m.color || "var(--accent-primary)" }} />
                  <span className="hidden text-[10px] text-[var(--text-secondary)] sm:inline">{toFaDigits(m.count)} مورد</span>
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MoneyInput({
  value,
  onChange,
  placeholder = "۰",
  disabled = false,
}: {
  value: number;
  onChange: (toman: number) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const { unitLabel } = useCurrency();
  const formatVal = (v: number) => (v ? v.toLocaleString("en-US").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) : "");
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? formatVal(value);

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="numeric"
        dir="ltr"
        disabled={disabled}
        value={text}
        placeholder={placeholder}
        onFocus={() => {
          setDraft(formatVal(value));
        }}
        onBlur={() => {
          setDraft(null);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          onChange(parseMoneyInput(raw));
        }}
        className="min-h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 pl-14 text-left text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-60"
      />
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-faint)]">{unitLabel}</span>
    </div>
  );
}
