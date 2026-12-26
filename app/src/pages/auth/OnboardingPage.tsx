import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, ArrowRight, Building2, Check, Loader2, Plus, Save, Sparkles, Trash2, Users } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, Field, Input, Select, Textarea, Toggle } from "@/components/common";
import { ParamisLogo, IconByName } from "@/lib/brand";
import { usePageSeo } from "@/lib/seo";
import { useAuth } from "@/hooks/useAuth";
import { IRAN_PROVINCES } from "@contracts/constants";
import { TEMPLATE_LIST, FLAGSHIP_KEYS } from "@contracts/templates";
import type { IndustryTemplate } from "@contracts/domain";
import { toFaDigits, formatMoneyToman } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { normalizeIranMobile, isValidEmail } from "@/lib/validation";
import { toast } from "sonner";

const STEPS = [
  "خوش‌آمدگویی",
  "ایجاد سازمان",
  "انتخاب صنعت",
  "اطلاعات کسب‌وکار",
  "اندازه کسب‌وکار",
  "شعب",
  "انتخاب قالب",
  "ماژول‌های اولیه",
  "دعوت تیم",
  "تکمیل راه‌اندازی",
] as const;

const SIZES = [
  { value: "solo", label: "انفرادی / خانواده صنعتی", desc: "فقط خودم یا حداکثر ۱ همکار" },
  { value: "small", label: "کوچک", desc: "۲ تا ۱۰ نفر کارکنان" },
  { value: "medium", label: "متوسط", desc: "۱۱ تا ۵۰ نفر کارکنان" },
  { value: "large", label: "بزرگ / چندشعبه‌ای", desc: "بیش از ۵۰ نفر و چند شعبه" },
] as const;

const ACCENTS = ["#AD3926", "#C74D38", "#1E1A14", "#0F766E", "#1D4ED8", "#7C3AED", "#B45309", "#BE185D"];

type ExtraBranch = { name: string; city: string; address: string };

type OnboardingFormState = {
  name: string;
  industryKey: string;
  province: string;
  city: string;
  address: string;
  phone: string;
  businessGoal: string;
  size: string;
  employeeCount: number;
  extraBranches: ExtraBranch[];
  accentColor: string;
  currency: "IRT" | "IRR";
  calendar: "jalali" | "gregorian";
  modules: string[];
  inviteEmails: string[];
  planCode: string;
  sampleData: boolean;
};

function findTemplate(key: string): IndustryTemplate {
  const normalized = key === "restaurant" ? "cafe" : key;
  return TEMPLATE_LIST.find((t) => t.key === normalized) ?? TEMPLATE_LIST[0];
}

function buildInitialState(draftData: Record<string, unknown> | undefined, urlIndustry: string | null, urlPlan: string | null): OnboardingFormState {
  const d = draftData ?? {};
  const initialIndustry = urlIndustry || (typeof d.industryKey === "string" ? d.industryKey : "cafe");
  const tpl = findTemplate(initialIndustry);
  const defaultModules = tpl.modules.filter((m) => m.defaultEnabled).map((m) => m.key);

  const str = (k: keyof OnboardingFormState, fallback: string) => (typeof d[k] === "string" ? String(d[k]) : fallback);
  const arrStr = (k: "modules" | "inviteEmails", fallback: string[]) => (Array.isArray(d[k]) ? (d[k] as unknown[]).filter((x): x is string => typeof x === "string") : fallback);

  let extraBranches: ExtraBranch[] = [];
  if (Array.isArray(d.extraBranches)) {
    extraBranches = (d.extraBranches as unknown[])
      .map((b) => {
        if (!b || typeof b !== "object") return null;
        const r = b as Record<string, unknown>;
        return { name: String(r.name ?? ""), city: String(r.city ?? ""), address: String(r.address ?? "") };
      })
      .filter((b): b is ExtraBranch => b !== null)
      .slice(0, 20);
  }

  const rawCurrency = str("currency", "IRT");
  const rawCal = str("calendar", "jalali");
  const rawEmp = typeof d.employeeCount === "number" ? d.employeeCount : 5;

  return {
    name: str("name", ""),
    industryKey: tpl.key,
    province: str("province", "تهران"),
    city: str("city", "تهران"),
    address: str("address", ""),
    phone: str("phone", ""),
    businessGoal: str("businessGoal", ""),
    size: str("size", "small"),
    employeeCount: Math.max(1, Math.min(10000, rawEmp)),
    extraBranches,
    accentColor: str("accentColor", tpl.accent || "#AD3926"),
    currency: rawCurrency === "IRR" ? "IRR" : "IRT",
    calendar: rawCal === "gregorian" ? "gregorian" : "jalali",
    modules: arrStr("modules", defaultModules),
    inviteEmails: arrStr("inviteEmails", []),
    planCode: urlPlan || str("planCode", "professional"),
    sampleData: typeof d.sampleData === "boolean" ? d.sampleData : false,
  };
}

