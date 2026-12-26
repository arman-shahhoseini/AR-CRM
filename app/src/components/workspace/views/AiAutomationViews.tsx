import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import {
  Sparkles,
  Send,
  Plus,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  Bot,
  User,
  Workflow,
  Play,
  Save,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Zap,
  History,
  Clock,
} from "lucide-react";
import type { WorkflowEdge, WorkflowNode, ProposedAiAction } from "@contracts/domain";
import { METRIC_LABELS, SEGMENT_LABELS } from "@contracts/constants";
import { BASE_AUTOMATIONS } from "@contracts/templates-core";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatJalaliDateTime, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import {
  Badge,
  Button,
  ConfirmModal,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  Select,
  Tabs,
  Textarea,
  Toggle,
} from "@/components/common";
import { StatusBadge, queryErrorView } from "@/components/ModulePrimitives";
import { asArr, asNum, asRec, asStr } from "@/lib/loose";
import type { RunTestResult } from "@/lib/router-types";

const METRIC_KEYS = ["tasks_completed", "activities_logged", "customers_added", "orders_completed", "bookings_completed", "deals_won", "feedback_high"] as const;

interface AiDegradationLike {
  ok: false;
  titleFa?: string;
  messageFa?: string;
  hintFa?: string;
  retryable?: boolean;
}

function isDegraded(v: unknown): v is AiDegradationLike {
  return !!v && typeof v === "object" && (v as { ok?: unknown }).ok === false;
}

function AiDegradationCard({ data, onRetry }: { data: AiDegradationLike; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)] p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{data.titleFa || "پاسخ هوش مصنوعی در دسترس نیست"}</p>
          {data.messageFa ? <p className="mt-1 text-sm leading-7 text-[var(--text-secondary)]">{data.messageFa}</p> : null}
          {data.hintFa ? <p className="mt-1 text-xs leading-6 text-[var(--text-faint)]">{data.hintFa}</p> : null}
          {data.retryable && onRetry ? (
            <Button className="mt-3" size="sm" variant="outline" onClick={onRetry}>
              <RefreshCw className="ml-1 h-4 w-4" /> تلاش دوباره
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SafeCopyButton({ text, label = "کپی متن" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          toast.success("متن کپی شد.");
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("کپی خودکار ممکن نبود؛ متن را به‌صورت دستی انتخاب کنید.");
        }
      }}
    >
      {copied ? <Check className="ml-1 h-4 w-4" /> : <Copy className="ml-1 h-4 w-4" />} {copied ? "کپی شد" : label}
    </Button>
  );
}

function ProposedActionCard({ messageId, action, onDone }: { messageId: number; action: ProposedAiAction; onDone: () => void }) {
  const { tInput } = useWorkspace();
  const [doneSummary, setDoneSummary] = useState<string | null>(action.executed ? "قبلاً اجرا شده است" : null);
  const mut = trpc.ai.executeProposedAction.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      setDoneSummary("summary" in res && typeof res.summary === "string" ? res.summary : "اقدام با موفقیت اجرا شد.");
      toast.success("اقدام پیشنهادی تأیید و اجرا شد.");
      onDone();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const kindLabel =
    action.kind === "create_task" ? "ایجاد وظیفه" :
    action.kind === "create_mission" ? "ایجاد ماموریت" :
    action.kind === "create_workflow" ? "ایجاد اتوماسیون (غیرفعال)" : "ارسال یادآوری / پیام";

  return (
    <div className="mt-3 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--bg-surface)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="purple">{kindLabel}</Badge>
        <span className="text-xs font-bold">{action.title}</span>
      </div>
      <p className="mt-1.5 text-xs leading-6 text-[var(--text-secondary)]">{action.summary}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {doneSummary ? (
          <Badge tone="green">{doneSummary}</Badge>
        ) : (
          <Button
            size="sm"
            loading={mut.isPending}
            onClick={() => mut.mutate(tInput({ messageId, actionId: action.id, confirmed: true as const }))}
          >
            <Check className="ml-1 h-4 w-4" /> تأیید و اجرای اقدام
          </Button>
        )}
      </div>
    </div>
  );
}

