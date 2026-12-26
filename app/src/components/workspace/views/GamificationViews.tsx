import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trophy, Award, Coins, Flame, Target, Swords, Gift, ShieldCheck, RotateCcw, CheckCircle2, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatJalaliDateTime, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import { METRIC_LABELS, LEVELS } from "@contracts/constants";
import {
  Badge,
  Button,
  ConfirmModal,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  Select,
  StatCard,
  Tabs,
  Textarea,
  Toggle,
  type DataColumn,
} from "@/components/common";
import { StatusBadge, queryErrorView } from "@/components/ModulePrimitives";
import { IconByName } from "@/lib/brand";
import { asNum, asStr } from "@/lib/loose";

const METRIC_KEYS = ["tasks_completed", "activities_logged", "customers_added", "orders_completed", "bookings_completed", "deals_won", "feedback_high"] as const;
type MetricKey = (typeof METRIC_KEYS)[number];

const MISSION_KINDS: { value: "daily" | "weekly" | "monthly" | "team" | "personal" | "industry"; label: string }[] = [
  { value: "daily", label: "روزانه" },
  { value: "weekly", label: "هفتگی" },
  { value: "monthly", label: "ماهانه" },
  { value: "team", label: "تیمی" },
  { value: "personal", label: "فردی" },
  { value: "industry", label: "تخصصی صنعت" },
];

const REDEMPTION_LABELS: Record<string, string> = {
  pending: "در انتظار بررسی",
  approved: "تأیید شده",
  rejected: "رد شده",
  fulfilled: "تحویل داده شده",
};

const XP_STATUS_LABELS: Record<string, string> = {
  applied: "اعمال شده",
  pending: "در انتظار تأیید",
  rejected: "رد شده",
  reversed: "برگشت خورده",
};

