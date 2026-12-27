import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Check, ChevronDown, Play, Quote, Sparkles, Users, Store, Bot, Zap, HardDrive } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, PageLoading } from "@/components/common";
import { IconByName } from "@/lib/brand";
import { formatMoneyToman, formatNumberFa, toFaDigits } from "@/lib/format";

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "center" | "start";
}) {
  const alignCls = align === "center" ? "mx-auto text-center items-center" : "text-right items-start";
  return (
    <div className={`flex max-w-3xl flex-col ${alignCls}`}>
      {eyebrow ? (
        <span className="mb-3 inline-flex items-center rounded-full bg-[var(--accent-soft)] px-3.5 py-1 text-xs font-extrabold text-[var(--accent-on-soft)]">
          {eyebrow}
        </span>
      ) : null}
      <h2 className="text-2xl font-black leading-snug tracking-tight sm:text-3xl lg:text-4xl">{title}</h2>
      {description ? <p className="mt-4 text-sm leading-8 text-[var(--text-secondary)] sm:text-base">{description}</p> : null}
    </div>
  );
}

export function LimitSummary({ limits }: { limits: { users: number; branches: number; storageMb: number; aiCalls: number; automations: number; customFields: number; reports: number; integrations: number } }) {
  const rows = [
    { icon: <Users className="h-3.5 w-3.5" />, label: `${toFaDigits(limits.users)} کاربر فعال` },
    { icon: <Store className="h-3.5 w-3.5" />, label: `${toFaDigits(limits.branches)} شعبه` },
    { icon: <Bot className="h-3.5 w-3.5" />, label: `${formatNumberFa(limits.aiCalls)} درخواست AI در ماه` },
    { icon: <Zap className="h-3.5 w-3.5" />, label: `${toFaDigits(limits.automations)} اتوماسیون فعال` },
    { icon: <HardDrive className="h-3.5 w-3.5" />, label: `${toFaDigits(limits.storageMb >= 1024 ? Math.round(limits.storageMb / 1024) : limits.storageMb)} ${limits.storageMb >= 1024 ? "گیگابایت" : "مگابایت"} فضای فایل` },
  ];
  return (
    <ul className="grid grid-cols-1 gap-2 text-xs text-[var(--text-secondary)] sm:grid-cols-2">
      {rows.map((r, i) => (
        <li key={i} className="flex items-center gap-1.5 rounded-lg bg-[var(--bg-muted)] px-2.5 py-2">
          <span className="text-[var(--accent-primary)]">{r.icon}</span>
          {r.label}
        </li>
      ))}
    </ul>
  );
}

