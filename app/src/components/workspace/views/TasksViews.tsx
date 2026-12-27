import { useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { CheckCircle2, Plus, Trash2, MessageSquare, Clock, RotateCcw } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatJalaliDate, formatJalaliDateTime, formatTimeFa, tehranDateKey, toFaDigits, toTehranIso } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import {
  Badge,
  Button,
  ConfirmModal,
  DataTable,
  Drawer,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  Select,
  Tabs,
  Textarea,
  type DataColumn,
} from "@/components/common";
import { JalaliDatePicker, JalaliMonthCalendar } from "@/components/pickers";
import { FileAttachments, StatusBadge, queryErrorView } from "@/components/ModulePrimitives";
import type { TaskRow } from "@/lib/router-types";

const PRIORITY_LABELS: Record<string, string> = { low: "کم", medium: "متوسط", high: "زیاد", urgent: "فوری" };
const TASK_STATUS_LABELS: Record<string, string> = { todo: "انجام‌نشده", in_progress: "در حال انجام", done: "انجام‌شده" };

export function TasksView() {
  const { tInput, can, membersDirectory } = useWorkspace();
  const utils = trpc.useUtils();
  const [viewMode, setViewMode] = useState<"list" | "kanban" | "calendar">("list");
  const [statusFilter, setStatusFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskRow | null>(null);
  const [calendarDay, setCalendarDay] = useState(tehranDateKey(new Date()));

  const query = trpc.crm.listTasks.useQuery(
    tInput({
      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      ...(assigneeFilter ? { assignedToMemberId: Number(assigneeFilter) } : {}),
      mineOnly,
    }),
    { retry: false },
  );

  const invalidateTasks = () => {
    void utils.crm.listTasks.invalidate();
    void utils.analytics.invalidate();
    void utils.gamification.invalidate();
  };

  const completeMut = trpc.crm.completeTask.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      if (res.alreadyDone) toast.info("این وظیفه قبلاً تکمیل شده است.");
      else toast.success("وظیفه تکمیل شد و XP ثبت گردید.");
      invalidateTasks();
      setSelectedTask(null);
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const statusMut = trpc.crm.updateTaskStatus.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت وظیفه تغییر کرد.");
      invalidateTasks();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const tasks = useMemo(() => query.data ?? [], [query.data]);
  const markers = useMemo(() => {
    const m: Record<string, { count: number; color?: string }> = {};
    tasks.forEach((t) => {
      const k = t.dueAt ? tehranDateKey(t.dueAt) : "";
      m[k] = { count: (m[k]?.count ?? 0) + 1, color: t.status === "done" ? "var(--success)" : "var(--accent-primary)" };
    });
    return m;
  }, [tasks]);

  const columns: DataColumn<TaskRow>[] = [
    {
      key: "title",
      header: "عنوان وظیفه",
      render: (t) => (
        <div>
          <p className={`font-bold ${t.status === "done" ? "line-through opacity-70" : ""}`}>{t.title}</p>
          {t.description ? <p className="mt-0.5 line-clamp-1 text-xs font-normal text-[var(--text-secondary)]">{t.description}</p> : null}
        </div>
      ),
    },
    {
      key: "priority",
      header: "اولویت",
      render: (t) => <Badge tone={t.priority === "urgent" ? "red" : t.priority === "high" ? "amber" : "neutral"}>{PRIORITY_LABELS[t.priority] || t.priority}</Badge>,
    },
    {
      key: "status",
      header: "وضعیت",
      render: (t) =>
        can("tasks.manage") ? (
          <Select
            value={t.status}
            onChange={(e) => statusMut.mutate(tInput({ taskId: t.id, status: e.target.value as "todo" | "in_progress" | "done" }))}
            className="min-h-10 w-36 text-xs"
            aria-label={`وضعیت ${t.title}`}
          >
            <option value="todo">انجام‌نشده</option>
            <option value="in_progress">در حال انجام</option>
            <option value="done">انجام‌شده</option>
          </Select>
        ) : (
          <StatusBadge status={t.status} label={TASK_STATUS_LABELS[t.status]} />
        ),
    },
    { key: "due", header: "سررسید", render: (t) => <span className="text-xs">{formatJalaliDateTime(t.dueAt)}</span>, hideOnMobileCard: true },
    {
      key: "actions",
      header: "عملیات",
      render: (t) => (
        <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="outline" onClick={() => setSelectedTask(t)}>جزئیات و پیوست</Button>
          {can("tasks.manage") && t.status !== "done" ? (
            <Button size="sm" onClick={() => completeMut.mutate(tInput({ taskId: t.id }))} title="تکمیل و کسب XP">
              <CheckCircle2 className="ml-1 h-3.5 w-3.5" /> تکمیل
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="مرکز وظایف و کارهای تیمی"
        description="تکمیل وظایف در سرور بررسی و پاداش XP واقعی به عضو مسئول اعطا می‌شود."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              items={[{ key: "list", label: "فهرست" }, { key: "kanban", label: "کانبان" }, { key: "calendar", label: "تقویم شمسی" }]}
              value={viewMode}
              onChange={(v) => setViewMode(v as typeof viewMode)}
            />
            {can("tasks.manage") ? (
              <Button onClick={() => setCreateOpen(true)}><Plus className="ml-1 h-4 w-4" /> وظیفه جدید</Button>
            ) : null}
          </div>
        }
      />

      <div className="brand-card flex flex-wrap items-center gap-3 p-4">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="all">همه وضعیت‌ها</option>
          <option value="todo">انجام‌نشده</option>
          <option value="in_progress">در حال انجام</option>
          <option value="done">انجام‌شده</option>
        </Select>
        <Select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className="w-44">
          <option value="">همه مسئولان</option>
          {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
        </Select>
        <label className="flex min-h-11 items-center gap-2 text-xs font-medium">
          <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="h-4 w-4 accent-[var(--accent-primary)]" />
          فقط وظایف من
        </label>
      </div>

      {query.isLoading ? (
        <PageLoading />
      ) : query.isError ? (
        queryErrorView(query.error, () => void query.refetch())
      ) : viewMode === "list" ? (
        <DataTable
          columns={columns}
          rows={tasks}
          onRowClick={setSelectedTask}
          empty={<EmptyState title="وظیفه‌ای یافت نشد" description="فیلترها را تغییر دهید یا وظیفه جدیدی بسازید." actionLabel={can("tasks.manage") ? "ساخت وظیفه" : undefined} onAction={() => setCreateOpen(true)} />}
        />
      ) : viewMode === "kanban" ? (
        <div className="grid gap-4 md:grid-cols-3">
          {(["todo", "in_progress", "done"] as const).map((st) => (
            <div key={st} className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)]/60 p-3.5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold">{TASK_STATUS_LABELS[st]}</h3>
                <Badge tone="neutral">{toFaDigits(tasks.filter((t) => t.status === st).length)}</Badge>
              </div>
              <div className="space-y-2.5">
                {tasks.filter((t) => t.status === st).map((t) => (
                  <div key={t.id} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3.5">
                    <p className="cursor-pointer text-xs font-bold" onClick={() => setSelectedTask(t)}>{t.title}</p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">سررسید: {formatJalaliDate(t.dueAt)} ساعت {formatTimeFa(t.dueAt)}</p>
                    {can("tasks.manage") ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {st !== "done" ? (
                          <Button size="sm" variant="outline" onClick={() => statusMut.mutate(tInput({ taskId: t.id, status: st === "todo" ? "in_progress" : "done" }))}>
                            {st === "todo" ? "شروع انجام" : "تکمیل"}
                          </Button>
                        ) : null}
                        {st !== "todo" ? (
                          <Button size="sm" variant="ghost" onClick={() => statusMut.mutate(tInput({ taskId: t.id, status: "todo" }))}>بازگشت به صف</Button>
                        ) : null}
                        <Button size="sm" variant="ghost" onClick={() => setSelectedTask(t)}>جزئیات</Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <JalaliMonthCalendar selectedDateKey={calendarDay} onSelectDate={setCalendarDay} markers={markers} />
          </div>
          <div className="brand-card p-4">
            <h3 className="mb-3 text-sm font-bold">وظایف {formatJalaliDate(`${calendarDay}T12:00:00+03:30`)}</h3>
            <div className="space-y-2">
              {tasks.filter((t) => (t.dueAt ? tehranDateKey(t.dueAt) : "") === calendarDay).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTask(t)}
                  className="w-full rounded-xl border border-[var(--border-color)] p-3 text-right hover:bg-[var(--bg-muted)]"
                >
                  <p className="text-xs font-bold">{t.title}</p>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">ساعت {formatTimeFa(t.dueAt)} • {TASK_STATUS_LABELS[t.status]}</p>
                </button>
              ))}
              {!tasks.some((t) => (t.dueAt ? tehranDateKey(t.dueAt) : "") === calendarDay) ? <p className="py-6 text-center text-xs text-[var(--text-secondary)]">وظیفه‌ای برای این روز نیست.</p> : null}
            </div>
          </div>
        </div>
      )}

      <CreateTaskModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <TaskDetailDrawer task={selectedTask} onClose={() => setSelectedTask(null)} onChanged={() => { invalidateTasks(); setSelectedTask(null); }} />
    </div>
  );
}

function CreateTaskModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tInput, membersDirectory, can } = useWorkspace();
  const utils = trpc.useUtils();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [dateKey, setDateKey] = useState(tehranDateKey(new Date()));
  const [time, setTime] = useState("14:00");
  const [assignee, setAssignee] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [idem, setIdem] = useState(() => crypto.randomUUID());
  const [err, setErr] = useState<string | null>(null);

  const custQuery = trpc.crm.listCustomers.useQuery(tInput({ limit: 150 }), { enabled: open && can("crm.view") });

  const mut = trpc.crm.createTask.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وظیفه با موفقیت ساخته شد.");
      void utils.crm.listTasks.invalidate();
      setIdem(crypto.randomUUID());
      setTitle("");
      setDescription("");
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ساخت وظیفه جدید"
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button
            loading={mut.isPending}
            onClick={() => {
              setErr(null);
              if (!dateKey) { setErr("تاریخ سررسید را انتخاب کنید."); return; }
              mut.mutate(
                tInput({
                  title,
                  description: description || undefined,
                  priority,
                  dueAt: toTehranIso(dateKey, time || "12:00"),
                  assignedToMemberId: assignee ? Number(assignee) : undefined,
                  customerId: customerId ? Number(customerId) : null,
                  idempotencyKey: idem,
                }),
              );
            }}
          >
            ثبت وظیفه
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <Field label="عنوان وظیفه" required><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً آماده‌سازی پیش‌فاکتور" /></Field>
        <Field label="توضیحات"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="تاریخ و ساعت سررسید" required>
          <JalaliDatePicker value={dateKey} onChange={setDateKey} withTime time={time} onTimeChange={setTime} required />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="اولویت">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
              <option value="low">کم</option>
              <option value="medium">متوسط</option>
              <option value="high">زیاد</option>
              <option value="urgent">فوری</option>
            </Select>
          </Field>
          <Field label="مسئول انجام">
            <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">خودم</option>
              {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
            </Select>
          </Field>
          {can("crm.view") ? (
            <Field label="مشتری مرتبط">
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">بدون مشتری</option>
                {(custQuery.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

function TaskDetailDrawer({ task, onClose, onChanged }: { task: TaskRow | null; onClose: () => void; onChanged: () => void }) {
  const { tInput, can, member } = useWorkspace();
  const utils = trpc.useUtils();
  const [comment, setComment] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const commentsQuery = trpc.crm.listTaskComments.useQuery(tInput({ taskId: task?.id ?? 0 }), { enabled: task !== null });
  const addCommentMut = trpc.crm.addTaskComment.useMutation({
    onSuccess: () => {
      toast.success("نظر ثبت شد.");
      setComment("");
      void utils.crm.listTaskComments.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const delCommentMut = trpc.crm.deleteTaskComment.useMutation({
    onSuccess: () => {
      toast.success("نظر حذف شد.");
      void utils.crm.listTaskComments.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const completeMut = trpc.crm.completeTask.useMutation({
    onSuccess: (res) => { emitMutationResult(res); toast.success("وظیفه تکمیل شد!"); onChanged(); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const reopenMut = trpc.crm.reopenTask.useMutation({
    onSuccess: () => { toast.success("وظیفه دوباره باز شد."); onChanged(); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const statusMut = trpc.crm.updateTaskStatus.useMutation({
    onSuccess: (res) => { emitMutationResult(res); toast.success("وضعیت به‌روزرسانی شد."); onChanged(); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const delTaskMut = trpc.crm.deleteTask.useMutation({
    onSuccess: () => { toast.success("وظیفه حذف شد."); setConfirmDelete(false); onChanged(); },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <>
      <Drawer
        open={task !== null}
        onClose={onClose}
        title={task?.title || "جزئیات وظیفه"}
        subtitle={task ? `سررسید: ${formatJalaliDateTime(task.dueAt)}` : undefined}
        footer={
          <div className="flex flex-wrap justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {can("tasks.manage") && task?.status !== "done" ? (
                <Button onClick={() => task && completeMut.mutate(tInput({ taskId: task.id }))} loading={completeMut.isPending}>
                  <CheckCircle2 className="ml-1 h-4 w-4" /> تکمیل (+XP)
                </Button>
              ) : null}
              {can("tasks.manage") && task?.status !== "in_progress" && task?.status !== "done" ? (
                <Button variant="secondary" onClick={() => task && statusMut.mutate(tInput({ taskId: task.id, status: "in_progress" }))}>شروع انجام</Button>
              ) : null}
              {can("tasks.manage") && task?.status === "done" ? (
                <Button variant="outline" onClick={() => task && reopenMut.mutate(tInput({ taskId: task.id }))}>
                  <RotateCcw className="ml-1 h-4 w-4" /> باز کردن مجدد
                </Button>
              ) : null}
            </div>
            <div className="flex gap-2">
              {can("tasks.manage") ? (
                <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>حذف</Button>
              ) : null}
              <Button variant="outline" onClick={onClose}>بستن</Button>
            </div>
          </div>
        }
      >
        {task ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={task.status} label={TASK_STATUS_LABELS[task.status]} />
              <Badge tone={task.priority === "urgent" ? "red" : "amber"}>اولویت: {PRIORITY_LABELS[task.priority] || task.priority}</Badge>
              {task.xpReward ? <Badge tone="purple">{toFaDigits(task.xpReward)} XP پاداش</Badge> : null}
            </div>
            {task.description ? <p className="rounded-xl bg-[var(--bg-muted)] p-3 text-sm leading-relaxed">{task.description}</p> : null}
            {task.completedAt ? <p className="text-xs text-[var(--success)]">تکمیل‌شده در {formatJalaliDateTime(task.completedAt)}</p> : null}
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <Clock className="h-3.5 w-3.5" /> ثبت‌شده: {formatJalaliDate(task.createdAt)}
            </div>

            <FileAttachments taskId={task.id} />

            <div className="space-y-3 rounded-2xl border border-[var(--border-color)] p-4">
              <h4 className="flex items-center gap-2 text-sm font-bold">
                <MessageSquare className="h-4 w-4 text-[var(--accent-primary)]" /> دیدگاه‌ها و گفت‌وگو ({toFaDigits(commentsQuery.data?.length ?? 0)})
              </h4>
              <div className="space-y-2">
                {(commentsQuery.data ?? []).map((c) => (
                  <div key={c.id} className="rounded-xl bg-[var(--bg-muted)] p-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold">{c.authorName}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-[var(--text-faint)]">{formatJalaliDateTime(c.createdAt)}</span>
                        {c.memberId === member.id || can("tasks.manage") ? (
                          <button type="button" onClick={() => delCommentMut.mutate(tInput({ commentId: c.id }))} className="text-[var(--danger)]" aria-label="حذف نظر">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed">{c.body}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="نظر یا گزارش پیشرفت خود را بنویسید..." />
                <Button size="sm" disabled={!comment.trim()} loading={addCommentMut.isPending} onClick={() => addCommentMut.mutate(tInput({ taskId: task.id, body: comment }))}>
                  ارسال نظر
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => task && delTaskMut.mutate(tInput({ taskId: task.id }))}
        title="حذف وظیفه"
        description={`وظیفه «${task?.title}» حذف شود؟`}
        confirmLabel="حذف نهایی"
        danger
        loading={delTaskMut.isPending}
      />
    </>
  );
}

const EVENT_TYPE_META: Record<string, { label: string; tone: "blue" | "purple" | "amber" | "green" | "red" | "neutral" }> = {
  booking: { label: "نوبت / رزرو", tone: "blue" },
  task: { label: "وظیفه", tone: "amber" },
  followup: { label: "پیگیری مشتری", tone: "purple" },
  contract: { label: "قرارداد", tone: "green" },
};

export function CalendarView() {
  const { tInput, template, visibleModules } = useWorkspace();
  const [selectedDay, setSelectedDay] = useState(tehranDateKey(new Date()));
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [typeFilter, setTypeFilter] = useState("all");

  const [defaultRange] = useState(() => {
    const start = new Date();
    const end = new Date(start.getTime() + 30 * 86400000);
    return { from: tehranDateKey(start), to: tehranDateKey(end) };
  });
  const query = trpc.crm.calendarEvents.useQuery(
    tInput({ from: range?.from ?? defaultRange.from, to: range?.to ?? defaultRange.to }),
    { enabled: !!range, retry: false },
  );

  const events = (query.data ?? []).filter((e) => typeFilter === "all" || e.type === typeFilter);
  const markers = useMemo(() => {
    const m: Record<string, { count: number }> = {};
    events.forEach((e) => {
      const k = tehranDateKey(e.start);
      m[k] = { count: (m[k]?.count ?? 0) + 1 };
    });
    return m;
  }, [events]);

  const dayEvents = events.filter((e) => tehranDateKey(e.start) === selectedDay).sort((a, b) => String(a.start).localeCompare(String(b.start)));
  const upcoming = events.filter((e) => String(e.start) >= new Date().toISOString()).slice(0, 15);

  const targetModulePath = (type: string) => {
    const viewKey = type === "booking" ? "bookings" : type === "task" || type === "followup" ? "tasks" : "contracts";
    return visibleModules.find((m) => m.view === viewKey)?.path || "/app";
  };

  return (
    <div className="space-y-5">
      <PageHeader title="تقویم شمسی عملیات" description={`نمای یکپارچه ${template.bookingNoun}، وظایف، پیگیری‌های مشتری و سررسید قراردادها در تقویم جلالی.`} />
      <div className="flex flex-wrap gap-2">
        {[{ key: "all", label: "همه رویدادها" }, ...Object.entries(EVENT_TYPE_META).map(([k, v]) => ({ key: k, label: v.label }))].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTypeFilter(t.key)}
            className={`min-h-11 rounded-xl px-3.5 text-xs font-medium transition ${typeFilter === t.key ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-surface)] border border-[var(--border-color)]"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <JalaliMonthCalendar
              selectedDateKey={selectedDay}
              onSelectDate={setSelectedDay}
              markers={markers}
              onMonthRangeChange={(from, to) => setRange({ from, to })}
            />
            {query.isLoading ? <p className="text-xs text-[var(--text-secondary)]">در حال دریافت رویدادهای ماه...</p> : null}
          </div>
          <div className="space-y-4">
            <div className="brand-card p-4">
              <h3 className="mb-3 text-sm font-bold">رویدادهای {formatJalaliDate(`${selectedDay}T12:00:00+03:30`)}</h3>
              <div className="space-y-2">
                {dayEvents.length ? (
                  dayEvents.map((e) => {
                    const meta = EVENT_TYPE_META[e.type] || { label: e.type, tone: "neutral" as const };
                    return (
                      <div key={e.id} className="rounded-xl border border-[var(--border-color)] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <span className="text-xs font-bold" dir="ltr">{formatTimeFa(e.start)}</span>
                        </div>
                        <p className="mt-2 text-xs font-bold">{e.title}</p>
                        {e.subtitle ? <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{e.subtitle}</p> : null}
                        <div className="mt-2 flex items-center justify-between text-[11px]">
                          <StatusBadge status={e.status} />
                          <Link to={targetModulePath(e.type)} className="inline-flex min-h-8 items-center text-[var(--accent-primary)] hover:underline">
                            باز کردن در ماژول ←
                          </Link>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="py-6 text-center text-xs text-[var(--text-secondary)]">رویدادی در این روز ثبت نشده است.</p>
                )}
              </div>
            </div>

            <div className="brand-card p-4">
              <h3 className="mb-3 text-sm font-bold">رویدادهای پیش‌روی ماه</h3>
              <ul className="space-y-2">
                {upcoming.slice(0, 8).map((e) => (
                  <li key={`up-${e.id}`} className="rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-xs">
                    <p className="font-semibold">{e.title}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{formatJalaliDate(e.start)} ساعت {formatTimeFa(e.start)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