function DailyBriefCard({ onAskQuestion }: { onAskQuestion: (q: string) => void }) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [brief, setBrief] = useState<Record<string, unknown> | null>(null);
  const [cached, setCached] = useState(false);
  const [loading, setLoading] = useState(false);
  const [degraded, setDegraded] = useState<AiDegradationLike | null>(null);
  const [loadedOnce, setLoadedOnce] = useState(false);

  async function loadBrief(force: boolean) {
    setLoading(true);
    setDegraded(null);
    try {
      const res = await utils.ai.dailyBrief.fetch(tInput({ forceRefresh: force }));
      setLoadedOnce(true);
      if (isDegraded(res)) {
        setDegraded(res);
      } else if (res.ok && res.brief) {
        setBrief(asRec(res.brief));
        setCached(!!res.cached);
      }
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }

  const priorities = asArr<Record<string, unknown>>(brief?.topPriorities);
  const risks = asArr<Record<string, unknown>>(brief?.risks);
  const opportunities = asArr<Record<string, unknown>>(brief?.opportunities);
  const suggested = asArr<string>(brief?.suggestedQuestions);
  const nextBest = asRec(brief?.nextBestAction);

  return (
    <div className="brand-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-bold"><Sparkles className="h-4 w-4 text-[var(--accent-primary)]" /> بریف هوشمند روزانه (مرکز فرماندهی امروز)</h3>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={loading} onClick={() => void loadBrief(false)}>
            {loadedOnce ? "بروزرسانی (نسخه امروز)" : "دریافت بریف امروز"}
          </Button>
          {loadedOnce ? <Button size="sm" variant="ghost" disabled={loading} onClick={() => void loadBrief(true)}>بازتولید</Button> : null}
        </div>
      </div>
      <p className="mt-1 text-xs text-[var(--text-faint)]">بریف فقط با کلیک شما تولید می‌شود تا سهمیه AI سازمان بیهوده مصرف نشود.</p>

      {loading ? <div className="py-6"><PageLoading label="در حال تحلیل داده‌های واقعی کسب‌وکار…" /></div> : null}
      {degraded ? <div className="mt-3"><AiDegradationCard data={degraded} onRetry={() => void loadBrief(true)} /></div> : null}

      {brief && !loading ? (
        <div className="mt-4 space-y-4">
          <div className="rounded-xl bg-[var(--accent-soft)] p-4 text-[var(--accent-on-soft)]">
            <p className="text-sm font-medium">{asStr(brief.greeting)}</p>
            <p className="mt-1 text-lg font-black">{asStr(brief.headline)}</p>
            {cached ? <p className="mt-1 text-[11px] opacity-75">نسخه کش‌شده امروز</p> : null}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">اولویت‌های امروز</p>
              <ul className="space-y-2">
                {priorities.map((p, i) => (
                  <li key={i} className="rounded-lg bg-[var(--bg-muted)] p-2.5 text-xs">
                    <p className="font-bold">{asStr(p.title)} <Badge tone="amber">{asStr(p.priority)}</Badge></p>
                    <p className="mt-1 text-[var(--text-secondary)]">{asStr(p.reason)}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-3">
              {risks.length > 0 ? (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-[var(--danger)]">ریسک‌ها</p>
                  {risks.map((r, i) => <p key={i} className="text-xs leading-6">• <strong>{asStr(r.title)}:</strong> {asStr(r.detail)}</p>)}
                </div>
              ) : null}
              {opportunities.length > 0 ? (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-[var(--success)]">فرصت‌ها</p>
                  {opportunities.map((o, i) => <p key={i} className="text-xs leading-6">• <strong>{asStr(o.title)}:</strong> {asStr(o.detail)}</p>)}
                </div>
              ) : null}
            </div>
          </div>
          {nextBest.title ? (
            <div className="rounded-xl border border-[var(--border-color)] p-3 text-xs">
              <p className="font-bold text-[var(--accent-primary)]">بهترین اقدام بعدی: {asStr(nextBest.title)}</p>
              <p className="mt-1 text-[var(--text-secondary)]">{asStr(nextBest.why)}</p>
            </div>
          ) : null}
          {suggested.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {suggested.map((q, i) => (
                <Button key={i} size="sm" variant="outline" onClick={() => onAskQuestion(q)}>{q}</Button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function AiChatPanel() {
  const { tInput, template } = useWorkspace();
  const utils = trpc.useUtils();
  const [conversationId, setConversationId] = useState<number | undefined>(undefined);
  const [input, setInput] = useState("");
  const [degraded, setDegraded] = useState<AiDegradationLike | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const convsQ = trpc.ai.conversations.useQuery(tInput({}));
  const msgsQ = trpc.ai.messages.useQuery(tInput({ conversationId: conversationId ?? 0 }), { enabled: !!conversationId });

  const chatMut = trpc.ai.chat.useMutation({
    onSuccess: (res) => {
      if (isDegraded(res)) {
        setDegraded(res);
        return;
      }
      if (res.ok) {
        setConversationId(res.conversationId);
        setInput("");
        setDegraded(null);
        void utils.ai.conversations.invalidate();
        void utils.ai.messages.invalidate();
        void utils.ai.usage.invalidate();
        void utils.ai.status.invalidate();
      }
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgsQ.data, chatMut.isPending]);

  function send(text?: string) {
    const msg = (text ?? input).trim();
    if (msg.length < 2 || chatMut.isPending) return;
    if (!text) setInput("");
    setDegraded(null);
    chatMut.mutate(tInput({ message: msg, conversationId }));
  }

  const messages = msgsQ.data ?? [];
  const suggestions = template.aiSuggestedPrompts ?? [];

  return (
    <div className="space-y-4">
      <DailyBriefCard onAskQuestion={(q) => send(q)} />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="brand-card flex max-h-[560px] flex-col p-3">
          <Button
            variant="outline"
            className="mb-3 w-full"
            onClick={() => {
              setConversationId(undefined);
              setDegraded(null);
            }}
          >
            <Plus className="ml-1 h-4 w-4" /> گفت‌وگوی جدید
          </Button>
          <div className="space-y-1 overflow-y-auto">
            {(convsQ.data ?? []).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setConversationId(c.id);
                  setDegraded(null);
                }}
                className={`w-full rounded-xl px-3 py-2.5 text-right text-xs transition ${conversationId === c.id ? "bg-[var(--accent-soft)] font-bold text-[var(--accent-on-soft)]" : "hover:bg-[var(--bg-muted)]"}`}
              >
                <p className="truncate">{c.title}</p>
                <p className="mt-0.5 text-[10px] text-[var(--text-faint)]">{formatJalaliDateTime(c.updatedAt)}</p>
              </button>
            ))}
            {(convsQ.data ?? []).length === 0 ? <p className="px-2 py-4 text-center text-xs text-[var(--text-faint)]">گفت‌وگویی هنوز ساخته نشده است.</p> : null}
          </div>
        </div>

        <div className="brand-card flex min-h-[520px] flex-col p-4">
          <div className="flex-1 space-y-4 overflow-y-auto pb-4" style={{ maxHeight: 560 }}>
            {messages.length === 0 && !chatMut.isPending ? (
              <div className="py-8 text-center">
                <Bot className="mx-auto h-12 w-12 text-[var(--accent-primary)]" />
                <h3 className="mt-3 font-bold">دستیار هوشمند پارامیس آماده است</h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-6 text-[var(--text-secondary)]">
                  پاسخ‌ها بر اساس داده‌های واقعی همین سازمان و با احترام به مجوزهای نقش شما تولید می‌شوند. اطلاعات بالینی محرمانه از محاسبات AI حذف می‌شوند.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {suggestions.slice(0, 4).map((s, i) => (
                    <Button key={i} size="sm" variant="outline" onClick={() => send(s)}>{s}</Button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((m) => (
              <div key={m.id} className={`flex gap-2.5 ${m.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${m.role === "user" ? "bg-[var(--bg-muted)]" : "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]"}`}>
                  {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                </span>
                <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-7 ${m.role === "user" ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-muted)]"}`}>
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.role === "assistant" && asArr<ProposedAiAction>(m.proposedActions).length > 0 ? (
                    <div>
                      {asArr<ProposedAiAction>(m.proposedActions).map((act) => (
                        <ProposedActionCard key={act.id} messageId={m.id} action={act} onDone={() => void msgsQ.refetch()} />
                      ))}
                    </div>
                  ) : null}
                  {m.model ? <p className="mt-2 text-[10px] opacity-60" dir="ltr">{m.model}</p> : null}
                </div>
              </div>
            ))}

            {chatMut.isPending ? (
              <div className="flex items-center gap-2 text-xs text-[var(--text-faint)]">
                <RefreshCw className="h-4 w-4 animate-spin" /> دستیار در حال بررسی داده‌ها و تولید پاسخ…
              </div>
            ) : null}

            {degraded ? <AiDegradationCard data={degraded} onRetry={degraded.retryable ? () => send(input || undefined) : undefined} /> : null}
            <div ref={bottomRef} />
          </div>

          <form
            className="flex gap-2 border-t border-[var(--border-color)] pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="سؤال یا دستور خود را بنویسید… (مثلاً: وضعیت فروش این ماه چطور بود؟)" className="flex-1" />
            <Button type="submit" loading={chatMut.isPending} disabled={input.trim().length < 2}>
              <Send className="ml-1 h-4 w-4" /> ارسال
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

function CopilotPanel() {
  const { tInput, can } = useWorkspace();
  const utils = trpc.useUtils();
  const customersQ = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: can("crm.view") });
  const [customerId, setCustomerId] = useState("");
  const [goal, setGoal] = useState("");
  const [draftResult, setDraftResult] = useState<string | null>(null);
  const [insight, setInsight] = useState<Record<string, unknown> | null>(null);
  const [copilotDegraded, setCopilotDegraded] = useState<AiDegradationLike | null>(null);
  const [insightDegraded, setInsightDegraded] = useState<AiDegradationLike | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);

  const copilotMut = trpc.ai.salesCopilot.useMutation({
    onSuccess: (res) => {
      if (isDegraded(res)) {
        setCopilotDegraded(res);
        setDraftResult(null);
        return;
      }
      if (res.ok) {
        setDraftResult(res.draft);
        setCopilotDegraded(null);
        void utils.ai.usage.invalidate();
      }
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  async function runInsight(cid?: number) {
    setInsightLoading(true);
    setInsightDegraded(null);
    try {
      const res = await utils.ai.customerInsight.fetch(tInput({ customerId: cid }));
      if (isDegraded(res)) {
        setInsightDegraded(res);
      } else if (res.ok && res.insight) {
        setInsight(asRec(res.insight));
      }
      void utils.ai.usage.invalidate();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setInsightLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="brand-card space-y-4 p-4">
        <h3 className="font-bold">کاپایلوت فروش (پیشنهاد پیام و پیگیری مشتری)</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="مشتری">
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">انتخاب مشتری…</option>
              {(customersQ.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="هدف پیام (اختیاری)">
            <Input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="مثلاً معرفی خدمت جدید یا پیگیری معامله" />
          </Field>
        </div>
        <Button disabled={!customerId} loading={copilotMut.isPending} onClick={() => {
          setCopilotDegraded(null);
          copilotMut.mutate(tInput({ customerId: Number(customerId), goal: goal.trim() || undefined }));
        }}>
          <Sparkles className="ml-1 h-4 w-4" /> تولید پیش‌نویس پیام
        </Button>
        {copilotDegraded ? <AiDegradationCard data={copilotDegraded} /> : null}
        {draftResult ? (
          <div className="rounded-xl bg-[var(--bg-muted)] p-4">
            <p className="whitespace-pre-wrap text-sm leading-8">{draftResult}</p>
            <div className="mt-3"><SafeCopyButton text={draftResult} label="کپی پیش‌نویس پیام" /></div>
          </div>
        ) : null}
      </div>

      <div className="brand-card space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">تحلیل هوشمند سگمنت و ریسک ریزش مشتریان</h3>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={insightLoading} onClick={() => void runInsight(customerId ? Number(customerId) : undefined)}>
              {customerId ? "تحلیل مشتری انتخاب‌شده" : "تحلیل کلی مشتریان"}
            </Button>
          </div>
        </div>
        {insightLoading ? <PageLoading label="در حال تحلیل…" /> : null}
        {insightDegraded ? <AiDegradationCard data={insightDegraded} onRetry={() => void runInsight(customerId ? Number(customerId) : undefined)} /> : null}
        {insight && !insightLoading ? (
          <div className="space-y-3 text-sm">
            <p className="leading-7">{asStr(insight.segmentsSummary)}</p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--text-secondary)]">سطح ریسک ریزش:</span>
              <Badge tone={insight.churnRiskLevel === "high" ? "red" : insight.churnRiskLevel === "medium" ? "amber" : "green"}>
                {insight.churnRiskLevel === "high" ? "بالا" : insight.churnRiskLevel === "medium" ? "متوسط" : "کم"}
              </Badge>
            </div>
            {asArr<string>(insight.churnReasons).length > 0 ? (
              <div>
                <p className="text-xs font-bold text-[var(--text-secondary)]">علل احتمالی ریسک:</p>
                {asArr<string>(insight.churnReasons).map((r, i) => <p key={i} className="text-xs leading-6">• {r}</p>)}
              </div>
            ) : null}
            {asArr<string>(insight.recommendations).length > 0 ? (
              <div className="rounded-xl bg-[var(--accent-soft)] p-3 text-[var(--accent-on-soft)]">
                <p className="mb-1 text-xs font-bold">توصیه‌های عملیاتی:</p>
                {asArr<string>(insight.recommendations).map((r, i) => <p key={i} className="text-xs leading-6">• {r}</p>)}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MissionGeneratorPanel() {
  const { tInput, can, isPublicDemo } = useWorkspace();
  const utils = trpc.useUtils();
  const [goal, setGoal] = useState("");
  const [candidates, setCandidates] = useState<Array<{ title: string; description: string; kind: "daily" | "weekly" | "monthly" | "team" | "personal" | "industry"; metric: string; targetValue: number; xpReward: number; coinReward: number; unitLabel: string; rationale: string }>>([]);
  const [savedIdx, setSavedIdx] = useState<number[]>([]);
  const [degraded, setDegraded] = useState<AiDegradationLike | null>(null);

  const genMut = trpc.ai.generateMissions.useMutation({
    onSuccess: (res) => {
      if (isDegraded(res)) {
        setDegraded(res);
        setCandidates([]);
        return;
      }
      if (res.ok) {
        setCandidates(res.missions ?? []);
        setSavedIdx([]);
        setDegraded(null);
        void utils.ai.usage.invalidate();
      }
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const saveMut = trpc.gamification.createMission.useMutation({
    onSuccess: (res, vars) => {
      emitMutationResult(res);
      const idx = candidates.findIndex((c) => c.title === vars.title);
      if (idx >= 0) setSavedIdx((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
      toast.success("ماموریت در سازمان ذخیره شد.");
      void utils.gamification.overview.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const canSave = can("gamification.manage") && !isPublicDemo;

  return (
    <div className="brand-card space-y-4 p-4">
      <h3 className="font-bold">پیشنهاد ماموریت هوشمند با بازبینی انسانی</h3>
      <p className="text-xs leading-6 text-[var(--text-secondary)]">
        ماموریت‌های پیشنهادی ابتدا فقط پیش‌نمایش هستند و تا زمانی که مدیر آن‌ها را تأیید نکند در سازمان ذخیره نمی‌شوند. شاخص‌های خلاف ملاحظات اخلاقی صنعت (مثل تعداد تجویز دارو) پیشنهاد نمی‌شوند.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="هدف موردنظر تیم (مثلاً افزایش بازگشت مشتریان قدیمی در این هفته)" className="flex-1" />
        <Button loading={genMut.isPending} onClick={() => {
          setDegraded(null);
          genMut.mutate(tInput({ goal: goal.trim() || undefined }));
        }}>تولید پیشنهادها</Button>
      </div>
      {degraded ? <AiDegradationCard data={degraded} onRetry={() => genMut.mutate(tInput({ goal: goal.trim() || undefined }))} /> : null}

      <div className="space-y-3">
        {candidates.map((c, i) => (
          <div key={i} className="rounded-xl border border-[var(--border-color)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">{c.title}</p>
              <div className="flex gap-1.5">
                <Badge tone="amber">{toFaDigits(c.xpReward)} XP</Badge>
                <Badge tone="green">{toFaDigits(c.coinReward)} سکه</Badge>
              </div>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{c.description}</p>
            <p className="mt-2 text-xs text-[var(--text-faint)]">هدف: {toFaDigits(c.targetValue)} {c.unitLabel} • شاخص: {METRIC_LABELS[c.metric] || c.metric} • {c.rationale}</p>
            <div className="mt-3">
              {savedIdx.includes(i) ? (
                <Badge tone="green">ذخیره شد</Badge>
              ) : canSave ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saveMut.isPending}
                  onClick={() => {
                    const safeMetric = (METRIC_KEYS as readonly string[]).includes(c.metric) ? c.metric as (typeof METRIC_KEYS)[number] : "activities_logged";
                    const kind = (["daily", "weekly", "monthly", "team", "personal", "industry"] as const).includes(c.kind) ? c.kind : "weekly";
                    saveMut.mutate(
                      tInput({
                        title: c.title.slice(0, 200),
                        description: (c.description || c.rationale).slice(0, 1000),
                        kind,
                        metric: safeMetric,
                        targetValue: Math.min(10000, Math.max(1, Math.round(c.targetValue || 1))),
                        xpReward: Math.min(5000, Math.max(10, Math.round(c.xpReward || 100))),
                        coinReward: Math.min(2000, Math.max(0, Math.round(c.coinReward || 0))),
                        unitLabel: (c.unitLabel || "مورد").slice(0, 32),
                        isAiGenerated: true,
                      }),
                    );
                  }}
                >
                  ذخیره در ماموریت‌ها
                </Button>
              ) : (
                <span className="text-xs text-[var(--text-faint)]">برای ذخیره نیاز به مجوز مدیریت ماموریت در سازمان غیردمو است.</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkflowGeneratorPanel({ onSaved }: { onSaved: () => void }) {
  const { tInput, can } = useWorkspace();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [prompt, setPrompt] = useState("");
  const [draft, setDraft] = useState<{ name: string; description: string; triggerType: string; nodes: WorkflowNode[]; edges: WorkflowEdge[] } | null>(null);
  const [degraded, setDegraded] = useState<AiDegradationLike | null>(null);

  const genMut = trpc.ai.buildWorkflow.useMutation({
    onSuccess: (res) => {
      if (isDegraded(res)) {
        setDegraded(res);
        setDraft(null);
        return;
      }
      if (res.ok) {
        setDraft({
          name: res.name,
          description: res.description,
          triggerType: res.triggerType,
          nodes: res.nodes.map((n) => ({
            id: n.id,
            type: n.type as WorkflowNode["type"],
            label: n.label,
            position: n.position,
            config: { ...n.config },
          })),
          edges: asArr<WorkflowEdge>(res.edges),
        });
        setDegraded(null);
        void utils.ai.usage.invalidate();
      }
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const saveMut = trpc.automation.save.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("گردش‌کار به‌صورت غیرفعال ذخیره شد. برای بررسی نهایی و فعال‌سازی به صفحه اتوماسیون بروید.");
      void utils.automation.list.invalidate();
      onSaved();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="brand-card space-y-4 p-4">
      <h3 className="font-bold">طراحی گردش‌کار با هوش مصنوعی</h3>
      <p className="text-xs text-[var(--text-secondary)]">توضیح دهید چه فرآیندی را می‌خواهید خودکار کنید. خروجی همیشه به‌صورت غیرفعال ذخیره می‌شود تا انسان نهایتاً آن را بازبینی و فعال کند.</p>
      <Textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="مثلاً: وقتی مشتری ۴۵ روز خرید نکرده، برای مسئول پیگیری یک وظیفه بساز و اگر مبلغ خریدش بالای ۵ میلیون بود به او ۵۰ امتیاز وفاداری بده…" />
      <Button
        disabled={!can("automation.manage") || prompt.trim().length < 5}
        loading={genMut.isPending}
        onClick={() => {
          setDegraded(null);
          genMut.mutate(tInput({ prompt: prompt.trim() }));
        }}
      >
        <Workflow className="ml-1 h-4 w-4" /> طراحی پیش‌نویس گردش‌کار
      </Button>
      {!can("automation.manage") ? <p className="text-xs text-[var(--text-faint)]">ساخت گردش‌کار نیازمند مجوز مدیریت اتوماسیون است.</p> : null}
      {degraded ? <AiDegradationCard data={degraded} /> : null}

      {draft ? (
        <div className="space-y-3 rounded-xl border border-[var(--border-color)] p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="نام گردش‌کار"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="توضیح"><Input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
          </div>
          <p className="text-xs font-bold">گره‌های پیشنهادی ({toFaDigits(draft.nodes.length)} گره):</p>
          <div className="flex flex-wrap gap-2">
            {draft.nodes.map((n) => <Badge key={n.id} tone={n.type === "trigger" ? "green" : n.type === "condition" ? "amber" : "neutral"}>{n.label}</Badge>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              loading={saveMut.isPending}
              onClick={() => saveMut.mutate(tInput({
                name: draft.name || "گردش‌کار پیشنهادی",
                description: draft.description,
                triggerType: draft.triggerType,
                nodes: draft.nodes,
                edges: draft.edges,
                isActive: false,
              }))}
            >
              ذخیره غیرفعال برای بازبینی
            </Button>
            <Button variant="outline" onClick={() => navigate("/app/automation")}>رفتن به اتوماسیون‌ها</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AiView() {
  const { tInput, can } = useWorkspace();
  const statusQ = trpc.ai.status.useQuery(tInput({}));
  const usageQ = trpc.ai.usage.useQuery(tInput({}));

  const status = statusQ.data;
  const usage = usageQ.data;
  const aiReady = status?.permissionAllowed !== false;

  return (
    <div className="space-y-5">
      <PageHeader
        title="دستیار هوشمند پارامیس"
        description="همراه هوشمند متصل به داده‌های واقعی کسب‌وکار شما — با حفظ حریم خصوصی، مجوزهای نقش و بازبینی انسانی قبل از هر اقدام"
      />

      <div className="brand-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {statusQ.isLoading ? <span className="text-[var(--text-faint)]">در حال بررسی وضعیت سرویس…</span> : (
              <>
                <Badge tone={status?.permissionAllowed ? "green" : "red"}>{status?.permissionAllowed ? "مجوز AI فعال" : "عدم مجوز AI برای نقش شما"}</Badge>
                <Badge tone={status?.modelAvailable ? "green" : "amber"}>{status?.modelAvailable ? "مدل آماده پاسخ‌گویی" : "سرویس AI نیازمند پیکربندی / اعتبار سرور"}</Badge>
                <span className="text-[var(--text-secondary)]">مدل پیش‌فرض: {usage?.planName ? `طرح ${usage.planName}` : "پارامیس"}</span>
              </>
            )}
          </div>
          {usage ? (
            <div className="w-full max-w-xs">
              <div className="mb-1 flex justify-between text-xs text-[var(--text-secondary)]">
                <span>مصرف ماهانه سازمان</span>
                <span>{toFaDigits(usage.used)} از {toFaDigits(usage.limit)} فراخوانی</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                <div className="h-full bg-[var(--accent-primary)]" style={{ width: `${Math.min(100, (usage.used / Math.max(1, usage.limit)) * 100)}%` }} />
              </div>
            </div>
          ) : null}
        </div>
        {status?.errorCode ? <p className="mt-2 text-xs text-[var(--accent-primary)]">کد وضعیت سرویس: {status.errorCode}</p> : null}
        {!aiReady ? <p className="mt-2 text-xs text-[var(--text-secondary)]">نقش فعلی شما مجوز استفاده از AI (`ai.use`) را ندارد.</p> : null}
      </div>

      <AiTabsBody canAi={can("ai.use")} canWorkflow={can("automation.manage")} />
    </div>
  );
}

function AiTabsBody({ canAi, canWorkflow }: { canAi: boolean; canWorkflow: boolean }) {
  const [tab, setTab] = useState(canAi ? "chat" : "copilot");
  const items = [
    ...(canAi ? [{ key: "chat", label: "گفت‌وگو و بریف روزانه" }] : []),
    { key: "copilot", label: "کاپایلوت و تحلیل مشتری" },
    ...(canAi ? [{ key: "missions", label: "تولید ماموریت" }] : []),
    ...(canWorkflow ? [{ key: "workflow", label: "تولید گردش‌کار" }] : []),
  ];
  return (
    <div className="space-y-4">
      <Tabs items={items} value={tab} onChange={setTab} />
      {tab === "chat" && canAi ? <AiChatPanel /> : null}
      {tab === "copilot" ? <CopilotPanel /> : null}
      {tab === "missions" && canAi ? <MissionGeneratorPanel /> : null}
      {tab === "workflow" && canWorkflow ? <WorkflowGeneratorPanel onSaved={() => setTab("workflow")} /> : null}
    </div>
  );
}


const TRIGGER_TYPES: { value: string; label: string }[] = [
  { value: "lead_created", label: "ثبت سرنخ جدید" },
  { value: "customer_added", label: "افزودن مشتری جدید" },
  { value: "order_created", label: "ثبت سفارش جدید" },
  { value: "order_completed", label: "تکمیل سفارش" },
  { value: "booking_completed", label: "تکمیل نوبت / رزرو" },
  { value: "deal_won", label: "برنده شدن معامله" },
  { value: "task_completed", label: "انجام وظیفه" },
  { value: "project_completed", label: "تکمیل پروژه / پرونده" },
  { value: "customer_inactive", label: "زمان‌بندی: مشتری غیرفعال‌شده" },
  { value: "contract_expiring", label: "زمان‌بندی: نزدیک انقضای قرارداد" },
  { value: "appointment_upcoming", label: "زمان‌بندی: نزدیک نوبت بعدی" },
];

const NODE_TYPE_LABELS: Record<WorkflowNode["type"], string> = {
  trigger: "محرک / شروع",
  condition: "شرط",
  branch: "تصمیم / شاخه",
  action: "اقدام",
  delay: "تأخیر زمانی",
  approval: "تأیید انسانی",
  notification: "اعلان",
  webhook: "وب‌هوک",
};

const ACTION_TYPE_OPTIONS = [
  { value: "create_task", label: "ساخت وظیفه" },
  { value: "create_mission", label: "ساخت ماموریت شخصی" },
  { value: "update_customer", label: "تغییر سگمنت مشتری" },
  { value: "add_loyalty", label: "افزودن امتیاز وفاداری" },
  { value: "send_message", label: "ارسال پیام / اعلان" },
  { value: "webhook", label: "ارسال وب‌هوک HTTP" },
];

const RUN_STATUS_LABELS: Record<string, string> = {
  completed: "تکمیل شده",
  failed: "ناموفق",
  waiting: "در انتظار زمان‌بندی",
  pending_approval: "منتظر تأیید",
  running: "در حال اجرا",
  rejected: "رد شده",
};

const STEP_STATUS_LABELS: Record<string, string> = {
  ok: "موفق",
  skipped: "عبور کرد",
  waiting: "در انتظار",
  error: "خطا",
};

function StepsLogList({ steps }: { steps: unknown }) {
  const list = asArr<Record<string, unknown>>(steps);
  if (list.length === 0) return <p className="text-xs text-[var(--text-faint)]">مرحله‌ای ثبت نشده است.</p>;
  return (
    <ol className="space-y-2">
      {list.map((s, i) => (
        <li key={i} className="rounded-lg bg-[var(--bg-muted)] p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">{asStr(s.label, `مرحله ${i + 1}`)}</span>
            <div className="flex items-center gap-2">
              <Badge tone={s.status === "ok" ? "green" : s.status === "error" ? "red" : "amber"}>{STEP_STATUS_LABELS[asStr(s.status)] || asStr(s.status)}</Badge>
              {s.at ? <span className="text-[10px] text-[var(--text-faint)]">{formatJalaliDateTime(asStr(s.at))}</span> : null}
            </div>
          </div>
          {s.detail ? <p className="mt-1 leading-6 text-[var(--text-secondary)]">{asStr(s.detail)}</p> : null}
        </li>
      ))}
    </ol>
  );
}

function RunHistoryPanel({ filterWorkflowId }: { filterWorkflowId?: number }) {
  const { tInput, can } = useWorkspace();
  const utils = trpc.useUtils();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const runsQ = trpc.automation.runs.useQuery(tInput({ workflowId: filterWorkflowId }), { enabled: true });

  const approveMut = trpc.automation.approveRun.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("نتیجه بررسی مرحله تأیید ثبت شد.");
      void utils.automation.runs.invalidate();
      void utils.automation.list.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const retryMut = trpc.automation.retryRun.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("اجرای مجدد انجام شد.");
      void utils.automation.runs.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  if (runsQ.isLoading) return <PageLoading />;
  if (runsQ.isError) return queryErrorView(runsQ.error, () => void runsQ.refetch());
  const rows = runsQ.data ?? [];
  if (rows.length === 0) return <div className="brand-card p-6 text-center text-sm text-[var(--text-faint)]">هنوز اجرایی برای گردش‌کارها ثبت نشده است.</div>;

  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.id} className="brand-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-sm">{r.workflowName}</span>
              <StatusBadge status={r.status} label={RUN_STATUS_LABELS[r.status] || r.status} />
              {r.isTest ? <Badge tone="blue">اجرای آزمایشی</Badge> : null}
              <span className="text-[var(--text-faint)]">{TRIGGER_TYPES.find((t) => t.value === r.triggerType)?.label || r.triggerType}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[var(--text-faint)]">{formatJalaliDateTime(r.createdAt)} • {toFaDigits(r.durationMs || 0)}ms</span>
              <Button size="sm" variant="ghost" onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}>
                {expandedId === r.id ? "بستن مراحل" : "مشاهده مراحل"}
              </Button>
              {can("automation.manage") && r.status === "pending_approval" ? (
                <>
                  <Button size="sm" disabled={approveMut.isPending} onClick={() => approveMut.mutate(tInput({ runId: r.id, approve: true }))}>تأیید</Button>
                  <Button size="sm" variant="outline" disabled={approveMut.isPending} onClick={() => approveMut.mutate(tInput({ runId: r.id, approve: false }))}>رد</Button>
                </>
              ) : null}
              {can("automation.manage") && r.status === "failed" ? (
                <Button size="sm" variant="outline" loading={retryMut.isPending} onClick={() => retryMut.mutate(tInput({ runId: r.id }))}>تلاش مجدد</Button>
              ) : null}
            </div>
          </div>
          {r.error ? <p className="mt-2 rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">{r.error}</p> : null}
          {expandedId === r.id ? (
            <div className="mt-3 border-t border-[var(--border-color)] pt-3">
              <StepsLogList steps={r.stepsLog} />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function WorkflowBuilderModal({
  open,
  onClose,
  initial,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial: { id?: number; name: string; description: string | null; triggerType: string; isActive: boolean; nodes: WorkflowNode[]; edges: WorkflowEdge[] } | null;
  onSaved: () => void;
}) {
  const { tInput, membersDirectory, template, isPublicDemo } = useWorkspace();
  const utils = trpc.useUtils();

  const [wfId, setWfId] = useState<number | undefined>(undefined);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [triggerType, setTriggerType] = useState("customer_added");
  const [isActive, setIsActive] = useState(false);
  const [nodes, setNodes] = useState<WorkflowNode[]>([]);
  const [edges, setEdges] = useState<WorkflowEdge[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [connectFrom, setConnectFrom] = useState("");
  const [connectTo, setConnectTo] = useState("");
  const [connectBranch, setConnectBranch] = useState<"none" | "true" | "false">("none");
  const [targetTrue, setTargetTrue] = useState("");
  const [targetFalse, setTargetFalse] = useState("");

  const [sampleValue, setSampleValue] = useState(7500000);
  const [sampleDaysSince, setSampleDaysSince] = useState(42);
  const [sampleDaysLeft, setSampleDaysLeft] = useState(9);
  const [sampleCustomerName, setSampleCustomerName] = useState("مشتری آزمایشی پارامیس");
  const [fastForward, setFastForward] = useState(true);
  const [testResult, setTestResult] = useState<RunTestResult | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setWfId(initial.id);
      setName(initial.name);
      setDescription(initial.description || "");
      setTriggerType(initial.triggerType);
      setIsActive(initial.isActive);
      setNodes(initial.nodes.map((n) => ({ ...n, position: { ...n.position }, config: { ...n.config } })));
      setEdges(initial.edges.map((e) => ({ ...e })));
      setSelectedId(initial.nodes[0]?.id ?? null);
      setConnectFrom(initial.nodes[0]?.id ?? "");
      setConnectTo(initial.nodes[1]?.id ?? "");
    } else {
      const n1: WorkflowNode = { id: "trg_start", type: "trigger", label: "شروع گردش‌کار", position: { x: 40, y: 60 }, config: {} };
      const n2: WorkflowNode = { id: "act_first", type: "action", label: "ساخت وظیفه پیگیری", position: { x: 330, y: 60 }, config: { actionType: "create_task", taskTitle: "پیگیری خودکار برای {{customerName}}", taskPriority: "medium" } };
      setWfId(undefined);
      setName("");
      setDescription("");
      setTriggerType("customer_added");
      setIsActive(false);
      setNodes([n1, n2]);
      setEdges([{ id: "e1", from: "trg_start", to: "act_first" }]);
      setSelectedId("act_first");
      setConnectFrom("act_first");
      setConnectTo("trg_start");
    }
    setTargetTrue("");
    setTargetFalse("");
    setTestResult(null);
    setTesting(false);
  }, [open, initial]);

  const saveMut = trpc.automation.save.useMutation();
  const testMut = trpc.automation.runTest.useMutation();

  const selected = nodes.find((n) => n.id === selectedId) ?? null;

  function updateSelectedConfig(patch: Partial<WorkflowNode["config"]>) {
    if (!selectedId) return;
    setNodes((prev) => prev.map((n) => (n.id === selectedId ? { ...n, config: { ...n.config, ...patch } } : n)));
  }

  function updateSelectedLabel(label: string) {
    if (!selectedId) return;
    setNodes((prev) => prev.map((n) => (n.id === selectedId ? { ...n, label } : n)));
  }

  function moveSelected(dx: number, dy: number) {
    if (!selectedId) return;
    setNodes((prev) => prev.map((n) => (n.id === selectedId ? { ...n, position: { x: Math.max(10, n.position.x + dx), y: Math.max(10, n.position.y + dy) } } : n)));
  }

  function addNode(type: WorkflowNode["type"]) {
    const id = `n_${crypto.randomUUID().slice(0, 8)}`;
    const idx = nodes.length;
    const defaultAction = type === "action" ? "create_task" : undefined;
    const node: WorkflowNode = {
      id,
      type,
      label: NODE_TYPE_LABELS[type] + " جدید",
      position: { x: 40 + (idx % 4) * 275, y: 210 + Math.floor(idx / 4) * 150 },
      config: defaultAction ? { actionType: defaultAction, taskTitle: "وظیفه خودکار برای {{customerName}}" } : type === "condition" ? { field: "value", operator: "gte", value: 1000000 } : type === "delay" ? { delayMinutes: 60 } : {},
    };
    setNodes((prev) => [...prev, node]);
    if (selectedId && type !== "trigger") {
      const newEdge: WorkflowEdge = { id: `e_${crypto.randomUUID().slice(0, 8)}`, from: selectedId, to: id };
      setEdges((prev) => [...prev, newEdge]);
    }
    setSelectedId(id);
  }

  function deleteSelected() {
    if (!selected) return;
    if (selected.type === "trigger" && nodes.filter((n) => n.type === "trigger").length === 1) {
      toast.error("گره شروع (Trigger) قابل حذف نیست؛ برای اعتبار گردش‌کار باید حداقل یک گره شروع وجود داشته باشد.");
      return;
    }
    setNodes((prev) => prev.filter((n) => n.id !== selected.id));
    setEdges((prev) => prev.filter((e) => e.from !== selected.id && e.to !== selected.id));
    setSelectedId(null);
  }

  function addManualEdge(fromId: string, toId: string, branch: "none" | "true" | "false") {
    if (!fromId || !toId) return toast.error("گره مبدأ و مقصد را انتخاب کنید.");
    if (fromId === toId) return toast.error("اتصال گره به خودش مجاز نیست.");
    const b = branch === "none" ? undefined : branch;
    setEdges((prev) => [
      ...prev.filter((e) => !(e.from === fromId && e.to === toId && e.branch === b)),
      { id: `e_${crypto.randomUUID().slice(0, 8)}`, from: fromId, to: toId, branch: b },
    ]);
    toast.success("اتصال اضافه شد.");
  }

  async function saveWorkflow(showToast = true): Promise<number | null> {
    if (name.trim().length < 2) {
      toast.error("نام گردش‌کار باید حداقل ۲ حرف باشد.");
      return null;
    }
    if (nodes.length === 0 || !nodes.some((n) => n.type === "trigger")) {
      toast.error("گردش‌کار باید حداقل یک گره شروع داشته باشد.");
      return null;
    }
    const cleanNodes: WorkflowNode[] = nodes.map((n) => {
      if ((n.type === "webhook" || n.config.actionType === "webhook") && !String(n.config.webhookUrl || "").trim()) {
        return n;
      }
      return n;
    });
    try {
      const res = await saveMut.mutateAsync(
        tInput({
          workflowId: wfId,
          name: name.trim(),
          description: description.trim(),
          triggerType,
          nodes: cleanNodes,
          edges: edges.map((e) => ({ id: e.id, from: e.from, to: e.to, ...(e.branch ? { branch: e.branch } : {}) })),
          isActive: isPublicDemo ? false : isActive,
        }),
      );
      setWfId(res.id);
      emitMutationResult(res);
      if (showToast) toast.success(`گردش‌کار ذخیره شد (نسخه ${toFaDigits(res.version)}).`);
      onSaved();
      void utils.automation.list.invalidate();
      void utils.automation.runs.invalidate();
      return res.id;
    } catch (e) {
      toast.error(friendlyError(e));
      return null;
    }
  }

  async function runTest() {
    setTesting(true);
    try {
      const id = await saveWorkflow(false);
      if (!id) return;
      const res = await testMut.mutateAsync(
        tInput({
          workflowId: id,
          samplePayload: {
            value: sampleValue,
            daysSinceVisit: sampleDaysSince,
            daysLeft: sampleDaysLeft,
            customerName: sampleCustomerName,
          },
          fastForwardDelays: fastForward,
        }),
      );
      setTestResult(res);
      void utils.automation.runs.invalidate();
      toast.success(res.status === "completed" ? "اجرای آزمایشی با موفقیت کامل شد." : `اجرای آزمایشی با وضعیت «${RUN_STATUS_LABELS[res.status] || res.status}» پایان یافت.`);
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setTesting(false);
    }
  }

  const nodeLabel = (id: string) => nodes.find((n) => n.id === id)?.label || id;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={wfId ? `ویرایش گردش‌کار: ${initial?.name || ""}` : "ساخت گردش‌کار جدید"}
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[var(--text-faint)]">{isPublicDemo ? "در دموی عمومی گردش‌کارها فقط به‌صورت آزمایشی و غیرفعال ذخیره می‌شوند." : "با دکمه «اجرای آزمایشی»، نسخه فعلی ابتدا ذخیره و سپس تست می‌شود."}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onClose}>بستن</Button>
            <Button variant="secondary" loading={testing || saveMut.isPending} onClick={() => void runTest()}><Play className="ml-1 h-4 w-4" /> اجرای آزمایشی</Button>
            <Button loading={saveMut.isPending} onClick={() => void saveWorkflow(true)}><Save className="ml-1 h-4 w-4" /> ذخیره گردش‌کار</Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="نام گردش‌کار" required className="lg:col-span-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً پیگیری مشتریان غیرفعال" />
          </Field>
          <Field label="نوع محرک">
            <Select
              value={triggerType}
              onChange={(e) => {
                const v = e.target.value;
                setTriggerType(v);
                setNodes((prev) => prev.map((n) => (n.type === "trigger" ? { ...n, label: `محرک: ${TRIGGER_TYPES.find((t) => t.value === v)?.label || v}` } : n)));
              }}
            >
              {TRIGGER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </Field>
          <div className="flex items-end pb-1">
            <Toggle checked={isActive} onChange={setIsActive} disabled={isPublicDemo} label={isActive ? "فعال بعد از ذخیره" : "غیرفعال (پیش‌فرض)"} />
          </div>
        </div>
        <Field label="توضیح کوتاه">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="این گردش‌کار چه کاری انجام می‌دهد؟" />
        </Field>

        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-muted)] p-2.5">
          <span className="ml-1 text-xs font-bold text-[var(--text-secondary)]">افزودن گره:</span>
          {(["condition", "action", "delay", "approval", "notification", "webhook"] as WorkflowNode["type"][]).map((t) => (
            <Button key={t} size="sm" variant="outline" onClick={() => addNode(t)}>
              <Plus className="ml-1 h-3.5 w-3.5" /> {NODE_TYPE_LABELS[t]}
            </Button>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
          <div>
            <div className="workflow-canvas overflow-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)]" dir="ltr" style={{ height: 420 }}>
              <div className="relative" style={{ width: 1450, height: 850 }}>
                <svg className="pointer-events-none absolute inset-0" width={1450} height={850}>
                  <defs>
                    <marker id="arrow-normal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" fill="#8A8175" />
                    </marker>
                    <marker id="arrow-true" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" fill="#15803D" />
                    </marker>
                    <marker id="arrow-false" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" fill="#B91C1C" />
                    </marker>
                  </defs>
                  {edges.map((e) => {
                    const from = nodes.find((n) => n.id === e.from);
                    const to = nodes.find((n) => n.id === e.to);
                    if (!from || !to) return null;
                    const x1 = from.position.x + 220;
                    const y1 = from.position.y + 42;
                    const x2 = to.position.x;
                    const y2 = to.position.y + 42;
                    const color = e.branch === "true" ? "#15803D" : e.branch === "false" ? "#B91C1C" : "#8A8175";
                    const mx = (x1 + x2) / 2;
                    const my = (y1 + y2) / 2 - 8;
                    return (
                      <g key={e.id}>
                        <path
                          d={`M ${x1} ${y1} C ${x1 + 60} ${y1}, ${x2 - 60} ${y2}, ${x2} ${y2}`}
                          fill="none"
                          stroke={color}
                          strokeWidth={2}
                          strokeDasharray={e.branch ? "5 4" : undefined}
                          markerEnd={`url(#${e.branch === "true" ? "arrow-true" : e.branch === "false" ? "arrow-false" : "arrow-normal"})`}
                        />
                        {e.branch ? (
                          <text x={mx} y={my} textAnchor="middle" fontSize={12} fill={color} fontWeight="bold">{e.branch === "true" ? "درست" : "غلط"}</text>
                        ) : null}
                      </g>
                    );
                  })}
                </svg>
                {nodes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    dir="rtl"
                    onClick={() => {
                      setSelectedId(n.id);
                      setConnectFrom(n.id);
                    }}
                    style={{ left: n.position.x, top: n.position.y }}
                    className={`absolute w-[220px] rounded-xl border bg-[var(--bg-surface)] p-3 text-right shadow-sm transition ${selectedId === n.id ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/40" : "border-[var(--border-color)]"}`}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className={`rounded px-1.5 py-0.5 font-bold ${n.type === "trigger" ? "bg-[var(--success-soft)] text-[var(--success)]" : n.type === "condition" || n.type === "branch" ? "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]" : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"}`}>
                        {NODE_TYPE_LABELS[n.type]}
                      </span>
                      <span className="font-mono text-[var(--text-faint)]">#{n.id.slice(0, 8)}</span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-bold">{n.label}</p>
                    {n.type === "condition" || n.type === "branch" ? (
                      <p className="mt-1 truncate text-[10px] text-[var(--text-faint)]">{String(n.config.field || "value")} {String(n.config.operator || "eq")} {String(n.config.value ?? "")}</p>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-[var(--border-color)] p-3">
              <p className="mb-2 text-xs font-bold">اتصالات گراف ({toFaDigits(edges.length)} اتصال)</p>
              <div className="grid gap-2 sm:grid-cols-4">
                <Select value={connectFrom} onChange={(e) => setConnectFrom(e.target.value)}>
                  <option value="">از گره…</option>
                  {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                </Select>
                <Select value={connectTo} onChange={(e) => setConnectTo(e.target.value)}>
                  <option value="">به گره…</option>
                  {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                </Select>
                <Select value={connectBranch} onChange={(e) => setConnectBranch(e.target.value as typeof connectBranch)}>
                  <option value="none">اتصال عادی</option>
                  <option value="true">شاخه درست (True)</option>
                  <option value="false">شاخه غلط (False)</option>
                </Select>
                <Button size="sm" variant="outline" onClick={() => addManualEdge(connectFrom, connectTo, connectBranch)}>افزودن اتصال</Button>
              </div>
              <div className="mt-2 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                {edges.map((e) => (
                  <span key={e.id} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-muted)] px-2 py-1 text-[11px]">
                    {nodeLabel(e.from)} → {nodeLabel(e.to)}
                    {e.branch === "true" ? <b className="text-[var(--success)]">(درست)</b> : e.branch === "false" ? <b className="text-[var(--danger)]">(غلط)</b> : null}
                    <button type="button" onClick={() => setEdges((prev) => prev.filter((x) => x.id !== e.id))} className="p-1 text-[var(--danger)]" aria-label="حذف اتصال">×</button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="brand-card space-y-3 p-4">
            <h4 className="text-sm font-bold">بازرس گره انتخاب‌شده</h4>
            {!selected ? (
              <p className="text-xs text-[var(--text-faint)]">یک گره را روی بوم کلیک کنید تا تنظیمات آن را ویرایش کنید.</p>
            ) : (
              <>
                <Field label="عنوان گره">
                  <Input value={selected.label} onChange={(e) => updateSelectedLabel(e.target.value)} />
                </Field>
                <div>
                  <p className="mb-1 text-xs text-[var(--text-secondary)]">جابه‌جایی دقیق گره روی بوم</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    <span />
                    <Button size="sm" variant="outline" onClick={() => moveSelected(0, -30)} aria-label="حرکت به بالا"><ArrowUp className="h-4 w-4" /></Button>
                    <span />
                    <Button size="sm" variant="outline" onClick={() => moveSelected(-30, 0)} aria-label="حرکت به چپ"><ArrowLeft className="h-4 w-4" /></Button>
                    <Button size="sm" variant="outline" onClick={() => moveSelected(0, 30)} aria-label="حرکت به پایین"><ArrowDown className="h-4 w-4" /></Button>
                    <Button size="sm" variant="outline" onClick={() => moveSelected(30, 0)} aria-label="حرکت به راست"><ArrowRight className="h-4 w-4" /></Button>
                  </div>
                </div>

                {selected.type === "condition" || selected.type === "branch" ? (
                  <div className="space-y-3 border-t border-[var(--border-color)] pt-3">
                    <Field label="فیلد داده">
                      <Select value={String(selected.config.field || "value")} onChange={(e) => updateSelectedConfig({ field: e.target.value })}>
                        <option value="value">مبلغ / مقدار عددی (value)</option>
                        <option value="daysSinceVisit">روزهای گذشته از آخرین بازدید (daysSinceVisit)</option>
                        <option value="daysLeft">روزهای باقی‌مانده (daysLeft)</option>
                        <option value="customerName">نام مشتری (customerName)</option>
                        <option value="customerPhone">شماره موبایل (customerPhone)</option>
                      </Select>
                    </Field>
                    <Field label="عملگر مقایسه">
                      <Select
                        value={String(selected.config.operator || "eq")}
                        onChange={(e) => updateSelectedConfig({ operator: e.target.value as NonNullable<WorkflowNode["config"]["operator"]> })}
                      >
                        <option value="eq">برابر است</option>
                        <option value="neq">برابر نیست</option>
                        <option value="gt">بزرگ‌تر از</option>
                        <option value="gte">بزرگ‌تر یا مساوی</option>
                        <option value="lt">کوچک‌تر از</option>
                        <option value="lte">کوچک‌تر یا مساوی</option>
                        <option value="contains">شامل متن باشد</option>
                      </Select>
                    </Field>
                    <Field label="مقدار مقایسه">
                      <Input value={String(selected.config.value ?? "")} onChange={(e) => updateSelectedConfig({ value: e.target.value })} />
                    </Field>
                    <div className="space-y-2 rounded-xl bg-[var(--bg-muted)] p-2.5">
                      <p className="text-xs font-bold">شاخه‌های درست و غلط</p>
                      <div className="flex gap-1.5">
                        <Select value={targetTrue} onChange={(e) => setTargetTrue(e.target.value)} className="flex-1 text-xs">
                          <option value="">گره مقصد شاخه درست…</option>
                          {nodes.filter((n) => n.id !== selected.id).map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                        </Select>
                        <Button size="sm" disabled={!targetTrue} onClick={() => {
                          setEdges((prev) => [...prev.filter((e) => !(e.from === selected.id && e.branch === "true")), { id: `et_${crypto.randomUUID().slice(0, 6)}`, from: selected.id, to: targetTrue, branch: "true" }]);
                          toast.success("مسیر «درست» متصل شد.");
                        }}>درست</Button>
                      </div>
                      <div className="flex gap-1.5">
                        <Select value={targetFalse} onChange={(e) => setTargetFalse(e.target.value)} className="flex-1 text-xs">
                          <option value="">گره مقصد شاخه غلط…</option>
                          {nodes.filter((n) => n.id !== selected.id).map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                        </Select>
                        <Button size="sm" variant="outline" disabled={!targetFalse} onClick={() => {
                          setEdges((prev) => [...prev.filter((e) => !(e.from === selected.id && e.branch === "false")), { id: `ef_${crypto.randomUUID().slice(0, 6)}`, from: selected.id, to: targetFalse, branch: "false" }]);
                          toast.success("مسیر «غلط» متصل شد.");
                        }}>غلط</Button>
                      </div>
                    </div>
                  </div>
                ) : null}

                {selected.type === "action" ? (
                  <div className="space-y-3 border-t border-[var(--border-color)] pt-3">
                    <Field label="نوع اقدام">
                      <Select value={String(selected.config.actionType || "create_task")} onChange={(e) => updateSelectedConfig({ actionType: e.target.value })}>
                        {ACTION_TYPE_OPTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                      </Select>
                    </Field>
                    {(selected.config.actionType || "create_task") === "create_task" ? (
                      <>
                        <Field label="عنوان وظیفه">
                          <Input value={String(selected.config.taskTitle || "")} onChange={(e) => updateSelectedConfig({ taskTitle: e.target.value })} placeholder="مثلاً تماس با {{customerName}}" />
                        </Field>
                        <Field label="اولویت وظیفه">
                          <Select value={String(selected.config.taskPriority || "medium")} onChange={(e) => updateSelectedConfig({ taskPriority: e.target.value })}>
                            <option value="low">کم</option>
                            <option value="medium">متوسط</option>
                            <option value="high">بالا</option>
                            <option value="urgent">فوری</option>
                          </Select>
                        </Field>
                        <Field label="محول به عضو">
                          <Select value={selected.config.assigneeMemberId ? String(selected.config.assigneeMemberId) : ""} onChange={(e) => updateSelectedConfig({ assigneeMemberId: e.target.value ? Number(e.target.value) : undefined })}>
                            <option value="">مسئول رویداد / پیش‌فرض</option>
                            {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
                          </Select>
                        </Field>
                      </>
                    ) : null}
                    {selected.config.actionType === "create_mission" ? (
                      <>
                        <Field label="عنوان ماموریت">
                          <Input value={String(selected.config.missionTitle || "")} onChange={(e) => updateSelectedConfig({ missionTitle: e.target.value })} />
                        </Field>
                        <Field label="شاخص ماموریت">
                          <Select value={String(selected.config.missionMetric || "activities_logged")} onChange={(e) => updateSelectedConfig({ missionMetric: e.target.value })}>
                            {METRIC_KEYS.filter((m) => !(template.prohibitedMetrics ?? []).includes(m)).map((m) => <option key={m} value={m}>{METRIC_LABELS[m] || m}</option>)}
                          </Select>
                        </Field>
                        <div className="grid grid-cols-2 gap-2">
                          <Field label="هدف"><Input type="number" min={1} value={asNum(selected.config.missionTarget, 5)} onChange={(e) => updateSelectedConfig({ missionTarget: Number(e.target.value) })} /></Field>
                          <Field label="پاداش XP"><Input type="number" min={10} value={asNum(selected.config.missionReward, 100)} onChange={(e) => updateSelectedConfig({ missionReward: Number(e.target.value) })} /></Field>
                        </div>
                      </>
                    ) : null}
                    {selected.config.actionType === "update_customer" ? (
                      <Field label="سگمنت جدید مشتری">
                        <Select value={String(selected.config.targetSegment || "loyal")} onChange={(e) => updateSelectedConfig({ targetSegment: e.target.value })}>
                          {Object.entries(SEGMENT_LABELS).filter(([k]) => k !== "all").map(([k, v]) => <option key={k} value={k}>{String(v)}</option>)}
                        </Select>
                      </Field>
                    ) : null}
                    {selected.config.actionType === "add_loyalty" ? (
                      <Field label="امتیاز وفاداری افزایشی">
                        <Input type="number" value={asNum(selected.config.pointsDelta, 50)} onChange={(e) => updateSelectedConfig({ pointsDelta: Number(e.target.value) })} />
                      </Field>
                    ) : null}
                    {selected.config.actionType === "send_message" ? (
                      <>
                        <Field label="کانال">
                          <Select value={String(selected.config.channel || "internal")} onChange={(e) => updateSelectedConfig({ channel: e.target.value })}>
                            <option value="internal">اعلان داخلی</option>
                            <option value="sms">پیامک</option>
                            <option value="telegram">تلگرام</option>
                            <option value="email">ایمیل</option>
                          </Select>
                        </Field>
                        <Field label="گیرنده (اختیاری)">
                          <Input value={String(selected.config.recipient || "")} onChange={(e) => updateSelectedConfig({ recipient: e.target.value })} />
                        </Field>
                      </>
                    ) : null}
                    {selected.config.actionType === "webhook" ? (
                      <Field label="نشانی وب‌هوک امن (HTTPS عمومی)" hint="به دلیل امنیت سرور، آدرس‌های localhost و IP خصوصی مجاز نیستند.">
                        <Input dir="ltr" value={String(selected.config.webhookUrl || "")} onChange={(e) => updateSelectedConfig({ webhookUrl: e.target.value })} placeholder="https://example.com/webhook" />
                      </Field>
                    ) : null}
                    <Field label="متن پیام / توضیح (پشتیبانی از {{customerName}})">
                      <Textarea rows={2} value={String(selected.config.message || "")} onChange={(e) => updateSelectedConfig({ message: e.target.value })} />
                    </Field>
                  </div>
                ) : null}

                {selected.type === "webhook" ? (
                  <Field label="نشانی وب‌هوک" className="border-t border-[var(--border-color)] pt-3">
                    <Input dir="ltr" value={String(selected.config.webhookUrl || "")} onChange={(e) => updateSelectedConfig({ webhookUrl: e.target.value })} placeholder="https://example.com/hook" />
                  </Field>
                ) : null}

                {selected.type === "delay" ? (
                  <Field label="مدت انتظار (دقیقه)" className="border-t border-[var(--border-color)] pt-3" hint="در اجرای آزمایشی با گزینه رد کردن تأخیر، انتظار واقعی اعمال نمی‌شود.">
                    <Input type="number" min={1} value={asNum(selected.config.delayMinutes, 60)} onChange={(e) => updateSelectedConfig({ delayMinutes: Number(e.target.value) })} />
                  </Field>
                ) : null}

                {(selected.type === "approval" || selected.type === "notification") ? (
                  <Field label={selected.type === "approval" ? "توضیح مرحله تأیید" : "متن اعلان"} className="border-t border-[var(--border-color)] pt-3">
                    <Textarea rows={2} value={String(selected.config.message || "")} onChange={(e) => updateSelectedConfig({ message: e.target.value })} />
                  </Field>
                ) : null}

                <Button variant="danger" size="sm" className="w-full" onClick={deleteSelected}>
                  <Trash2 className="ml-1 h-4 w-4" /> حذف این گره
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-color)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 text-sm font-bold"><Zap className="h-4 w-4 text-[var(--accent-primary)]" /> داده‌های ورودی آزمایشی</h4>
            <Toggle checked={fastForward} onChange={setFastForward} label="رد کردن زمان انتظار (تست سریع)" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="مقدار عددی (value)"><Input type="number" value={sampleValue} onChange={(e) => setSampleValue(Number(e.target.value))} /></Field>
            <Field label="روز از آخرین بازدید"><Input type="number" value={sampleDaysSince} onChange={(e) => setSampleDaysSince(Number(e.target.value))} /></Field>
            <Field label="روز باقی‌مانده"><Input type="number" value={sampleDaysLeft} onChange={(e) => setSampleDaysLeft(Number(e.target.value))} /></Field>
            <Field label="نام مشتری نمونه"><Input value={sampleCustomerName} onChange={(e) => setSampleCustomerName(e.target.value)} /></Field>
          </div>

          {testResult ? (
            <div className="mt-4 space-y-2 rounded-xl bg-[var(--bg-muted)] p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold">نتیجه آخرین تست:</span>
                <StatusBadge status={testResult.status} label={RUN_STATUS_LABELS[testResult.status] || testResult.status} />
                <span className="text-[var(--text-faint)]">{toFaDigits(testResult.durationMs || 0)} میلی‌ثانیه • شناسه اجرا: {toFaDigits(testResult.runId)}</span>
              </div>
              {testResult.error ? <p className="text-xs text-[var(--danger)]">{testResult.error}</p> : null}
              <StepsLogList steps={testResult.steps} />
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

export function AutomationView() {
  const { tInput, can, template, isPublicDemo } = useWorkspace();
  const utils = trpc.useUtils();
  const [tab, setTab] = useState("workflows");
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editing, setEditing] = useState<{
    id?: number;
    name: string;
    description: string | null;
    triggerType: string;
    isActive: boolean;
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
  } | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [runsFilter, setRunsFilter] = useState<string>("");

  const listQ = trpc.automation.list.useQuery(tInput({}));

  const toggleMut = trpc.automation.toggle.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت گردش‌کار تغییر کرد.");
      void utils.automation.list.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const deleteMut = trpc.automation.delete.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("گردش‌کار و اجراهای آن حذف شد.");
      setDeleteId(null);
      void utils.automation.list.invalidate();
      void utils.automation.runs.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const installMut = trpc.automation.installTemplate.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("قالب گردش‌کار نصب شد (به‌صورت غیرفعال تا زمان بررسی و فعال‌سازی شما).");
      void utils.automation.list.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const scanMut = trpc.automation.runScans.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success(`اسکن زمان‌بندی انجام شد: ${toFaDigits(res.inactiveTriggered)} مشتری غیرفعال، ${toFaDigits(res.contractsTriggered)} قرارداد نزدیک انقضا، ${toFaDigits(res.appointmentsTriggered)} نوبت پیش‌رو و ${toFaDigits(res.resumed)} اجرای معلق ادامه یافت.`);
      void utils.automation.runs.invalidate();
      void utils.automation.list.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const installedKeys = useMemo(() => new Set((listQ.data ?? []).map((w) => w.name)), [listQ.data]);
  const templateDefs = useMemo(() => {
    const defs = [...template.automationTemplates];
    for (const b of BASE_AUTOMATIONS) {
      if (!defs.some((d) => d.key === b.key)) defs.push(b);
    }
    return defs;
  }, [template.automationTemplates]);

  const canManage = can("automation.manage") && !isPublicDemo;
  const workflows = listQ.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="اتوماسیون و گردش‌کار هوشمند"
        description="قوانین «وقتی رخ داد، این کار را انجام بده» با شاخه‌های شرطی، تأخیر زمانی، تأیید انسانی و اجرای واقعی قابل مشاهده"
        actions={
          <div className="flex flex-wrap gap-2">
            {can("automation.manage") ? (
              <Button variant="outline" loading={scanMut.isPending} onClick={() => scanMut.mutate(tInput({}))}>
                <Clock className="ml-1 h-4 w-4" /> اجرای اسکن زمان‌بندی
              </Button>
            ) : null}
            {can("automation.manage") ? (
              <Button onClick={() => {
                setEditing(null);
                setBuilderOpen(true);
              }}>
                <Plus className="ml-1 h-4 w-4" /> گردش‌کار جدید
              </Button>
            ) : null}
          </div>
        }
      />

      {isPublicDemo ? (
        <p className="rounded-xl bg-[var(--bg-muted)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
          در محیط دموی عمومی می‌توانید گردش‌کارها را بسازید و اجرای آزمایشی کنید؛ اما برای حفظ محیط مشترک، فعال‌سازی دائمی و نصب خودکار قالب‌ها توسط سرور محدود شده است.
        </p>
      ) : null}

      <Tabs
        items={[{ key: "workflows", label: "گردش‌کارها", count: workflows.length }, { key: "templates", label: "قالب‌های آماده" }, { key: "runs", label: "تاریخچه اجراها" }]}
        value={tab}
        onChange={setTab}
      />

      {tab === "workflows" ? (
        listQ.isLoading ? <PageLoading /> : listQ.isError ? queryErrorView(listQ.error, () => void listQ.refetch()) : workflows.length === 0 ? (
          <EmptyState
            title="هنوز گردش‌کاری ساخته نشده"
            description="از قالب‌های آماده صنعت شما نصب کنید یا یک گردش‌کار تازه بسازید."
            actionLabel="مشاهده قالب‌های آماده"
            onAction={() => setTab("templates")}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {workflows.map((w) => (
              <div key={w.id} className="brand-card flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-on-soft)]"><Workflow className="h-5 w-5" /></span>
                    <div>
                      <h3 className="font-bold leading-6">{w.name}</h3>
                      <p className="text-xs text-[var(--text-faint)]">نسخه {toFaDigits(w.version)} • {toFaDigits(w.runCount || 0)} اجرا</p>
                    </div>
                  </div>
                  <Toggle
                    checked={w.isActive}
                    disabled={!canManage}
                    onChange={(v) => toggleMut.mutate(tInput({ workflowId: w.id, isActive: v }))}
                  />
                </div>
                {w.description ? <p className="mt-3 line-clamp-2 text-xs leading-6 text-[var(--text-secondary)]">{w.description}</p> : null}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge tone="blue">{TRIGGER_TYPES.find((t) => t.value === w.triggerType)?.label || w.triggerType}</Badge>
                  <Badge tone="neutral">{toFaDigits(w.nodes?.length || 0)} گره</Badge>
                  <StatusBadge status={w.isActive ? "active" : "inactive"} label={w.isActive ? "فعال" : "غیرفعال"} />
                </div>
                {w.lastRunAt ? <p className="mt-2 text-[11px] text-[var(--text-faint)]">آخرین اجرا: {formatJalaliDateTime(w.lastRunAt)}</p> : null}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                  <div className="flex gap-2">
                    {can("automation.manage") ? (
                      <Button size="sm" variant="outline" onClick={() => {
                        setEditing(w);
                        setBuilderOpen(true);
                      }}>ویرایش و تست</Button>
                    ) : null}
                    <Button size="sm" variant="ghost" onClick={() => {
                      setRunsFilter(String(w.id));
                      setTab("runs");
                    }}>تاریخچه</Button>
                  </div>
                  {can("automation.manage") ? <Button size="sm" variant="ghost" onClick={() => setDeleteId(w.id)}><Trash2 className="h-4 w-4 text-[var(--danger)]" /></Button> : null}
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {tab === "templates" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {templateDefs.map((t) => {
            const installed = installedKeys.has(t.name);
            return (
              <div key={t.key} className="brand-card flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold">{t.name}</h3>
                  {installed ? <Badge tone="green">نصب شده</Badge> : null}
                </div>
                <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)]">{t.description}</p>
                <p className="mt-2 text-xs text-[var(--text-faint)]">محرک: {TRIGGER_TYPES.find((x) => x.value === t.triggerType)?.label || t.triggerType}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {t.nodes.slice(0, 4).map((n) => <Badge key={n.id} tone="neutral">{n.label}</Badge>)}
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!can("automation.manage") || installMut.isPending}
                    onClick={() => installMut.mutate(tInput({ templateKey: t.key }))}
                  >
                    نصب قالب (غیرفعال)
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditing({
                        name: t.name,
                        description: t.description,
                        triggerType: t.triggerType,
                        isActive: false,
                        nodes: t.nodes,
                        edges: t.edges,
                      });
                      setBuilderOpen(true);
                    }}
                  >
                    ویرایش و شخصی‌سازی
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {tab === "runs" ? (
        <div className="space-y-3">
          <div className="brand-card flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="flex items-center gap-2 text-sm font-bold"><History className="h-4 w-4" /> تاریخچه اجراهای ثبت‌شده در سرور</div>
            <Select value={runsFilter} onChange={(e) => setRunsFilter(e.target.value)} className="w-full sm:w-64">
              <option value="">همه گردش‌کارها</option>
              {workflows.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </Select>
          </div>
          <RunHistoryPanel filterWorkflowId={runsFilter ? Number(runsFilter) : undefined} />
        </div>
      ) : null}

      <WorkflowBuilderModal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        initial={editing ? {
          id: editing.id,
          name: editing.name,
          description: editing.description ?? null,
          triggerType: editing.triggerType,
          isActive: editing.isActive,
          nodes: Array.isArray(editing.nodes) ? editing.nodes : [],
          edges: Array.isArray(editing.edges) ? editing.edges : [],
        } : null}
        onSaved={() => {
          void utils.automation.list.invalidate();
          void utils.automation.runs.invalidate();
        }}
      />

      <ConfirmModal
        open={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId !== null && deleteMut.mutate(tInput({ workflowId: deleteId }))}
        title="حذف گردش‌کار"
        description="این گردش‌کار و تمام تاریخچه اجراهای آن برای همیشه حذف خواهد شد. این عمل قابل بازگشت نیست."
        confirmLabel="حذف دائمی"
        danger
        loading={deleteMut.isPending}
      />
    </div>
  );
}
