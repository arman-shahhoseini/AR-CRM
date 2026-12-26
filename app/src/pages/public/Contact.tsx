import { useState } from "react";
import { Link } from "react-router";
import { CheckCircle2, Headphones, Mail, MessageSquare, PhoneCall } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, Field, Input, Tabs, Textarea } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { toEnDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { PUBLIC_SEO, serviceJsonLd } from "@/components/marketing/seo-data";
import { TicketForm } from "@/components/marketing/TicketForm";
import { SectionHeading } from "@/components/marketing/blocks";

export function normalizeIranMobile(raw: string): string | null {
  let d = toEnDigits(raw).replace(/[^\d]/g, "");
  if (d.startsWith("0098")) d = "0" + d.slice(4);
  else if (d.startsWith("98") && d.length === 12) d = "0" + d.slice(2);
  return /^09\d{9}$/.test(d) ? d : null;
}

function ContactSalesForm() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [industry, setIndustry] = useState("");
  const [message, setMessage] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const mut = trpc.cms.submitContact.useMutation({
    onSuccess: (res) => {
      setErr(null);
      setDoneMsg(res.message || "پیام شما با موفقیت در سامانه ثبت شد.");
      setName("");
      setPhone("");
      setEmail("");
      setBusinessName("");
      setIndustry("");
      setMessage("");
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const submit = () => {
    setErr(null);
    setDoneMsg(null);
    if (name.trim().length < 2) { setErr("لطفاً نام و نام خانوادگی خود را وارد کنید."); return; }
    const normalized = normalizeIranMobile(phone);
    if (!normalized) { setErr("شماره موبایل معتبر ۱۱ رقمی ایرانی وارد کنید (مثلاً 09123456789)."); return; }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setErr("قالب ایمیل وارد شده صحیح نیست (یا فیلد ایمیل را خالی بگذارید)."); return; }
    if (message.trim().length < 5) { setErr("لطفاً پیام خود را در حداقل ۵ نویسه بنویسید."); return; }
    mut.mutate({
      name: name.trim(),
      phone: normalized,
      email: email.trim() || "",
      businessName: businessName.trim() || undefined,
      industry: industry.trim() || undefined,
      message: message.trim(),
    });
  };

  return (
    <div className="space-y-4">
      {err ? <ErrorBanner message={err} /> : null}
      {doneMsg ? (
        <div role="status" className="flex items-start gap-2.5 rounded-2xl bg-[var(--success-soft)] p-4 text-sm leading-7 text-[var(--success)]">
          <CheckCircle2 className="mt-1 h-4 w-4 shrink-0" />
          <span>{doneMsg}</span>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="نام و نام خانوادگی" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="نام شما" autoComplete="name" />
        </Field>
        <Field label="شماره موبایل (برای تماس تیم فروش)" required hint="۱۱ رقم با پیش‌شماره ۰۹">
          <Input dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09123456789" autoComplete="tel" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="نام کسب‌وکار (اختیاری)">
          <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="مثلاً کافه نارنج" />
        </Field>
        <Field label="حوزه فعالیت / صنعت (اختیاری)">
          <Input value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="مثلاً رستوران یا خرده‌فروشی" />
        </Field>
      </div>
      <Field label="ایمیل (اختیاری)">
        <Input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
      </Field>
      <Field label="پیام و نیاز شما" required>
        <Textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="چه کسب‌وکاری دارید و چه انتظاراتی از سیستم‌عامل کسب‌وکار دارید؟" />
      </Field>
      <Button onClick={submit} loading={mut.isPending} className="w-full sm:w-auto">ارسال درخواست مشاوره</Button>
      <p className="text-xs leading-6 text-[var(--text-faint)]">پیام شما در پایگاه‌داده سامانه ثبت شده و توسط مدیر پلتفرم در بخش «محتوا و پیام‌ها» خوانده و پاسخ داده می‌شود.</p>
    </div>
  );
}

export default function ContactPage() {
  const [tab, setTab] = useState("sales");
  const seo = PUBLIC_SEO.contact;
  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/contact",
    jsonLd: [serviceJsonLd("تماس با پارامیس و پشتیبانی", seo.description, "/contact")],
  });

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">ارتباط با ما</span>
            <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">با تیم پارامیس در تماس باشید</h1>
            <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">
              برای مشاوره خرید سازمانی، راهنمایی انتخاب قالب صنعتی، گزارش مشکل فنی یا پرسش درباره اشتراک، از یکی از دو فرم زیر استفاده کنید. همه پیام‌ها در پایگاه‌داده ثبت و پیگیری می‌شوند.
            </p>
          </div>
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-start gap-8 lg:grid-cols-12">
            <div className="brand-card p-6 sm:p-8 lg:col-span-8">
              <Tabs
                items={[
                  { key: "sales", label: "درخواست مشاوره و تماس فروش" },
                  { key: "ticket", label: "ثبت تیکت پشتیبانی فنی" },
                ]}
                value={tab}
                onChange={setTab}
                className="mb-6 w-full"
              />
              {tab === "sales" ? (
                <div>
                  <h2 className="mb-5 text-xl font-black">فرم درخواست تماس و مشاوره</h2>
                  <ContactSalesForm />
                </div>
              ) : (
                <div>
                  <h2 className="mb-5 text-xl font-black">فرم ثبت تیکت پشتیبانی</h2>
                  <TicketForm />
                </div>
              )}
            </div>

            <div className="space-y-5 lg:col-span-4">
              <div className="brand-card p-6">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]"><PhoneCall className="h-5 w-5" /></span>
                <h2 className="mt-4 text-base font-black">چه زمانی از کدام فرم استفاده کنم؟</h2>
                <ul className="mt-3 space-y-3 text-xs leading-6 text-[var(--text-secondary)]">
                  <li className="flex gap-2"><MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" /> اگر قبل از خرید درباره امکانات، پلن مناسب یا پیاده‌سازی صنعت خود سوال دارید، «فرم مشاوره» را پر کنید و حتماً شماره موبایل درست بگذارید.</li>
                  <li className="flex gap-2"><Headphones className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" /> اگر کاربر فعال پارامیس هستید و به خطا یا سؤال فنی برخوردید، «تیکت پشتیبانی» با ایمیل حساب خود را ثبت کنید تا پاسخ دقیق در سامانه ثبت شود.</li>
                  <li className="flex gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" /> پیش از ارسال تیکت، یک بار صفحه <Link to="/help" className="font-bold text-[var(--accent-primary)] underline">مرکز راهنما</Link> و سوالات متداول را ببینید؛ بسیاری از پاسخ‌ها آماده است.</li>
                </ul>
              </div>
              <div className="rounded-3xl bg-[#1E1A14] p-6 text-white">
                <h2 className="text-base font-black text-[#F5B5A3]">رازداری اطلاعات شما</h2>
                <p className="mt-3 text-xs leading-7 text-[#CFC9BF]">
                  شماره تماس و پیام شما تنها برای پاسخ به همان درخواست در سامانه ذخیره می‌شود و در اختیار سایر سازمان‌ها یا اشخاص خارج از تیم مدیریت پلتفرم قرار نمی‌گیرد. هرگز رمز عبور یا کلید خصوصی در پیام ارسال نکنید.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-[var(--border-color)] bg-[var(--bg-muted)] py-12">
        <div className="mx-auto max-w-4xl px-4">
          <SectionHeading title="می‌خواهید اول امتحان کنید؟" description="لازم نیست برای امتحان کردن پارامیس منتظر تماس بمانید؛ همین حالا وارد دموی زنده شوید." />
          <div className="mt-6 text-center">
            <Link to="/demo"><Button variant="dark">ورود به دموی زنده</Button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
