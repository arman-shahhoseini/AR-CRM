import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Shield, Trash2, UserPlus, Building, Mail } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatJalaliDate, formatTimeFa, tehranDateKey, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import { PERMISSION_LABELS } from "@contracts/constants";
import {
  Badge,
  Button,
  ConfirmModal,
  CopyButton,
  DataTable,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  Select,
  Tabs,
  type DataColumn,
} from "@/components/common";
import { JalaliDatePicker } from "@/components/pickers";
import { queryErrorView } from "@/components/ModulePrimitives";
import type { MemberRow, InvitationRow, BranchRow, ShiftRow } from "@/lib/router-types";

export function TeamView() {
  const [tab, setTab] = useState("members");

  return (
    <div className="space-y-5">
      <PageHeader
        title="تیم، نقش‌ها و ساختار سازمانی"
        description="مدیریت اعضا، دعوت همکاران با لینک اختصاصی، نقش‌های سفارشی، شعب و تیم‌های کاری."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "members", label: "اعضای تیم" },
          { key: "invitations", label: "دعوت‌نامه‌ها" },
          { key: "roles", label: "نقش‌ها و دسترسی‌ها" },
          { key: "branches", label: "شعب" },
          { key: "teams", label: "تیم‌های کاری" },
        ]}
      />
      {tab === "members" ? <MembersTab /> : null}
      {tab === "invitations" ? <InvitationsTab /> : null}
      {tab === "roles" ? <RolesTab /> : null}
      {tab === "branches" ? <BranchesTab /> : null}
      {tab === "teams" ? <TeamsTab /> : null}
    </div>
  );
}

function MembersTab() {
  const { can, tInput, template, membersDirectory } = useWorkspace();
  const query = trpc.team.listMembers.useQuery(tInput(), { retry: false });
  const [editing, setEditing] = useState<MemberRow | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);

  if (query.isLoading) return <PageLoading />;
  if (query.isError) return <>{queryErrorView(query.error, () => void query.refetch())}</>;

  const rows = query.data ?? [];
  const columns: DataColumn<MemberRow>[] = [
    {
      key: "name",
      header: "عضو",
      render: (m) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: m.avatarColor || "#AD3926" }}>
            {(m.displayName || "؟").slice(0, 1)}
          </span>
          <div>
            <p className="font-bold">{m.displayName}</p>
            <p className="text-xs font-normal text-[var(--text-secondary)]">{m.jobRoleLabel || m.jobRole}</p>
          </div>
        </div>
      ),
    },
    { key: "branch", header: "شعبه / تیم", render: (m) => <span className="text-xs">{m.branchName || "شعبه مرکزی"}{m.teamName ? ` • ${m.teamName}` : ""}</span>, hideOnMobileCard: true },
    { key: "xp", header: "XP و سطح", render: (m) => <span className="text-xs font-bold text-[var(--accent-primary)]">{toFaDigits(m.xp)} XP</span>, hideOnMobileCard: true },
    { key: "status", header: "وضعیت", render: (m) => <Badge tone={m.status === "active" ? "green" : "amber"}>{m.status === "active" ? "فعال" : m.status === "invited" ? "دعوت‌شده" : "معلق"}</Badge> },
    {
      key: "actions",
      header: "عملیات",
      render: (m) =>
        can("team.manage") && m.jobRole !== "owner" ? (
          <Button size="sm" variant="outline" onClick={() => setEditing(m)}>نقش و دسترسی</Button>
        ) : (
          <span className="text-xs text-[var(--text-faint)]">{m.jobRole === "owner" ? "مالک فضا" : "—"}</span>
        ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        {can("team.manage") ? <Button onClick={() => setInviteOpen(true)}><UserPlus className="ml-1.5 h-4 w-4" /> دعوت همکار جدید</Button> : null}
      </div>
      <DataTable columns={columns} rows={rows} />
      {editing ? <EditMemberModal key={editing.id} member={editing} onClose={() => setEditing(null)} /> : null}
      {inviteOpen ? <InviteMemberModal open onClose={() => setInviteOpen(false)} /> : null}
      <p className="text-xs text-[var(--text-faint)]">نقش‌های استاندارد صنف: {template.roles.map((r) => r.labelFa).join("، ")} — {toFaDigits(membersDirectory.length)} عضو فعال در دایرکتوری.</p>
    </div>
  );
}