export default function OnboardingPage() {
  const { user, isLoading: authLoading } = useAuth({ redirectOnUnauthenticated: true, redirectPath: "/login" });
  usePageSeo({
    title: "راه‌اندازی فضای کاری | پارامیس",
    description: "فرایند ۱۰ مرحله‌ای ساخت و راه‌اندازی سازمان در پارامیس.",
    canonicalPath: "/onboarding",
    noindex: true,
    jsonLd: [],
  });

  const draftQ = trpc.orgs.getOnboardingDraft.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const [searchParams] = useSearchParams();

  if (authLoading || !user || draftQ.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="flex items-center gap-3 text-sm font-bold text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" /> در حال آماده‌سازی راه‌اندازی...
        </div>
      </div>
    );
  }

  const draft = draftQ.data;
  const restoredDraft = Boolean(draft && (draft.currentStep > 0 || (draft.data && typeof draft.data === "object" && Object.keys(draft.data as object).length > 0)));
  const initStep = draft && restoredDraft ? Math.min(9, Math.max(0, draft.currentStep || 0)) : 0;

  return (
    <OnboardingWizard
      key={`${user.id}-${initStep}`}
      userName={user.name || ""}
      initialStep={initStep}
      restoredDraft={restoredDraft}
      initialState={buildInitialState(draft?.data as Record<string, unknown> | undefined, searchParams.get("industry"), searchParams.get("plan"))}
    />
  );
}

