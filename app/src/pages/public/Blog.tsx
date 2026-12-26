import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, Clock } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, PageLoading } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { formatJalaliDate, toFaDigits } from "@/lib/format";
import { PUBLIC_SEO } from "@/components/marketing/seo-data";

export default function BlogPage() {
  const seo = PUBLIC_SEO.blog;
  const [cat, setCat] = useState("all");
  const listQ = trpc.cms.blogList.useQuery(undefined, { staleTime: 120_000 });
  const posts = useMemo(() => listQ.data ?? [], [listQ.data]);

  const categories = useMemo(() => Array.from(new Set(posts.map((p) => p.category).filter(Boolean))), [posts]);
  const filtered = useMemo(() => (cat === "all" ? posts : posts.filter((p) => p.category === cat)), [posts, cat]);

  usePageSeo({
    title: seo.title,
    description: seo.description,
    canonicalPath: "/blog",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Blog",
        name: "وبلاگ پارامیس",
        description: seo.description,
        inLanguage: "fa-IR",
        url: `${typeof window !== "undefined" ? window.location.origin : ""}/blog`,
      },
    ],
  });

  return (
    <div>
      <section className="border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-on-soft)]">دانش مدیریتی و فناوری</span>
            <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">وبلاگ پارامیس</h1>
            <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">
              تجربه‌ها و راهنماهای کاربردی درباره مدیریت فرایند، فروش، خدمات مشتری، فرهنگ انگیزش تیم و استفاده اثربخش از هوش مصنوعی در کسب‌وکارهای ایرانی.
            </p>
          </div>
          {categories.length > 0 ? (
            <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="دسته‌بندی مقالات">
              <button
                type="button"
                aria-pressed={cat === "all"}
                onClick={() => setCat("all")}
                className={`min-h-[44px] rounded-xl px-4 text-xs font-bold ${cat === "all" ? "bg-[var(--accent-primary)] text-white" : "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"}`}
              >
                همه مقالات ({toFaDigits(posts.length)})
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={cat === c}
                  onClick={() => setCat(c)}
                  className={`min-h-[44px] rounded-xl px-4 text-xs font-bold ${cat === c ? "bg-[var(--accent-primary)] text-white" : "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {listQ.isLoading ? <PageLoading label="در حال دریافت مقالات منتشرشده..." /> : null}
          {listQ.isError ? <ErrorBanner message="دریافت فهرست مقالات با خطا مواجه شد." onRetry={() => void listQ.refetch()} /> : null}

          {!listQ.isLoading && filtered.length === 0 ? (
            <div className="brand-card p-12 text-center">
              <h2 className="text-lg font-black">مقاله‌ای در این دسته منتشر نشده است</h2>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">دسته دیگری را انتخاب کنید یا بعداً سر بزنید.</p>
              {cat !== "all" ? <div className="mt-5"><Button variant="outline" onClick={() => setCat("all")}>نمایش همه مقالات</Button></div> : null}
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((p) => (
                <article key={p.id} className="brand-card brand-card-hover flex flex-col overflow-hidden">
                  <div
                    className="relative flex h-36 items-end p-5"
                    style={{ background: `linear-gradient(135deg, ${p.coverAccent || "#AD3926"} 0%, #1E1A14 115%)` }}
                  >
                    <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-extrabold text-[#1E1A14]">{p.category}</span>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div>
                      <h2 className="text-lg font-black leading-relaxed">
                        <Link to={`/blog/${p.slug}`} className="transition hover:text-[var(--accent-primary)]">
                          {p.title}
                        </Link>
                      </h2>
                      <p className="mt-3 line-clamp-3 text-xs leading-7 text-[var(--text-secondary)]">{p.excerpt}</p>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] pt-4 text-[11px] text-[var(--text-faint)]">
                      <div className="flex items-center gap-3">
                        {p.publishedAt ? <span>{formatJalaliDate(p.publishedAt)}</span> : null}
                        <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {toFaDigits(p.readingMinutes)} دقیقه مطالعه</span>
                      </div>
                      <Link to={`/blog/${p.slug}`} aria-label={`مطالعه مقاله ${p.title}`} className="inline-flex min-h-[44px] items-center font-bold text-[var(--accent-primary)]">
                        مطالعه <ArrowLeft className="mr-1 h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
