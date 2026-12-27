import { Link, useParams } from "react-router";
import { ArrowRight, AlertCircle, Clock, User } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, PageLoading } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { formatJalaliDate, toFaDigits } from "@/lib/format";

/** Renders article body as safe React nodes without ever using dangerouslySetInnerHTML. */
function ArticleBody({ content }: { content: string }) {
  const rawBlocks = content.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);

  return (
    <div className="space-y-5">
      {rawBlocks.map((block, idx) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length && lines.every((l) => /^[-*]\s+/.test(l) || /^[•]\s*/.test(l))) {
          return (
            <ul key={idx} className="space-y-2 rounded-2xl bg-[var(--bg-muted)] p-5">
              {lines.map((l, li) => (
                <li key={li} className="flex items-start gap-2.5 text-sm leading-8 text-[var(--text-primary)]">
                  <span className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                  <span>{l.replace(/^[-*•]\s*/, "")}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (/^#{1,4}\s+/.test(lines[0] || "")) {
          const headingText = lines[0].replace(/^#{1,4}\s+/, "");
          const rest = lines.slice(1).join(" ");
          return (
            <div key={idx} className="space-y-3 pt-2">
              <h2 className="text-xl font-black leading-relaxed text-[var(--text-primary)] sm:text-2xl">{headingText}</h2>
              {rest ? <p className="text-base leading-9 text-[var(--text-secondary)]">{rest}</p> : null}
            </div>
          );
        }
        return (
          <p key={idx} className="text-base leading-9 text-[var(--text-secondary)]">
            {lines.join(" ")}
          </p>
        );
      })}
    </div>
  );
}

export default function BlogPostPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const postQ = trpc.cms.blogBySlug.useQuery({ slug }, { enabled: slug.length > 0, retry: false });
  const othersQ = trpc.cms.blogList.useQuery(undefined, { staleTime: 120_000 });

  const post = postQ.data;
  const notFound = slug.length === 0 || (postQ.isError && !post);

  usePageSeo(
    notFound
      ? {
          title: "مقاله یافت نشد | پارامیس",
          description: "مقاله مورد نظر یافت نشد یا هنوز منتشر نشده است.",
          canonicalPath: `/blog/${slug || ""}`,
          noindex: true,
          jsonLd: [],
        }
      : {
          title: post?.seoTitle || (post ? `${post.title} | وبلاگ پارامیس` : "وبلاگ پارامیس"),
          description: post?.seoDescription || post?.excerpt || "",
          canonicalPath: `/blog/${slug}`,
          ogType: "article",
          jsonLd: post
            ? [
                {
                  "@context": "https://schema.org",
                  "@type": "Article",
                  headline: post.title,
                  description: post.excerpt,
                  inLanguage: "fa-IR",
                  datePublished: post.publishedAt ? new Date(post.publishedAt).toISOString() : undefined,
                  dateModified: post.updatedAt ? new Date(post.updatedAt).toISOString() : undefined,
                  author: { "@type": "Organization", name: post.authorName || "تیم پارامیس" },
                  publisher: { "@type": "Organization", name: "پارامیس (PARAMIS)" },
                  mainEntityOfPage: `${typeof window !== "undefined" ? window.location.origin : ""}/blog/${post.slug}`,
                },
              ]
            : [],
        },
  );

  if (postQ.isLoading) {
    return <div className="mx-auto max-w-4xl px-4 py-24"><PageLoading label="در حال بارگذاری مقاله..." /></div>;
  }

  if (notFound || !post) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20">
        <div className="brand-card p-10 text-center">
          <AlertCircle className="mx-auto h-12 w-12 text-[var(--accent-primary)]" />
          <h1 className="mt-5 text-2xl font-black sm:text-3xl">مقاله یافت نشد</h1>
          <p className="mt-4 text-sm leading-8 text-[var(--text-secondary)]">
            این مقاله وجود ندارد، نشانی آن تغییر کرده یا در وضعیت پیش‌نویس قرار دارد. از فهرست مقالات منتشرشده، مطلب دیگری انتخاب کنید.
          </p>
          {postQ.isError ? <div className="mt-4 text-xs text-[var(--text-faint)]"><ErrorBanner message="مقاله مورد نظر در پایگاه‌داده یافت نشد." /></div> : null}
          <div className="mt-8 flex justify-center gap-3">
            <Link to="/blog"><Button>بازگشت به وبلاگ</Button></Link>
            <Link to="/"><Button variant="outline">صفحه اصلی</Button></Link>
          </div>
        </div>
      </div>
    );
  }

  const related = (othersQ.data ?? []).filter((p) => p.slug !== post.slug && p.category === post.category).slice(0, 3);
  const relatedFallback = related.length ? related : (othersQ.data ?? []).filter((p) => p.slug !== post.slug).slice(0, 3);
  const tags = Array.isArray(post.tags) ? (post.tags as string[]) : [];

  return (
    <div>
      <article className="py-10 lg:py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Link to="/blog" className="inline-flex min-h-[44px] items-center gap-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--accent-primary)]">
            <ArrowRight className="h-4 w-4" /> بازگشت به همه مقالات
          </Link>

          <div className="mt-4 rounded-[32px] border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-sm sm:p-10">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[var(--accent-primary)]">
              <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[var(--accent-on-soft)]">{post.category}</span>
              {tags.map((t) => (
                <span key={t} className="rounded-full bg-[var(--bg-muted)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)]">#{t}</span>
              ))}
            </div>

            <h1 className="mt-5 text-2xl font-black leading-relaxed sm:text-4xl sm:leading-[1.5]">{post.title}</h1>

            <div className="mt-6 flex flex-wrap items-center gap-5 border-b border-[var(--border-color)] pb-6 text-xs text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5"><User className="h-4 w-4 text-[var(--accent-primary)]" /> {post.authorName}</span>
              {post.publishedAt ? <span>انتشار: {formatJalaliDate(post.publishedAt, { withMonthName: true })}</span> : null}
              <span className="flex items-center gap-1"><Clock className="h-4 w-4 text-[var(--accent-primary)]" /> زمان مطالعه: {toFaDigits(post.readingMinutes)} دقیقه</span>
            </div>

            {post.excerpt ? (
              <p className="mt-6 rounded-2xl border-r-4 border-[var(--accent-primary)] bg-[var(--bg-muted)] p-5 text-sm font-bold leading-8 text-[var(--text-primary)]">
                {post.excerpt}
              </p>
            ) : null}

            <div className="mt-8">
              <ArticleBody content={post.content} />
            </div>
          </div>
        </div>
      </article>

      {relatedFallback.length > 0 ? (
        <section className="border-t border-[var(--border-color)] bg-[var(--bg-muted)] py-14">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-xl font-black">مقالات مرتبط دیگر</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {relatedFallback.map((r) => (
                <Link key={r.id} to={`/blog/${r.slug}`} className="brand-card brand-card-hover flex flex-col justify-between p-5">
                  <div>
                    <span className="text-[11px] font-bold text-[var(--accent-primary)]">{r.category}</span>
                    <h3 className="mt-2 text-sm font-black leading-7">{r.title}</h3>
                  </div>
                  <span className="mt-4 inline-flex min-h-[44px] items-center text-xs font-bold text-[var(--accent-primary)]">مطالعه مقاله</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
