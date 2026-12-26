import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Building2, MailWarning, UserPlus } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, PageLoading } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { useAuth } from "@/hooks/useAuth";
import { friendlyError } from "@/lib/errors";

export default function InvitePage() {
  const { token = "" } = useParams<{ token: string }>();
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [err, setErr] = useState<string | null>(null);

  usePageSeo({
    title: "دعوت‌نامه همکاری | پارامیس",
    description: "پذیرش دعوت‌نامه عضویت در سازمان و فضای کاری پارامیس.",
    noindex: true,
    canonicalPath: `/invite/${token}`,
    jsonLd: [],
  });

  const lookupQ = trpc.orgs.listPublicInvitesLookup.useQuery({ token }, { enabled: token.length >= 8, retry: false });

  const claimMut = trpc.auth.claimInvitation.useMutation({
    onSuccess: async (res) => {
      localStorage.setItem("paramis_active_org", String(res.orgId));
      await utils.invalidate();
      navigate(`/app?org=${res.orgId}`, { replace: true });
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const inv = lookupQ.data;
  const invalidState =
    !token ||
    token.length < 8 ||
    (!lookupQ.isLoading && !lookupQ.isError && inv === null) ||
    (inv ? inv.status !== "pending" || inv.expired : false);

  return (
    <div className="mx-auto max-w-xl px-4 py-14 sm:px-6 lg:py-20">
      <div className="brand-card p-6 sm:p-8">
        {lookupQ.isLoading || authLoading ? (
          <PageLoading label="در حال بررسی دعوت‌نامه..." />
        ) : lookupQ.isError ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-black">خطا در بررسی دعوت‌نامه</h1>
            <ErrorBanner message="بررسی دعوت‌نامه با خطای سرور یا شبکه مواجه شد." onRetry={() => void lookupQ.refetch()} />
            <Link to="/"><Button variant="outline">صفحه اصلی</Button></Link>
          </div>
        ) : invalidState || !inv ? (
          <div>
            <MailWarning className="h-12 w-12 text-[var(--accent-primary)]" />
            <h1 className="mt-4 text-2xl font-black">دعوت‌نامه معتبر نیست</h1>
            <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">
              {inv?.status && inv.status !== "pending"
                ? "این دعوت‌نامه قبلاً پذیرفته، لغو یا باطل شده است."
                : inv?.expired
                  ? "مهلت ۱۴ روزه این دعوت‌نامه به پایان رسیده است. از مدیر سازمان بخواهید دعوت‌نامه جدیدی برای شما ارسال کند."
                  : "دعوت‌نامه‌ای با این شناسه پیدا نشد. لینک کامل دعوت‌نامه را از ارسال‌کننده بخواهید."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/login"><Button variant="outline">ورود به حساب من</Button></Link>
              <Link to="/"><Button variant="ghost">صفحه اصلی</Button></Link>
            </div>
          </div>
        ) : (
          <div>
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]"><Building2 className="h-6 w-6" /></span>
            <h1 className="mt-4 text-2xl font-black">دعوت‌نامه همکاری در «{inv.orgName}»</h1>
            <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">
              شما به همکاری در نقش <strong className="text-[var(--text-primary)]">{inv.jobRoleLabel}</strong> در فضای کاری «{inv.orgName}» در پارامیس دعوت شده‌اید.
            </p>

            <dl className="mt-6 space-y-3 rounded-2xl bg-[var(--bg-muted)] p-5 text-xs">
              <div className="flex justify-between gap-4"><dt className="text-[var(--text-faint)]">نام در دعوت‌نامه</dt><dd className="font-bold">{inv.displayName || "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-[var(--text-faint)]">ایمیل دعوت‌شده</dt><dd className="font-bold" dir="ltr">{inv.email || "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-[var(--text-faint)]">نقش سازمانی</dt><dd className="font-bold">{inv.jobRoleLabel}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-[var(--text-faint)]">وضعیت</dt><dd className="font-bold text-[var(--success)]">معتبر و قابل پذیرش</dd></div>
              {user && inv.email && user.email && user.email.toLowerCase() !== inv.email.toLowerCase() ? (
                <div className="rounded-xl bg-[var(--warning-soft)] p-3 text-[11px] leading-6 text-[var(--warning)]">
                  توجه: شما با حساب «{user.email}» وارد شده‌اید که با ایمیل دعوت‌نامه («{inv.email}») متفاوت است. در صورت خطای عدم تطابق، با حساب ایمیل دعوت‌شده وارد شوید یا در همان ثبت‌نام از لینک دعوت استفاده کنید.
                </div>
              ) : null}
            </dl>

            {err ? <div className="mt-5"><ErrorBanner message={err} /></div> : null}

            {isAuthenticated ? (
              <div className="mt-6 space-y-3">
                <Button size="lg" className="w-full" loading={claimMut.isPending} onClick={() => claimMut.mutate({ token })}>
                  <UserPlus className="h-4 w-4" /> پذیرش دعوت‌نامه و ورود به سازمان
                </Button>
                <p className="text-center text-[11px] text-[var(--text-faint)]">پس از پذیرش، فضای کاری سازمان بلافاصله برای شما باز می‌شود.</p>
              </div>
            ) : (
              <div className="mt-6 space-y-3">
                <Link to={`/register?inviteToken=${encodeURIComponent(token)}`}>
                  <Button size="lg" className="w-full">ثبت‌نام و پذیرش دعوت‌نامه</Button>
                </Link>
                <Link to={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}>
                  <Button size="lg" variant="outline" className="w-full">قبلاً حساب دارم — ورود و پذیرش</Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
