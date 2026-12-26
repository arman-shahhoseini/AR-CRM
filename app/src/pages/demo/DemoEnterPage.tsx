import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AlertTriangle, Loader2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner } from "@/components/common";
import { ParamisLogo } from "@/lib/brand";
import { usePageSeo } from "@/lib/seo";
import { friendlyError } from "@/lib/errors";

export default function DemoEnterPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const { mutateAsync } = trpc.orgs.enterDemo.useMutation();

  usePageSeo({
    title: "ورود به فضای نمایشی | پارامیس",
    description: "در حال ورود به فضای کاری نمایشی پارامیس.",
    canonicalPath: `/demo/${slug}`,
    noindex: true,
    jsonLd: [],
  });

  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const startedRef = useRef(false);

  const runEnter = useCallback(
    (targetSlug: string) => {
      return mutateAsync({ slug: targetSlug })
        .then((res) => {
          localStorage.setItem("paramis_active_org", String(res.orgId));
          return utils.invalidate().then(() => {
            navigate(`/app?org=${res.orgId}`, { replace: true });
          });
        })
        .catch((e: unknown) => {
          setErr(friendlyError(e));
          setLoading(false);
        });
    },
    [mutateAsync, navigate, utils],
  );

  useEffect(() => {
    if (!slug || startedRef.current) return;
    startedRef.current = true;
    void runEnter(slug);
  }, [slug, runEnter]);

  return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] px-4 py-12 text-[var(--text-primary)]">
      <div className="brand-card w-full max-w-md p-8 text-center">
        <div className="flex justify-center"><ParamisLogo /></div>
        {loading && !err ? (
          <div className="mt-8">
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-[var(--accent-primary)]" />
            <h1 className="mt-4 text-xl font-black">در حال ورود به دموی زنده</h1>
            <p className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">
              سازمان نمایشی با شناسه <span dir="ltr" className="font-latin font-bold">{slug}</span> آماده می‌شود؛ پس از چند لحظه وارد فضای کاری می‌شوید.
            </p>
          </div>
        ) : (
          <div className="mt-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--danger-soft)] text-[var(--danger)]">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-xl font-black">ورود به این دمو انجام نشد</h1>
            <div className="mt-4 text-right">
              <ErrorBanner message={err || "نشانی دموی واردشده معتبر نیست یا سازمان نمایشی یافت نشد."} />
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {slug ? (
                <Button
                  onClick={() => {
                    setErr("");
                    setLoading(true);
                    void runEnter(slug);
                  }}
                >
                  تلاش دوباره
                </Button>
              ) : null}
              <Link to="/demo" className="inline-flex min-h-[46px] items-center rounded-xl border border-[var(--border-color)] px-4 text-sm font-bold">
                همه دموی‌های زنده
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
