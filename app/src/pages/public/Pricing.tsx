import { Link } from "react-router";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { formatMoneyToman, formatNumberFa, toFaDigits } from "@/lib/format";
import { PUBLIC_SEO, faqPageJsonLd } from "@/components/marketing/seo-data";
import { FaqList, PricingBlock, SectionHeading } from "@/components/marketing/blocks";

const BILLING_FAQS = [
  { q: "دوره آزمایشی ۱۴ روزه چطور کار می‌کند؟", a: "هنگام ساخت سازمان، اگر پلن انتخابی پولی باشد، اشتراک سازمان به وضعیت «در حال آزمایش (trialing)» برای ۱۴ روز فعال می‌شود و نیازی به وارد کردن کارت بانکی نیست. اگر پلن «شروع» (رایگان) را انتخاب کنید، سازمان مستقیماً با پلن رایگان فعال می‌شود." },
  { q: "پرداخت یکساله دقیقاً چقدر از حساب من کسر می‌شود؟", a: "در حالت یکساله، مبلغ کل دوره ۳۶۵ روزه (yearlyPrice) در یک تراکنش پرداخت می‌شود — نه مبلغ ماهانه ضرب‌در ۱۲. این مبلغ معادل حدود ۱۰ ماه شهریه است و مبلغ دقیق قابل پرداخت پیش از هدایت به درگاه به شما نمایش داده می‌شود." },
  { q: "پرداخت من چطور تأیید می‌شود؟ آیا امکان ثبت کاذب پرداخت وجود دارد؟", a: "خیر. هیچ اشتراکی صرفاً با بازگشت به صفحه سایت فعال نمی‌شود. تراکنش فقط زمانی «پرداخت‌شده» علامت می‌خورد که سرور پاسخ وب‌سرویس تأیید رسمی زرین‌پال یا آیدی‌پی (یا در حالت Sandbox، تأیید بانکی سرور همراه با توکن امضاشده معتبر) را دریافت کند." },
  { q: "درگاه آزمایشی (Sandbox) چیست؟", a: "درگاه Sandbox صفحه‌ای برای شبیه‌سازی فرایند بانک بدون کسر وجه واقعی است که به شما اجازه می‌دهد فرایند خرید، لغو و بازگشت از درگاه را تست کنید. حتی در Sandbox هم وضعیت اشتراک فقط پس از اعتبارسنجی سرور به‌روزرسانی می‌شود." },
  { q: "اگر به درگاه واقعی زرین‌پال یا آیدی‌پی وصل نشده باشم چه می‌شود؟", a: "اگر متغیرهای محیطی merchant درگاه روی سرور تنظیم نشده باشند، سرور با خطای شفاف فارسی اعلام می‌کند که درگاه پیکربندی نشده است و از شما دعوت می‌کند از حالت Sandbox استفاده کنید — هرگز هدایت نامعتبر یا پرداخت ساختگی رخ نمی‌دهد." },
  { q: "هزینه هوش مصنوعی و فضای فایل در قیمت‌ها لحاظ شده است؟", a: "هر پلن سقف تعداد درخواست هوش مصنوعی و فضای ذخیره‌سازی مشخصی دارد. هزینه تماس‌های AI، ذخیره‌سازی و انتشار از سهمیه و کیف پول مالک سایت محاسبه می‌شود؛ هیچ سرویسی در پارامیس «نامحدود و رایگان» قلمداد نمی‌شود." },
  { q: "چطور اشتراک خود را لغو کنم؟", a: "از فضای کاری به «امور مالی ← اشتراک و پلن» بروید و دکمه لغو اشتراک را بزنید. لغو در فضای کاری نمایشی عمومی مسدود است، اما برای سازمان‌های واقعی با نقش مجاز (مدیر فضای کاری) انجام می‌شود و در تاریخچه ثبت می‌گردد." },
];

const LIMIT_LABELS: Record<string, string> = {
  users: "تعداد کاربران فعال",
  branches: "تعداد شعب",
  storageMb: "فضای ذخیره‌سازی فایل",
  aiCalls: "سقف درخواست هوش مصنوعی در ماه",
  automations: "گردش‌کار اتوماسیون فعال",
  customFields: "فیلدهای سفارشی",
  reports: "گزارش‌های ذخیره‌شده",
  integrations: "اتصال‌های یکپارچه‌سازی",
};

