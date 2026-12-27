import { Link } from "react-router";
import { BookOpen, Rocket, ShieldCheck, Wallet, Bot, Workflow, ArrowLeft, LifeBuoy } from "lucide-react";
import { Button } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { PUBLIC_SEO, serviceJsonLd } from "@/components/marketing/seo-data";
import { TicketForm } from "@/components/marketing/TicketForm";
import { SectionHeading } from "@/components/marketing/blocks";

const GUIDES = [
  { icon: <Rocket className="h-5 w-5" />, title: "شروع سریع و راه‌اندازی ۱۰ مرحله‌ای", desc: "ساخت سازمان، انتخاب یکی از ۱۸ صنعت، تعریف شعب، انتخاب قالب و ماژول‌های اولیه و دعوت اعضای تیم با پیش‌نویس ذخیره‌شونده در سرور.", href: "/register", cta: "شروع ثبت‌نام" },
  { icon: <BookOpen className="h-5 w-5" />, title: "کار با CRM و قیف فروش", desc: "ثبت مشتری، سرنخ، معامله، پیگیری و تبدیل سرنخ به معامله. همه داده‌ها در پایگاه‌داده ذخیره می‌شوند و پس از خروج و ورود مجدد باقی می‌مانند.", href: "/features#crm", cta: "راهنمای امکانات CRM" },
  { icon: <Wallet className="h-5 w-5" />, title: "امور مالی، صندوق و اشتراک", desc: "ثبت درآمد و هزینه، صدور فاکتور، خرید یا ارتقای پلن اشتراک و استفاده از درگاه آزمایشی (Sandbox) یا درگاه‌های واقعی پس از پیکربندی سرور.", href: "/pricing", cta: "مشاهده راهنمای تعرفه" },
  { icon: <Workflow className="h-5 w-5" />, title: "ساخت اتوماسیون و اجرای تست", desc: "ترسیم گره‌های محرک، شرط و اقدام در بوم اتوماسیون، اجرای تست بدون تغییر داده حساس و سپس فعال‌سازی گردش‌کار.", href: "/features#automation", cta: "معرفی اتوماسیون" },
  { icon: <Bot className="h-5 w-5" />, title: "استفاده مسئولانه از هوش مصنوعی", desc: "هوش مصنوعی فقط با کلیک شما فعال می‌شود و سهمیه آن محدود است. پیشنهادهای AI پیش از ثبت در سیستم نیاز به تأیید انسانی دارند.", href: "/features#ai", cta: "درباره هوش مصنوعی پارامیس" },
  { icon: <ShieldCheck className="h-5 w-5" />, title: "نقش‌ها، مجوزها و حریم خصوصی", desc: "مدیریت اعضای تیم، نقش‌های صنفی و سفارشی، شعب و حفاظت از پرونده‌های بالینی در برابر دسترسی نقش‌های غیرمجاز.", href: "/privacy", cta: "سیاست حریم خصوصی" },
];

export default function HelpPage() {
  const seo = PUBLIC_SEO.help;
  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/help",
    jsonLd: [serviceJsonLd("مرکز راهنما و پشتیبانی پارامیس", seo.description, "/help")],
  });

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">پشتیبانی خودکار و انسانی</span>
          <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">مرکز راهنما و پشتیبانی پارامیس</h1>
          <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">
            از شروع راه‌اندازی تا اتصال درگاه پرداخت و مدیریت نقش‌ها، راهنماهای پرکاربرد را اینجا ببینید یا برای پاسخ تخصصی تیکت ثبت کنید.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href="#guides"><Button size="lg">مشاهده راهنماها</Button></a>
            <a href="#support-ticket"><Button size="lg" variant="outline">ارسال تیکت پشتیبانی</Button></a>
            <Link to="/faq"><Button size="lg" variant="ghost">سوالات متداول</Button></Link>
          </div>
        </div>
      </section>

      <section id="guides" className="scroll-mt-28 py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading title="راهنماهای گام‌به‌گام" description="هر راهنما به بخش واقعی و کاربردی محصول متصل است." />
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {GUIDES.map((g) => (
              <article key={g.title} className="brand-card flex flex-col justify-between p-6">
                <div>
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">{g.icon}</span>
                  <h3 className="mt-4 text-base font-black">{g.title}</h3>
                  <p className="mt-2 text-xs leading-7 text-[var(--text-secondary)]">{g.desc}</p>
                </div>
                <div className="mt-5">
                  {g.href.startsWith("#") ? (
                    <a href={g.href} className="inline-flex min-h-[44px] items-center gap-1 text-xs font-bold text-[var(--accent-primary)]">{g.cta} <ArrowLeft className="h-3.5 w-3.5" /></a>
                  ) : (
                    <Link to={g.href} className="inline-flex min-h-[44px] items-center gap-1 text-xs font-bold text-[var(--accent-primary)]">{g.cta} <ArrowLeft className="h-3.5 w-3.5" /></Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="quick-tips" className="border-y border-[var(--border-color)] bg-[var(--bg-muted)] py-14">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-black">نکات مهم استفاده روزانه از فضای کاری</h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {[
              "میانبر صفحه‌کلید Ctrl+K (یا ⌘+K در مک) پالت فرمان و جست‌وجوی سراسری فضای کاری را باز می‌کند.",
              "در نوار بالای فضای کاری می‌توانید بین نمایش مبالغ به «تومان» و «ریال»، بین تم روشن و تاریک، و بین سازمان‌ها و شعب‌های مجاز خود جابه‌جا شوید.",
              "نقش‌های غیرمجاز ماژول‌های مربوطه را در منوی کناری نمی‌بینند؛ اگر ماژولی را نمی‌بینید، از مدیر سازمان بخواهید مجوز نقش شما را بررسی کند.",
              "در کلینیک‌ها فقط نقش‌های دارای مجوز بالینی به یادداشت‌های درمانی دسترسی دارند؛ نقش حسابدار یا پذیرش به محتوای بالینی دسترسی ندارد.",
              "برای حفظ داده‌ها و دیدن پیام‌های دقیق خطا، هنگام انجام عملیات حساس به اینترنت متصل بمانید. وقتی اینترنت قطع است پارامیس تغییراتی را «همگام‌سازی‌شده» نمی‌داند.",
            ].map((tip) => (
              <li key={tip} className="rounded-2xl bg-[var(--bg-surface)] p-4 text-xs leading-7 text-[var(--text-secondary)]">• {tip}</li>
            ))}
          </ul>
        </div>
      </section>

      <section id="support-ticket" className="scroll-mt-28 py-16 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="brand-card p-6 sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]"><LifeBuoy className="h-5 w-5" /></span>
              <div>
                <h2 className="text-xl font-black">ارسال مستقیم تیکت به پشتیبانی</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">تیکت شما بلافاصله در پایگاه‌داده ذخیره شده و در کنسول مدیر پلتفرم پیگیری می‌شود.</p>
              </div>
            </div>
            <TicketForm compact />
          </div>
        </div>
      </section>
    </div>
  );
}
