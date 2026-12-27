import { Link } from "react-router";
import {
  Users,
  Boxes,
  Wallet,
  Workflow,
  Bot,
  Trophy,
  SlidersHorizontal,
  Smartphone,
  Plug,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { PUBLIC_SEO, serviceJsonLd } from "@/components/marketing/seo-data";
import { SectionHeading } from "@/components/marketing/blocks";

const SECTIONS = [
  {
    id: "crm",
    icon: <Users className="h-6 w-6" />,
    title: "CRM و مدیریت مشتریان ۳۶۰ درجه",
    desc: "هر مشتری یک پرونده زنده دارد: اطلاعات تماس، برچسب‌ها و دسته‌بندی، تاریخچه فعالیت‌ها و تماس‌ها، معاملات باز، نوبت‌ها، فاکتورها، یادداشت‌ها و فیلدهای اختصاصی شما.",
    bullets: ["قیف فروش مرحله‌بندی‌شده با احتمال موفقیت و علت باخت", "ثبت سرنخ (Lead) و تبدیل سرنخ به مشتری و معامله", "پیگیری خودکار و تقویم پیگیری‌ها به وقت تهران", "ورود و خروجی CSV برای انتقال آسان از اکسل", "جست‌وجوی فارسی مقاوم به نیم‌فاصله و ارقام فارسی/انگلیسی"],
  },
  {
    id: "operations",
    icon: <Boxes className="h-6 w-6" />,
    title: "عملیات روزمره: سفارش، انبار، نوبت، میز و شیفت",
    desc: "بسته به صنعت شما، ماژول‌های عملیاتی دقیقاً متناسب با جریان کار همان صنف فعال می‌شوند.",
    bullets: ["صندوق سفارش سریع با سبد خرید، تخفیف و وضعیت آماده‌سازی", "انبار با نقطه سفارش مجدد، هشدار کمبود و ثبت ورود/خروج با دلیل", "نوبت‌دهی خدماتی، رزرو میز رستوران و ثبت پرداخت نوبت بدون دوباره‌کاری", "برنامه شیفت کارکنان و حضور و غیاب", "باشگاه مشتریان و امتیاز وفاداری با تراکنش‌های قابل ردیابی"],
  },
  {
    id: "finance",
    icon: <Wallet className="h-6 w-6" />,
    title: "امور مالی، قراردادها و اشتراک",
    desc: "دفتر تراکنش واحد برای درآمد و هزینه با ثبت idempotent تا هیچ فاکتوری دو بار ثبت نشود.",
    bullets: ["ثبت تراکنش نقد، کارت، بانک، آنلاین و کیف پول با واحد تومان و نمایش ریال", "فاکتور قابل چاپ و خروجی گزارش‌های مالی", "قراردادها با کمیسیون پله‌ای/درصدی و پیگیری انقضا", "پرداخت قسطی/شهریه و اتصال مستقیم به پرونده پروژه", "پنل اشتراک با نمایش مصرف واقعی منابع، کد تخفیف و تاریخچه پرداخت"],
  },
  {
    id: "automation",
    icon: <Workflow className="h-6 w-6" />,
    title: "اتوماسیون گردش کار با بوم بصری",
    desc: "با کشیدن گره‌ها و اتصال آن‌ها به هم، فرایندهای تکراری را بدون کدنویسی بسازید.",
    bullets: ["۱۱ نوع محرک واقعی شامل ثبت مشتری، سفارش، معامله موفق و نوبت", "شرط‌های شاخه‌دار (درست/غلط)، تأخیر زمانی، تغییر وضعیت و اعلان", "اعتبارسنجی ساختار گراف قبل از ذخیره (جلوگیری از حلقه و یال معلق)", "اجرای تست با گزارش وضعیت تک‌تک گره‌ها پیش از فعال‌سازی", "تاریخچه کامل اجراها با جزئیات خطاها و ورودی‌ها"],
  },
  {
    id: "ai",
    icon: <Bot className="h-6 w-6" />,
    title: "دستیار هوش مصنوعی سازمانی",
    desc: "هوش مصنوعی پارامیس به مدل‌های زبانی متصل از سمت سرور متصل است؛ کلید دسترسی هرگز در مرورگر شما قرار نمی‌گیرد.",
    bullets: ["پرامپت‌های متناسب با صنعت و داده‌های واقعی همان سازمان", "کنترل دسترسی بر اساس مجوزهای کاربر در همه ابزارهای AI", "پیشنهاد اقدام با تأیید انسانی پیش از اجرا (Human-in-the-loop)", "پیشنهاد ماژول‌ها و نقش‌های مناسب هنگام راه‌اندازی اولیه", "پاسخ صادقانه هنگام اتمام اعتبار سرویس یا خطای شبکه، بدون ساخت پاسخ ساختگی"],
  },
  {
    id: "gamification",
    icon: <Trophy className="h-6 w-6" />,
    title: "بازی‌سازی (Gamification) متصل به نتیجه کسب‌وکار",
    desc: "انگیزه تیم را به نتیجه واقعی وصل کنید، نه به شمارش کلیک‌های بی‌معنا.",
    bullets: ["XP صرفاً از رویدادهای تجاری تأییدشده در سرور با سقف روزانه", "قوانین امتیاز قابل ویرایش و مسیر تأیید پاداش دستی مدیر", "ماموریت‌های فردی، تیمی و صنفی با نوار پیشرفت واقعی", "جدول امتیاز بر اساس عضو، تیم یا شعبه و رقابت تیمی (Battle)", "فروشگاه جوایز با موجودی سکه و فهرست دستاوردها و نشان‌ها"],
  },
  {
    id: "customization",
    icon: <SlidersHorizontal className="h-6 w-6" />,
    title: "استودیو سفارشی‌سازی و توسعه‌پذیری صنعتی",
    desc: "هر سازمان می‌تواند فضای کاری خودش را بدون نیاز به تغییر کد منبع تنظیم کند.",
    bullets: ["فعال/غیرفعال کردن ماژول‌ها و مرتب‌سازی منوی کناری", "تعریف فیلدهای سفارشی (متن، عدد، انتخابی، تاریخ، مبلغ و...) برای مشتری و پروژه", "شخصی‌سازی مراحل قیف فروش، رنگ برند، نام تجاری و واحد پول", "نقش‌های سفارشی و نقش‌های صنفی متعدد در هر قالب", "پکیج قالب صنعتی با امکان نصب و ادغام قالب‌های مکمل"],
  },
  {
    id: "multi-tenant",
    icon: <ShieldCheck className="h-6 w-6" />,
    title: "چندسازمانی، چندشعبه‌ای و امنیت سطح سرور",
    desc: "امنیت پارامیس به مخفی کردن دکمه‌ها در رابط کاربری بسنده نمی‌کند؛ هر درخواست در سرور اعتبارسنجی می‌شود.",
    bullets: ["عضویت یک کاربر در چند سازمان با نقش و مجوزهای مستقل", "مدیریت چند شعبه برای هر سازمان و فیلتر داده بر اساس شعبه", "کنترل دسترسی بر پایه نقش (RBAC) و بررسی مجوز در تمام کوئری و موتِشن‌ها", "حریم خصوصی بالینی: نقش‌های مالی/مدیریتی به طور خودکار به پرونده پزشکی دسترسی ندارند", "ثبت لاگ حسابرسی (Audit Log) برای عملیات حساس و مدارک مدیریتی"],
  },
  {
    id: "pwa",
    icon: <Smartphone className="h-6 w-6" />,
    title: "تجربه PWA فارسی و موبایل‌فرست",
    desc: "پارامیس روی موبایل، تبلت و دسکتاپ با یک تجربه یکپارچه کار می‌کند.",
    bullets: ["قابل نصب از مرورگر روی اندروید، iOS و دسکتاپ با دکمه نصب داخلی", "صفحه آفلاین صادقانه و اعلان وضعیت اینترنت بدون ادعای همگام‌سازی کاذب", "تاریک/روشن و کلید تغییر نمایش تومان/ریال در نوار بالا", "دستور سریع با میانبر Ctrl/⌘ + K و جست‌وجوی سراسری در فضای کاری", "پالت فرمان، اعلان‌های درون برنامه و منوی موبایل دسترسی‌پذیر"],
  },
  {
    id: "integrations",
    icon: <Plug className="h-6 w-6" />,
    title: "یکپارچه‌سازی‌ها، پیامک، درگاه پرداخت و API",
    desc: "پارامیس با ابزارهای رایج بازار ایران و سیستم‌های بیرونی حرف می‌زند.",
    bullets: ["پیامک کاوه‌نگار و ملی‌پیامک با نمایش ماسک‌شده کلید و تست واقعی اتصال", "درگاه زرین‌پال و آیدی‌پی با وب‌سرویس تأیید رسمی سمت سرور + درگاه آزمایشی (Sandbox) بدون کسر وجه واقعی", "اتصال ربات تلگرام و پیام‌های تستی ایمیلی/درونی با وضعیت صریح عدم پیکربندی SMTP", "کلیدهای API با پیشوند امن (فقط یک‌بار نمایش داده می‌شود) و مستندات REST /api/v1", "وب‌هوک‌های خروجی با تست اتصال و ثبت وضعیت ارسال"],
  },
];

export default function FeaturesPage() {
  const seo = PUBLIC_SEO.features;
  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/features",
    jsonLd: [serviceJsonLd("امکانات سیستم‌عامل کسب‌وکار پارامیس", seo.description, "/features")],
  });

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">امکانات PARAMIS BOS</span>
            <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">سیستم‌عاملی کامل برای اداره، فروش و رشد کسب‌وکار</h1>
            <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">
              تمام ماژول‌های زیر به پایگاه‌داده واقعی و سرور امن پارامیس متصل‌اند. برای دیدن نسخه قابل کلیک با داده واقعی، وارد نسخه نمایشی زنده شوید.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/demo"><Button size="lg">مشاهده در دموی زنده</Button></Link>
              <Link to="/register"><Button size="lg" variant="outline">شروع فضای کاری خودتان</Button></Link>
            </div>
          </div>

          <nav aria-label="فهرست بخش‌های امکانات" className="mt-10 flex flex-wrap gap-2">
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
              >
                {s.title}
              </a>
            ))}
          </nav>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-12 px-4 py-16 sm:px-6 lg:space-y-16 lg:px-8 lg:py-24">
        {SECTIONS.map((s, idx) => (
          <section key={s.id} id={s.id} className="scroll-mt-28">
            <div className="brand-card grid items-start gap-8 p-6 sm:p-8 lg:grid-cols-12 lg:p-10">
              <div className="lg:col-span-5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">{s.icon}</span>
                  <span className="text-xs font-bold text-[var(--text-faint)]">{s.title.split(" ")[0]} • بخش اصلی</span>
                </div>
                <h2 className="mt-5 text-2xl font-black leading-snug">{s.title}</h2>
                <p className="mt-4 text-sm leading-8 text-[var(--text-secondary)]">{s.desc}</p>
                <Link to="/industries" className="mt-6 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-[var(--accent-primary)]">
                  ببینید این ماژول در صنعت شما چه شکلی است <ArrowLeft className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="lg:col-span-7">
                <ul className="space-y-3">
                  {s.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-3 rounded-2xl bg-[var(--bg-muted)] p-4 text-sm leading-7 text-[var(--text-primary)]">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {idx === 4 ? (
              <p className="mt-4 text-center text-xs text-[var(--text-faint)]">همه فراخوانی‌های AI از سهمیه مالک سایت محاسبه می‌شوند؛ سقف مصرف ماهانه هر پلن در صفحه تعرفه‌ها درج شده است.</p>
            ) : null}
          </section>
        ))}
      </div>

      <section className="border-t border-[var(--border-color)] bg-[var(--bg-muted)] py-14">
        <div className="mx-auto max-w-4xl px-4 text-center">
          <SectionHeading title="امکانات را روی داده واقعی امتحان کنید" description="در دموی زنده می‌توانید با نقش‌های مختلف، ماموریت‌ها، فاکتورها و اتوماسیون‌ها کار کنید و همه تغییرات در پایگاه‌داده ذخیره می‌شوند." />
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/demo"><Button size="lg">ورود به دموی زنده</Button></Link>
            <Link to="/pricing"><Button size="lg" variant="outline">مشاهده تعرفه‌ها</Button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