function OnboardingWizard({
  userName,
  initialStep,
  restoredDraft,
  initialState,
}: {
  userName: string;
  initialStep: number;
  restoredDraft: boolean;
  initialState: OnboardingFormState;
}) {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [step, setStep] = useState(initialStep);
  const [form, setForm] = useState<OnboardingFormState>(initialState);
  const [emailDraft, setEmailDraft] = useState("");
  const [branchDraft, setBranchDraft] = useState<ExtraBranch>({ name: "", city: "", address: "" });
  const [err, setErr] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<{ ok: boolean; title: string; lines: string[] } | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const listTemplatesQ = trpc.orgs.listTemplates.useQuery(undefined, { staleTime: 300_000 });
  const plansQ = trpc.billing.plans.useQuery(undefined, { staleTime: 120_000 });

  const rawTemplates: Array<IndustryTemplate & { registryStatus?: string }> = listTemplatesQ.data ?? TEMPLATE_LIST;
  const templates: IndustryTemplate[] = rawTemplates.filter((t) => t.registryStatus !== "draft");
  const selectedTemplate = findTemplate(form.industryKey);

  const saveDraftMut = trpc.orgs.saveOnboardingDraft.useMutation({
    onSuccess: (res) => setLastSavedAt(res.savedAt ? new Date(res.savedAt) : new Date()),
    onError: () => toast.error("ذخیره پیش‌نویس در سرور انجام نشد؛ داده‌های فعلی در همین صفحه باقی مانده است."),
  });

  const aiRecMut = trpc.ai.onboardingRecommendations.useMutation({
    onSuccess: (res) => {
      if (res.ok && "recommendations" in res && res.recommendations) {
        const rec = res.recommendations as {
          summary: string;
          recommendedModules: string[];
          suggestedKpis: string[];
          firstWeekPlan: string[];
        };
        const validKeys = new Set(selectedTemplate.modules.map((m) => m.key));
        const nextModules = Array.from(new Set(["dashboard", ...rec.recommendedModules.filter((k) => validKeys.has(k))]));
        setForm((f) => ({ ...f, modules: nextModules }));
        setAiNote({
          ok: true,
          title: "پیشنهاد هوش مصنوعی اعمال شد (قابل ویرایش در مرحله بعد)",
          lines: [rec.summary, ...(rec.firstWeekPlan || []).slice(0, 3)],
        });
      } else if ("messageFa" in res) {
        setAiNote({
          ok: false,
          title: ("titleFa" in res && typeof res.titleFa === "string" ? res.titleFa : "سرویس هوش مصنوعی در دسترس نیست"),
          lines: [res.messageFa],
        });
      }
    },
    onError: (e) => {
      setAiNote({ ok: false, title: "خطا در ارتباط با سرویس هوش مصنوعی", lines: [friendlyError(e)] });
    },
  });

  const createOrgMut = trpc.orgs.createOrganization.useMutation({
    onError: (e) => setErr(friendlyError(e)),
  });

  const update = <K extends keyof OnboardingFormState>(key: K, value: OnboardingFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const persistDraft = (targetStepIndex: number, state: OnboardingFormState) => {
    saveDraftMut.mutate({ currentStep: Math.max(0, Math.min(12, targetStepIndex)), data: { ...state } });
  };

  const validateStep = (idx: number): string | null => {
    if (idx === 1 && form.name.trim().length < 2) return "نام سازمان باید حداقل ۲ نویسه باشد.";
    if (idx === 3) {
      if (!form.city.trim()) return "نام شهر کسب‌وکار را وارد کنید.";
      if (form.phone.trim()) {
        const m = normalizeIranMobile(form.phone);
        if (!m && form.phone.trim().length < 8) return "شماره تماس سازمان معتبر نیست؛ موبایل ۱۱ رقمی با ۰۹ یا شماره ثابت با کد شهر وارد کنید.";
      }
    }
    if (idx === 4 && (form.employeeCount < 1 || !Number.isFinite(form.employeeCount))) return "تعداد کارکنان باید حداقل ۱ نفر باشد.";
    if (idx === 8) {
      for (const em of form.inviteEmails) {
        if (!isValidEmail(em)) return `ایمیل «${em}» معتبر نیست؛ آن را حذف یا اصلاح کنید.`;
      }
    }
    return null;
  };

  const goNext = () => {
    const vErr = validateStep(step);
    if (vErr) { setErr(vErr); return; }
    setErr(null);
    const nextIdx = Math.min(STEPS.length - 1, step + 1);
    persistDraft(nextIdx, form);
    setStep(nextIdx);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goBack = () => {
    setErr(null);
    const prevIdx = Math.max(0, step - 1);
    persistDraft(prevIdx, form);
    setStep(prevIdx);
  };

  const selectIndustry = (key: string) => {
    const t = findTemplate(key);
    const nextForm: OnboardingFormState = {
      ...form,
      industryKey: t.key,
      modules: t.modules.filter((m) => m.defaultEnabled).map((m) => m.key),
      accentColor: t.accent || "#AD3926",
    };
    setForm(nextForm);
    setAiNote(null);
  };

  const addBranch = () => {
    if (branchDraft.name.trim().length < 2) { setErr("نام شعبه باید حداقل ۲ نویسه باشد."); return; }
    if (form.extraBranches.length >= 20) { setErr("حداکثر ۲۰ شعبه اضافی در فرم راه‌اندازی قابل ثبت است."); return; }
    setErr(null);
    setForm((f) => ({ ...f, extraBranches: [...f.extraBranches, { name: branchDraft.name.trim(), city: branchDraft.city.trim() || f.city, address: branchDraft.address.trim() }] }));
    setBranchDraft({ name: "", city: "", address: "" });
  };

  const addInviteEmail = () => {
    const em = emailDraft.trim().toLowerCase();
    if (!isValidEmail(em)) { setErr("یک ایمیل معتبر وارد کنید."); return; }
    if (form.inviteEmails.includes(em)) { setErr("این ایمیل قبلاً در فهرست دعوت است."); return; }
    if (form.inviteEmails.length >= 30) { setErr("حداکثر ۳۰ دعوت‌نامه در مرحله راه‌اندازی قابل ثبت است."); return; }
    setErr(null);
    setForm((f) => ({ ...f, inviteEmails: [...f.inviteEmails, em] }));
    setEmailDraft("");
  };

  const completeSetup = async () => {
    setErr(null);
    if (form.name.trim().length < 2 || !form.city.trim()) {
      setErr("نام سازمان و شهر را تکمیل کنید و دوباره تلاش کنید.");
      return;
    }
    const cleanExtra = form.extraBranches.filter((b) => b.name.trim().length >= 2);
    try {
      const res = await createOrgMut.mutateAsync({
        name: form.name.trim(),
        industryKey: form.industryKey,
        size: form.size,
        employeeCount: Math.max(1, Math.min(10000, Math.round(form.employeeCount))),
        province: form.province,
        city: form.city.trim(),
        address: form.address.trim(),
        phone: form.phone.trim() || undefined,
        currency: form.currency,
        calendar: form.calendar,
        accentColor: form.accentColor,
        extraBranches: cleanExtra.map((b) => ({ name: b.name.trim(), city: b.city.trim() || form.city, address: b.address.trim() || undefined })),
        modules: form.modules.length ? form.modules : ["dashboard"],
        pipelineStages: selectedTemplate.pipelineStages,
        rolesToActivate: selectedTemplate.roles.map((r) => r.key),
        inviteEmails: form.inviteEmails,
        planCode: form.planCode,
        sampleData: form.sampleData,
        businessGoal: form.businessGoal.trim() || undefined,
      });
      localStorage.setItem("paramis_active_org", String(res.orgId));
      await utils.invalidate();
      if (cleanExtra.length + 1 > res.branchesCreated) {
        toast.info(`سازمان ساخته شد. به دلیل سقف شعبه پلن انتخابی، ${toFaDigits(res.branchesCreated)} شعبه ساخته شد.`);
      } else {
        toast.success("سازمان و فضای کاری شما با موفقیت ساخته شد.");
      }
      if (res.inviteTokens?.length) {
        toast.info(`دعوت‌نامه‌های تیم ساخته شدند؛ لینک‌های دعوت در بخش «تیم و نقش‌ها» قابل کپی هستند.`);
      }
      navigate(`/app?org=${res.orgId}`, { replace: true });
    } catch (ex) {
      setErr(friendlyError(ex));
    }
  };

  const plans = plansQ.data ?? [];
  const isFreePlan = (plans.find((p) => p.code === form.planCode)?.monthlyPrice ?? 0) === 0;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] pb-safe" dir="rtl">
      <header className="border-b border-[var(--border-color)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" aria-label="صفحه اصلی پارامیس"><ParamisLogo size="sm" /></Link>
          <h1 className="text-sm font-black text-[var(--text-primary)] sm:text-base">راه‌اندازی فضای کاری پارامیس</h1>
          <button
            type="button"
            onClick={() => persistDraft(step, form)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            disabled={saveDraftMut.isPending}
          >
            {saveDraftMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            ذخیره پیش‌نویس
          </button>
        </div>
        <div className="h-1 w-full bg-[var(--bg-muted)]" role="progressbar" aria-valuemin={0} aria-valuemax={10} aria-valuenow={step + 1}>
          <div className="h-full bg-[var(--accent-primary)] transition-all duration-300" style={{ width: `${((step + 1) / 10) * 100}%` }} />
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        <ol aria-label="مراحل راه‌اندازی" className="no-scrollbar mb-8 flex gap-2 overflow-x-auto pb-2">
          {STEPS.map((label, i) => (
            <li key={label} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (i <= step) { setStep(i); setErr(null); }
                  else goNext();
                }}
                aria-current={i === step ? "step" : undefined}
                className={`flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition ${
                  i === step
                    ? "bg-[var(--accent-primary)] text-white shadow-sm"
                    : i < step
                      ? "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]"
                      : "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black ${i === step ? "bg-white text-[var(--accent-primary)]" : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"}`}>
                  {i < step ? <Check className="h-3 w-3" /> : toFaDigits(i + 1)}
                </span>
                {label}
              </button>
            </li>
          ))}
        </ol>

        {restoredDraft && step === initialStep && initialStep > 0 ? (
          <div className="mb-6 rounded-2xl bg-[var(--accent-soft)] px-4 py-3 text-xs font-bold text-[var(--accent-on-soft)]">
            پیش‌نویس قبلی راه‌اندازی شما از سرور بازیابی شد. می‌توانید از همین مرحله ادامه دهید یا روی مراحل بالا کلیک کنید.
          </div>
        ) : null}

        <div className="brand-card p-6 sm:p-8 lg:p-10">
          <p className="text-xs font-bold text-[var(--accent-primary)]">مرحله {toFaDigits(step + 1)} از {toFaDigits(10)}</p>
          <h2 className="mt-2 text-2xl font-black sm:text-3xl">{STEPS[step]}</h2>

          {err ? <div className="mt-5"><ErrorBanner message={err} /></div> : null}

          <div className="mt-8">
            {step === 0 ? (
              <div className="grid items-center gap-8 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-8">
                  <p className="text-base leading-9 text-[var(--text-secondary)]">
                    سلام{userName ? ` ${userName}` : ""} عزیز! در این ۱۰ مرحله کوتاه، فضای کاری اختصاصی سازمان شما را با قالب صنعتی، ماژول‌ها و شعب مورد نیازتان می‌سازیم. همه مراحل در سرور ذخیره می‌شوند و می‌توانید بعداً ادامه دهید.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {[
                      { t: "۱۸ قالب صنفی تخصصی", d: "از کافه و املاک تا کلینیک و آموزش" },
                      { t: "۱۴ روز آزمایشی رایگان", d: "برای پلن‌های پولی، بدون کارت بانکی" },
                      { d: "با داده نمونه اختیاری یا شروع پاک", t: "شروع سریع و قابل تنظیم" },
                    ].map((c) => (
                      <div key={c.t} className="rounded-2xl bg-[var(--bg-muted)] p-4">
                        <p className="text-xs font-black">{c.t}</p>
                        <p className="mt-1 text-[11px] leading-6 text-[var(--text-secondary)]">{c.d}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-3xl bg-[#1E1A14] p-6 text-white lg:col-span-4">
                  <Sparkles className="h-8 w-8 text-[#F5B5A3]" />
                  <p className="mt-3 text-sm font-black text-[#F5B5A3]">هر کسب‌وکارت، در یک پلتفرم هوشمند</p>
                  <p className="mt-2 text-xs leading-7 text-[#CFC9BF]">تنظیمات امروز شما را در هر زمان می‌توانید از بخش «تنظیمات و سفارشی‌سازی» فضای کاری تغییر دهید.</p>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="max-w-xl space-y-4">
                <Field label="نام کسب‌وکار یا سازمان" required hint="مثلاً کافه رستوران نارنج، مشاورین املاک الماس یا کلینیک سلامت">
                  <Input value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="نام رسمی یا تجاری سازمان" />
                </Field>
                <Field label="هدف اصلی شما از استفاده از پارامیس (اختیاری — کمک می‌کند پیشنهاد دقیق‌تری بگیرید)">
                  <Textarea rows={3} value={form.businessGoal} onChange={(e) => update("businessGoal", e.target.value)} placeholder="مثلاً مدیریت فروش و انبار یا کاهش نوبت‌های لغوشده" />
                </Field>
              </div>
            ) : null}

            {step === 2 ? (
              <div>
                <p className="mb-5 text-sm text-[var(--text-secondary)]">یکی از ۱۸ صنعت تخصصی را انتخاب کنید. این انتخاب نقش‌ها، ماژول‌ها و فیلدهای پیش‌فرض سازمان شما را تعیین می‌کند.</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {templates.map((t) => {
                    const active = form.industryKey === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectIndustry(t.key)}
                        className={`flex min-h-[84px] items-start gap-3 rounded-2xl border p-4 text-right transition ${active ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/50 ring-2 ring-[var(--accent-primary)]/30" : "border-[var(--border-color)] bg-[var(--bg-surface)] hover:bg-[var(--bg-muted)]"}`}
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${t.accent}1A`, color: t.accent }}>
                          <IconByName name={t.icon} className="h-5 w-5" />
                        </span>
                        <span>
                          <span className="block text-sm font-black">{t.nameFa}</span>
                          <span className="mt-1 line-clamp-2 block text-[11px] leading-5 text-[var(--text-secondary)]">{t.taglineFa}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="grid max-w-4xl gap-4 sm:grid-cols-2">
                <Field label="استان" required>
                  <Select value={form.province} onChange={(e) => update("province", e.target.value)}>
                    {IRAN_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </Select>
                </Field>
                <Field label="شهر" required>
                  <Input value={form.city} onChange={(e) => update("city", e.target.value)} placeholder="مثلاً تهران یا اصفهان" />
                </Field>
                <Field label="نشانی محل (اختیاری)">
                  <Input value={form.address} onChange={(e) => update("address", e.target.value)} placeholder="خیابان، کوچه، پلاک..." />
                </Field>
                <Field label="تلفن تماس سازمان (اختیاری)">
                  <Input dir="ltr" inputMode="tel" value={form.phone} onChange={(e) => update("phone", e.target.value)} placeholder="09123456789 یا 02188776655" />
                </Field>
                <Field label="واحد پول پیش‌فرض" hint="در همه فاکتورها و گزارش‌ها">
                  <Select value={form.currency} onChange={(e) => update("currency", e.target.value as "IRT" | "IRR")}>
                    <option value="IRT">تومان (IRT) — پیشنهادی</option>
                    <option value="IRR">ریال (IRR)</option>
                  </Select>
                </Field>
                <Field label="تقویم سازمانی">
                  <Select value={form.calendar} onChange={(e) => update("calendar", e.target.value as "jalali" | "gregorian")}>
                    <option value="jalali">تقویم شمسی (جلالی)</option>
                    <option value="gregorian">تقویم میلادی</option>
                  </Select>
                </Field>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {SIZES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      aria-pressed={form.size === s.value}
                      onClick={() => update("size", s.value)}
                      className={`rounded-2xl border p-5 text-right transition ${form.size === s.value ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/50 ring-2 ring-[var(--accent-primary)]/20" : "border-[var(--border-color)] bg-[var(--bg-surface)]"}`}
                    >
                      <p className="text-sm font-black">{s.label}</p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{s.desc}</p>
                    </button>
                  ))}
                </div>
                <Field label="تعداد دقیق کارکنان فعلی" required hint="بین ۱ تا ۱۰٬۰۰۰ نفر">
                  <Input
                    dir="ltr"
                    type="number"
                    min={1}
                    max={10000}
                    value={form.employeeCount}
                    onChange={(e) => update("employeeCount", Math.max(1, Number(e.target.value) || 1))}
                    className="max-w-xs"
                  />
                </Field>
              </div>
            ) : null}

            {step === 5 ? (
              <div className="space-y-6">
                <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)] p-4 text-xs leading-7">
                  <p className="font-black text-[var(--text-primary)]">شعبه اصلی: «{form.name || "سازمان شما"} — شعبه مرکزی» ({form.city})</p>
                  <p className="text-[var(--text-secondary)]">شعبه اصلی به‌طور خودکار ساخته می‌شود. شعب اضافی تا سقف مجاز پلن انتخابی ایجاد می‌شوند و اگر پلن سقف کمتری داشته باشد، هنگام ساخت به شما اطلاع داده می‌شود.</p>
                </div>

                {form.extraBranches.length > 0 ? (
                  <ul className="space-y-2">
                    {form.extraBranches.map((b, i) => (
                      <li key={`${b.name}-${i}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3">
                        <div className="text-xs">
                          <span className="font-black">{b.name}</span> — <span className="text-[var(--text-secondary)]">{b.city}</span>
                          {b.address ? <span className="text-[var(--text-faint)]"> • {b.address}</span> : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => update("extraBranches", form.extraBranches.filter((_, idx) => idx !== i))}
                          aria-label={`حذف شعبه ${b.name}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="rounded-2xl border border-dashed border-[var(--border-strong)] p-4">
                  <p className="text-xs font-black">افزودن شعبه جدید</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Input value={branchDraft.name} onChange={(e) => setBranchDraft((b) => ({ ...b, name: e.target.value }))} placeholder="نام شعبه (مثلاً شعبه ونک)" aria-label="نام شعبه" />
                    <Input value={branchDraft.city} onChange={(e) => setBranchDraft((b) => ({ ...b, city: e.target.value }))} placeholder={`شهر (پیش‌فرض: ${form.city})`} aria-label="شهر شعبه" />
                    <Input value={branchDraft.address} onChange={(e) => setBranchDraft((b) => ({ ...b, address: e.target.value }))} placeholder="نشانی شعبه (اختیاری)" aria-label="نشانی شعبه" />
                  </div>
                  <Button variant="secondary" size="sm" onClick={addBranch} className="mt-3"><Plus className="h-4 w-4" /> افزودن شعبه به فهرست</Button>
                </div>
              </div>
            ) : null}

            {step === 6 ? (
              <div className="space-y-6">
                <div className="rounded-3xl border-2 border-[var(--accent-primary)]/40 bg-[var(--bg-muted)] p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: `${form.accentColor}1F`, color: form.accentColor }}>
                        <IconByName name={selectedTemplate.icon} className="h-7 w-7" />
                      </span>
                      <div>
                        <p className="text-lg font-black">قالب اختصاصی «{selectedTemplate.nameFa}»</p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">{selectedTemplate.taglineFa}</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]">
                      {toFaDigits(selectedTemplate.modules.length)} ماژول در این قالب
                    </span>
                  </div>
                </div>

                <Field label="رنگ تأکید برند فضای کاری">
                  <div className="flex flex-wrap items-center gap-3">
                    {ACCENTS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`انتخاب رنگ ${c}`}
                        aria-pressed={form.accentColor === c}
                        onClick={() => update("accentColor", c)}
                        className={`flex h-11 w-11 items-center justify-center rounded-full border-2 ${form.accentColor === c ? "border-[var(--text-primary)]" : "border-transparent"}`}
                        style={{ backgroundColor: c }}
                      >
                        {form.accentColor === c ? <Check className="h-5 w-5 text-white" /> : null}
                      </button>
                    ))}
                  </div>
                </Field>

                <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black">پیشنهاد هوشمند ماژول‌ها بر اساس کسب‌وکار شما</h3>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">فقط با کلیک شما فراخوانی می‌شود و پیشنهاد ماژول‌ها را به‌صورت پیش‌فرض برای مرحله بعد آماده می‌کند.</p>
                    </div>
                    <Button
                      variant="outline"
                      loading={aiRecMut.isPending}
                      disabled={form.name.trim().length < 2}
                      onClick={() => aiRecMut.mutate({ industryKey: form.industryKey, businessName: form.name.trim() || selectedTemplate.nameFa, goal: form.businessGoal, teamSize: form.size })}
                    >
                      <Sparkles className="h-4 w-4" /> دریافت پیشنهاد AI
                    </Button>
                  </div>
                  {form.name.trim().length < 2 ? <p className="mt-2 text-[11px] text-[var(--text-faint)]">برای دریافت پیشنهاد دقیق، ابتدا نام سازمان را در مرحله ۲ تکمیل کنید.</p> : null}
                  {aiNote ? (
                    <div className={`mt-4 rounded-2xl p-4 text-xs leading-7 ${aiNote.ok ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--warning-soft)] text-[var(--warning)]"}`}>
                      <p className="font-black">{aiNote.title}</p>
                      {aiNote.lines.filter(Boolean).map((l, i) => <p key={i} className="mt-1">{l}</p>)}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {step === 7 ? (
              <div>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[var(--text-secondary)]">ماژول‌هایی را که همین ابتدا می‌خواهید در منوی فضای کاری فعال باشند انتخاب کنید. «داشبورد اصلی» همیشه فعال است.</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => update("modules", selectedTemplate.modules.filter((m) => m.defaultEnabled).map((m) => m.key))}>بازگشت به پیش‌فرض قالب</Button>
                    <Button size="sm" variant="secondary" onClick={() => update("modules", Array.from(new Set(["dashboard", ...selectedTemplate.modules.map((m) => m.key)])))}>انتخاب همه</Button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {selectedTemplate.modules.map((m) => {
                    const locked = m.view === "dashboard" || m.key === "dashboard";
                    const checked = locked || form.modules.includes(m.key);
                    return (
                      <Toggle
                        key={m.key}
                        checked={checked}
                        disabled={locked}
                        label={`${m.labelFa}${locked ? " (هسته)" : ""}`}
                        description={m.descriptionFa || m.group}
                        onChange={(next) => {
                          if (locked) return;
                          update("modules", next ? [...form.modules.filter((k) => k !== m.key), m.key] : form.modules.filter((k) => k !== m.key));
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}

            {step === 8 ? (
              <div className="max-w-3xl space-y-5">
                <div className="flex items-center gap-2 rounded-2xl bg-[var(--bg-muted)] p-4 text-xs leading-7 text-[var(--text-secondary)]">
                  <Users className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
                  <span>این مرحله اختیاری است. برای هر ایمیل یک دعوت‌نامه با لینک اختصاصی در سرور ساخته می‌شود که می‌توانید بعداً از بخش «تیم و نقش‌ها» کپی و برای همکارانتان بفرستید (ارسال پیامک به کلید SMS شما بستگی دارد).</span>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input dir="ltr" type="email" value={emailDraft} onChange={(e) => setEmailDraft(e.target.value)} placeholder="colleague@example.com" aria-label="ایمیل همکار برای دعوت" className="flex-1" />
                  <Button variant="secondary" onClick={addInviteEmail}><Plus className="h-4 w-4" /> افزودن به فهرست</Button>
                </div>

                {form.inviteEmails.length > 0 ? (
                  <ul className="space-y-2">
                    {form.inviteEmails.map((em) => (
                      <li key={em} className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-muted)] px-4 py-2" dir="ltr">
                        <span className="text-xs font-bold">{em}</span>
                        <button type="button" onClick={() => update("inviteEmails", form.inviteEmails.filter((x) => x !== em))} className="min-h-[44px] px-3 text-xs font-bold text-[var(--danger)]">حذف</button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-[var(--text-faint)]">هنوز دعوت‌نامه‌ای اضافه نشده است — می‌توانید این مرحله را رد کنید.</p>}
              </div>
            ) : null}

            {step === 9 ? (
              <div className="space-y-8">
                <div>
                  <h3 className="mb-4 text-base font-black">انتخاب پلن اشتراک سازمان</h3>
                  {plansQ.isLoading ? <p className="text-xs text-[var(--text-faint)]">در حال دریافت پلن‌ها...</p> : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {plans.map((p) => {
                        const active = form.planCode === p.code;
                        const free = p.monthlyPrice === 0;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => update("planCode", p.code)}
                            className={`rounded-2xl border p-5 text-right transition ${active ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/40 ring-2 ring-[var(--accent-primary)]/25" : "border-[var(--border-color)] bg-[var(--bg-surface)]"}`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-black">{p.nameFa}</span>
                              {active ? <Check className="h-4 w-4 text-[var(--accent-primary)]" /> : null}
                            </div>
                            <p className="mt-2 text-base font-black text-[var(--accent-primary)]">{free ? "رایگان (بدون زمان انقضا)" : formatMoneyToman(p.monthlyPrice) + " / ماه"}</p>
                            <p className="mt-1 text-[11px] font-bold text-[var(--text-secondary)]">{free ? "بلافاصله با پلن رایگان فعال می‌شود" : "۱۴ روز آزمایشی رایگان — بدون نیاز به پرداخت امروز"}</p>
                            <p className="mt-2 text-[11px] text-[var(--text-faint)]">{toFaDigits(p.limits.users)} کاربر • {toFaDigits(p.limits.branches)} شعبه • {toFaDigits(p.limits.aiCalls)} درخواست AI در ماه</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <Toggle
                  checked={form.sampleData}
                  onChange={(v) => update("sampleData", v)}
                  label="افزودن داده‌های نمونه اولیه برای آشنایی سریع"
                  description="چند کالا/خدمت و مشتری با برچسب «داده نمونه» ساخته می‌شوند. هیچ تراکنش یا XP جعلی ثبت نمی‌شود و داده‌های نمونه را می‌توانید بعداً از تنظیمات یک‌جا حذف کنید."
                />

                <div className="rounded-3xl bg-[var(--bg-muted)] p-6">
                  <h3 className="flex items-center gap-2 text-sm font-black"><Building2 className="h-4 w-4 text-[var(--accent-primary)]" /> خلاصه سازمانی که ساخته می‌شود</h3>
                  <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                    <div><dt className="text-[var(--text-faint)]">نام سازمان</dt><dd className="mt-1 font-bold">{form.name || "—"}</dd></div>
                    <div><dt className="text-[var(--text-faint)]">قالب صنعتی</dt><dd className="mt-1 font-bold">{selectedTemplate.nameFa}</dd></div>
                    <div><dt className="text-[var(--text-faint)]">موقعیت</dt><dd className="mt-1 font-bold">{form.province} — {form.city}</dd></div>
                    <div><dt className="text-[var(--text-faint)]">ماژول‌های فعال</dt><dd className="mt-1 font-bold">{toFaDigits(form.modules.length)} ماژول</dd></div>
                    <div><dt className="text-[var(--text-faint)]">دعوت‌نامه‌ها</dt><dd className="mt-1 font-bold">{toFaDigits(form.inviteEmails.length)} ایمیل</dd></div>
                    <div><dt className="text-[var(--text-faint)]">وضعیت شروع اشتراک</dt><dd className="mt-1 font-bold">{isFreePlan ? "فعال رایگان" : "۱۴ روز آزمایشی رایگان"}</dd></div>
                  </dl>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 pb-safe">
          <div className="flex items-center gap-3">
            {step > 0 ? (
              <Button variant="outline" size="lg" onClick={goBack}><ArrowRight className="h-4 w-4" /> مرحله قبل</Button>
            ) : (
              <Link to="/"><Button variant="ghost">بازگشت به سایت</Button></Link>
            )}
          </div>

          <div className="flex items-center gap-3">
            {lastSavedAt && !saveDraftMut.isError ? (
              <span className="hidden text-[11px] text-[var(--text-faint)] sm:inline">پیش‌نویس ذخیره شده</span>
            ) : null}
            {step < STEPS.length - 1 ? (
              <Button size="lg" onClick={goNext}>مرحله بعد <ArrowLeft className="h-4 w-4" /></Button>
            ) : (
              <Button size="lg" loading={createOrgMut.isPending} onClick={() => void completeSetup()}>
                ساخت فضای کاری و ورود به داشبورد <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <p className="mt-2 hidden text-[11px] text-[var(--text-faint)] sm:block">
          صنایع پرچمدار: {FLAGSHIP_KEYS.map((k) => findTemplate(k).nameFa).join("، ")}
        </p>
      </div>
    </div>
  );
}
