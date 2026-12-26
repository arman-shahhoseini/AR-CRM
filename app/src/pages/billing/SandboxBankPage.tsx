import { useState } from "react";
import { Link, useParams } from "react-router";
import { AlertTriangle, CheckCircle2, FlaskConical, ShieldAlert, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, Badge, ErrorBanner, PageLoading } from "@/components/common";
import { ParamisLogo } from "@/lib/brand";
import { usePageSeo } from "@/lib/seo";
import { formatJalaliDateTime, formatMoneyToman } from "@/lib/format";
import { friendlyError } from "@/lib/errors";

export default function SandboxBankPage() {
  const { authority = "" } = useParams<{ authority: string }>();
  const utils = trpc.useUtils();

  usePageSeo({
    title: "شبیه‌ساز درگاه بانکی آزمایشی | پارامیس",
    description: "صفحه شبیه‌سازی پرداخت آزمایشی پارامیس؛ هیچ وجه واقعی کسر نمی‌شود.",
    canonicalPath: `/pay/sandbox/${authority}`,
    noindex: true,
    jsonLd: [],
  });

  const infoQ = trpc.billing.sandboxInvoiceInfo.useQuery({ authority }, { enabled: Boolean(authority), retry: false });
  const authMut = trpc.billing.sandboxAuthorize.useMutation();

  const [err, setErr] = useState("");
  const [busyDecision, setBusyDecision] = useState<"OK" | "NOK" | null>(null);

  const decide = (decision: "OK" | "NOK") => {
    setErr("");
    setBusyDecision(decision);
    authMut
      .mutateAsync({ authority, decision })
      .then((res) => {
        utils.invalidate().catch(() => undefined);
        if (res.decision === "OK") {
          window.location.href = `/billing/callback?Authority=${encodeURIComponent(res.authority)}&Status=OK&verifyToken=${encodeURIComponent(res.verifyToken)}`;
        } else {
          window.location.href = `/billing/callback?Authority=${encodeURIComponent(res.authority)}&Status=NOK`;
        }
      })
      .catch((e: unknown) => {
        setErr(friendlyError(e));
        setBusyDecision(null);
        infoQ.refetch();
      });
  };

  const info = infoQ.data;
  const isPaid = info?.status === "paid";

  return (
    <div dir="rtl" className="min-h-screen bg-[#111827] px-4 py-10 text-slate-100 sm:py-16">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between">
          <div className="rounded-xl bg-white px-3 py-2"><ParamisLogo /></div>
          <Badge tone="amber" className="text-xs">محیط آزمایشی توسعه</Badge>
        </div>

        <div className="rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-2xl sm:p-8">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-amber-200">
            <FlaskConical className="mt-0.5 h-6 w-6 shrink-0" />
            <div>
              <p className="text-sm font-black">شبیه‌سازی بانک — بدون کسر وجه واقعی</p>
              <p className="mt-1 text-xs leading-6 text-amber-100/80">
                این صفحه جایگزین درگاه آزمایشی Zarinpal است تا جریان کامل پرداخت، بازگشت به سایت و تأیید سمت سرور را بدون تراکنش بانکی واقعی آزمایش کنید. صرفاً در صورت تأیید سرور، اشتراک فعال می‌شود.
              </p>
            </div>
          </div>

          {infoQ.isLoading ? <PageLoading label="در حال خواندن اطلاعات صورتحساب..." /> : null}

          {infoQ.isError ? (
            <div className="mt-6">
              <h1 className="mb-4 text-xl font-black text-white">اطلاعات پرداخت یافت نشد</h1>
              <ErrorBanner message={friendlyError(infoQ.error)} onRetry={() => infoQ.refetch()} />
              <div className="mt-5 text-center">
                <Link to="/app" className="text-sm font-bold text-sky-300 underline">بازگشت به فضای کاری</Link>
              </div>
            </div>
          ) : null}

          {info ? (
            <>
              <h1 className="mt-6 text-2xl font-black text-white">تأیید پرداخت آزمایشی</h1>
              <dl className="mt-5 space-y-3 rounded-2xl bg-slate-800/70 p-5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-400">پلن انتخاب‌شده</dt>
                  <dd className="font-bold text-white">{info.planNameFa}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-400">شرح صورتحساب</dt>
                  <dd className="text-left text-xs leading-6 text-slate-200">{info.description || "تمدید اشتراک پارامیس"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-slate-700 pt-3">
                  <dt className="text-slate-300">مبلغ قابل پرداخت</dt>
                  <dd className="text-xl font-black text-emerald-300">{formatMoneyToman(info.amountToman)}</dd>
                </div>
                <div className="flex justify-between gap-3 text-xs">
                  <dt className="text-slate-400">شماره صورتحساب</dt>
                  <dd dir="ltr" className="font-latin font-bold text-slate-200">{info.invoiceNumber || "—"}</dd>
                </div>
                <div className="flex justify-between gap-3 text-xs">
                  <dt className="text-slate-400">تاریخ صدور (تهران)</dt>
                  <dd className="text-slate-200">{formatJalaliDateTime(info.createdAt)}</dd>
                </div>
                <div className="flex justify-between gap-3 text-xs">
                  <dt className="text-slate-400">شناسه پیگیری (Authority)</dt>
                  <dd dir="ltr" className="font-latin text-slate-300">{authority}</dd>
                </div>
                <div className="flex justify-between gap-3 text-xs">
                  <dt className="text-slate-400">وضعیت فعلی تراکنش</dt>
                  <dd>
                    <Badge tone={isPaid ? "green" : info.status === "failed" ? "red" : "amber"}>
                      {isPaid ? "پرداخت‌شده (تأییدشده در سرور)" : info.status === "pending" ? "در انتظار پرداخت" : info.status}
                    </Badge>
                  </dd>
                </div>
              </dl>

              {err ? <div className="mt-4 [&_div]:text-right"><ErrorBanner message={err} /></div> : null}

              {isPaid ? (
                <div className="mt-6 rounded-2xl bg-emerald-500/10 p-4 text-center text-sm text-emerald-200">
                  <CheckCircle2 className="mx-auto mb-2 h-7 w-7" />
                  این صورتحساب قبلاً در سرور تأیید شده است و امکان پرداخت دوباره وجود ندارد.
                </div>
              ) : null}

              <div className="mt-7 grid gap-3 sm:grid-cols-2">
                <Button
                  variant="lime"
                  size="lg"
                  disabled={isPaid || busyDecision !== null}
                  loading={busyDecision === "OK"}
                  onClick={() => decide("OK")}
                >
                  <CheckCircle2 className="ml-1.5 h-5 w-5" />
                  پرداخت موفق (شبیه‌سازی)
                </Button>
                <Button
                  variant="danger"
                  size="lg"
                  disabled={isPaid || busyDecision !== null}
                  loading={busyDecision === "NOK"}
                  onClick={() => decide("NOK")}
                >
                  <XCircle className="ml-1.5 h-5 w-5" />
                  انصراف / پرداخت ناموفق
                </Button>
              </div>

              <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
                <ShieldAlert className="h-3.5 w-3.5" />
                فعال‌سازی اشتراک فقط پس از بررسی امضای تراکنش در سرور پارامیس انجام می‌شود.
              </p>
            </>
          ) : null}

          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
            <AlertTriangle className="h-3.5 w-3.5" />
            <Link to="/billing" className="hover:text-slate-300" onClick={(e) => { e.preventDefault(); window.location.href = "/app/billing"; }}>بازگشت به صفحه صورتحساب و اشتراک</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
