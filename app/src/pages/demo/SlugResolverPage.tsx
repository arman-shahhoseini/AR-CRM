import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Lock, LogIn } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, PageLoading } from "@/components/common";
import { ParamisLogo } from "@/lib/brand";
import { usePageSeo } from "@/lib/seo";
import { useAuth } from "@/hooks/useAuth";
import { friendlyError } from "@/lib/errors";

export default function SlugResolverPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  usePageSeo({
    title: "باز کردن فضای کاری | پارامیس",
    description: "هدایت به فضای کاری سازمان در پارامیس.",
    canonicalPath: `/w/${slug}`,
    noindex: true,
    jsonLd: [],
  });

  const resolveQ = trpc.orgs.resolveSlug.useQuery({ slug }, { enabled: Boolean(slug), retry: false });
  const myOrgsQ = trpc.orgs.myOrgs.useQuery(undefined, {
    enabled: isAuthenticated && !authLoading && Boolean(resolveQ.data) && !resolveQ.data?.isDemo,
    retry: false,
  });
  const enterDemoMut = trpc.orgs.enterDemo.useMutation();

  const [demoErr, setDemoErr] = useState("");
  const demoStartedRef = useRef(false);

  const resolved = resolveQ.data;
  const myOrgs = myOrgsQ.data;
  const isMember = Boolean(resolved && myOrgs?.some((o) => o.orgId === resolved.id));

  useEffect(() => {
    if (!resolved || authLoading) return;
    if (resolved.isDemo) {
      if (demoStartedRef.current) return;
      demoStartedRef.current = true;
      enterDemoMut
        .mutateAsync({ slug: resolved.slug })
        .then((res) => {
          localStorage.setItem("paramis_active_org", String(res.orgId));
          navigate(`/app?org=${res.orgId}`, { replace: true });
        })
        .catch((e: unknown) => setDemoErr(friendlyError(e)));
      return;
    }
    if (isAuthenticated && myOrgs) {
      const membership = myOrgs.find((o) => o.orgId === resolved.id);
      if (membership) {
        localStorage.setItem("paramis_active_org", String(resolved.id));
        navigate(`/app?org=${resolved.id}`, { replace: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved, isAuthenticated, authLoading, myOrgs]);

  const waiting =
    authLoading ||
    resolveQ.isLoading ||
    (resolved && !resolved.isDemo && isAuthenticated && !myOrgs && !myOrgsQ.isError) ||
    (resolved && resolved.isDemo && !demoErr);

  return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] px-4 py-12 text-[var(--text-primary)]">
      <div className="brand-card w-full max-w-md p-8 text-center">
        <div className="flex justify-center"><ParamisLogo /></div>

        {resolveQ.isError ? (
          <div className="mt-8">
            <h1 className="text-xl font-black">فضای کاری یافت نشد</h1>
            <div className="mt-4 text-right"><ErrorBanner message={friendlyError(resolveQ.error)} /></div>
            <div className="mt-6 flex justify-center gap-2">
              <Link to="/"><Button variant="outline">صفحه اصلی</Button></Link>
              <Link to="/demo"><Button>دموی زنده</Button></Link>
            </div>
          </div>
        ) : waiting ? (
          <div className="mt-6">
            <h1 className="text-xl font-black">در حال هدایت به «{resolved?.name || slug}»</h1>
            <PageLoading label="در حال بررسی دسترسی به فضای کاری..." />
          </div>
        ) : demoErr || myOrgsQ.isError ? (
          <div className="mt-8">
            <h1 className="text-xl font-black">امکان ورود خودکار نبود</h1>
            <div className="mt-4 text-right"><ErrorBanner message={demoErr || friendlyError(myOrgsQ.error)} /></div>
            <div className="mt-6"><Link to="/app"><Button>رفتن به فضای کاری</Button></Link></div>
          </div>
        ) : resolved && !resolved.isDemo && isMember ? (
          <div className="mt-8">
            <h1 className="text-xl font-black">در حال باز کردن فضای کاری...</h1>
          </div>
        ) : resolved ? (
          <div className="mt-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-muted)] text-[var(--text-secondary)]">
              {isAuthenticated ? <Lock className="h-7 w-7" /> : <LogIn className="h-7 w-7" />}
            </div>
            <h1 className="mt-4 text-xl font-black">فضای کاری خصوصی «{resolved.name}»</h1>
            <p className="mt-3 text-sm leading-7 text-[var(--text-secondary)]">
              {isAuthenticated
                ? "حساب کاربری شما عضو این سازمان نیست. برای ورود باید از مدیر سازمان دعوت‌نامه دریافت کنید و با حساب دعوت‌شده وارد شوید."
                : "این فضای کاری نمایشی نیست و فقط برای اعضای مجاز قابل دسترسی است. برای ورود، وارد حساب کاربری خود شوید."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {isAuthenticated ? (
                <>
                  <Link to="/app"><Button>فضای کاری من</Button></Link>
                  <Button variant="outline" onClick={() => { localStorage.removeItem("paramis_active_org"); window.location.href = "/login"; }}>
                    ورود با حساب دیگر
                  </Button>
                </>
              ) : (
                <Link to={`/login?next=${encodeURIComponent(`/w/${slug}`)}`}>
                  <Button>ورود به حساب کاربری</Button>
                </Link>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
