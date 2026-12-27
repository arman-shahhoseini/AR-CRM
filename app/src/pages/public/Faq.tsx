import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Search } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, Input, PageLoading } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { toFaDigits } from "@/lib/format";
import { PUBLIC_SEO, faqPageJsonLd } from "@/components/marketing/seo-data";
import { FaqList } from "@/components/marketing/blocks";

export default function FaqPage() {
  const seo = PUBLIC_SEO.faq;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const faqsQ = trpc.cms.faqs.useQuery(undefined, { staleTime: 120_000 });
  const faqs = useMemo(() => faqsQ.data ?? [], [faqsQ.data]);

  const categories = useMemo(() => Array.from(new Set(faqs.map((f) => f.category || "عمومی"))), [faqs]);

  const filtered = useMemo(() => {
    const n = q.trim().replace(/ي/g, "ی").toLowerCase();
    return faqs.filter((f) => {
      if (cat !== "all" && (f.category || "عمومی") !== cat) return false;
      if (!n) return true;
      return `${f.question} ${f.answer}`.replace(/ي/g, "ی").toLowerCase().includes(n);
    });
  }, [faqs, q, cat]);

  const grouped = useMemo(() => {
    const map = new Map<string, { q: string; a: string }[]>();
    for (const f of filtered) {
      const key = f.category || "عمومی";
      const arr = map.get(key) ?? [];
      arr.push({ q: f.question, a: f.answer });
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/faq",
    jsonLd: faqs.length ? [faqPageJsonLd(faqs.map((f) => ({ q: f.question, a: f.answer })))] : [],
  });

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">پشتیبانی و آگاهی</span>
          <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">سوالات متداول پارامیس</h1>
          <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">
            پاسخ‌های دقیق درباره قیمت‌گذاری، امنیت داده‌ها، حریم خصوصی کلینیک‌ها، درگاه‌های پرداخت، هوش مصنوعی و امکانات سیستم‌عامل کسب‌وکار پارامیس. محتوای این بخش از جدول سوالات منتشرشده در سرور خوانده می‌شود.
          </p>
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو در سوالات..." aria-label="جست‌وجو در سوالات متداول" className="pr-10" />
            </div>
            <p className="flex min-h-[44px] items-center text-xs font-bold text-[var(--text-secondary)]">{toFaDigits(filtered.length)} سوال یافت شد</p>
          </div>
          {categories.length > 1 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={cat === "all"}
                onClick={() => setCat("all")}
                className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold ${cat === "all" ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-color)]"}`}
              >
                همه دسته‌ها
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={cat === c}
                  onClick={() => setCat(c)}
                  className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold ${cat === c ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-color)]"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="mx-auto max-w-4xl space-y-10 px-4 sm:px-6 lg:px-8">
          {faqsQ.isLoading ? <PageLoading label="در حال دریافت سوالات متداول..." /> : null}
          {faqsQ.isError ? <ErrorBanner message="دریافت سوالات متداول با خطا مواجه شد." onRetry={() => void faqsQ.refetch()} /> : null}
          {!faqsQ.isLoading && grouped.length === 0 ? (
            <div className="brand-card p-10 text-center">
              <h2 className="text-lg font-black">سوال مطابق جست‌وجوی شما پیدا نشد</h2>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">عبارت دیگری را امتحان کنید یا تیکت پشتیبانی ثبت کنید.</p>
              <div className="mt-5 flex justify-center gap-2">
                <Button variant="outline" onClick={() => { setQ(""); setCat("all"); }}>پاک کردن فیلترها</Button>
                <Link to="/contact"><Button>تماس با پشتیبانی</Button></Link>
              </div>
            </div>
          ) : null}

          {grouped.map(([category, items]) => (
            <div key={category}>
              <h2 className="mb-4 flex items-center gap-2 text-xl font-black">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-primary)]" />
                {category}
              </h2>
              <FaqList items={items} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