export default function PricingPage() {
  const seo = PUBLIC_SEO.pricing;
  const plansQ = trpc.billing.plans.useQuery(undefined, { staleTime: 120_000 });
  const plans = plansQ.data ?? [];

  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/pricing",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "PARAMIS — پارامیس",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web, PWA",
        inLanguage: "fa-IR",
        offers: plans.length
          ? plans.map((p) => ({
              "@type": "Offer",
              name: `پلن ${p.nameFa}`,
              price: String(p.monthlyPrice),
              priceCurrency: "IRT",
              description: p.tagline,
            }))
          : { "@type": "AggregateOffer", priceCurrency: "IRT", lowPrice: "0", highPrice: "6900000" },
      },
      faqPageJsonLd(BILLING_FAQS),
    ],
  });

  const limitKeys = ["users", "branches", "storageMb", "aiCalls", "automations", "customFields", "reports", "integrations"] as const;

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">تعرفه‌های شفاف به تومان</span>
          <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">تعرفه‌ای روشن برای هر مرحله از رشد کسب‌وکار شما</h1>
          <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">
            بدون هزینه پنهان. قیمت‌ها مستقیماً از جدول تعرفه‌های سرور خوانده می‌شوند و هر تغییری که مدیر پلتفرم در پلن‌ها اعمال کند، همین‌جا نمایش داده می‌شود.
          </p>
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading title="انتخاب پلن و دوره پرداخت" description="پلن رایگان در زمان ثبت سازمان فعال می‌شود؛ پلن‌های پولی با ۱۴ روز آزمایشی شروع می‌شوند و پس از پایان دوره آزمایشی می‌توانید از داخل فضای کاری پرداخت را تکمیل کنید." />
          <div className="mt-10"><PricingBlock /></div>
        </div>
      </section>

      {plans.length > 0 ? (
        <section className="border-y border-[var(--border-color)] bg-[var(--bg-muted)] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading title="مقایسه دقیق سقف مصرف پلن‌ها" description="مقادیر زیر حداکثر مجاز هر سازمان در آن پلن هستند و سیستم هنگام افزودن عضو یا استفاده از منابع آن‌ها را کنترل می‌کند." />
            <div className="mt-10 overflow-x-auto rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
              <table className="w-full min-w-[760px] text-right text-xs sm:text-sm">
                <thead className="bg-[var(--bg-page)]">
                  <tr>
                    <th className="p-4 font-black">مورد</th>
                    {plans.map((p) => (
                      <th key={p.id} className="p-4 font-black text-[var(--accent-primary)]">{p.nameFa}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  <tr>
                    <td className="p-4 font-bold">قیمت ماهانه</td>
                    {plans.map((p) => <td key={p.id} className="p-4 font-bold">{p.monthlyPrice === 0 ? "رایگان" : formatMoneyToman(p.monthlyPrice)}</td>)}
                  </tr>
                  <tr>
                    <td className="p-4 font-bold">مبلغ کل پرداخت یکساله</td>
                    {plans.map((p) => <td key={p.id} className="p-4 font-bold">{p.yearlyPrice === 0 ? "رایگان" : formatMoneyToman(p.yearlyPrice)}</td>)}
                  </tr>
                  {limitKeys.map((lk) => (
                    <tr key={lk}>
                      <td className="p-4 font-bold">{LIMIT_LABELS[lk]}</td>
                      {plans.map((p) => (
                        <td key={p.id} className="p-4 text-[var(--text-secondary)]">
                          {lk === "storageMb"
                            ? `${toFaDigits(p.limits[lk] >= 1024 ? Math.round(p.limits[lk] / 1024) : p.limits[lk])} ${p.limits[lk] >= 1024 ? "گیگابایت" : "مگابایت"}`
                            : formatNumberFa(p.limits[lk])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      <section className="py-16 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <SectionHeading title="سوالات متداول درباره اشتراک و پرداخت" />
          <div className="mt-8"><FaqList items={BILLING_FAQS} /></div>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/register"><Button size="lg">شروع ۱۴ روز آزمایشی</Button></Link>
            <Link to="/contact"><Button size="lg" variant="outline">مشاوره پیش از خرید</Button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
