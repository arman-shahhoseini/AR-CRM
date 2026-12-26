import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CheckCircle2, Loader2, LogIn, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { RouterOutputs } from "@/lib/router-types";
import { Button, Badge, ErrorBanner } from "@/components/common";
import { ParamisLogo } from "@/lib/brand";
import { usePageSeo } from "@/lib/seo";
import { formatMoneyToman } from "@/lib/format";
import { friendlyError } from "@/lib/errors";

type VerifyResult = RouterOutputs["billing"]["verifyCallback"];

export default function BillingCallbackPage() {
  const [searchParams] = useSearchParams();
  const authority = searchParams.get("Authority") || searchParams.get("authority") || "";
  const statusParam = searchParams.get("Status") || searchParams.get("status") || "";
  const verifyToken = searchParams.get("verifyToken") || "";
  const errorParam = searchParams.get("error");

  usePageSeo({
    title: "نتیجه تراکنش مالی | پارامیس",
    description: "نتیجه بررسی و تأیید تراکنش پرداخت اشتراک پارامیس.",
    canonicalPath: "/billing/callback",
    noindex: true,
    jsonLd: [],
  });

  const utils = trpc.useUtils();
  const verifyMut = trpc.billing.verifyCallback.useMutation();
  const { mutateAsync } = verifyMut;

  const [loading, setLoading] = useState(!errorParam && Boolean(authority));
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [err, setErr] = useState(errorParam || (!authority ? "شناسه تراکنش (Authority) در آدرس بازگشت یافت نشد." : ""));
  const [errCode, setErrCode] = useState<string>("");
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current || errorParam || !authority) return;
    startedRef.current = true;
    mutateAsync({
      authority,
      gatewayStatus: statusParam || undefined,
      gatewayAuthorityParam: authority || undefined,
      verifyToken: verifyToken || undefined,
    })
      .then((res) => {
        setResult(res);
        if (res.status === "paid") {
          utils.invalidate().catch(() => undefined);
        }
        setLoading(false);
      })
      .catch((e: unknown) => {
        const code = (e as { data?: { code?: string } } | null)?.data?.code;
        setErrCode(code || "");
        setErr(friendlyError(e));
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const needsLogin = errCode === "UNAUTHORIZED" || errCode === "FORBIDDEN";
  const loginNext = `/billing/callback?${searchParams.toString()}`;

  return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] px-4 py-12 text-[var(--text-primary)]">
      <div className="brand-card w-full max-w-lg p-6 text-center sm:p-10">
        <div className="flex justify-center"><ParamisLogo /></div>

        {loading ? (
          <div className="mt-10">
            <Loader2 className="mx-auto h-11 w-11 animate-spin text-[var(--accent-primary)]" />
            <h1 className="mt-5 text-2xl font-black">در حال بررسی تراکنش در سرور</h1>
            <p className="mt-3 text-sm leading-7 text-[var(--text-secondary)]">
              لطفاً صبر کنید؛ وضعیت نهایی پرداخت فقط پس از استعلام و تأیید سمت سرور اعلام می‌شود.
            </p>
          </div>
        ) : null}

        {!loading && result?.status === "paid" ? (
          <div className="mt-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--success-soft)] text-[var(--success)]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="mt-5 text-2xl font-black sm:text-3xl">پرداخت با موفقیت تأیید شد</h1>
            {result.isSandbox ? (
              <div className="mt-3 flex justify-center"><Badge tone="amber">پرداخت آزمایشی — بدون کسر وجه واقعی</Badge></div>
            ) : null}
            <p className="mt-4 text-sm leading-7 text-[var(--text-secondary)]">{result.message}</p>
            <dl className="mt-6 space-y-3 rounded-2xl bg-[var(--bg-muted)] p-5 text-right text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-secondary)]">مبلغ تأییدشده</dt>
                <dd className="font-black">{formatMoneyToman(result.amountToman)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-secondary)]">شماره صورتحساب</dt>
                <dd dir="ltr" className="font-latin font-bold">{result.invoiceNumber || "—"}</dd>
              </div>
              {result.refId ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">کد پیگیری بانکی</dt>
                  <dd dir="ltr" className="font-latin font-bold">{result.refId}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to="/app/billing" className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[var(--accent-primary)] px-5 text-sm font-bold text-white">
                مشاهده اشتراک فعال در فضای کاری
              </Link>
              <Link to="/app" className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[var(--border-color)] px-5 text-sm font-bold">
                ورود به داشبورد
              </Link>
            </div>
          </div>
        ) : null}

        {!loading && !result && err ? (
          <div className="mt-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--danger-soft)] text-[var(--danger)]">
              <XCircle className="h-9 w-9" />
            </div>
            <h1 className="mt-5 text-2xl font-black">نتیجه پرداخت تأیید نشد</h1>
            <p className="mt-3 text-sm leading-7 text-[var(--text-secondary)]">
              {needsLogin
                ? "برای مشاهده نتیجه این تراکنش باید با حساب کاربری عضو همان سازمان وارد شوید."
                : "هیچ اشتراکی بر اساس این بازگشت فعال نشده است. اگر مبلغی کسر شده باشد طبق قوانین درگاه به‌صورت خودکار برگشت می‌خورد."}
            </p>
            <div className="mt-5 text-right"><ErrorBanner message={err} /></div>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {needsLogin ? (
                <Link to={`/login?next=${encodeURIComponent(loginNext)}`}>
                  <Button><LogIn className="ml-1.5 h-4 w-4" />ورود و بررسی مجدد</Button>
                </Link>
              ) : null}
              <Link to="/app/billing"><Button variant="outline">بازگشت به صفحه اشتراک</Button></Link>
            </div>
          </div>
        ) : null}

        {!loading && result && result.status !== "paid" ? (
          <div className="mt-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--danger-soft)] text-[var(--danger)]">
              <XCircle className="h-9 w-9" />
            </div>
            <h1 className="mt-5 text-2xl font-black">پرداخت ناموفق یا لغوشده</h1>
            {result.isSandbox ? (
              <div className="mt-3 flex justify-center"><Badge tone="neutral">محیط آزمایشی</Badge></div>
            ) : null}
            <div className="mt-5 text-right"><ErrorBanner message={result.message || "پرداخت از سمت درگاه یا سرور تأیید نشد."} /></div>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to="/app/billing" className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[var(--accent-primary)] px-5 text-sm font-bold text-white">
                تلاش دوباره و انتخاب پلن
              </Link>
              <Link to="/app" className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[var(--border-color)] px-5 text-sm font-bold">
                ادامه با پلن فعلی
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
