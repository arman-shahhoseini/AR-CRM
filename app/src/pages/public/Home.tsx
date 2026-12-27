import { Link } from "react-router";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Globe2,
  Layers,
  Lock,
  Play,
  Sparkles,
  Trophy,
  Workflow,
  Zap,
  BarChart3,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, Badge } from "@/components/common";
import { organizationJsonLd } from "@/lib/seo";
import { usePageSeo } from "@/lib/seo";
import { IconByName } from "@/lib/brand";
import { toFaDigits } from "@/lib/format";
import { FLAGSHIP_KEYS, TEMPLATE_LIST } from "@contracts/templates";
import { PUBLIC_SEO, softwareAppJsonLd, websiteJsonLd } from "@/components/marketing/seo-data";
import { DemoTestimonials, FaqList, IndustryCard, PricingBlock, SectionHeading } from "@/components/marketing/blocks";

export default function HomePage() {
  const seo = PUBLIC_SEO.home;
  const templatesQ = trpc.orgs.listTemplates.useQuery(undefined, { staleTime: 300_000 });
  const faqsQ = trpc.cms.faqs.useQuery(undefined, { staleTime: 300_000 });

  const allTemplates = templatesQ.data ?? TEMPLATE_LIST;
  const flagship = allTemplates.filter((t) => (FLAGSHIP_KEYS as readonly string[]).includes(t.key));

  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/",
    jsonLd: [organizationJsonLd(), websiteJsonLd(), softwareAppJsonLd()],
  });

  const bentoFeatures = [
    { icon: <BarChart3 className="h-6 w-6" />, title: "CRM و قیف فروش ۳۶۰ درجه", desc: "پرونده یکپارچه مشتری، تاریخچه تماس و پیگیری، سرنخ‌های فروش، معاملات با مراحل قیف قابل سفارشی‌سازی و یادآوری پیگیری شمسی.", span: "lg:col-span-2" },
    { icon: <Workflow className="h-6 w-6" />, title: "اتوماسیون گرافیکی گردش کار", desc: "ترسیم گره‌ها و یال‌ها، شرط‌های شاخه‌دار، تأخیر زمانی، اعلان و وب‌هوک با تاریخچه اجرای مرحله‌به‌مرحله.", span: "" },
    { icon: <Layers className="h-6 w-6" />, title: "سفارش، انبار و نوبت‌دهی", desc: "صندوق سریع، کارتخوان موجودی و اتوماتیک کسر انبار، رزرو میز، نوبت خدمات، مدیریت شیفت و باشگاه مشتریان.", span: "" },
    { icon: <ShieldCheck className="h-6 w-6" />, title: "امور مالی و اشتراک یکپارچه", desc: "دفتر تراکنش درآمد و هزینه به تومان و ریال، فاکتور قابل چاپ، کنترل سقف پلن و تأیید پرداخت سمت سرور.", span: "lg:col-span-2" },
  ];

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-[var(--border-color)]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(199,77,56,0.10),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(30,26,20,0.05),transparent_50%)]" />
        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:px-8 lg:pb-24 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-bold text-[var(--accent-primary)] shadow-sm">
                <span className="font-latin tracking-widest" dir="ltr">PARAMIS</span>
                <span className="text-[var(--text-faint)]">|</span>
                <span>سیستم‌عامل کسب‌وکار هوشمند (BOS)</span>
              </div>

              <h1 className="mt-6 text-3xl font-black leading-tight tracking-tight sm:text-5xl lg:text-[3.4rem] lg:leading-[1.2]">
                <span className="font-latin block text-[1.65rem] font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-[2.5rem]" dir="ltr">
                  Every Business. One Intelligent Platform.
                </span>
                <span className="mt-3 block text-[var(--accent-primary)]">«تمام کسب‌وکارت، در یک پلتفرم هوشمند.»</span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-9 text-[var(--text-secondary)] sm:text-lg">
                پارامیس یک <strong>سیستم‌عامل کسب‌وکار (Business Operating System)</strong> است — نه صرفاً یک سامانه مدیریت محتوا. از CRM و فروش تا انبار، نوبت‌دهی، امور مالی، اتوماسیون، بازی‌سازی تیم و دستیار هوش مصنوعی، همه در یک فضای کاری فارسی، راست‌به‌چپ و ایزوله برای سازمان شما.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/register">
                  <Button size="lg">شروع رایگان ۱۴ روزه <ArrowLeft className="h-4 w-4" /></Button>
                </Link>
                <Link to="/demo">
                  <Button size="lg" variant="dark"><Play className="h-4 w-4" /> امتحان دموی زنده بدون ثبت‌نام</Button>
                </Link>
              </div>

              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-xs font-bold text-[var(--text-secondary)]">
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-[var(--success)]" /> ۱۸ قالب تخصصی صنعتی</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-[var(--success)]" /> تقویم جلالی و واحد تومان/ریال</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-[var(--success)]" /> جداسازی کامل داده هر سازمان</li>
              </ul>
            </div>

            {/* Presentational product dashboard preview */}
            <div className="lg:col-span-6">
              <div className="rounded-[28px] border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 shadow-2xl sm:p-4">
                <div className="flex items-center justify-between border-b border-[var(--border-color)] px-2 pb-3 text-[11px] text-[var(--text-faint)]">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#C74D38]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#E3DFD8]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#E3DFD8]" />
                  </div>
                  <span>پیش‌نمایش نمایشی رابط فضای کاری پارامیس</span>
                </div>

                <div dir="rtl" className="mt-3 grid grid-cols-12 gap-3">
                  <aside className="col-span-3 hidden rounded-2xl bg-[#1E1A14] p-3 text-white sm:block">
                    <p className="px-2 text-xs font-black text-[#F5B5A3]">کافه نمونه پارامیس</p>
                    <div className="mt-3 space-y-1.5 text-[11px]">
                      {["داشبورد فرماندهی", "مشتریان و وفاداری", "سفارش‌ها و صندوق", "میزها و رزرواسیون", "موجودی و انبار", "امور مالی", "ماموریت‌ها و XP"].map((item, i) => (
                        <div key={item} className={`rounded-lg px-2.5 py-2 ${i === 0 ? "bg-[#C74D38] font-bold text-white" : "text-[#CFC9BF]"}`}>
                          {item}
                        </div>
                      ))}
                    </div>
                  </aside>

                  <div className="col-span-12 rounded-2xl bg-[var(--bg-page)] p-3 sm:col-span-9 sm:p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-black">صبح بخیر، مدیر کافه</p>
                        <p className="mt-0.5 text-[10px] text-[var(--text-faint)]">نمای کلی عملکرد امروز و پیگیری‌های هوشمند</p>
                      </div>
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent-on-soft)]">داده نمایشی</span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {[
                        { l: "فروش امروز", v: "۱۲٫۴ م ت" },
                        { l: "سفارش‌های فعال", v: "۳۸" },
                        { l: "میزهای اشغال", v: "۸ از ۱۴" },
                      ].map((k) => (
                        <div key={k.l} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5">
                          <p className="text-[10px] text-[var(--text-faint)]">{k.l}</p>
                          <p className="mt-1 text-sm font-black text-[var(--text-primary)]">{k.v}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
                      <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                        <span className="font-bold">روند سفارش‌های هفتگی</span>
                        <span>شنبه تا جمعه</span>
                      </div>
                      <div className="mt-3 flex h-24 items-end justify-between gap-2 px-1" aria-hidden="true">
                        {[42, 58, 50, 72, 64, 88, 76].map((h, i) => (
                          <div key={i} className="w-full rounded-t-lg bg-[var(--accent-bright)]/80" style={{ height: `${h}%`, opacity: 0.45 + i * 0.08 }} />
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5">
                        <p className="flex items-center gap-1 text-[10px] font-bold text-[var(--accent-primary)]"><Bot className="h-3 w-3" /> پیشنهاد هوشمند</p>
                        <p className="mt-1.5 text-[10px] leading-5 text-[var(--text-secondary)]">بازنگری موجودی دانه قهوه برای شلوغی آخر هفته</p>
                      </div>
                      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5">
                        <p className="flex items-center gap-1 text-[10px] font-bold text-[var(--success)]"><Trophy className="h-3 w-3" /> ماموریت تیم</p>
                        <p className="mt-1.5 text-[10px] leading-5 text-[var(--text-secondary)]">۷۰٪ پیشرفت هدف فروش هفتگی • سطح تیم</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-center text-xs text-[var(--text-faint)]">
                ارقام بالا صرفاً نمایشی هستند. برای مشاهده گزارش‌های واقعی متصل به پایگاه‌داده، <Link to="/demo" className="font-bold text-[var(--accent-primary)] underline">وارد دموی زنده شوید</Link>.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* BENTO FEATURES */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="یکپارچگی واقعی، نه چند ابزار جدا"
            title="همه عملیات کسب‌وکار شما روی یک بستر واحد"
            description="به جای پراکندگی بین فایل اکسل، دفترچه حضور، پیام‌رسان و نرم‌افزارهای ناهماهنگ، کل داده‌های مشتری، سفارش و مالی روی یک هسته مشترک جریان می‌یابد."
          />
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {bentoFeatures.map((f) => (
              <article key={f.title} className={`brand-card brand-card-hover p-7 ${f.span}`}>
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">{f.icon}</span>
                <h3 className="mt-5 text-xl font-black">{f.title}</h3>
                <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">{f.desc}</p>
              </article>
            ))}
            <div className="brand-deep-surface flex flex-col justify-between rounded-3xl p-7 lg:col-span-3">
              <div className="grid items-center gap-6 md:grid-cols-3">
                <div className="md:col-span-2">
                  <Badge tone="purple">معماری چندسازمانی و امنیت</Badge>
                  <h3 className="mt-3 text-xl font-black text-[#FCFBF9]">سازمان‌های چندگانه، شعبه‌های مستقل و کنترل دقیق دسترسی</h3>
                  <p className="mt-2 text-sm leading-7 text-[#CFC9BF]">
                    هر کاربر می‌تواند عضو چند سازمان و شعبه باشد. دسترسی هر ماژول بر اساس نقش صنفی و مجوزهای سرور محدود می‌شود و حریم خصوصی پرونده‌های بالینی حتی از نقش‌های مالی و مدیریتی عادی محافظت می‌شود.
                  </p>
                </div>
                <div className="flex md:justify-end">
                  <Link to="/features"><Button variant="lime">مشاهده همه امکانات</Button></Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* INDUSTRY SHOWCASE */}
      <section className="border-y border-[var(--border-color)] bg-[var(--bg-muted)] py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="۱۸ قالب تخصصی صنعتی"
            title="پارامیس زبان کسب‌وکار شما را می‌داند"
            description="هر صنعت ماژول‌ها، نقش‌های سازمانی، فیلدهای اختصاصی، گردش‌کار اتوماسیون، ماموریت‌ها و شاخص‌های کلیدی مخصوص خودش را دارد — نه یک فرم کلی تکراری برای همه."
          />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {flagship.map((t) => (
              <IndustryCard key={t.key} t={t} />
            ))}
            <Link to="/solutions/restaurant" className="brand-card brand-card-hover flex flex-col justify-between border-dashed p-6">
              <div>
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                  <IconByName name="UtensilsCrossed" className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-black">راهکار ویژه رستوران</h3>
                <p className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">صفحه اختصاصی سفارش‌گیر سالن، رزرو میز، آشپزخانه و صندوق رستوران.</p>
              </div>
              <span className="mt-5 inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-[var(--accent-primary)]">مشاهده صفحه رستوران <ArrowLeft className="h-4 w-4" /></span>
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/industries"><Button variant="outline" size="lg">مشاهده هر ۱۸ صنعت و جست‌وجو</Button></Link>
            <Link to="/solutions"><Button variant="ghost" size="lg">مقایسه بر اساس مدل کسب‌وکار</Button></Link>
          </div>
        </div>
      </section>

      {/* AI & AUTOMATION */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <SectionHeading
                align="start"
                eyebrow="هوش مصنوعی متصل به عملیات"
                title="دستیار هوشمند که داده‌های واقعی شما را می‌خواند — نه یک چت‌بات جدا"
                description="هوش مصنوعی پارامیس در چارچوب مجوزهای نقش کاربر، صنعت کسب‌وکار و سقف مصرف پلن پاسخ می‌دهد. هیچ درخواست هوش مصنوعی به‌صورت خودکار در پس‌زمینه مصرف نشود مگر با اقدام شما."
              />
              <ul className="mt-8 space-y-4">
                {[
                  { t: "دستیار گفت‌وگومحور سازمانی", d: "پرسش درباره فروش، مشتریان غیرفعال یا عملکرد تیم با دسترسی محدود به همان داده‌هایی که نقش شما اجازه می‌دهد." },
                  { t: "بریف روزانه و پیشنهاد اقدام", d: "خلاصه وضعیت روزانه با دکمه صریح کاربر؛ اجرای اقدام پیشنهادی فقط پس از تأیید انسانی و در حد مجوز کاربر." },
                  { t: "حریم خصوصی بالینی", d: "در کلینیک‌ها، داده‌های حساس پزشکی با محدودیت‌های سخت‌گیرانه محافظت می‌شوند و نقش‌های غیربالینی به آن دسترسی ندارند." },
                ].map((x) => (
                  <li key={x.t} className="flex gap-3">
                    <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]"><Sparkles className="h-4 w-4" /></span>
                    <div>
                      <h3 className="text-sm font-extrabold">{x.t}</h3>
                      <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">{x.d}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-6 rounded-2xl bg-[var(--bg-muted)] p-4 text-xs leading-7 text-[var(--text-secondary)]">
                <strong>شفافیت مصرف:</strong> هوش مصنوعی، فضای فایل و انتشار وب‌سایت از سهمیه مالک سایت محاسبه می‌شوند و برای مصرف بالا به شارژ حساب سرویس‌دهنده نیاز است.
              </p>
            </div>

            <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[var(--text-secondary)]">نمونه بوم اتوماسیون گردش کار</span>
                <Workflow className="h-5 w-5 text-[var(--accent-primary)]" />
              </div>
              <div className="workflow-canvas mt-4 space-y-3 rounded-2xl p-4" dir="rtl">
                {[
                  { step: "۱. محرک", label: "ثبت سرنخ فروش جدید", color: "border-[var(--accent-primary)]" },
                  { step: "۲. شرط شاخه‌دار", label: "آیا بودجه مشتری بالای آستانه است؟", color: "border-[var(--accent-primary)]" },
                  { step: "۳. اقدام خودکار", label: "ساخت وظیفه پیگیری فوری + ارسال اعلان به مدیر فروش", color: "border-[var(--success)]" },
                ].map((n, i) => (
                  <div key={n.step}>
                    <div className={`rounded-xl border-r-4 bg-[var(--bg-surface)] p-4 shadow-sm ${n.color}`}>
                      <p className="text-[11px] font-bold text-[var(--text-faint)]">{n.step}</p>
                      <p className="mt-1 text-sm font-extrabold">{n.label}</p>
                    </div>
                    {i < 2 ? <div className="mx-auto h-4 w-0.5 bg-[var(--border-strong)]" /> : null}
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-[var(--text-faint)]">پیش از فعال‌سازی هر گردش‌کار، ابزار «اجرای تست» مسیر گره‌ها را گام‌به‌گام با داده واقعی شبیه‌سازی می‌کند.</p>
            </div>
          </div>
        </div>
      </section>

      {/* GAMIFICATION */}
      <section className="border-y border-[var(--border-color)] bg-[var(--bg-muted)] py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div className="order-2 grid gap-4 sm:grid-cols-2 lg:order-1">
              {[
                { icon: <Zap className="h-5 w-5" />, t: "XP از رویداد واقعی سرور", d: "امتیاز فقط پس از ثبت و تأیید رویداد واقعی کسب‌وکار (تکمیل سفارش، وظیفه، قرارداد) صادر می‌شود؛ با ضدتقلب و سقف روزانه." },
                { icon: <Trophy className="h-5 w-5" />, t: "ماموریت و رقابت تیمی", d: "ماموریت‌های روزانه و هفتگی صنعتی، جدول امتیاز بر اساس فرد، تیم یا شعبه و مسابقه بین شعب." },
                { icon: <CheckCircle2 className="h-5 w-5" />, t: "فروشگاه جوایز", d: "تبدیل سکه‌های کسب‌شده به پاداش واقعی با تأیید مدیر و تاریخچه قابل حسابرسی." },
                { icon: <BarChart3 className="h-5 w-5" />, t: "دفتر کل شفاف XP", d: "هر تراکنش امتیاز قابل ردیابی و قابل برگشت توسط مدیر مجاز با ثبت دلیل است." },
              ].map((c) => (
                <div key={c.t} className="brand-card p-5">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">{c.icon}</span>
                  <h3 className="mt-3 text-sm font-black">{c.t}</h3>
                  <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)]">{c.d}</p>
                </div>
              ))}
            </div>
            <div className="order-1 lg:order-2">
              <SectionHeading
                align="start"
                eyebrow="بازی‌سازی متصل به بهره‌وری واقعی"
                title="تیم شما فقط با کار واقعی امتیاز می‌گیرد، نه با کلیک بیهوده"
                description="سیستم XP پارامیس از دکمه‌های تزئینی دور است: موتور رویداد سمت سرور رویدادهای تجاری تأییدشده را به امتیاز، سکه، نشان و سطح تبدیل می‌کند."
              />
              <Link to="/features" className="mt-6 inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-[var(--accent-primary)]">
                آشنایی بیشتر با سازوکار امتیازها <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* BENEFITS */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="مزایای ملموس" title="چرا کسب‌وکارها به پارامیس کوچ می‌کنند؟" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: <Globe2 className="h-6 w-6" />, t: "بومی ایرانی از پایه", d: "تقویم جلالی و تاریخ‌های تهران، نمایش و پرداخت به تومان و ریال، اعتبارسنجی موبایل ۰۹ ایران و جست‌وجوی فارسی دقیق." },
              { icon: <Smartphone className="h-6 w-6" />, t: "وب اپلیکیشن پیشرونده (PWA)", d: "نصب روی دسکتاپ و موبایل، رابط راست‌به‌چپ با دکمه‌های لمسی استاندارد و وضعیت صادقانه اتصال اینترنت." },
              { icon: <Lock className="h-6 w-6" />, t: "ایزوله‌سازی سطح پایگاه‌داده", d: "هر کوئری در فضای کاری با شناسه سازمان و عضویت فعال بررسی می‌شود؛ هیچ کاربری به سازمان دیگر دسترسی ندارد." },
              { icon: <Bot className="h-6 w-6" />, t: "API و یکپارچه‌سازی باز", d: "کلیدهای API شخصی، وب‌هوک خروجی، اتصال پیامک کاوه‌نگار و ملی‌پیامک، تلگرام و درگاه‌های زرین‌پال و آیدی‌پی." },
            ].map((b) => (
              <div key={b.t} className="brand-card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">{b.icon}</span>
                <h3 className="mt-4 text-base font-black">{b.t}</h3>
                <p className="mt-2 text-xs leading-7 text-[var(--text-secondary)]">{b.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRICING PREVIEW */}
      <section className="border-y border-[var(--border-color)] bg-[var(--bg-muted)] py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="تعرفه‌های شفاف به تومان" title="از شروع رایگان تا مقیاس سازمانی" description="پلن‌ها دقیقاً از پایگاه‌داده زنده خوانده می‌شوند. در دوره آزمایشی ۱۴ روزه پلن‌های پولی نیازی به پرداخت اولیه ندارید." />
          <div className="mt-10"><PricingBlock /></div>
        </div>
      </section>

      {/* TESTIMONIALS (DEMO) */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="تجربه در صنایع مختلف" title="پارامیس در روزمره یک کسب‌وکار چگونه به نظر می‌رسد؟" />
          <div className="mt-10"><DemoTestimonials /></div>
        </div>
      </section>

      {/* FAQ PREVIEW */}
      <section className="pb-16 lg:pb-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="پرسش‌های رایج" title="پاسخ صریح به سوال‌های شما" />
          <div className="mt-10">
            <FaqList items={(faqsQ.data ?? []).slice(0, 5).map((f) => ({ q: f.question, a: f.answer }))} />
          </div>
          <div className="mt-8 text-center">
            <Link to="/faq"><Button variant="outline">مشاهده همه سوالات متداول ({toFaDigits((faqsQ.data ?? []).length)})</Button></Link>
          </div>
        </div>
      </section>

      {/* DARK CTA */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8 lg:pb-24">
        <div className="brand-deep-surface mx-auto max-w-7xl rounded-[32px] px-6 py-14 text-center sm:px-12 lg:py-20">
          <h2 className="text-2xl font-black leading-snug text-[#FCFBF9] sm:text-4xl">آماده‌اید کسب‌وکارتان را در یک پلتفرم هوشمند جمع کنید؟</h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-8 text-[#CFC9BF] sm:text-base">
            در کمتر از چند دقیقه سازمان خود را بسازید، قالب صنعتی‌تان را انتخاب کنید و با داده‌های نمونه یا داده‌های واقعی‌تان شروع کنید.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/register"><Button size="lg" variant="lime">ساخت فضای کاری من</Button></Link>
            <Link to="/demo"><Button size="lg" variant="dark" className="border border-white/20">ورود به ۷ دموی پرچمدار</Button></Link>
            <Link to="/contact"><Button size="lg" variant="outline" className="bg-transparent text-white border-white/30 hover:bg-white/10">گفت‌وگو با تیم فروش</Button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
