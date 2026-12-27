import { Link } from "react-router";
import { ShoppingBag, CalendarClock, FolderKanban, HeartPulse, GraduationCap, UtensilsCrossed, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { TEMPLATE_LIST } from "@contracts/templates";
import { PUBLIC_SEO, serviceJsonLd } from "@/components/marketing/seo-data";
import { SectionHeading } from "@/components/marketing/blocks";

const MODELS = [
  {
    icon: <UtensilsCrossed className="h-6 w-6" />,
    model: "پذیرایی و رستوران‌داری",
    challenge: "فشار ساعت‌های شلوغ، رزرو هم‌زمان میزها، هماهنگی سالن و آشپزخانه و کنترل دورریز مواد اولیه.",
    flow: ["ثبت سفارش حضوری، بیرون‌بر یا پیک", "مدیریت وضعیت میزها و رزرواسیون", "کسر خودکار موجودی مواد اولیه و هشدار کمبود", "تسویه فاکتور و ثبت درآمد در امور مالی", "ماموریت سرعت سرویس و امتیاز تیم سالن"],
    keys: ["cafe"],
    extraLinks: [{ slug: "restaurant", label: "راهکار ویژه رستوران" }],
    modules: ["میزها", "سفارش‌ها", "انبار و موجودی", "رزرواسیون", "امور مالی"],
  },
  {
    icon: <ShoppingBag className="h-6 w-6" />,
    model: "خرده‌فروشی، عمده‌فروشی و تجارت کالا",
    challenge: "گردش موجودی کالا، حاشیه سود دقیق، پیگیری مشتریان وفادار و سفارش‌های عمده با شرایط پرداخت متفاوت.",
    flow: ["ثبت سفارش و صدور فاکتور فروش", "کنترل موجودی و انبار چندکالایی", "باشگاه مشتریان و کدهای تخفیف کمپین", "ثبت سفارش خرید از تأمین‌کننده و رسید انبار", "گزارش سود، پرفروش‌ترین کالاها و حسابرسی کمیسیون‌ها"],
    keys: ["retail", "wholesale", "automotive"],
    modules: ["کالا و خدمات", "سفارش‌ها", "موجودی و انبار", "وفاداری مشتریان", "پروموشن و تخفیف"],
  },
  {
    icon: <CalendarClock className="h-6 w-6" />,
    model: "خدمات نوبت‌محور و رزروی",
    challenge: "خالی ماندن نوبت‌ها (No-show)، هم‌پوشانی تقویم پرسنل، پیگیری جلسات مشاوره و یادآوری به موقع مشتری.",
    flow: ["رزرو نوبت بر اساس خدمت، پرسنل و مدت زمان", "تقویم جلالی مشترک تیم و مدیریت شیفت‌ها", "ثبت جلسه مشاوره و تبدیل به قرارداد بیمه یا حقوقی", "یادآوری خودکار با اتوماسیون پیش از نوبت", "پرداخت بیعانه یا تسویه کامل پس از خدمت"],
    keys: ["beauty", "consulting", "insurance", "travel", "legal", "fitness"],
    modules: ["نوبت‌ها و رزرو", "تقویم", "شیفت‌ها", "قراردادها", "اتوماسیون یادآوری"],
  },
  {
    icon: <FolderKanban className="h-6 w-6" />,
    model: "کسب‌وکارهای پروژه‌ای و پیمانکاری",
    challenge: "پراکندگی فایل‌های پروژه، تاخیر در مراحل اجرا، شفافیت هزینه و شهریه/اقساط و کنترل زمان تیم.",
    flow: ["تعریف پروژه با مراحل اختصاصی و مسئول هر مرحله", "ثبت ساعات کار، هزینه واقعی و پیوست فایل", "پیگیری اقساط یا تسویه مشتری در امور مالی", "مدیریت سفارش خرید متریال پروژه و رسید به انبار", "ماموریت تحویل به‌موقع و XP تکمیل مرحله"],
    keys: ["construction", "digital-agency", "events", "logistics"],
    modules: ["پروژه‌ها و پرونده‌ها", "وظایف تیم", "امور مالی", "سفارش خرید", "گزارش عملکرد"],
  },
  {
    icon: <HeartPulse className="h-6 w-6" />,
    model: "درمانی، سلامت و بالینی",
    challenge: "حساسیت بالای حریم خصوصی بیمار، تفکیک نقش پذیرش، منشی، پرستار و پزشک و زمان‌بندی دقیق جلسات درمانی.",
    flow: ["ثبت نوبت بیمار و مدیریت پذیرش بدون دسترسی به پرونده بالینی", "پرونده بالینی با مجوز ویژه medical.view برای پزشکان مجاز", "یادداشت‌های درمانی فقط با مجوز medical.manage", "مدیریت نوبت‌های دوره‌ای و جلسات تکراری", "گزارش فروش و نوبت برای مدیریت بدون نمایش محتوای پزشکی"],
    keys: ["clinic"],
    modules: ["نوبت‌دهی", "پرونده بالینی محرمانه", "تیم و نقش‌ها", "امور مالی", "تقویم"],
  },
  {
    icon: <GraduationCap className="h-6 w-6" />,
    model: "آموزشی، دوره و مدرسه‌سازی",
    challenge: "ثبت‌نام دوره‌ها، مدیریت شهریه و اقساط هنرجو، پیگیری حضور و پیشرفت کلاس‌ها و جذب سرنخ ثبت‌نام از کمپین‌ها.",
    flow: ["کاتالوگ دوره‌ها و تعریف کلاس‌ها و ترم‌ها", "ثبت هنرجو/دانشجو به عنوان مشتری با فیلدهای اختصاصی آموزشی", "مدیریت پرونده آموزشی، پیشرفت و حضور در کلاس", "ثبت پرداخت شهریه و اقساط در تراکنش‌های مالی", "ماموریت‌های مطالعه و باشگاه انگیزش هنرجویان"],
    keys: ["education", "beauty-education"],
    modules: ["دوره‌ها و کاتالوگ", "پرونده هنرجو", "ثبت شهریه", "قیف ثبت‌نام", "گیمفیکیشن آموزشی"],
  },
];

export default function SolutionsPage() {
  const seo = PUBLIC_SEO.solutions;
  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/solutions",
    jsonLd: [serviceJsonLd("راهکارهای پارامیس بر اساس مدل کسب‌وکار", seo.description, "/solutions")],
  });

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">راهکار بر اساس الگوی کسب‌وکار</span>
            <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">کسب‌وکار شما چطور کار می‌کند؟ پارامیس را بر اساس الگوی کاری بچینید</h1>
            <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">
              بعضی کسب‌وکارها با <strong>نوبت و رزرو</strong> می‌فروشند، بعضی با <strong>سفارش و انبار</strong>، بعضی <strong>پروژه‌ای و اقساطی</strong> کار می‌کنند. در این صفحه راهکارها را بر اساس «الگوی کسب‌وکار» طبقه‌بندی کرده‌ایم؛ اگر دنبال فهرست صنفی دقیق‌تر هستید، به <Link to="/industries" className="font-bold text-[var(--accent-primary)] underline">دایرکتوری ۱۸ صنعت</Link> بروید.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        {MODELS.map((m) => {
          const templates = m.keys.map((k) => TEMPLATE_LIST.find((t) => t.key === k)).filter((t): t is NonNullable<typeof t> => Boolean(t));
          return (
            <section key={m.model} className="brand-card p-6 sm:p-8 lg:p-10">
              <div className="grid items-start gap-8 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">{m.icon}</span>
                    <h2 className="text-xl font-black sm:text-2xl">{m.model}</h2>
                  </div>
                  <p className="mt-4 text-sm leading-8 text-[var(--text-secondary)]">{m.challenge}</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {m.modules.map((mod) => (
                      <span key={mod} className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)]">{mod}</span>
                    ))}
                  </div>
                  <div className="mt-6 space-y-2">
                    <p className="text-xs font-extrabold text-[var(--text-primary)]">قالب‌های صنعتی متناسب با این الگو:</p>
                    <div className="flex flex-wrap gap-2">
                      {templates.map((t) => (
                        <Link key={t.key} to={`/solutions/${t.slug}`} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-color)] px-3 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]">
                          {t.nameFa} <ArrowLeft className="h-3 w-3" />
                        </Link>
                      ))}
                      {(m.extraLinks ?? []).map((l) => (
                        <Link key={l.slug} to={`/solutions/${l.slug}`} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--accent-on-soft)]">
                          {l.label} <ArrowLeft className="h-3 w-3" />
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <h3 className="text-sm font-extrabold text-[var(--text-primary)]">چرخه کاری پیشنهادی در پارامیس</h3>
                  <ol className="mt-4 space-y-3">
                    {m.flow.map((step, i) => (
                      <li key={step} className="flex items-start gap-3 rounded-2xl bg-[var(--bg-muted)] p-4">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-xs font-black text-[var(--accent-primary)]">
                          {["۱", "۲", "۳", "۴", "۵"][i]}
                        </span>
                        <span className="text-sm leading-7 text-[var(--text-primary)]">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <section className="border-y border-[var(--border-color)] bg-[var(--bg-muted)] py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading title="جدول انتخاب سریع بر اساس فرایند غالب شما" description="اگر بین دو الگو مردد هستید، فرایندی را که بیشترین زمان روزانه تیم شما را می‌گیرد معیار انتخاب قرار دهید." />
          <div className="mt-10 overflow-x-auto rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
            <table className="w-full min-w-[720px] text-right text-sm">
              <thead className="bg-[var(--bg-page)] text-xs text-[var(--text-secondary)]">
                <tr>
                  <th className="p-4 font-extrabold">الگوی کسب‌وکار</th>
                  <th className="p-4 font-extrabold">ماژول قلب عملیات</th>
                  <th className="p-4 font-extrabold">محرک اتوماسیون کلیدی</th>
                  <th className="p-4 font-extrabold">نمونه قالب‌ها</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {[
                  ["نوبت‌محور", "تقویم و رزرواسیون", "پیش از شروع نوبت (appointment_upcoming)", "زیبایی، کلینیک، سفر و گردشگری", "/solutions/beauty"],
                  ["کالامحور", "سفارش و موجودی انبار", "ثبت و تکمیل سفارش (order_created / completed)", "خرده‌فروشی، عمده‌فروشی، خودرو", "/solutions/retail"],
                  ["پروژه‌محور", "پرونده و مراحل پروژه", "تکمیل پروژه یا وظیفه (project_completed)", "ساختمان، آژانس دیجیتال، رویداد", "/solutions/construction"],
                  ["پذیرایی", "میزها و آشپزخانه", "سفارش جدید و تسویه میز", "کافه، رستوران", "/solutions/restaurant"],
                  ["ثبت‌نام و قرارداد", "قیف فروش و قرارداد", "معامله موفق (deal_won) و انقضای قرارداد", "آموزش، املاک، بیمه و حقوقی", "/solutions/education"],
                ].map((row) => (
                  <tr key={row[0]} className="hover:bg-[var(--bg-page)]">
                    <td className="p-4 font-bold">{row[0]}</td>
                    <td className="p-4 text-xs text-[var(--text-secondary)]">{row[1]}</td>
                    <td className="p-4 text-xs text-[var(--text-secondary)]">{row[2]}</td>
                    <td className="p-4">
                      <Link to={row[4]} className="inline-flex min-h-[44px] items-center text-xs font-bold text-[var(--accent-primary)]">{row[3]} <ArrowLeft className="mr-1 h-3 w-3" /></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
            <Link to="/industries"><Button size="lg" variant="outline">رفتن به فهرست کامل ۱۸ صنعت</Button></Link>
            <Link to="/demo"><Button size="lg">امتحان رایگان دموی زنده</Button></Link>
          </div>

          <div className="mx-auto mt-10 flex max-w-3xl items-start gap-2 text-xs leading-6 text-[var(--text-secondary)]">
            <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[var(--success)]" />
            <p>پس از ثبت‌نام، در مرحله «انتخاب صنعت» از ۱۰ مرحله راه‌اندازی، ماژول‌ها، نقش‌ها و قالب پیش‌فرض بر اساس صنعت شما آماده می‌شوند و می‌توانید آن‌ها را در تنظیمات تغییر دهید.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
