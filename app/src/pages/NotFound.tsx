import { Link } from "react-router";
import { Compass } from "lucide-react";
import { Button } from "@/components/common";
import { usePageSeo } from "@/lib/seo";

export default function NotFound() {
  usePageSeo({
    title: "صفحه مورد نظر یافت نشد | پارامیس",
    description: "نشانی که وارد کرده‌اید در وب‌سایت پارامیس وجود ندارد یا تغییر کرده است.",
    canonicalPath: typeof window !== "undefined" ? window.location.pathname : "/404",
    noindex: true,
    jsonLd: [],
  });

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-16" dir="rtl">
      <div className="brand-card w-full max-w-xl p-8 text-center sm:p-12">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
          <Compass className="h-8 w-8" />
        </span>
        <p className="font-latin mt-5 text-xs font-black tracking-widest text-[var(--text-faint)]" dir="ltr">ERROR 404</p>
        <h1 className="mt-2 text-2xl font-black sm:text-3xl">صفحه مورد نظر یافت نشد</h1>
        <p className="mt-4 text-sm leading-8 text-[var(--text-secondary)]">
          نشانی درخواستی در پارامیس وجود ندارد یا به آدرس دیگری منتقل شده است. از لینک‌های زیر به بخش‌های اصلی بروید.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/"><Button>صفحه اصلی پارامیس</Button></Link>
          <Link to="/industries"><Button variant="outline">قالب‌های صنعتی</Button></Link>
          <Link to="/demo"><Button variant="dark">دموی زنده</Button></Link>
        </div>
      </div>
    </div>
  );
}