function EditMemberModal({ member, onClose }: { member: MemberRow; onClose: () => void }) {
  const { tInput, template, roles } = useWorkspace();
  const utils = trpc.useUtils();
  const [jobRole, setJobRole] = useState(member.jobRole);
  const [jobRoleLabel, setJobRoleLabel] = useState(member.jobRoleLabel || "");
  const [branchName, setBranchName] = useState(member.branchName || "");
  const [teamName, setTeamName] = useState(member.teamName || "");
  const [status, setStatus] = useState<"active" | "suspended">(member.status === "suspended" ? "suspended" : "active");
  const [customRoleId, setCustomRoleId] = useState(member.customRoleId ? String(member.customRoleId) : "");
  const [perms, setPerms] = useState<string[]>((member.permissions as string[]) || []);
  const [mode, setMode] = useState<"preset" | "custom">(member.customRoleId ? "custom" : "preset");
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.team.updateMember.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("اطلاعات عضو و دسترسی‌ها به‌روزرسانی شد.");
      void utils.team.listMembers.invalidate();
      void utils.orgs.context.invalidate();
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const applyPreset = (rk: string) => {
    setJobRole(rk);
    const r = template.roles.find((x) => x.key === rk);
    if (r) {
      setJobRoleLabel(r.labelFa);
      setPerms(r.permissions as string[]);
    }
  };

  const allPermItems = Array.from(new Set([...perms, ...template.roles.flatMap((r) => r.permissions as string[])])).map((k) => ({
    key: k,
    label: PERMISSION_LABELS[k] || k,
  }));

  return (
    <Modal
      open={member !== null}
      onClose={onClose}
      title={`ویرایش دسترسی «${member?.displayName || ""}»`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button
            loading={mut.isPending}
            onClick={() => {
              if (!member) return;
              mut.mutate(
                tInput({
                  memberId: member.id,
                  jobRole,
                  jobRoleLabel: jobRoleLabel || undefined,
                  branchName: branchName || undefined,
                  teamName: teamName || undefined,
                  status,
                  customRoleId: mode === "custom" && customRoleId ? Number(customRoleId) : null,
                  permissions: mode === "preset" ? undefined : perms,
                }),
              );
            }}
          >
            ذخیره تغییرات
          </Button>
        </>
      }
    >
      {member ? (
        <div className="space-y-4">
          {err ? <ErrorBanner message={err} /> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="نقش صنفی">
              <Select
                value={jobRole}
                onChange={(e) => {
                  if (mode === "preset") applyPreset(e.target.value);
                  else { setJobRole(e.target.value); const r = template.roles.find((x) => x.key === e.target.value); if (r) setJobRoleLabel(r.labelFa); }
                }}
              >
                {template.roles.map((r) => <option key={r.key} value={r.key}>{r.labelFa}</option>)}
                {!template.roles.some((r) => r.key === jobRole) ? <option value={jobRole}>{member.jobRoleLabel || jobRole}</option> : null}
              </Select>
            </Field>
            <Field label="عنوان نمایشی شغل"><Input value={jobRoleLabel} onChange={(e) => setJobRoleLabel(e.target.value)} /></Field>
            <Field label="شعبه"><Input value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder="شعبه مرکزی" /></Field>
            <Field label="تیم کاری"><Input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="مثلاً فروش" /></Field>
            <Field label="وضعیت عضویت">
              <Select value={status} onChange={(e) => setStatus(e.target.value as "active" | "suspended")}>
                <option value="active">فعال</option>
                <option value="suspended">تعلیق‌شده (عدم دسترسی)</option>
              </Select>
            </Field>
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--border-color)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold">منبع دسترسی‌ها</span>
              <Tabs
                value={mode}
                onChange={(v) => setMode(v as "preset" | "custom")}
                items={[{ key: "preset", label: "پیش‌فرض نقش" }, { key: "custom", label: "سفارشی / نقش سفارشی" }]}
              />
            </div>
            {mode === "custom" ? (
              <>
                {roles.length > 0 ? (
                  <Field label="انتخاب نقش سفارشی سازمان (اختیاری)">
                    <Select
                      value={customRoleId}
                      onChange={(e) => {
                        setCustomRoleId(e.target.value);
                        const cr = roles.find((x) => String(x.id) === e.target.value);
                        if (cr) setPerms((cr.permissions as string[]) || []);
                      }}
                    >
                      <option value="">انتخاب دستی زیر</option>
                      {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </Select>
                  </Field>
                ) : null}
                <div className="grid max-h-56 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {allPermItems.map((p) => {
                    const checked = perms.includes(p.key);
                    return (
                      <label key={p.key} className="flex min-h-10 items-center gap-2 rounded-lg bg-[var(--bg-muted)] px-2.5 text-xs">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setPerms(e.target.checked ? [...perms, p.key] : perms.filter((x) => x !== p.key))}
                          className="h-4 w-4 accent-[var(--accent-primary)]"
                        />
                        {p.label}
                      </label>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">مجوزهای متناسب با نقش انتخاب‌شده اعمال می‌شوند (محرمانگی بالینی به‌طور خودکار حفظ می‌شود).</p>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

function InviteMemberModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tInput, template } = useWorkspace();
  const utils = trpc.useUtils();
  const [displayName, setDisplayName] = useState("");
  const [jobRole, setJobRole] = useState(template.roles[1]?.key || template.roles[0]?.key || "staff");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<{ inviteUrl: string; smsStatus: string; message: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const mut = trpc.team.inviteMember.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      setResult({ inviteUrl: res.inviteUrl, smsStatus: res.smsStatus, message: res.message });
      void utils.team.listMembers.invalidate();
      void utils.team.listInvitations.invalidate();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal open={open} onClose={onClose} title="دعوت همکار به فضای کاری" size="md">
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        {result ? (
          <div className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-muted)] p-4">
            <p className="text-sm font-bold text-[var(--success)]">دعوت‌نامه با موفقیت ایجاد شد</p>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{result.message}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface)] p-3 text-xs" dir="ltr">
              <span className="max-w-[200px] truncate font-mono">{result.inviteUrl}</span>
              <CopyButton value={result.inviteUrl} label="کپی لینک" />
            </div>
            <div className="flex justify-end">
              <Button size="sm" onClick={onClose}>متوجه شدم</Button>
            </div>
          </div>
        ) : (
          <>
            <Field label="نام و نام خانوادگی همکار" required><Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></Field>
            <Field label="نقش صنفی" required>
              <Select value={jobRole} onChange={(e) => setJobRole(e.target.value)}>
                {template.roles.filter((r) => r.key !== "owner").map((r) => <option key={r.key} value={r.key}>{r.labelFa}</option>)}
              </Select>
            </Field>
            <Field label="ایمیل" hint="برای دعوت ایمیلی وارد کنید (یکی از ایمیل یا موبایل لازم است)">
              <Input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="شماره موبایل" hint="برای پیامک دعوت (در صورت پیکربندی سرویس پیامک)">
              <Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09123456789" />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={onClose}>انصراف</Button>
              <Button
                loading={mut.isPending}
                onClick={() => {
                  setErr(null);
                  mut.mutate(tInput({ displayName, jobRole, email: email || "", phone: phone || undefined }));
                }}
              >
                <Mail className="ml-1.5 h-4 w-4" /> ساخت دعوت‌نامه
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function InvitationsTab() {
  const { tInput, can } = useWorkspace();
  const utils = trpc.useUtils();
  const query = trpc.team.listInvitations.useQuery(tInput(), { retry: false });
  const revokeMut = trpc.team.revokeInvitation.useMutation({
    onSuccess: () => {
      toast.success("دعوت‌نامه لغو شد.");
      void utils.team.listInvitations.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  if (query.isLoading) return <PageLoading />;
  if (query.isError) return <>{queryErrorView(query.error, () => void query.refetch())}</>;
  const rows = query.data ?? [];

  return (
    <DataTable
      rows={rows}
      columns={[
        { key: "name", header: "فرد دعوت‌شده", render: (i: InvitationRow) => <div><p className="font-bold">{i.displayName}</p><p className="text-xs text-[var(--text-secondary)]">{i.jobRoleLabel}</p></div> },
        { key: "contact", header: "راه ارتباطی", render: (i: InvitationRow) => <span dir="ltr" className="text-xs">{i.email || toFaDigits(i.phone || "—")}</span>, hideOnMobileCard: true },
        { key: "status", header: "وضعیت", render: (i: InvitationRow) => <Badge tone={i.status === "accepted" ? "green" : i.status === "revoked" ? "red" : "amber"}>{i.status === "accepted" ? "پذیرفته‌شده" : i.status === "revoked" ? "لغوشده" : "در انتظار پذیرش"}</Badge> },
        {
          key: "actions",
          header: "عملیات",
          render: (i: InvitationRow) =>
            can("team.manage") && i.status !== "accepted" && i.status !== "revoked" ? (
              <div className="flex flex-wrap items-center gap-2">
                <CopyButton value={`${window.location.origin}/invite/${i.token}`} label="لینک دعوت" />
                <Button size="sm" variant="danger" loading={revokeMut.isPending} onClick={() => revokeMut.mutate(tInput({ invitationId: i.id }))}>لغو</Button>
              </div>
            ) : <span className="text-xs text-[var(--text-faint)]">—</span>,
        },
      ]}
      empty={<EmptyState title="دعوت‌نامه‌ای ثبت نشده" description="از تب اعضای تیم همکاران خود را دعوت کنید." />}
    />
  );
}

function RolesTab() {
  const { tInput, template, can, allPermissions } = useWorkspace();
  const utils = trpc.useUtils();
  const customQuery = trpc.team.listCustomRoles.useQuery(tInput(), { retry: false });
  const [modal, setModal] = useState<{ id?: number; name: string; permissions: string[] } | null>(null);
  const [delId, setDelId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const saveMut = trpc.team.saveCustomRole.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("نقش سفارشی ذخیره شد.");
      setModal(null);
      void utils.team.listCustomRoles.invalidate();
      void utils.orgs.context.invalidate();
    },
    onError: (e) => setErr(friendlyError(e)),
  });
  const delMut = trpc.team.deleteCustomRole.useMutation({
    onSuccess: () => {
      toast.success("نقش سفارشی حذف شد.");
      setDelId(null);
      void utils.team.listCustomRoles.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const permGroups = useMemo(() => {
    const map = new Map<string, Array<{ key: string; label: string }>>();
    const base = allPermissions.length ? allPermissions : template.roles.flatMap((r) => (r.permissions as string[]).map((k) => ({ key: k, label: PERMISSION_LABELS[k] || k, group: "عمومی" })));
    const customOnly = Array.from(new Set(((customQuery.data ?? []).flatMap((r) => (r.permissions as string[]) || [])))).filter((k) => !base.some((b) => b.key === k));
    base.forEach((p) => {
      const g = p.group || "سایر";
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push({ key: p.key, label: p.label });
    });
    if (customOnly.length) map.set("سایر مجوزهای صنفی", customOnly.map((k) => ({ key: k, label: PERMISSION_LABELS[k] || k })));
    return Array.from(map.entries());
  }, [allPermissions, template.roles, customQuery.data]);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-3 text-sm font-bold">نقش‌های استاندارد این صنف</h3>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {template.roles.map((r) => (
            <div key={r.key} className="brand-card p-4">
              <div className="flex items-center justify-between">
                <p className="font-bold">{r.labelFa}</p>
                <Badge tone={r.key === "owner" ? "purple" : "neutral"}>{toFaDigits(r.permissions.length)} مجوز</Badge>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">{r.dashboardFocus}</p>
              <div className="mt-3 flex flex-wrap gap-1">
                {(r.permissions as string[]).slice(0, 8).map((p) => <span key={p} className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">{PERMISSION_LABELS[p] || p}</span>)}
                {r.permissions.length > 8 ? <span className="text-[10px] text-[var(--text-faint)]">+{toFaDigits(r.permissions.length - 8)} مورد دیگر</span> : null}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold"><Shield className="h-4 w-4 text-[var(--accent-primary)]" /> نقش‌های سفارشی سازمان</h3>
          {can("team.manage") ? (
            <Button size="sm" onClick={() => { setErr(null); setModal({ name: "", permissions: [] }); }}><Plus className="ml-1 h-3.5 w-3.5" /> نقش سفارشی</Button>
          ) : null}
        </div>
        {err ? <ErrorBanner message={err} /> : null}
        {customQuery.data?.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {customQuery.data.map((cr) => (
              <div key={cr.id} className="brand-card flex items-center justify-between p-4">
                <div>
                  <p className="font-bold">{cr.name}</p>
                  <p className="text-xs text-[var(--text-secondary)]">{toFaDigits(((cr.permissions as string[]) || []).length)} مجوز</p>
                </div>
                {can("team.manage") ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setModal({ id: cr.id, name: cr.name, permissions: (cr.permissions as string[]) || [] })}>ویرایش</Button>
                    <Button size="sm" variant="ghost" onClick={() => setDelId(cr.id)} aria-label="حذف نقش"><Trash2 className="h-4 w-4 text-[var(--danger)]" /></Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">هنوز نقش سفارشی ساخته نشده است.</p>
        )}
      </div>

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal?.id ? "ویرایش نقش سفارشی" : "ساخت نقش سفارشی"}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)}>انصراف</Button>
            <Button loading={saveMut.isPending} onClick={() => modal && saveMut.mutate(tInput({ id: modal.id, name: modal.name, permissions: modal.permissions }))}>ذخیره نقش</Button>
          </>
        }
      >
        {modal ? (
          <div className="space-y-4">
            <Field label="نام نقش" required><Input value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} placeholder="مثلاً سرپرست صندوق" /></Field>
            {permGroups.map(([g, items]) => (
              <div key={g}>
                <p className="mb-1.5 text-xs font-bold text-[var(--text-secondary)]">{g}</p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {items.map((p) => (
                    <label key={p.key} className="flex min-h-10 items-center gap-2 rounded-lg bg-[var(--bg-muted)] px-2.5 text-xs">
                      <input
                        type="checkbox"
                        checked={modal.permissions.includes(p.key)}
                        onChange={(e) =>
                          setModal({
                            ...modal,
                            permissions: e.target.checked ? [...modal.permissions, p.key] : modal.permissions.filter((x) => x !== p.key),
                          })
                        }
                        className="h-4 w-4 accent-[var(--accent-primary)]"
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </Modal>

      <ConfirmModal
        open={delId !== null}
        onClose={() => setDelId(null)}
        onConfirm={() => delId && delMut.mutate(tInput({ id: delId }))}
        title="حذف نقش سفارشی"
        description="آیا از حذف این نقش سفارشی اطمینان دارید؟"
        danger
        loading={delMut.isPending}
      />
    </div>
  );
}

function BranchesTab() {
  const { tInput, can } = useWorkspace();
  const utils = trpc.useUtils();
  const query = trpc.team.listBranches.useQuery(tInput());
  const [form, setForm] = useState<{ id?: number; name: string; city: string; address: string; phone: string; managerName: string } | null>(null);
  const [delId, setDelId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const saveMut = trpc.team.createBranch.useMutation({ onSuccess: () => { toast.success("شعبه ساخته شد."); setForm(null); void utils.team.listBranches.invalidate(); }, onError: (e) => setErr(friendlyError(e)) });
  const updateMut = trpc.team.updateBranch.useMutation({ onSuccess: () => { toast.success("شعبه ویرایش شد."); setForm(null); void utils.team.listBranches.invalidate(); }, onError: (e) => setErr(friendlyError(e)) });
  const delMut = trpc.team.deleteBranch.useMutation({ onSuccess: () => { toast.success("شعبه حذف شد."); setDelId(null); void utils.team.listBranches.invalidate(); }, onError: (e) => toast.error(friendlyError(e)) });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {can("team.manage") ? <Button onClick={() => setForm({ name: "", city: "", address: "", phone: "", managerName: "" })}><Plus className="ml-1 h-4 w-4" /> افزودن شعبه</Button> : null}
      </div>
      {err ? <ErrorBanner message={err} /> : null}
      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(query.data ?? []).map((b: BranchRow) => (
            <div key={b.id} className="brand-card p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 font-bold"><Building className="h-4 w-4 text-[var(--accent-primary)]" /> {b.name}</p>
                {b.isMain ? <Badge tone="purple">شعبه مرکزی</Badge> : null}
              </div>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{b.city || "—"} {b.address ? `• ${b.address}` : ""}</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{b.managerName ? `مدیر: ${b.managerName} • ` : ""}{b.phone ? `تلفن: ${toFaDigits(b.phone)}` : ""}</p>
              {can("team.manage") ? (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setForm({ id: b.id, name: b.name, city: b.city || "", address: b.address || "", phone: b.phone || "", managerName: b.managerName || "" })}>ویرایش</Button>
                  {!b.isMain ? <Button size="sm" variant="ghost" onClick={() => setDelId(b.id)}><Trash2 className="h-4 w-4 text-[var(--danger)]" /></Button> : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "ویرایش شعبه" : "افزودن شعبه جدید"}
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)}>انصراف</Button>
            <Button
              loading={saveMut.isPending || updateMut.isPending}
              onClick={() => {
                if (!form) return;
                if (form.id) updateMut.mutate(tInput({ branchId: form.id, name: form.name, city: form.city, address: form.address, phone: form.phone, managerName: form.managerName }));
                else saveMut.mutate(tInput({ name: form.name, city: form.city || undefined, address: form.address || undefined, phone: form.phone || undefined, managerName: form.managerName || undefined }));
              }}
            >
              ذخیره شعبه
            </Button>
          </>
        }
      >
        {form ? (
          <div className="space-y-3">
            <Field label="نام شعبه" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="شهر"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
            <Field label="نشانی"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="تلفن"><Input dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              <Field label="نام مدیر شعبه"><Input value={form.managerName} onChange={(e) => setForm({ ...form, managerName: e.target.value })} /></Field>
            </div>
          </div>
        ) : null}
      </Modal>
      <ConfirmModal open={delId !== null} onClose={() => setDelId(null)} onConfirm={() => delId && delMut.mutate(tInput({ branchId: delId }))} title="حذف شعبه" description="شعبه حذف شود؟" danger loading={delMut.isPending} />
    </div>
  );
}

function TeamsTab() {
  const { tInput, can } = useWorkspace();
  const utils = trpc.useUtils();
  const query = trpc.team.listTeams.useQuery(tInput());
  const [name, setName] = useState("");
  const [color, setColor] = useState("#AD3926");

  const saveMut = trpc.team.saveTeam.useMutation({
    onSuccess: () => { toast.success("تیم ذخیره شد."); setName(""); void utils.team.listTeams.invalidate(); },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-4">
      {can("team.manage") ? (
        <div className="brand-card flex flex-wrap items-end gap-3 p-4">
          <Field label="نام تیم جدید" className="min-w-[200px] flex-1"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً تیم فروش الف" /></Field>
          <Field label="رنگ تیم"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border border-[var(--border-color)] bg-transparent" aria-label="رنگ تیم" /></Field>
          <Button disabled={name.trim().length < 2} loading={saveMut.isPending} onClick={() => saveMut.mutate(tInput({ name: name.trim(), color }))}>ساخت تیم</Button>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(query.data ?? []).map((t) => (
          <div key={t.id} className="brand-card flex items-center gap-3 p-4">
            <span className="h-9 w-9 rounded-xl" style={{ backgroundColor: t.color || "#AD3926" }} />
            <p className="font-bold">{t.name}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const ATTENDANCE_STATUS: Record<string, { label: string; tone: "green" | "red" | "amber" | "blue" | "neutral" }> = {
  scheduled: { label: "برنامه‌ریزی‌شده", tone: "neutral" },
  present: { label: "حاضر", tone: "green" },
  absent: { label: "غایب", tone: "red" },
  leave: { label: "مرخصی", tone: "amber" },
  checked_in: { label: "ورود ثبت‌شده", tone: "blue" },
};

export function ShiftsView() {
  const { tInput, can, member, membersDirectory, branches } = useWorkspace();
  const utils = trpc.useUtils();
  const [weekStart, setWeekStart] = useState(() => tehranDateKey(new Date()));

  const shiftWeek = (deltaDays: number) => {
    const base = new Date(`${weekStart}T12:00:00+03:30`);
    setWeekStart(tehranDateKey(new Date(base.getTime() + deltaDays * 86400000)));
  };

  const endDate = useMemo(() => {
    const base = new Date(`${weekStart}T12:00:00+03:30`);
    return tehranDateKey(new Date(base.getTime() + 6 * 86400000));
  }, [weekStart]);

  const query = trpc.industry.listShifts.useQuery(tInput({ fromDate: weekStart, toDate: endDate }), { retry: false });
  const [modal, setModal] = useState<{ shiftId?: number; memberId: number; date: string; startTime: string; endTime: string; branchName: string; roleLabel: string } | null>(null);

  const saveMut = trpc.industry.saveShift.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("شیفت ذخیره شد.");
      setModal(null);
      void utils.industry.listShifts.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const attMut = trpc.industry.updateShiftAttendance.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت حضور به‌روزرسانی شد.");
      void utils.industry.listShifts.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="برنامه شیفت و حضور و غیاب"
        description={`هفته کاری از ${formatJalaliDate(`${weekStart}T12:00:00+03:30`)} تا ${formatJalaliDate(`${endDate}T12:00:00+03:30`)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => shiftWeek(-7)}>هفته قبل</Button>
            <Button variant="outline" size="sm" onClick={() => setWeekStart(tehranDateKey(new Date()))}>این هفته</Button>
            <Button variant="outline" size="sm" onClick={() => shiftWeek(7)}>هفته بعد</Button>
            {can("team.manage") ? (
              <Button size="sm" onClick={() => setModal({ memberId: member.id, date: weekStart, startTime: "09:00", endTime: "17:00", branchName: branches[0]?.name || "", roleLabel: "" })}>
                <Plus className="ml-1 h-4 w-4" /> شیفت جدید
              </Button>
            ) : null}
          </div>
        }
      />

      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <DataTable
          rows={query.data ?? []}
          columns={[
            { key: "member", header: "کارمند", render: (s: ShiftRow) => <div><p className="font-bold">{s.memberName}</p><p className="text-xs text-[var(--text-secondary)]">{s.roleLabel || s.memberRoleLabel}</p></div> },
            { key: "date", header: "تاریخ شیفت", render: (s: ShiftRow) => formatJalaliDate(`${s.date}T12:00:00+03:30`) },
            { key: "time", header: "ساعت", render: (s: ShiftRow) => <span dir="ltr" className="font-medium">{toFaDigits(s.startTime)} تا {toFaDigits(s.endTime)}</span> },
            {
              key: "att",
              header: "وضعیت حضور",
              render: (s: ShiftRow) => (
                <div>
                  <Badge tone={(ATTENDANCE_STATUS[s.status]?.tone) || "neutral"}>{ATTENDANCE_STATUS[s.status]?.label || s.status}</Badge>
                  {s.checkInAt ? <p className="mt-1 text-[10px] text-[var(--text-faint)]">ورود: {formatTimeFa(s.checkInAt)}{s.checkOutAt ? ` • خروج: ${formatTimeFa(s.checkOutAt)}` : ""}</p> : null}
                </div>
              ),
            },
            {
              key: "actions",
              header: "ثبت حضور / مدیریت",
              render: (s: ShiftRow) => {
                const isOwn = s.memberId === member.id;
                return (
                  <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {isOwn ? (
                      <>
                        <Button size="sm" variant="outline" onClick={() => attMut.mutate(tInput({ shiftId: s.id, action: "check_in" }))}>ثبت ورود</Button>
                        <Button size="sm" variant="ghost" onClick={() => attMut.mutate(tInput({ shiftId: s.id, action: "check_out" }))}>ثبت خروج</Button>
                      </>
                    ) : null}
                    {can("team.manage") ? (
                      <>
                        <Select
                          value={s.status}
                          onChange={(e) => attMut.mutate(tInput({ shiftId: s.id, action: e.target.value as "present" | "absent" | "leave" | "scheduled" }))}
                          className="min-h-10 w-32 text-xs"
                          aria-label="وضعیت حضور"
                        >
                          <option value="scheduled">برنامه‌ریزی‌شده</option>
                          <option value="present">حاضر</option>
                          <option value="absent">غایب</option>
                          <option value="leave">مرخصی</option>
                        </Select>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setModal({ shiftId: s.id, memberId: s.memberId, date: s.date, startTime: s.startTime, endTime: s.endTime, branchName: s.branchName || "", roleLabel: s.roleLabel || "" })}
                        >
                          ویرایش
                        </Button>
                      </>
                    ) : null}
                  </div>
                );
              },
            },
          ]}
          empty={<EmptyState title="شیفتی در این هفته ثبت نشده است" description="با انتخاب هفته دیگر یا ثبت شیفت جدید برنامه کاری تیم را بسازید." />}
        />
      )}

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal?.shiftId ? "ویرایش شیفت" : "ثبت شیفت جدید"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)}>انصراف</Button>
            <Button
              loading={saveMut.isPending}
              onClick={() => {
                if (!modal) return;
                saveMut.mutate(tInput({ shiftId: modal.shiftId, memberId: modal.memberId, date: modal.date, startTime: modal.startTime, endTime: modal.endTime, branchName: modal.branchName || undefined, roleLabel: modal.roleLabel || undefined }));
              }}
            >
              ذخیره شیفت
            </Button>
          </>
        }
      >
        {modal ? (
          <div className="space-y-3">
            <Field label="عضو تیم" required>
              <Select value={modal.memberId} onChange={(e) => setModal({ ...modal, memberId: Number(e.target.value) })}>
                {membersDirectory.map((m) => <option key={m.id} value={m.id}>{m.displayName} ({m.jobRoleLabel})</option>)}
              </Select>
            </Field>
            <Field label="تاریخ شیفت" required>
              <JalaliDatePicker value={modal.date} onChange={(dk) => setModal({ ...modal, date: dk })} required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="ساعت شروع" required><input type="time" dir="ltr" value={modal.startTime} onChange={(e) => setModal({ ...modal, startTime: e.target.value })} className="min-h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3" /></Field>
              <Field label="ساعت پایان" required><input type="time" dir="ltr" value={modal.endTime} onChange={(e) => setModal({ ...modal, endTime: e.target.value })} className="min-h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3" /></Field>
            </div>
            <Field label="شعبه"><Input value={modal.branchName} onChange={(e) => setModal({ ...modal, branchName: e.target.value })} placeholder={branches[0]?.name || "شعبه مرکزی"} /></Field>
            <Field label="نقش در شیفت"><Input value={modal.roleLabel} onChange={(e) => setModal({ ...modal, roleLabel: e.target.value })} /></Field>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