export function PricingBlock() {
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const plansQ = trpc.billing.plans.useQuery(undefined, { staleTime: 120_000 });

  return (
    <div>
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="inline-flex rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)] p-1" role="group" aria-label="دوره پرداخت">
          {(
            [
              { key: "monthly", label: "پرداخت ماهانه" },
              { key: "yearly", label: "پرداخت یکساله (۲ ماه هدیه)" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={cycle === opt.key}
              onClick={() => setCycle(opt.key)}
              className={`min-h-[44px] rounded-xl px-4 text-xs font-bold transition sm:text-sm ${
                cycle === opt.key ? "bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-sm" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-[var(--text-faint)]">همه قیمت‌ها به تومان است و بدون کسر کارت بانکی در دوره آزمایشی شروع می‌شوند.</p>
      </div>

      {plansQ.isLoading ? (
        <div className="mt-8"><PageLoading label="در حال دریافت تعرفه‌های واقعی از سرور..." /></div>
      ) : plansQ.isError ? (
        <div className="mt-8"><ErrorBanner message="دریافت تعرفه‌ها با خطا مواجه شد." onRetry={() => void plansQ.refetch()} /></div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {(plansQ.data ?? []).map((p, idx) => {
            const isFree = p.monthlyPrice === 0;
            const amount = cycle === "yearly" ? p.yearlyPrice : p.monthlyPrice;
            const monthlyEquiv = cycle === "yearly" && p.yearlyPrice > 0 ? Math.round(p.yearlyPrice / 12) : null;
            const highlight = p.code === "professional" || (!plansQ.data?.some((x) => x.code === "professional") && idx === 2);
            return (
              <div
                key={p.id}
                className={`flex flex-col rounded-3xl border p-6 ${
                  highlight ? "border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-lg ring-2 ring-[var(--accent-soft)]" : "border-[var(--border-color)] bg-[var(--bg-surface)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-black">{p.nameFa}</h3>
                  {highlight ? <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--accent-on-soft)]">پیشنهاد تیم‌ها</span> : null}
                </div>
                <p className="mt-2 min-h-[40px] text-xs leading-6 text-[var(--text-secondary)]">{p.tagline}</p>

                <div className="mt-5 border-y border-[var(--border-color)] py-4">
                  {isFree ? (
                    <>
                      <p className="text-3xl font-black text-[var(--text-primary)]">رایگان</p>
                      <p className="mt-1.5 text-xs text-[var(--text-secondary)]">پلن پایه با سقف مصرف شفاف</p>
                    </>
                  ) : (
                    <>
                      <p className="text-2xl font-black leading-9 text-[var(--text-primary)]">{formatMoneyToman(amount)}</p>
                      <p className="mt-1 text-xs font-bold text-[var(--text-secondary)]">{cycle === "yearly" ? "مبلغ کل دوره ۳۶۵ روزه (پرداخت یک‌بار)" : "مبلغ هر ماه (۳۰ روز)"}</p>
                      {monthlyEquiv !== null ? (
                        <p className="mt-1 text-xs text-[var(--success)]">معادل ماهانه {formatMoneyToman(monthlyEquiv)}</p>
                      ) : (
                        <p className="mt-1 text-xs text-[var(--text-faint)]">۱۴ روز آزمایشی رایگان پیش از پرداخت</p>
                      )}
                    </>
                  )}
                </div>

                <div className="mt-4"><LimitSummary limits={p.limits} /></div>

                <ul className="mt-4 flex-1 space-y-2.5">
                  {(p.features ?? []).slice(0, 5).map((f, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs leading-6 text-[var(--text-secondary)]">
                      <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <Link to={`/register?plan=${encodeURIComponent(p.code)}`} className="mt-6 block">
                  <Button variant={highlight ? "primary" : "outline"} className="w-full">
                    {isFree ? "شروع با پلن رایگان" : "شروع ۱۴ روز آزمایشی"}
                  </Button>
                </Link>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-center text-xs leading-7 text-[var(--text-secondary)]">
        سقف مصرف هوش مصنوعی در هر پلن مشخص شده است و مصرف بیشتر یا بخش‌های مالی سرویس از سهمیه مالک سایت محاسبه می‌شود؛ هیچ بخشی را «رایگان و نامحدود» تبلیغ نمی‌کنیم. برای تغییر پلن یا پرداخت واقعی، پس از ورود به فضای کاری از مسیر «امور مالی و اشتراک ← اشتراک و پلن» اقدام کنید.
      </p>
    </div>
  );
}

export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  if (!items.length) return null;
  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const open = openIndex === idx;
        const panelId = `faq-panel-${idx}`;
        return (
          <div key={`${item.q}-${idx}`} className="overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
            <h3>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenIndex(open ? null : idx)}
                className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-right text-sm font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-muted)]"
              >
                <span>{item.q}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--accent-primary)] transition-transform ${open ? "rotate-180" : ""}`} />
              </button>
            </h3>
            {open ? (
              <div id={panelId} role="region" className="border-t border-[var(--border-color)] bg-[var(--bg-page)] px-5 py-4 text-sm leading-8 text-[var(--text-secondary)]">
                {item.a}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function DemoTestimonials() {
  const items = [
    {
      role: "مدیر کافه و رستوران",
      industry: "پذیرایی",
      quote: "با میزها، رزروها و فروش شیفت در یک صفحه، دیگر ساعت شلوغی بین آشپزخانه و صندوق کاغذبازی نداریم. تیم از امتیاز هر شیفت خبر دارد و انگیزه بیشتری دارد.",
    },
    {
      role: "مدیر دفتر املاک",
      industry: "مشاورین املاک",
      quote: "پرونده‌های ملکی، بازدیدها و قراردادهای هر مشاور جداگانه پیگیری می‌شود و کمیسیون‌ها دقیق محاسبه می‌شوند. مهم‌تر از همه این است که هر کارشناس فقط فایل‌های مجاز خودش را می‌بیند.",
    },
    {
      role: "مدیر کلینیک تخصصی",
      industry: "سلامت",
      quote: "جداسازی نقش پذیرش از نقش پزشک و محرمانگی یادداشت‌های بالینی برای ما حیاتی بود. در پارامیس نقش مالی به پرونده بالینی دسترسی ندارد و همین اعتماد بیماران را حفظ می‌کند.",
    },
  ];
  return (
    <div>
      <div className="mx-auto mb-6 flex max-w-3xl items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--accent-primary)]/40 bg-[var(--accent-soft)]/50 px-4 py-3 text-center text-xs font-bold text-[var(--accent-on-soft)]">
        <Sparkles className="h-4 w-4 shrink-0" />
        بازخورد نمایشی برای نمایش تجربه کاربری — این متن‌ها نمونه طراحی‌شده برای آشنایی با کاربردها هستند و نقل‌قول واقعی از مشتریان نیستند.
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {items.map((t) => (
          <figure key={t.industry} className="brand-card flex flex-col justify-between p-6">
            <div>
              <Quote className="h-7 w-7 text-[var(--accent-primary)]" />
              <blockquote className="mt-4 text-sm leading-8 text-[var(--text-secondary)]">«{t.quote}»</blockquote>
            </div>
            <figcaption className="mt-6 flex items-center justify-between border-t border-[var(--border-color)] pt-4 text-xs">
              <span className="font-bold text-[var(--text-primary)]">{t.role}</span>
              <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-1 font-bold text-[var(--text-secondary)]">{t.industry} • نمایشی</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

export function IndustryCard({ t, demoSlug }: { t: { key: string; slug: string; nameFa: string; taglineFa: string; accent: string; icon: string; category?: string }; demoSlug?: string }) {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const enterMut = trpc.orgs.enterDemo.useMutation({
    onSuccess: async (res) => {
      localStorage.setItem("paramis_active_org", String(res.orgId));
      await utils.invalidate();
      navigate(`/app?org=${res.orgId}`);
    },
  });

  return (
    <div className="brand-card brand-card-hover flex flex-col justify-between p-6">
      <div>
        <div className="flex items-start justify-between gap-3">
          <span
            className="inline-flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${t.accent || "#AD3926"}1A`, color: t.accent || "#AD3926" }}
          >
            <IconByName name={t.icon} className="h-6 w-6" />
          </span>
          {t.category ? <span className="rounded-full bg-[var(--bg-muted)] px-3 py-1 text-[11px] font-bold text-[var(--text-secondary)]">{t.category}</span> : null}
        </div>
        <h3 className="mt-4 text-lg font-black">
          <Link to={`/solutions/${t.slug}`} className="transition hover:text-[var(--accent-primary)]">
            {t.nameFa}
          </Link>
        </h3>
        <p className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">{t.taglineFa}</p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Link to={`/solutions/${t.slug}`} className="flex-1">
          <Button variant="outline" size="sm" className="w-full">مشاهده راهکار</Button>
        </Link>
        <Button
          size="sm"
          variant="secondary"
          loading={enterMut.isPending}
          onClick={() => enterMut.mutate({ slug: demoSlug || t.key })}
          title="ورود به فضای کاری نمایشی با داده‌های واقعی ثبت‌شده در پایگاه‌داده"
        >
          <Play className="h-3.5 w-3.5" /> دموی زنده
        </Button>
      </div>
      {enterMut.isError ? (
        <p className="mt-2 text-xs text-[var(--danger)]">{enterMut.error.message || "ورود به نسخه نمایشی با خطا مواجه شد."}</p>
      ) : null}
    </div>
  );
}
