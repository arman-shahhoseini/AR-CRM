import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CheckCircle2, MailCheck, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, PageLoading } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { friendlyError } from "@/lib/errors";
import { useAuth } from "@/hooks/useAuth";

function toLocalHref(url: string): string {
  try {
    const u = new URL(url, window.location.origin);
    return `${u.pathname}${u.search}`;
  } catch {
    return url;
  }
}

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const { user, refresh } = useAuth();
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">(token ? "loading" : "idle");
  const [message, setMessage] = useState("");
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const attemptedRef = useRef(false);

  usePageSeo({
    title: "تأیید ایمیل | پارامیس",
    description: "تأیید نشانی ایمیل حساب کاربری پارامیس.",
    canonicalPath: "/verify",
    noindex: true,
    jsonLd: [],
  });

  const verifyMut = trpc.auth.verifyEmail.useMutation();
  const resendMut = trpc.auth.resendVerification.useMutation({
    onSuccess: (res) => {
      setResendMsg(res.emailDeliveryNote || "لینک تأیید جدید ساخته شد.");
      setPreviewUrl(res.verificationPreviewUrl || null);
    },
    onError: (e) => setResendMsg(friendlyError(e)),
  });

  useEffect(() => {
    if (!token || attemptedRef.current) return;
    attemptedRef.current = true;
    verifyMut
      .mutateAsync({ token })
      .then((res) => {
        setStatus("success");
        setMessage(res.message || "ایمیل شما با موفقیت تأیید شد.");
        void refresh();
      })
      .catch((e) => {
        setStatus("error");
        setMessage(friendlyError(e));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6 lg:py-20">
      <div className="brand-card p-6 sm:p-8">
        {status === "loading" ? <PageLoading label="در حال تأیید ایمیل روی سرور..." /> : null}

        {status === "success" ? (
          <div>
            <CheckCircle2 className="h-12 w-12 text-[var(--success)]" />
            <h1 className="mt-4 text-2xl font-black">ایمیل شما تأیید شد</h1>
            <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">{message}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/app"><Button>ورود به فضای کاری</Button></Link>
              <Link to="/"><Button variant="outline">صفحه اصلی</Button></Link>
            </div>
          </div>
        ) : null}

        {status === "error" ? (
          <div>
            <XCircle className="h-12 w-12 text-[var(--danger)]" />
            <h1 className="mt-4 text-2xl font-black">تأیید ایمیل انجام نشد</h1>
            <div className="mt-4"><ErrorBanner message={message} /></div>
            <p className="mt-4 text-xs leading-7 text-[var(--text-secondary)]">
              لینک‌های تأیید پس از استفاده یا در صورت تولید لینک جدید اعتبار قبلی خود را از دست می‌دهند. اگر وارد حساب کاربری خود شده‌اید، می‌توانید لینک تأیید جدید بسازید.
            </p>
          </div>
        ) : null}

        {status === "idle" ? (
          <div>
            <MailCheck className="h-12 w-12 text-[var(--accent-primary)]" />
            <h1 className="mt-4 text-2xl font-black">تأیید نشانی ایمیل</h1>
            <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">
              {user
                ? `حساب شما (${user.email}) هنوز ایمیل تأیید نشده است. لینک تأیید جدید بسازید.`
                : "برای ساخت لینک تأیید جدید باید وارد حساب کاربری خود شوید، یا لینک کامل همراه با token را باز کنید."}
            </p>
          </div>
        ) : null}

        {(status === "idle" || status === "error") && user ? (
          <div className="mt-6 space-y-4">
            <Button onClick={() => resendMut.mutate()} loading={resendMut.isPending} className="w-full">ساخت لینک تأیید جدید</Button>
            {resendMsg ? (
              <div className="rounded-2xl bg-[var(--bg-muted)] p-4 text-xs leading-7 text-[var(--text-secondary)]">
                <p>{resendMsg}</p>
                {previewUrl ? (
                  <Link to={toLocalHref(previewUrl)} className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--accent-soft)] px-4 font-bold text-[var(--accent-on-soft)]">
                    باز کردن لینک تأیید ساخته‌شده
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {!user && status !== "success" ? (
          <div className="mt-6 text-center text-xs"><Link to="/login?next=/verify" className="font-bold text-[var(--accent-primary)]">ورود به حساب کاربری</Link></div>
        ) : null}
      </div>
    </div>
  );
}
