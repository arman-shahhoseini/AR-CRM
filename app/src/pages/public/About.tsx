import { Link } from "react-router";
import { Compass, HeartHandshake, Lock, Scale, Sparkles, Globe2 } from "lucide-react";
import { Button } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { FLAGSHIP_KEYS, TEMPLATE_LIST } from "@contracts/templates";
import { PUBLIC_SEO, serviceJsonLd } from "@/components/marketing/seo-data";
import { SectionHeading } from "@/components/marketing/blocks";
import { ParamisSeal } from "@/lib/brand";
import { toFaDigits } from "@/lib/format";

export default function AboutPage() {
  const seo = PUBLIC_SEO.about;
  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/about",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "AboutPage",
        name: seo.title,
        description: seo.description,
      },
      serviceJsonLd("درباره سیستم‌عامل کسب‌وکار پارامیس", seo.description, "/about"),
    ],
  });

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">مأموریت پارامیس</span>
              <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">چرا کسب‌وکارها به یک «سیستم‌عامل» نیاز دارند، نه فقط یک وب‌سایت یا CRM؟</h1>
              <p className="mt-6 text-base leading-9 text-[var(--text-secondary)]">
                بسیاری از کسب‌وکارهای کوچک و متوسط ابزارهای پراکنده زیادی دارند: سایتی برای معرفی، پیام‌رسانی برای سفارش، دفتر یا فایلی برای حساب و کتاب، و فهرستی روی موبایل برای مخاطبین. وقتی فروش بالا می‌رود، این پراکندگی به اشتباه، فراموشی پیگیری و خستگی تیم تبدیل می‌شود.
              </p>
              <p className="mt-4 text-base leading-9 text-[var(--text-secondary)]">
                ما پارامیس را برای حل همین مشکل ساختیم: <strong>یک سیستم‌عامل کسب‌وکار (Business Operating System)</strong> که جریان داده از لحظه جذب مشتری تا فاکتور نهایی، پیگیری قرارداد و پاداش تیم را در یک لایه واحد نگه می‌دارد.
              </p>
            </div>
            <div className="flex justify-center lg:col-span-4">
              <ParamisSeal className="h-44 w-44 sm:h-52 sm:w-52" />
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="هویت محصول" title="پارامیس CMS نیست؛ پارامیس BOS است" description="درک این تفاوت برای درک کل فلسفه پارامیس اهمیت دارد." />
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="brand-card p-7">
              <span className="text-xs font-bold text-[var(--text-faint)]">تعریف محصول</span>
              <h3 className="mt-2 text-xl font-black">CMS (مدیریت محتوای وب‌سایت)</h3>
              <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">
                سامانه‌های مدیریت محتوا عمدتاً برای ساخت صفحات سایت، انتشار مطلب و مدیریت بلاگ طراحی شده‌اند. در پارامیس، ماژول‌های مدیریت محتوای داخلی سایت (مانند ویرایش پست‌های وبلاگ یا سوالات متداول از پنل مدیر پلتفرم) تنها یک <strong>ماژول اختیاری و فرعی</strong> هستند — نه هسته محصول.
              </p>
            </div>
            <div className="brand-card border-2 border-[var(--accent-primary)]/30 p-7">
              <span className="text-xs font-bold text-[var(--accent-primary)]">هویت اصلی پارامیس</span>
              <h3 className="mt-2 text-xl font-black text-[var(--accent-primary)]">BOS (سیستم‌عامل کسب‌وکار هوشمند)</h3>
              <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">
                هسته پارامیس روی عملیات زنده کسب‌وکار تمرکز دارد: مشتریان و قیف فروش، سفارش و انبار، نوبت و تقویم، قرارداد و امور مالی، پروژه‌ها، نقش‌های سازمانی، اتوماسیون، هوش مصنوعی و انگیزش تیم. مکان اصلی کار شما فضای کاری «<span dir="ltr">/app</span>» است.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-[var(--border-color)] bg-[var(--bg-muted)] py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="اصول طراحی" title="پنج اصل غیرقابل مذاکره در پارامیس" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: <Scale className="h-6 w-6" />, t: "صداقت مهندسی به جای نمایش‌های تزئینی", d: "هیچ نمودار یا عدد ساختگی در داشبورد فضای کاری نمایش نمی‌دهیم. پرداخت فقط پس از تأیید سرور ثبت می‌شود، ایمیل تأیید هنگام نبود SMTP «ارسال‌شده» نامیده نمی‌شود و خروجی‌های نمایشی به‌روشنی برچسب می‌خورند." },
              { icon: <Lock className="h-6 w-6" />, t: "حریم خصوصی و تفکیک دسترسی سخت‌گیرانه", d: "جداسازی داده هر سازمان در سرور بررسی می‌شود. نقش‌های سازمانی مختلف تنها ماژول‌های مجاز خود را می‌بینند و پرونده‌های بالینی در کلینیک‌ها حتی از دسترسی خودکار مدیران غیربالینی مصون است." },
              { icon: <Globe2 className="h-6 w-6" />, t: "فارسی بودن به معنای واقعی کلمه", d: "طراحی راست‌به‌چپ از ابتدا، فونت وزیرمتن، تقویم جلالی و تاریخ‌های به وقت تهران، نمایش مبالغ به تومان و ریال، اعتبارسنجی شماره موبایل ایران و جست‌وجوی منطبق با حروف فارسی." },
              { icon: <Compass className="h-6 w-6" />, t: "تخصص صنفی به جای قالب کلی‌شده", d: `به جای یک فرم عمومی تکراری، برای هر یک از ${toFaDigits(TEMPLATE_LIST.length)} صنعت، نقش‌ها، نام ماژول‌ها، فیلدها، ماموریت‌ها و روندهای گردش کار مخصوص همان حرفه تعریف شده است.` },
              { icon: <Sparkles className="h-6 w-6" />, t: "هوش مصنوعی مسئولانه و تحت کنترل انسان", d: "هوش مصنوعی جای تصمیم مدیر را نمی‌گیرد؛ پیشنهاد می‌دهد و فقط با اقدام و تأیید کاربر اجرا می‌شود. محدودیت سهمیه یا خطای سرویس همیشه با پیام شفاف فارسی اعلام می‌شود." },
              { icon: <HeartHandshake className="h-6 w-6" />, t: "مشارکت و رشد هم‌زمان تیم", d: "گیمفیکیشن پارامیس به عنوان ابزار نظارت ساختگی طراحی نشده است؛ هدف آن دیده‌شدن تلاش تیم، هدف‌گذاری شفاف و پاداش منصفانه بر اساس کار واقعی است." },
            ].map((p) => (
              <div key={p.t} className="brand-card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">{p.icon}</span>
                <h3 className="mt-4 text-base font-black">{p.t}</h3>
                <p className="mt-2 text-xs leading-7 text-[var(--text-secondary)]">{p.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20">
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-2xl font-black sm:text-3xl">اعداد و واقعیت‌های فنی پلتفرم</h2>
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { v: toFaDigits(TEMPLATE_LIST.length), l: "قالب تخصصی صنعتی" },
              { v: toFaDigits(FLAGSHIP_KEYS.length), l: "دموی پرچمدار زنده" },
              { v: "۱۴ روز", l: "دوره آزمایشی پلن‌های پولی" },
              { v: toFaDigits(10), l: "مرحله راه‌اندازی گام‌به‌گام" },
            ].map((s) => (
              <div key={s.l} className="brand-card p-6">
                <p className="text-3xl font-black text-[var(--accent-primary)]">{s.v}</p>
                <p className="mt-2 text-xs font-bold text-[var(--text-secondary)]">{s.l}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/demo"><Button size="lg">تجربه پارامیس در دمو</Button></Link>
            <Link to="/contact"><Button size="lg" variant="outline">تماس با تیم پارامیس</Button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