export function MissionsView() {
  const { tInput, can, template, isPublicDemo } = useWorkspace();
  const utils = trpc.useUtils();
  const [kindFilter, setKindFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [archiveId, setArchiveId] = useState<number | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<(typeof MISSION_KINDS)[number]["value"]>("weekly");
  const [metric, setMetric] = useState<MetricKey>("tasks_completed");
  const [targetValue, setTargetValue] = useState(10);
  const [xpReward, setXpReward] = useState(100);
  const [coinReward, setCoinReward] = useState(25);
  const [unitLabel, setUnitLabel] = useState("مورد");

  const overviewQ = trpc.gamification.overview.useQuery(tInput({}));
  const invalidate = () => {
    void utils.gamification.overview.invalidate();
  };
  const createMut = trpc.gamification.createMission.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("ماموریت جدید ایجاد شد.");
      invalidate();
      setCreateOpen(false);
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const archiveMut = trpc.gamification.archiveMission.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("ماموریت بایگانی شد.");
      invalidate();
      setArchiveId(null);
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const prohibited = new Set(template.prohibitedMetrics ?? []);
  const availableMetrics = METRIC_KEYS.filter((m) => !prohibited.has(m));
  const missions = useMemo(() => {
    const list = overviewQ.data?.missions ?? [];
    return kindFilter === "all" ? list : list.filter((m) => m.kind === kindFilter);
  }, [overviewQ.data?.missions, kindFilter]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="ماموریت‌ها و چالش‌های عملی"
        description="امتیاز XP فقط از رویدادهای واقعی و تأییدشده سرور ثبت می‌شود؛ ماموریت‌ها پیشرفت واقعی کسب‌وکار را پاداش می‌دهند."
        actions={can("gamification.manage") ? <Button onClick={() => { setTitle(""); setDescription(""); setKind("weekly"); setMetric("tasks_completed"); setTargetValue(10); setXpReward(100); setCoinReward(25); setUnitLabel("مورد"); setCreateOpen(true); }}><Plus className="ml-1 h-4 w-4" /> ماموریت جدید</Button> : undefined}
      />
      {isPublicDemo && can("gamification.manage") ? (
        <p className="rounded-xl bg-[var(--bg-muted)] px-4 py-2 text-xs text-[var(--text-secondary)]">در فضای نمایش عمومی، ساخت و بایگانی ماموریت توسط سرور محافظت می‌شود تا محیط دمو حفظ شود.</p>
      ) : null}

      <Tabs
        items={[{ key: "all", label: "همه" }, ...MISSION_KINDS.map((k) => ({ key: k.value, label: k.label }))]}
        value={kindFilter}
        onChange={setKindFilter}
      />

      {overviewQ.isLoading ? <PageLoading /> : overviewQ.isError ? queryErrorView(overviewQ.error, () => void overviewQ.refetch()) : missions.length === 0 ? (
        <EmptyState title="ماموریتی در این دسته نیست" description="یک ماموریت جدید بسازید یا دسته دیگری را انتخاب کنید." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {missions.map((m) => (
            <div key={m.id} className="brand-card flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-on-soft)]"><Target className="h-5 w-5" /></span>
                  <div>
                    <h3 className="font-bold leading-6">{m.title}</h3>
                    <p className="text-xs text-[var(--text-faint)]">{MISSION_KINDS.find((k) => k.value === m.kind)?.label || m.kind} • {m.metricLabelFa}</p>
                  </div>
                </div>
                <StatusBadge status={m.progressStatus === "completed" ? "completed" : m.status} label={m.progressStatus === "completed" ? "تکمیل شده" : undefined} />
              </div>
              {m.description ? <p className="mt-3 text-xs leading-6 text-[var(--text-secondary)]">{m.description}</p> : null}
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span>پیشرفت: {toFaDigits(m.currentValue)} از {toFaDigits(m.targetValue)} {m.unitLabel || "مورد"}</span>
                  <span className="font-bold">{toFaDigits(m.percent)}٪</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                  <div className="h-full rounded-full bg-[var(--accent-primary)] transition-all" style={{ width: `${Math.min(100, m.percent)}%` }} />
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between pt-4 text-xs">
                <div className="flex gap-2">
                  <Badge tone="amber">+{toFaDigits(m.xpReward)} XP</Badge>
                  {m.coinReward > 0 ? <Badge tone="green">+{toFaDigits(m.coinReward)} سکه</Badge> : null}
                </div>
                {can("gamification.manage") ? (
                  <Button size="sm" variant="ghost" onClick={() => setArchiveId(m.id)}>بایگانی</Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="ایجاد ماموریت جدید"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>انصراف</Button>
            <Button
              loading={createMut.isPending}
              onClick={() => {
                if (title.trim().length < 2) return toast.error("عنوان ماموریت الزامی است.");
                if (targetValue < 1) return toast.error("هدف باید حداقل ۱ باشد.");
                if (xpReward < 10) return toast.error("پاداش XP حداقل ۱۰ باشد.");
                createMut.mutate(tInput({ title: title.trim(), description: description.trim(), kind, metric, targetValue: Math.round(targetValue), xpReward: Math.round(xpReward), coinReward: Math.round(coinReward), unitLabel: unitLabel.trim() || "مورد" }));
              }}
            >
              ایجاد ماموریت
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="عنوان" required className="sm:col-span-2">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="توضیح" className="sm:col-span-2">
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="بازه ماموریت">
            <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              {MISSION_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </Select>
          </Field>
          <Field label="شاخص سنجش (رویداد واقعی)">
            <Select value={metric} onChange={(e) => setMetric(e.target.value as MetricKey)}>
              {availableMetrics.map((m) => <option key={m} value={m}>{METRIC_LABELS[m] || m}</option>)}
            </Select>
          </Field>
          <Field label="مقدار هدف">
            <Input type="number" min={1} value={targetValue} onChange={(e) => setTargetValue(Number(e.target.value))} />
          </Field>
          <Field label="واحد شمارش">
            <Input value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} />
          </Field>
          <Field label="پاداش XP (۱۰ تا ۵۰۰۰)">
            <Input type="number" min={10} max={5000} value={xpReward} onChange={(e) => setXpReward(Number(e.target.value))} />
          </Field>
          <Field label="پاداش سکه (۰ تا ۲۰۰۰)">
            <Input type="number" min={0} max={2000} value={coinReward} onChange={(e) => setCoinReward(Number(e.target.value))} />
          </Field>
        </div>
      </Modal>

      <ConfirmModal
        open={archiveId !== null}
        onClose={() => setArchiveId(null)}
        onConfirm={() => archiveId !== null && archiveMut.mutate(tInput({ missionId: archiveId }))}
        title="بایگانی ماموریت"
        description="این ماموریت از فهرست فعال خارج می‌شود. آیا مطمئن هستید؟"
        confirmLabel="بایگانی"
        loading={archiveMut.isPending}
      />
    </div>
  );
}

export function AchievementsView() {
  const { tInput } = useWorkspace();
  const q = trpc.gamification.overview.useQuery(tInput({}));

  if (q.isLoading) return <PageLoading />;
  if (q.isError) return queryErrorView(q.error, () => void q.refetch());
  const data = q.data!;
  const my = data.my;
  const unlockedCount = data.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-5">
      <PageHeader title="سطح، دستاوردها و نشان‌ها" description="پیشرفت سطح، نشان‌های کسب‌شده و مزایای هر سطح بر اساس امتیاز واقعی" />

      <div className="brand-card overflow-hidden">
        <div className="brand-deep-surface p-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 text-2xl font-black">{toFaDigits(my.level)}</div>
              <div>
                <p className="text-sm text-white/80">سطح فعلی شما</p>
                <h2 className="text-2xl font-black">{my.levelNameFa}</h2>
                <p className="mt-1 text-xs text-white/75">{my.perk}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 text-center text-sm">
              <div className="rounded-xl bg-white/10 px-4 py-2">
                <p className="text-xs text-white/75">XP کل</p>
                <p className="text-lg font-black">{toFaDigits(my.xp)}</p>
              </div>
              <div className="rounded-xl bg-white/10 px-4 py-2">
                <p className="text-xs text-white/75">سکه</p>
                <p className="text-lg font-black">{toFaDigits(my.coins)}</p>
              </div>
              <div className="rounded-xl bg-white/10 px-4 py-2">
                <p className="text-xs text-white/75">زنجیره روزانه</p>
                <p className="text-lg font-black">{toFaDigits(my.streak)}</p>
              </div>
            </div>
          </div>
          <div className="mt-5">
            <div className="mb-1.5 flex justify-between text-xs text-white/80">
              <span>پیشرفت تا سطح بعد</span>
              <span>{my.nextNameFa ? `${my.nextNameFa} (${toFaDigits(my.nextMin)} XP)` : "حداکثر سطح"}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-white transition-all" style={{ width: `${Math.min(100, Math.max(0, my.progress))}%` }} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          <StatCard title="رتبه شما" value={`${toFaDigits(my.rank)} از ${toFaDigits(my.totalMembers)}`} icon={<Trophy className="h-5 w-5" />} />
          <StatCard title="نشان‌های کسب‌شده" value={`${toFaDigits(unlockedCount)} از ${toFaDigits(data.achievements.length)}`} icon={<Award className="h-5 w-5" />} />
          <StatCard title="سکه قابل استفاده" value={toFaDigits(my.coins)} icon={<Coins className="h-5 w-5" />} />
          <StatCard title="استمرار فعالیت" value={`${toFaDigits(my.streak)} روز`} icon={<Flame className="h-5 w-5" />} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.achievements.map((a) => (
          <div key={a.id} className={`brand-card p-4 ${a.unlocked ? "ring-2 ring-[var(--accent-primary)]/30" : "opacity-75"}`}>
            <div className="flex items-start gap-3">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${a.unlocked ? "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]" : "bg-[var(--bg-muted)] text-[var(--text-faint)]"}`}>
                <IconByName name={a.icon} className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h3 className="font-bold">{a.title}</h3>
                  <Badge tone={a.unlocked ? "green" : "neutral"}>{a.unlocked ? "کسب شده" : "قفل"}</Badge>
                </div>
                {a.description ? <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">{a.description}</p> : null}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone="amber">+{toFaDigits(a.xpReward)} XP</Badge>
                  {a.coinReward > 0 ? <Badge tone="green">+{toFaDigits(a.coinReward)} سکه</Badge> : null}
                </div>
                {a.unlockedAt ? <p className="mt-2 text-[11px] text-[var(--text-faint)]">کسب‌شده در {formatJalaliDateTime(a.unlockedAt)}</p> : null}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="brand-card p-4">
        <h3 className="mb-3 font-bold">جدول سطح‌بندی پارامیس</h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {LEVELS.map((lv, idx) => (
            <div key={idx} className={`rounded-xl border p-3 text-xs ${lv.level === my.level ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]" : "border-[var(--border-color)]"}`}>
              <p className="font-bold">سطح {toFaDigits(lv.level)} — {lv.nameFa}</p>
              <p className="mt-1 text-[var(--text-secondary)]">از {toFaDigits(lv.minXp)} XP</p>
              <p className="mt-1 text-[var(--text-faint)]">{lv.perk}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LeaderboardView() {
  const { tInput, can } = useWorkspace();
  const utils = trpc.useUtils();
  const [period, setPeriod] = useState<"today" | "week" | "month" | "all">("week");
  const [groupBy, setGroupBy] = useState<"member" | "team" | "branch">("member");
  const [battleOpen, setBattleOpen] = useState(false);

  const [bTitle, setBTitle] = useState("");
  const [teamA, setTeamA] = useState("");
  const [teamB, setTeamB] = useState("");
  const [days, setDays] = useState(7);
  const [metric, setMetric] = useState<MetricKey>("tasks_completed");
  const [xpReward, setXpReward] = useState(500);

  const lbQ = trpc.gamification.leaderboard.useQuery(tInput({ period, groupBy }));
  const overviewQ = trpc.gamification.overview.useQuery(tInput({}));
  const battleMut = trpc.gamification.createBattle.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("رقابت تیمی ایجاد شد.");
      void utils.gamification.overview.invalidate();
      setBattleOpen(false);
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const entries = (lbQ.data ?? []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="جدول امتیازات و رقابت تیمی"
        description="رتبه‌بندی واقعی بر اساس امتیازهای ثبت‌شده در بازه انتخابی"
        actions={can("gamification.manage") ? <Button onClick={() => { setBTitle(""); setTeamA(""); setTeamB(""); setDays(7); setMetric("tasks_completed"); setXpReward(500); setBattleOpen(true); }}><Swords className="ml-1 h-4 w-4" /> رقابت جدید</Button> : undefined}
      />

      <div className="brand-card flex flex-wrap items-center justify-between gap-3 p-3">
        <Tabs
          items={[{ key: "today", label: "امروز" }, { key: "week", label: "این هفته" }, { key: "month", label: "این ماه" }, { key: "all", label: "کل دوران" }]}
          value={period}
          onChange={(v) => setPeriod(v as typeof period)}
        />
        <Tabs
          items={[{ key: "member", label: "افراد" }, { key: "team", label: "تیم‌ها" }, { key: "branch", label: "شعب" }]}
          value={groupBy}
          onChange={(v) => setGroupBy(v as typeof groupBy)}
        />
      </div>

      {lbQ.isLoading ? <PageLoading /> : lbQ.isError ? queryErrorView(lbQ.error, () => void lbQ.refetch()) : entries.length === 0 ? (
        <EmptyState title="داده‌ای برای این بازه نیست" description="با ثبت فعالیت‌های واقعی، امتیازها اینجا نمایش داده می‌شوند." />
      ) : (
        <div className="brand-card overflow-hidden">
          <div className="divide-y divide-[var(--border-color)]">
            {entries.map((row, idx) => {
              const isMember = "memberId" in row;
              const name = isMember ? asStr(row.name, "عضو") : asStr(row.label, "گروه");
              const sub = isMember ? `${asStr(row.jobRoleLabel)} • ${asStr(row.levelNameFa)}` : `${toFaDigits(asNum(row.members))} عضو فعال`;
              const xp = asNum(row.xp);
              return (
                <div key={`${name}-${idx}`} className={`flex items-center justify-between gap-3 px-4 py-3 ${idx < 3 ? "bg-[var(--accent-soft)]/40" : ""}`}>
                  <div className="flex items-center gap-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-black ${idx === 0 ? "bg-[var(--accent-primary)] text-white" : idx < 3 ? "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]" : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"}`}>
                      {idx === 0 ? <Trophy className="h-5 w-5" /> : toFaDigits(idx + 1)}
                    </span>
                    <div>
                      <p className="font-bold">{name}</p>
                      <p className="text-xs text-[var(--text-faint)]">{sub}</p>
                    </div>
                  </div>
                  <div className="text-left">
                    <p className="font-black text-[var(--accent-primary)]">{toFaDigits(xp)} XP</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold"><Swords className="h-5 w-5 text-[var(--accent-primary)]" /> رقابت‌های فعال و اخیر تیمی</h3>
        {(overviewQ.data?.battles ?? []).length === 0 ? (
          <div className="brand-card p-5 text-center text-sm text-[var(--text-faint)]">رقابتی ثبت نشده است.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(overviewQ.data?.battles ?? []).map((b) => {
              const total = Math.max(1, b.scoreA + b.scoreB);
              const pctA = Math.round((b.scoreA / total) * 100);
              return (
                <div key={b.id} className="brand-card p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold">{b.title}</h4>
                    <Badge tone="purple">پاداش برنده {toFaDigits(b.xpReward)} XP</Badge>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-sm font-bold">
                    <span>{b.teamAName}</span>
                    <span className="text-[var(--text-faint)]">در برابر</span>
                    <span>{b.teamBName}</span>
                  </div>
                  <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-[var(--bg-muted)]" dir="ltr">
                    <div className="bg-[var(--accent-primary)] transition-all" style={{ width: `${pctA}%` }} />
                    <div className="bg-[#1E1A14] transition-all" style={{ width: `${100 - pctA}%` }} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span>{toFaDigits(b.scoreA)} XP</span>
                    <span>معیار: {METRIC_LABELS[b.metric] || b.metric}</span>
                    <span>{toFaDigits(b.scoreB)} XP</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={battleOpen}
        onClose={() => setBattleOpen(false)}
        title="ایجاد رقابت تیمی"
        footer={
          <>
            <Button variant="outline" onClick={() => setBattleOpen(false)}>انصراف</Button>
            <Button
              loading={battleMut.isPending}
              onClick={() => {
                if (bTitle.trim().length < 3 || teamA.trim().length < 2 || teamB.trim().length < 2) return toast.error("عنوان و نام دو تیم را کامل وارد کنید.");
                battleMut.mutate(tInput({ title: bTitle.trim(), teamAName: teamA.trim(), teamBName: teamB.trim(), metric, days, xpReward }));
              }}
            >
              شروع رقابت
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="عنوان رقابت" className="sm:col-span-2" required>
            <Input value={bTitle} onChange={(e) => setBTitle(e.target.value)} />
          </Field>
          <Field label="نام تیم اول" required>
            <Input value={teamA} onChange={(e) => setTeamA(e.target.value)} />
          </Field>
          <Field label="نام تیم دوم" required>
            <Input value={teamB} onChange={(e) => setTeamB(e.target.value)} />
          </Field>
          <Field label="شاخص رقابت">
            <Select value={metric} onChange={(e) => setMetric(e.target.value as MetricKey)}>
              {METRIC_KEYS.map((m) => <option key={m} value={m}>{METRIC_LABELS[m] || m}</option>)}
            </Select>
          </Field>
          <Field label="مدت رقابت (روز)">
            <Input type="number" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} />
          </Field>
          <Field label="پاداش XP تیم برنده" className="sm:col-span-2">
            <Input type="number" min={50} max={5000} value={xpReward} onChange={(e) => setXpReward(Number(e.target.value))} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function XpRuleRow({
  rule,
  onSaved,
}: {
  rule: { id: number; label: string; ruleKey: string; xpAmount: number; coinAmount: number; dailyCap: number; isEnabled: boolean; requiresApproval: boolean };
  onSaved: () => void;
}) {
  const { tInput } = useWorkspace();
  const [xp, setXp] = useState(rule.xpAmount);
  const [coins, setCoins] = useState(rule.coinAmount);
  const [cap, setCap] = useState(rule.dailyCap);

  const mut = trpc.gamification.configureXpRule.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success(`قانون «${rule.label}» ذخیره شد.`);
      onSaved();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="rounded-xl border border-[var(--border-color)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold text-sm">{rule.label}</p>
          <p className="text-[11px] text-[var(--text-faint)]">{rule.ruleKey}</p>
        </div>
        <div className="flex flex-wrap gap-4">
          <Toggle checked={rule.isEnabled} onChange={(v) => mut.mutate(tInput({ ruleId: rule.id, isEnabled: v }))} label="فعال" />
          <Toggle checked={rule.requiresApproval} onChange={(v) => mut.mutate(tInput({ ruleId: rule.id, requiresApproval: v }))} label="نیازمند تأیید" />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="text-xs">XP <Input type="number" min={0} max={10000} value={xp} onChange={(e) => setXp(Number(e.target.value))} /></label>
        <label className="text-xs">سکه <Input type="number" min={0} max={5000} value={coins} onChange={(e) => setCoins(Number(e.target.value))} /></label>
        <label className="text-xs">سقف روزانه <Input type="number" min={0} max={10000} value={cap} onChange={(e) => setCap(Number(e.target.value))} /></label>
        <div className="flex items-end">
          <Button
            size="sm"
            className="w-full"
            variant="outline"
            loading={mut.isPending}
            onClick={() => mut.mutate(tInput({ ruleId: rule.id, xpAmount: Math.max(0, xp), coinAmount: Math.max(0, coins), dailyCap: Math.max(0, cap) }))}
          >
            ذخیره
          </Button>
        </div>
      </div>
    </div>
  );
}

export function RewardsView() {
  const { tInput, can, membersDirectory, isPublicDemo } = useWorkspace();
  const utils = trpc.useUtils();
  const [tab, setTab] = useState("shop");
  const [redeemId, setRedeemId] = useState<number | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [bonusOpen, setBonusOpen] = useState(false);
  const [reverseId, setReverseId] = useState<number | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  const [rTitle, setRTitle] = useState("");
  const [rDesc, setRDesc] = useState("");
  const [rCost, setRCost] = useState(100);
  const [rStock, setRStock] = useState(-1);
  const [bMember, setBMember] = useState("");
  const [bXp, setBXp] = useState(100);
  const [bReason, setBReason] = useState("");

  const isMgr = can("gamification.manage");
  const overviewQ = trpc.gamification.overview.useQuery(tInput({}));
  const redemptionsQ = trpc.gamification.listRedemptions.useQuery(tInput({}), { enabled: tab === "redemptions" });
  const ledgerQ = trpc.gamification.ledger.useQuery(tInput({ limit: 50 }), { enabled: tab === "ledger" || tab === "rules" });
  const rulesQ = trpc.orgs.xpRulesList.useQuery(tInput({}), { enabled: tab === "rules" });
  const pendingQ = trpc.gamification.listPendingXp.useQuery(tInput({}), { enabled: tab === "rules" && isMgr });

  const refreshAll = () => {
    void utils.gamification.overview.invalidate();
    void utils.gamification.listRedemptions.invalidate();
    void utils.gamification.ledger.invalidate();
    void utils.orgs.xpRulesList.invalidate();
    void utils.gamification.listPendingXp.invalidate();
  };

  const redeemMut = trpc.gamification.redeemReward.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("درخواست خرید جایزه ثبت شد.");
      setRedeemId(null);
      refreshAll();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const reviewRedMut = trpc.gamification.reviewRedemption.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت درخواست بروزرسانی شد.");
      refreshAll();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const createRewardMut = trpc.gamification.createReward.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("جایزه جدید به فروشگاه اضافه شد.");
      setRewardOpen(false);
      refreshAll();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const toggleRewardMut = trpc.gamification.toggleReward.useMutation({
    onSuccess: () => {
      toast.success("وضعیت جایزه تغییر کرد.");
      refreshAll();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const bonusMut = trpc.gamification.awardManualBonus.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("درخواست پاداش ثبت شد و پس از تأیید اعمال می‌شود.");
      setBonusOpen(false);
      refreshAll();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const reviewXpMut = trpc.gamification.reviewXpBonus.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("درخواست XP بررسی شد.");
      refreshAll();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const reverseMut = trpc.gamification.reverseXp.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("تراکنش XP برگشت خورد.");
      setReverseId(null);
      setReverseReason("");
      refreshAll();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const coins = overviewQ.data?.my.coins ?? 0;

  type LedgerRow = NonNullable<typeof ledgerQ.data>[number];
  const ledgerColumns: DataColumn<LedgerRow>[] = [
    { key: "reason", header: "شرح", render: (r) => <div><p className="font-medium">{r.reason}</p><p className="text-[11px] text-[var(--text-faint)]">{membersDirectory.find((m) => m.id === r.memberId)?.displayName || `عضو #${r.memberId}`}</p></div> },
    { key: "xpDelta", header: "XP", render: (r) => <span className={r.xpDelta >= 0 ? "font-bold text-[var(--success)]" : "font-bold text-[var(--danger)]"}>{r.xpDelta >= 0 ? "+" : ""}{toFaDigits(r.xpDelta)}</span> },
    { key: "status", header: "وضعیت", render: (r) => <Badge tone={r.status === "applied" ? "green" : r.status === "pending" ? "amber" : "neutral"}>{XP_STATUS_LABELS[r.status] || r.status}</Badge> },
    { key: "createdAt", header: "زمان", render: (r) => <span className="text-xs">{formatJalaliDateTime(r.createdAt)}</span> },
    {
      key: "actions",
      header: "",
      render: (r) => isMgr && r.status === "applied" && r.xpDelta > 0 ? (
        <Button size="sm" variant="ghost" onClick={() => setReverseId(r.id)}><RotateCcw className="h-3.5 w-3.5" /></Button>
      ) : null,
    },
  ];

  const tabs = [
    { key: "shop", label: "فروشگاه جوایز" },
    { key: "my", label: "جوایز من" },
    ...(isMgr ? [
      { key: "redemptions", label: "بررسی خریدها", count: overviewQ.data?.pendingRedemptionsCount },
      { key: "rules", label: "قوانین و مدیریت XP", count: pendingQ.data?.length || undefined },
      { key: "ledger", label: "دفتر کل امتیازها" },
    ] : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="جوایز، سکه‌ها و حکمرانی XP"
        description="سکه‌ها فقط از رویدادهای واقعی کسب می‌شوند و خرید جایزه نیازمند بررسی مدیر است."
        actions={
          isMgr ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => { setBMember(""); setBXp(100); setBReason(""); setBonusOpen(true); }}><ShieldCheck className="ml-1 h-4 w-4" /> درخواست پاداش دستی</Button>
              <Button onClick={() => { setRTitle(""); setRDesc(""); setRCost(100); setRStock(-1); setRewardOpen(true); }}><Gift className="ml-1 h-4 w-4" /> افزودن جایزه</Button>
            </div>
          ) : undefined
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard title="موجودی سکه شما" value={toFaDigits(coins)} sub="قابل استفاده در فروشگاه" icon={<Coins className="h-5 w-5" />} />
        <StatCard title="XP کل شما" value={toFaDigits(overviewQ.data?.my.xp ?? 0)} sub={`سطح ${toFaDigits(overviewQ.data?.my.level ?? 1)}`} icon={<Trophy className="h-5 w-5" />} />
        <StatCard title="درخواست‌های من" value={toFaDigits(overviewQ.data?.myRedemptions.length ?? 0)} icon={<Gift className="h-5 w-5" />} />
      </div>

      <Tabs items={tabs} value={tab} onChange={setTab} />

      {tab === "shop" ? (
        (overviewQ.data?.rewards ?? []).length === 0 ? <EmptyState title="جایزه فعالی وجود ندارد" description={isMgr ? "از دکمه افزودن جایزه یک مورد جدید بسازید." : "به زودی جوایز جدید اضافه می‌شوند."} /> : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(overviewQ.data?.rewards ?? []).map((r) => {
              const canAfford = coins >= r.costCoins;
              return (
                <div key={r.id} className="brand-card flex flex-col p-4">
                  <div className="flex items-start justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-on-soft)]"><Gift className="h-5 w-5" /></span>
                    <Badge tone="amber">{toFaDigits(r.costCoins)} سکه</Badge>
                  </div>
                  <h3 className="mt-3 font-bold">{r.title}</h3>
                  {r.description ? <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">{r.description}</p> : null}
                  <p className="mt-2 text-xs text-[var(--text-faint)]">{r.stock < 0 ? "موجودی نامحدود" : `موجودی: ${toFaDigits(r.stock)} عدد`}</p>
                  <Button className="mt-4" disabled={!canAfford || isPublicDemo} onClick={() => setRedeemId(r.id)}>
                    {canAfford ? "خرید با سکه" : "سکه کافی نیست"}
                  </Button>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {tab === "my" ? (
        <RedemptionList rows={overviewQ.data?.myRedemptions ?? []} />
      ) : null}

      {tab === "redemptions" && isMgr ? (
        <RedemptionList
          rows={redemptionsQ.data ?? []}
          onAction={(id, decision) => reviewRedMut.mutate(tInput({ redemptionId: id, decision }))}
          loading={reviewRedMut.isPending}
          isManager
        />
      ) : null}

      {tab === "rules" && isMgr ? (
        <div className="space-y-5">
          {(pendingQ.data ?? []).length > 0 ? (
            <div className="brand-card p-4">
              <h3 className="mb-3 font-bold">درخواست‌های در انتظار تأیید XP</h3>
              <ul className="space-y-2">
                {(pendingQ.data ?? []).map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-muted)] p-3 text-sm">
                    <div>
                      <p className="font-bold">{p.reason}</p>
                      <p className="text-xs text-[var(--text-faint)]">{membersDirectory.find((m) => m.id === p.memberId)?.displayName || `#${p.memberId}`} • {toFaDigits(p.xpDelta)} XP</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => reviewXpMut.mutate(tInput({ txId: p.id, approve: true }))}><CheckCircle2 className="ml-1 h-4 w-4" /> تأیید</Button>
                      <Button size="sm" variant="outline" onClick={() => reviewXpMut.mutate(tInput({ txId: p.id, approve: false }))}><XCircle className="ml-1 h-4 w-4" /> رد</Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="brand-card space-y-3 p-4">
            <h3 className="font-bold">پیکربندی قوانین امتیازدهی</h3>
            <p className="text-xs text-[var(--text-secondary)]">قوانین غیرفعال نیز نمایش داده می‌شوند و می‌توانید آن‌ها را فعال یا شخصی‌سازی کنید.</p>
            {rulesQ.isLoading ? <PageLoading /> : (
              <div className="grid gap-3 lg:grid-cols-2">
                {(rulesQ.data ?? []).map((r) => <XpRuleRow key={`${r.id}-${r.xpAmount}-${r.coinAmount}-${r.dailyCap}`} rule={r} onSaved={refreshAll} />)}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === "ledger" ? (
        ledgerQ.isLoading ? <PageLoading /> : ledgerQ.isError ? queryErrorView(ledgerQ.error, () => void ledgerQ.refetch()) : (
          <DataTable columns={ledgerColumns} rows={ledgerQ.data ?? []} empty="تراکنشی ثبت نشده است." />
        )
      ) : null}

      <ConfirmModal
        open={redeemId !== null}
        onClose={() => setRedeemId(null)}
        onConfirm={() => redeemId !== null && redeemMut.mutate(tInput({ rewardId: redeemId }))}
        title="تأیید خرید جایزه"
        description="سکه‌های لازم از موجودی شما کسر می‌شود و درخواست برای تحویل به مدیر ارسال می‌شود."
        confirmLabel="ثبت خرید"
        loading={redeemMut.isPending}
      />

      <Modal
        open={rewardOpen}
        onClose={() => setRewardOpen(false)}
        title="افزودن جایزه به فروشگاه"
        footer={
          <>
            <Button variant="outline" onClick={() => setRewardOpen(false)}>انصراف</Button>
            <Button loading={createRewardMut.isPending} onClick={() => {
              if (rTitle.trim().length < 2) return toast.error("عنوان جایزه الزامی است.");
              if (rCost < 10) return toast.error("هزینه جایزه حداقل ۱۰ سکه است.");
              createRewardMut.mutate(tInput({ title: rTitle.trim(), description: rDesc.trim(), costCoins: rCost, stock: rStock, category: "gift" }));
            }}>ایجاد</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="عنوان جایزه" required><Input value={rTitle} onChange={(e) => setRTitle(e.target.value)} /></Field>
          <Field label="توضیح"><Textarea rows={2} value={rDesc} onChange={(e) => setRDesc(e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="هزینه (سکه)"><Input type="number" min={10} value={rCost} onChange={(e) => setRCost(Number(e.target.value))} /></Field>
            <Field label="موجودی (-۱ = نامحدود)"><Input type="number" min={-1} value={rStock} onChange={(e) => setRStock(Number(e.target.value))} /></Field>
          </div>
          <p className="text-xs text-[var(--text-faint)]">برای غیرفعال‌کردن جوایز ساخته‌شده از جدول زیر استفاده کنید:</p>
          <ToggleList rewards={overviewQ.data?.rewards ?? []} onToggle={(id, active) => toggleRewardMut.mutate(tInput({ rewardId: id, isActive: active }))} />
        </div>
      </Modal>

      <Modal
        open={bonusOpen}
        onClose={() => setBonusOpen(false)}
        title="درخواست پاداش XP دستی"
        footer={
          <>
            <Button variant="outline" onClick={() => setBonusOpen(false)}>انصراف</Button>
            <Button loading={bonusMut.isPending} onClick={() => {
              if (!bMember) return toast.error("عضو موردنظر را انتخاب کنید.");
              if (bReason.trim().length < 3) return toast.error("دلیل پاداش الزامی است.");
              bonusMut.mutate(tInput({ targetMemberId: Number(bMember), xpAmount: Math.min(2000, Math.max(10, bXp)), reason: bReason.trim() }));
            }}>ثبت درخواست</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs leading-6 text-[var(--text-secondary)]">
            مطابق سیاست شفافیت امتیازدهی، پاداش دستی بلافاصله اعمال نمی‌شود؛ ابتدا در وضعیت «در انتظار تأیید» قرار می‌گیرد و پس از تأیید مدیر مجاز در فهرست قوانین و مدیریت XP به حساب عضو افزوده می‌شود.
          </p>
          <Field label="عضو دریافت‌کننده" required>
            <Select value={bMember} onChange={(e) => setBMember(e.target.value)}>
              <option value="">انتخاب عضو…</option>
              {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName} — {m.jobRoleLabel}</option>)}
            </Select>
          </Field>
          <Field label="مقدار XP (۱۰ تا ۲۰۰۰)"><Input type="number" min={10} max={2000} value={bXp} onChange={(e) => setBXp(Number(e.target.value))} /></Field>
          <Field label="دلیل" required><Textarea rows={2} value={bReason} onChange={(e) => setBReason(e.target.value)} /></Field>
        </div>
      </Modal>

      <Modal
        open={reverseId !== null}
        onClose={() => setReverseId(null)}
        title="برگشت تراکنش XP"
        footer={
          <>
            <Button variant="outline" onClick={() => setReverseId(null)}>انصراف</Button>
            <Button variant="danger" loading={reverseMut.isPending} onClick={() => {
              if (reverseReason.trim().length < 2) return toast.error("دلیل برگشت الزامی است.");
              if (reverseId !== null) reverseMut.mutate(tInput({ txId: reverseId, reason: reverseReason.trim() }));
            }}>ثبت برگشت</Button>
          </>
        }
      >
        <Field label="دلیل برگشت تراکنش" required>
          <Textarea rows={3} value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder="مثلاً ثبت تکراری یا اصلاح اشتباه عملیاتی" />
        </Field>
      </Modal>
    </div>
  );
}

function RedemptionList({
  rows,
  onAction,
  loading,
  isManager,
}: {
  rows: Array<{ id: number; rewardTitle: string; costCoins: number; status: string; createdAt: Date | string; memberName?: string }>;
  onAction?: (id: number, decision: "approved" | "rejected" | "fulfilled") => void;
  loading?: boolean;
  isManager?: boolean;
}) {
  const list = rows;
  if (list.length === 0) return <EmptyState title="موردی یافت نشد" description="هنوز درخواست خرید جایزه‌ای ثبت نشده است." />;
  return (
    <div className="brand-card divide-y divide-[var(--border-color)]">
      {list.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-bold">{r.rewardTitle}</p>
            <p className="text-xs text-[var(--text-faint)]">{r.memberName ? `${r.memberName} • ` : ""}{toFaDigits(r.costCoins)} سکه • {formatJalaliDateTime(r.createdAt)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={r.status === "approved" || r.status === "fulfilled" ? "green" : r.status === "rejected" ? "red" : "amber"}>{REDEMPTION_LABELS[r.status] || r.status}</Badge>
            {isManager && onAction && r.status !== "rejected" && r.status !== "fulfilled" ? (
              <>
                {r.status === "pending" ? (
                  <>
                    <Button size="sm" variant="outline" disabled={loading} onClick={() => onAction?.(r.id, "approved")}>تأیید</Button>
                    <Button size="sm" variant="ghost" disabled={loading} onClick={() => onAction?.(r.id, "rejected")}>رد</Button>
                  </>
                ) : null}
                {r.status === "approved" ? <Button size="sm" disabled={loading} onClick={() => onAction?.(r.id, "fulfilled")}>تحویل شد</Button> : null}
              </>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function ToggleList({ rewards, onToggle }: { rewards: Array<{ id: number; title: string; isActive: boolean }>; onToggle: (id: number, active: boolean) => void }) {
  return (
    <div className="max-h-40 space-y-2 overflow-auto rounded-xl bg-[var(--bg-muted)] p-2">
      {rewards.map((r) => (
        <div key={r.id} className="flex items-center justify-between px-2 text-xs">
          <span>{r.title}</span>
          <Toggle checked={r.isActive} onChange={(v) => onToggle(r.id, v)} label={r.isActive ? "فعال" : "غیرفعال"} />
        </div>
      ))}
    </div>
  );
}
