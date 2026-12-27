import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CheckCircle2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, Field, Input } from "@/components/common";
import { usePageSeo } from "@/lib/seo";
import { friendlyError } from "@/lib/errors";
import { passwordPolicyError } from "@/lib/validation";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const utils = trpc.useUtils();

  usePageSeo({
    title: "تعیین رمز عبور جدید | پارامیس",
    description: "تعیین رمز عبور جدید برای حساب پارامیس.",
    canonicalPath: "/reset-password",
    noindex: true,
    jsonLd: [],
  });

  const mut = trpc.auth.resetPassword.useMutation({
    onSuccess: async (res) => {
      setErr(null);
      setOkMsg(res.message || "رمز عبور جدید ثبت شد.");
      await utils.invalidate();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const pwErr = passwordPolicyError(password);
    if (pwErr) { setErr(pwErr); return; }
    if (password !== confirm) { setErr("تکرار رمز عبور مطابقت ندارد."); return; }
    mut.mutate({ token, password });
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6 lg:py-20">
      <div className="brand-card p-6 sm:p-8">
        <h1 className="text-2xl font-black">تعیین رمز عبور جدید</h1>
        {!token ? (
          <div className="mt-5 space-y-4">
            <ErrorBanner message="لینک بازیابی فاقد توکن معتبر است یا توکن در نشانی حذف شده است. لطفاً دوباره درخواست بازیابی رمز ثبت کنید." />
            <Link to="/forgot-password"><Button variant="outline">رفتن به صفحه بازیابی رمز</Button></Link>
          </div>
        ) : okMsg ? (
          <div className="mt-6 space-y-5">
            <div role="status" className="flex items-start gap-2 rounded-2xl bg-[var(--success-soft)] p-4 text-sm text-[var(--success)]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{okMsg} شما اکنون با رمز جدید وارد حساب خود شده‌اید.</span>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/app"><Button>ورود به فضای کاری</Button></Link>
              <Link to="/"><Button variant="outline">صفحه اصلی سایت</Button></Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            {err ? <ErrorBanner message={err} /> : null}
            <Field label="رمز عبور جدید" required hint="حداقل ۸ نویسه شامل حروف و رقم">
              <Input dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </Field>
            <Field label="تکرار رمز عبور جدید" required>
              <Input dir="ltr" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            </Field>
            <Button type="submit" className="w-full" loading={mut.isPending}>ثبت رمز جدید و ورود</Button>
          </form>
        )}
      </div>
    </div>
  );
}
