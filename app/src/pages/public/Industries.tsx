import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Search, UtensilsCrossed, ArrowLeft } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Input, Button, ErrorBanner } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { TEMPLATE_LIST } from "@contracts/templates";
import { toFaDigits } from "@/lib/format";
import { PUBLIC_SEO, serviceJsonLd } from "@/components/marketing/seo-data";
import { IndustryCard } from "@/components/marketing/blocks";

export default function IndustriesPage() {
  const seo = PUBLIC_SEO.industries;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");

  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/industries",
    jsonLd: [
      serviceJsonLd("قالب‌های صنعتی پارامیس", seo.description, "/industries"),
      { "@context": "https://schema.org", "@type": "CollectionPage", name: "راهکارهای صنفی پارامیس برای ۱۸ صنعت", description: seo.description },
    ],
  });

  const listQ = trpc.orgs.listTemplates.useQuery(undefined, { staleTime: 300_000 });
  const templates = useMemo(() => {
    const raw: Array<(typeof TEMPLATE_LIST)[number] & { registryStatus?: string }> = listQ.data ?? TEMPLATE_LIST;
    return raw.filter((t) => t.registryStatus !== "draft");
  }, [listQ.data]);

  const categories = useMemo(() => Array.from(new Set(templates.map((t) => t.category).filter(Boolean))), [templates]);

  const filtered = useMemo(() => {
    const needle = q.trim().replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase();
    return templates.filter((t) => {
      const catOk = cat === "all" || t.category === cat;
      if (!catOk) return false;
      if (!needle) return true;
      const hay = `${t.nameFa} ${t.nameEn} ${t.taglineFa} ${t.category} ${t.descriptionFa}`.replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase();
      return hay.includes(needle);
    });
  }, [templates, q, cat]);

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">دایرکتوری صنایع</span>
            <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">۱۸ قالب تخصصی صنعتی؛ هر کسب‌وکار با زبان خودش</h1>
            <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">
              در این صفحه هر یک از ۱۸ صنعت پارامیس با قالب، نقش‌های سازمانی و ماژول‌های اختصاصی خودش آمده است. روی «دموی زنده» بزنید تا بدون نیاز به ثبت‌نام وارد فضای کاری واقعی با داده‌های ذخیره‌شده در سرور شوید.
            </p>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-12">
            <div className="relative lg:col-span-6">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="جست‌وجوی صنعت: کافه، املاک، بیمه، حقوقی، آموزش..."
                aria-label="جست‌وجو در صنایع"
                className="pr-10"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:col-span-6 lg:justify-end">
              <button
                type="button"
                onClick={() => setCat("all")}
                aria-pressed={cat === "all"}
                className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold transition ${cat === "all" ? "bg-[var(--accent-primary)] text-white" : "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"}`}
              >
                همه ({toFaDigits(templates.length)})
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  aria-pressed={cat === c}
                  className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold transition ${cat === c ? "bg-[var(--accent-primary)] text-white" : "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Link to="/solutions/restaurant" className="brand-card mb-8 flex flex-wrap items-center justify-between gap-4 border-dashed p-5 transition hover:border-[var(--accent-primary)]">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]"><UtensilsCrossed className="h-5 w-5" /></span>
              <div>
                <p className="text-sm font-black">صفحه تخصصی رستوران و فست‌فود (/solutions/restaurant)</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">برای رستوران‌های با تمرکز سفارش سالن، صندوق و آشپزخانه علاوه بر قالب کافه، صفحه اختصاصی رستوران را هم ببینید.</p>
              </div>
            </div>
            <span className="inline-flex min-h-[44px] items-center gap-1 text-xs font-bold text-[var(--accent-primary)]">مشاهده راهکار رستوران <ArrowLeft className="h-3.5 w-3.5" /></span>
          </Link>

          {listQ.isError ? (
            <div className="mb-6"><ErrorBanner message="دریافت آخرین تنظیمات قالب‌ها از سرور ممکن نشد؛ نسخه پایه قالب‌ها نمایش داده می‌شود." onRetry={() => void listQ.refetch()} /></div>
          ) : null}

          <p className="mb-5 text-xs font-bold text-[var(--text-secondary)]">
            نمایش {toFaDigits(filtered.length)} قالب از {toFaDigits(templates.length)} صنعت
          </p>

          <h2 className="sr-only">فهرست قالب‌های صنعتی پارامیس</h2>
          {filtered.length === 0 ? (
            <div className="brand-card p-10 text-center">
              <p className="text-base font-black">صنعتی با این عبارت پیدا نشد</p>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">عبارت جست‌وجو یا فیلتر دسته‌بندی را تغییر دهید.</p>
              <div className="mt-5"><Button variant="outline" onClick={() => { setQ(""); setCat("all"); }}>پاک کردن فیلترها</Button></div>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((t) => (
                <IndustryCard key={t.key} t={t} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
