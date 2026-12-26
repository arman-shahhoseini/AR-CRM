import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, Field, Input, Select, Textarea } from "@/components/common";
import { friendlyError } from "@/lib/errors";

export function TicketForm({ compact = false }: { compact?: boolean }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");
  const [err, setErr] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const mut = trpc.cms.submitTicket.useMutation({
    onSuccess: (res) => {
      setErr(null);
      setDoneMsg(res.message || "تیکت شما در سامانه ثبت شد و در پنل مدیریت پشتیبانی قابل پیگیری است.");
      setName("");
      setEmail("");
      setSubject("");
      setBody("");
      setPriority("normal");
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const submit = () => {
    setErr(null);
    setDoneMsg(null);
    if (name.trim().length < 2) { setErr("نام و نام خانوادگی را وارد کنید."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setErr("یک نشانی ایمیل معتبر برای دریافت پاسخ وارد کنید."); return; }
    if (subject.trim().length < 3) { setErr("موضوع تیکت باید حداقل ۳ نویسه باشد."); return; }
    if (body.trim().length < 10) { setErr("متن تیکت باید حداقل ۱۰ نویسه باشد و توضیح کافی داشته باشد."); return; }
    mut.mutate({ name: name.trim(), email: email.trim(), subject: subject.trim(), body: body.trim(), priority });
  };

  return (
    <div className="space-y-4">
      {err ? <ErrorBanner message={err} /> : null}
      {doneMsg ? (
        <div role="status" className="flex items-start gap-2.5 rounded-2xl bg-[var(--success-soft)] p-4 text-sm leading-7 text-[var(--success)]">
          <CheckCircle2 className="mt-1 h-4 w-4 shrink-0" />
          <span>{doneMsg}</span>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="نام و نام خانوادگی" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً سارا محمدی" autoComplete="name" />
        </Field>
        <Field label="ایمیل برای دریافت پاسخ" required>
          <Input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
        </Field>
      </div>
      <div className={compact ? "" : "grid gap-4 sm:grid-cols-3"}>
        <Field label="موضوع تیکت" required className={compact ? "" : "sm:col-span-2"}>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="مثلاً سوال درباره فعال‌سازی ماژول انبار" />
        </Field>
        <Field label="اولویت">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as "low" | "normal" | "high")}>
            <option value="low">عادی / کم</option>
            <option value="normal">متوسط</option>
            <option value="high">فوری / بالا</option>
          </Select>
        </Field>
      </div>
      <Field label="توضیح کامل درخواست" required>
        <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="شرح دقیق سوال یا مشکل را بنویسید؛ لطفاً رمز عبور یا کلیدهای محرمانه ارسال نکنید." />
      </Field>
      <Button onClick={submit} loading={mut.isPending} className="w-full sm:w-auto">ثبت تیکت در سامانه</Button>
      <p className="text-xs leading-6 text-[var(--text-faint)]">تیکت‌ها مستقیماً در پایگاه‌داده پارامیس ذخیره شده و در کنسول مدیر پلتفرم بررسی و پاسخ داده می‌شوند. این فرم هیچ ایمیلی را به‌صورت مستقیم ارسال نمی‌کند.</p>
    </div>
  );
}
