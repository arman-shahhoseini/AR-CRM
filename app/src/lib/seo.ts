import { useEffect } from "react";

export interface SeoOptions {
  title: string;
  description?: string;
  canonicalPath?: string;
  noindex?: boolean;
  ogType?: string;
  jsonLd?: Record<string, unknown>[];
}

function upsertMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
}

/** Client-side SEO updater (active in both Vite dev and production SPA navigation). */
export function usePageSeo(opts: SeoOptions) {
  const ldString = opts.jsonLd ? JSON.stringify(opts.jsonLd) : "";
  useEffect(() => {
    const origin = window.location.origin;
    const canonicalUrl = `${origin}${opts.canonicalPath ?? window.location.pathname}`;
    document.title = opts.title;
    upsertMeta('meta[name="description"]', { name: "description", content: opts.description ?? "" });
    upsertMeta('meta[name="robots"]', { name: "robots", content: opts.noindex ? "noindex, nofollow" : "index, follow" });
    upsertMeta('meta[property="og:title"]', { property: "og:title", content: opts.title });
    upsertMeta('meta[property="og:description"]', { property: "og:description", content: opts.description ?? "" });
    upsertMeta('meta[property="og:url"]', { property: "og:url", content: canonicalUrl });
    upsertMeta('meta[property="og:type"]', { property: "og:type", content: opts.ogType ?? "website" });
    upsertMeta('meta[property="og:locale"]', { property: "og:locale", content: "fa_IR" });
    upsertMeta('meta[property="og:site_name"]', { property: "og:site_name", content: "پارامیس — PARAMIS" });
    upsertMeta('meta[property="og:image"]', { property: "og:image", content: `${origin}/og-cover.png` });
    upsertMeta('meta[name="twitter:card"]', { name: "twitter:card", content: "summary_large_image" });
    upsertMeta('meta[name="twitter:image"]', { name: "twitter:image", content: `${origin}/og-cover.png` });

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", canonicalUrl);

    // Replace all JSON-LD blocks so SPA navigations never keep stale or duplicate structured data
    document.head.querySelectorAll('script[type="application/ld+json"]').forEach((n) => n.remove());
    if (opts.jsonLd?.length) {
      for (const obj of opts.jsonLd) {
        const s = document.createElement("script");
        s.type = "application/ld+json";
        s.setAttribute("data-seo-hook", "1");
        s.textContent = JSON.stringify(obj);
        document.head.appendChild(s);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.title, opts.description, opts.canonicalPath, opts.noindex, opts.ogType, ldString]);
}

export function organizationJsonLd() {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "پارامیس (PARAMIS)",
    alternateName: "PARAMIS",
    url: origin || undefined,
    logo: `${origin}/logo.svg`,
    description: "پارامیس یک سیستم‌عامل کسب‌وکار هوشمند (Business Operating System) برای هر کسب‌وکار است.",
  };
}
