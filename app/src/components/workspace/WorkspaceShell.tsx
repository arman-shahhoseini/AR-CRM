import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  Download,
  GitBranch,
  LogOut,
  Menu,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sun,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useCurrency } from "@/lib/i18n";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { usePwaInstall } from "@/components/PwaManager";
import { emitMutationResult } from "@/lib/celebrations";
import { friendlyError } from "@/lib/errors";
import { formatJalaliDate, toFaDigits, toTehranIso, timeAgoFa } from "@/lib/format";
import { GROUP_LABELS, GROUP_ORDER, findModuleForPath, normalizePath, resolveWorkspaceHref } from "@/lib/nav";
import { ParamisLogo, IconByName } from "@/lib/brand";
import { Badge, Button, ConfirmModal, ErrorBanner, Field, Input, Modal, Select, Tabs } from "@/components/common";
import { JalaliDatePicker, MoneyInput } from "@/components/pickers";
import type { ModuleGroup } from "@contracts/domain";

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const {
    org,
    template,
    member,
    realMember,
    can,
    isPublicDemo,
    asMemberId,
    setAsMemberId,
    personas,
    branches,
    activeBranch,
    setActiveBranch,
    visibleModules,
    setOrgId,
    myOrgs,
    tInput,
    user,
  } = useWorkspace();
  const { currency, setCurrency } = useCurrency();
  const { theme, setTheme } = useTheme();
  const { logout } = useAuth();
  const { canInstall, promptInstall } = usePwaInstall();
  const location = useLocation();
  const navigate = useNavigate();
  const utils = trpc.useUtils();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [demoLoginConfirm, setDemoLoginConfirm] = useState(false);

  const currentMatch = findModuleForPath(location.pathname, visibleModules, template);
  const currentLabel =
    currentMatch.status !== "missing"
      ? currentMatch.module.labelFa
      : "فضای کاری";

  // Keyboard shortcut Ctrl/Cmd + K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if (e.key === "Escape") {
        setMobileDrawer(false);
        setNotifOpen(false);
        setOrgMenuOpen(false);
        setBranchMenuOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const unreadQuery = trpc.notifications.unreadCount.useQuery(tInput(), { refetchInterval: 45_000 });
  const notifListQuery = trpc.notifications.list.useQuery(tInput({ limit: 20 }), { enabled: notifOpen });
  const markReadMut = trpc.notifications.markRead.useMutation({
    onSuccess: () => {
      void utils.notifications.unreadCount.invalidate();
      void utils.notifications.list.invalidate();
    },
  });
  const markAllMut = trpc.notifications.markAllRead.useMutation({
    onSuccess: () => {
      void utils.notifications.unreadCount.invalidate();
      void utils.notifications.list.invalidate();
      toast.success("همه اعلان‌ها خوانده شدند.");
    },
  });

  const resetDemoMut = trpc.orgs.resetDemo.useMutation({
    onSuccess: () => {
      toast.success("داده‌های نمونه فضای دمو بازنشانی شد.");
      void utils.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const quickDemoLoginMut = trpc.auth.quickDemoLogin.useMutation({
    onSuccess: () => {
      setDemoLoginConfirm(false);
      toast.success("ورود به حساب نمایشی انجام شد.");
      window.location.reload();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const settingsModule = visibleModules.find((m) => m.view === "settings" || m.key === "settings");
  const customersModule = visibleModules.find((m) => m.view === "customers");
  const tasksModule = visibleModules.find((m) => m.view === "tasks");
  const contextualModule =
    visibleModules.find((m) => ["orders", "bookings", "tables", "projects", "properties"].includes(m.view) && m.path !== "/app") || customersModule;

  const unread = Number(unreadQuery.data ?? 0);

  const sidebarBody = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[var(--bg-surface)]">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border-color)] px-4">
        <Link to="/" className="flex items-center gap-2" title="بازگشت به وب‌سایت پارامیس">
          <ParamisLogo size="sm" subtitle={false} />
          {(!collapsed || isMobile) && (
            <div className="leading-tight">
              <p className="text-sm font-black tracking-tight">پارامیس</p>
              <p className="text-[10px] text-[var(--text-secondary)]">سیستم‌عامل کسب‌وکار</p>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileDrawer(false)}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            aria-label="بستن منو"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            aria-label={collapsed ? "باز کردن نوار کناری" : "جمع کردن نوار کناری"}
            title={collapsed ? "باز کردن" : "جمع کردن"}
          >
            {collapsed ? <PanelRightOpen className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      {(!collapsed || isMobile) && (
        <div className="mx-3 mt-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-muted)]/60 px-3 py-2.5">
          <p className="truncate text-xs font-bold">{org.name}</p>
          <p className="truncate text-[11px] text-[var(--text-secondary)]">
            {template.nameFa} • {isPublicDemo ? "دموی عمومی" : member.jobRoleLabel || member.jobRole}
          </p>
        </div>
      )}

      <nav className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-2.5 py-3" aria-label="منوی ماژول‌های کسب‌وکار">
        {GROUP_ORDER.map((groupKey) => {
          const items = visibleModules.filter((m) => (m.group || "core") === (groupKey as ModuleGroup));
          if (!items.length) return null;
          return (
            <div key={groupKey}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest?.("a")) {
          setMobileDrawer(false);
          setOrgMenuOpen(false);
          setBranchMenuOpen(false);
          setProfileMenuOpen(false);
        }
      }}
    >
              {(!collapsed || isMobile) && (
                <p className="mb-1.5 px-2.5 text-[10px] font-bold tracking-wide text-[var(--text-faint)]">
                  {GROUP_LABELS[groupKey as ModuleGroup]}
                </p>
              )}
              <ul className="space-y-0.5">
                {items.map((m) => {
                  const isActive =
                    m.path === "/app"
                      ? normalizePath(location.pathname) === "/app"
                      : normalizePath(location.pathname) === normalizePath(m.path);
                  return (
                    <li key={m.key}>
                      <NavLink
                        to={m.path}
                        end={m.path === "/app"}
                        title={m.labelFa}
                        className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition ${
                          isActive
                            ? "bg-[var(--accent-soft)] font-bold text-[var(--accent-on-soft)]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                        } ${collapsed && !isMobile ? "justify-center px-0" : ""}`}
                      >
                        <span className={isActive ? "text-[var(--accent-primary)]" : ""}>
                          <IconByName name={m.icon} className="h-4.5 w-4.5" />
                        </span>
                        {(!collapsed || isMobile) && <span className="truncate">{m.labelFa}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-[var(--border-color)] p-3">
        <Link
          to="/demo"
          className={`flex min-h-11 items-center gap-2 rounded-xl bg-[var(--bg-muted)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)] ${
            collapsed && !isMobile ? "justify-center px-0" : ""
          }`}
        >
          <IconByName name="Sparkles" className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>دموی صنایع دیگر</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]" dir="rtl">
      {/* Desktop right sidebar */}
      <aside
        className={`hidden shrink-0 border-l border-[var(--border-color)] transition-all duration-200 lg:block ${
          collapsed ? "w-[78px]" : "w-[264px]"
        }`}
      >
        <div className={`fixed inset-y-0 right-0 z-30 hidden border-l border-[var(--border-color)] lg:block ${collapsed ? "w-[78px]" : "w-[264px]"}`}>
          {sidebarBody(false)}
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileDrawer ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/45" onClick={() => setMobileDrawer(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 right-0 w-[286px] max-w-[86vw] shadow-2xl" role="dialog" aria-modal="true" aria-label="منوی فضای کاری">
            {sidebarBody(true)}
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-page)]/90 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-2 px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMobileDrawer(true)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] lg:hidden"
                aria-label="باز کردن منوی فضای کاری"
              >
                <Menu className="h-5 w-5" />
              </button>

              {/* Org switcher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setOrgMenuOpen((o) => !o);
                    setBranchMenuOpen(false);
                    setProfileMenuOpen(false);
                  }}
                  className="flex min-h-11 max-w-[160px] items-center gap-2 rounded-xl px-2.5 text-sm hover:bg-[var(--bg-muted)] sm:max-w-[230px]"
                  aria-expanded={orgMenuOpen}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                    style={{ backgroundColor: org.accentColor || "#AD3926" }}
                  >
                    {org.name.slice(0, 1)}
                  </span>
                  <span className="hidden min-w-0 flex-col items-start text-right sm:flex">
                    <span className="max-w-full truncate font-bold leading-tight">{org.name}</span>
                    <span className="text-[11px] font-normal text-[var(--text-secondary)]">{template.nameFa}</span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" />
                </button>
                {orgMenuOpen ? (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 shadow-xl">
                    <p className="px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-faint)]">فضاهای کاری من</p>
                    {myOrgs.length ? (
                      myOrgs.map((o) => (
                        <button
                          key={o.orgId}
                          type="button"
                          onClick={() => {
                            setOrgId(o.orgId);
                            setOrgMenuOpen(false);
                            navigate("/app");
                          }}
                          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2.5 text-right text-sm hover:bg-[var(--bg-muted)]"
                        >
                          <span className="truncate">{o.name}</span>
                          {o.orgId === org.id ? <Check className="h-4 w-4 text-[var(--accent-primary)]" /> : null}
                        </button>
                      ))
                    ) : (
                      <p className="px-2.5 py-2 text-xs text-[var(--text-secondary)]">
                        {user ? "هنوز فضای کاری اختصاصی نساخته‌اید." : "برای ذخیره فضای کاری خود وارد حساب شوید."}
                      </p>
                    )}
                    <div className="my-1.5 border-t border-[var(--border-color)]" />
                    <Link to="/onboarding" className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
                      <Plus className="h-4 w-4" /> ساخت فضای کاری جدید
                    </Link>
                    <Link to="/demo" className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm hover:bg-[var(--bg-muted)]">
                      <Building2 className="h-4 w-4 text-[var(--text-secondary)]" /> دموی ۷ صنعت پیشرو
                    </Link>
                    <Link to="/" className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]">
                      بازگشت به وب‌سایت پارامیس
                    </Link>
                  </div>
                ) : null}
              </div>

              {/* Branch switcher */}
              {branches.length > 0 && (
                <div className="relative hidden md:block">
                  <button
                    type="button"
                    onClick={() => setBranchMenuOpen((o) => !o)}
                    className="flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    title="انتخاب شعبه"
                  >
                    <GitBranch className="h-4 w-4" />
                    <span>{activeBranch || "همه شعب"}</span>
                    <ChevronDown className="h-3 w-3" />
                  </button>
                  {branchMenuOpen ? (
                    <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveBranch(null);
                          setBranchMenuOpen(false);
                        }}
                        className="flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-right text-xs hover:bg-[var(--bg-muted)]"
                      >
                        همه شعب
                        {!activeBranch ? <Check className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> : null}
                      </button>
                      {branches.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setActiveBranch(b.name);
                            setBranchMenuOpen(false);
                          }}
                          className="flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-right text-xs hover:bg-[var(--bg-muted)]"
                        >
                          <span>
                            {b.name} {b.city ? `(${b.city})` : ""}
                          </span>
                          {activeBranch === b.name ? <Check className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> : null}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* Topbar actions */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-secondary)] hover:border-[var(--accent-primary)]"
                aria-label="جست‌وجوی سراسری (Ctrl+K)"
              >
                <Search className="h-4 w-4" />
                <span className="hidden md:inline">جست‌وجوی سراسری...</span>
                <kbd className="hidden rounded border border-[var(--border-color)] px-1.5 py-0.5 text-[10px] font-latin md:inline" dir="ltr">
                  Ctrl K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="flex min-h-11 items-center gap-1 rounded-xl bg-[var(--accent-primary)] px-3 text-xs font-bold text-white transition hover:opacity-95"
                title="ایجاد سریع"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden xl:inline">ایجاد سریع</span>
              </button>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setOrgMenuOpen(false);
                    setProfileMenuOpen(false);
                  }}
                  className="relative flex h-11 w-11 items-center justify-center rounded-xl hover:bg-[var(--bg-muted)]"
                  aria-label={`اعلان‌ها (${toFaDigits(unread)} خوانده‌نشده)`}
                >
                  <Bell className="h-5 w-5" />
                  {unread > 0 ? (
                    <span className="absolute left-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 text-[9px] font-bold text-white">
                      {toFaDigits(unread > 99 ? "۹۹+" : unread)}
                    </span>
                  ) : null}
                </button>
                {notifOpen ? (
                  <div className="absolute left-0 mt-2 w-[320px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 shadow-xl">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-sm font-bold">اعلان‌ها</p>
                      {unread > 0 ? (
                        <button
                          type="button"
                          onClick={() => markAllMut.mutate(tInput())}
                          className="min-h-9 rounded-lg px-2 text-xs text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                        >
                          خواندن همه
                        </button>
                      ) : null}
                    </div>
                    <div className="max-h-80 space-y-1.5 overflow-y-auto">
                      {notifListQuery.data?.length ? (
                        notifListQuery.data.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              if (!n.isRead) markReadMut.mutate(tInput({ id: n.id }));
                              setNotifOpen(false);
                              if (n.href) navigate(resolveWorkspaceHref(n.href, visibleModules, template));
                            }}
                            className={`w-full rounded-xl p-2.5 text-right transition hover:bg-[var(--bg-muted)] ${n.isRead ? "opacity-75" : "bg-[var(--accent-soft)]/40"}`}
                          >
                            <p className="text-xs font-bold">{n.title}</p>
                            {n.body ? <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{n.body}</p> : null}
                            <p className="mt-1 text-[10px] text-[var(--text-faint)]">{timeAgoFa(n.createdAt)}</p>
                          </button>
                        ))
                      ) : (
                        <p className="py-8 text-center text-xs text-[var(--text-secondary)]">اعلان جدیدی ندارید.</p>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => setCurrency(currency === "IRT" ? "IRR" : "IRT")}
                className="flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                title={currency === "IRT" ? "تغییر نمایش به ریال" : "تغییر نمایش به تومان"}
                aria-label="تغییر واحد پول نمایشی"
              >
                <Wallet className="h-4 w-4 text-[var(--accent-primary)]" />
                <span className="hidden sm:inline">{currency === "IRT" ? "تومان" : "ریال"}</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-[var(--bg-muted)]"
                aria-label={theme === "dark" ? "حالت روشن" : "حالت تاریک"}
                title={theme === "dark" ? "حالت روشن" : "حالت تاریک"}
              >
                {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>

              {canInstall ? (
                <button
                  type="button"
                  onClick={() => void promptInstall()}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                  title="نصب پارامیس روی دستگاه"
                  aria-label="نصب اپلیکیشن پارامیس"
                >
                  <Download className="h-5 w-5" />
                </button>
              ) : null}

              {/* Profile */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((o) => !o);
                    setOrgMenuOpen(false);
                    setNotifOpen(false);
                  }}
                  className="flex h-11 items-center gap-2 rounded-xl px-1.5 hover:bg-[var(--bg-muted)] sm:px-2"
                  aria-label="منوی پروفایل"
                >
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: member.avatarColor || "#AD3926" }}
                  >
                    {(member.displayName || "پ").slice(0, 1)}
                  </span>
                </button>
                {profileMenuOpen ? (
                  <div className="absolute left-0 mt-2 w-60 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 shadow-xl">
                    <div className="border-b border-[var(--border-color)] px-2.5 py-2">
                      <p className="truncate text-sm font-bold">{member.displayName}</p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {member.jobRoleLabel || member.jobRole} {user?.email ? `• ${user.email}` : isPublicDemo ? "• بازدیدکننده دمو" : ""}
                      </p>
                    </div>
                    {settingsModule ? (
                      <Link to={settingsModule.path} className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm hover:bg-[var(--bg-muted)]">
                        <UserCheck className="h-4 w-4 text-[var(--text-secondary)]" /> پروفایل و تنظیمات شخصی
                      </Link>
                    ) : null}
                    {user?.role === "admin" ? (
                      <Link to="/admin" className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
                        <ShieldCheck className="h-4 w-4" /> پنل مدیریت کل (Super Admin)
                      </Link>
                    ) : null}
                    <Link to="/help" className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm hover:bg-[var(--bg-muted)]">
                      راهنما و پشتیبانی
                    </Link>
                    {user ? (
                      <button
                        type="button"
                        onClick={() => logout()}
                        className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2.5 text-right text-sm text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      >
                        <LogOut className="h-4 w-4" /> خروج از حساب
                      </button>
                    ) : (
                      <Link to="/login" className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm font-bold text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
                        ورود یا ثبت‌نام
                      </Link>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        {/* Banners */}
        <div className="space-y-2 px-3 pt-3 sm:px-5">
          {org.isDemo ? (
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--accent-soft)]/50 px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone="lime">دموی زنده {template.nameFa}</Badge>
                  <span className="text-[var(--text-secondary)]">
                    {isPublicDemo
                      ? "می‌توانید اطلاعات ثبت کنید و نقش‌های مختلف را امتحان کنید؛ تنظیمات حساس و صورتحساب در دموی عمومی قفل است."
                      : "شما با حساب نمایشی این صنف وارد شده‌اید."}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {personas.length > 0 ? (
                    <label className="flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-2.5 text-xs">
                      <span className="text-[var(--text-secondary)]">نقش:</span>
                      <select
                        value={asMemberId ?? realMember.id}
                        onChange={(e) => {
                          const id = Number(e.target.value);
                          setAsMemberId(id === realMember.id ? null : id);
                        }}
                        className="max-w-[180px] bg-transparent font-medium outline-none"
                        aria-label="انتخاب پرسونای دمو"
                      >
                        {personas.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.displayName} ({p.jobRoleLabel || p.jobRole})
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  {!isPublicDemo && can("settings.manage") ? (
                    <button
                      type="button"
                      onClick={() => resetDemoMut.mutate(tInput())}
                      disabled={resetDemoMut.isPending}
                      className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-[var(--bg-surface)] px-3 text-xs font-medium hover:bg-[var(--bg-muted)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> بازنشانی دمو
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDemoLoginConfirm(true)}
                      className="inline-flex min-h-10 items-center rounded-xl bg-[var(--bg-surface)] px-3 text-xs font-medium hover:bg-[var(--bg-muted)]"
                    >
                      ورود با حساب نمایشی (دسترسی کامل)
                    </button>
                  )}
                  <Link
                    to={user ? "/onboarding" : "/register"}
                    className="inline-flex min-h-10 items-center rounded-xl bg-[var(--accent-primary)] px-3.5 text-xs font-bold text-white"
                  >
                    {user ? "ساخت فضای کاری خودتان" : "ثبت‌نام رایگان و ساخت فضا"}
                  </Link>
                </div>
              </div>
            </div>
          ) : null}

          {asMemberId && asMemberId !== realMember.id ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--cobalt)]/30 bg-[var(--cobalt)]/10 px-3.5 py-2.5 text-xs">
              <p>
                در حال پیش‌نمایش نقش <strong>{member.displayName}</strong> ({member.jobRoleLabel}) — منوها، داده‌ها و محدودیت‌های این نقش اعمال شده‌اند.
              </p>
              <button
                type="button"
                onClick={() => setAsMemberId(null)}
                className="min-h-9 rounded-lg bg-[var(--bg-surface)] px-3 font-bold text-[var(--cobalt)]"
              >
                بازگشت به نقش اصلی من
              </button>
            </div>
          ) : null}

          {!org.isDemo && org.subscriptionStatus === "trialing" && org.trialEndsAt ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
              <span>دوره آزمایشی فضای کاری شما فعال است و تا {formatJalaliDate(org.trialEndsAt)} اعتبار دارد.</span>
              {can("settings.manage") ? (
                <Link to="/app/billing" className="font-bold text-[var(--accent-primary)] hover:underline">
                  مشاهده پلن‌ها و ارتقای اشتراک ←
                </Link>
              ) : null}
            </div>
          ) : null}

          {!org.isDemo && (org.subscriptionStatus === "past_due" || org.subscriptionStatus === "cancelled" || org.subscriptionStatus === "expired") ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning-soft)] px-3.5 py-2 text-xs">
              <span>وضعیت اشتراک این فضای کاری «{org.subscriptionStatus === "past_due" ? "نیازمند تمدید" : "غیرفعال/منقضی"}» است.</span>
              {can("settings.manage") ? (
                <Link to="/app/billing" className="font-bold text-[var(--accent-primary)] hover:underline">
                  تمدید یا تغییر اشتراک ←
                </Link>
              ) : null}
            </div>
          ) : null}

          {activeBranch ? (
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs">
              <span>برچسب شعبه انتخاب‌شده: <strong>{activeBranch}</strong> <span className="text-[var(--text-faint)]">(برچسب نمایشی؛ داده‌ها در سطح کل فضای کاری نمایش داده می‌شوند)</span></span>
              <button type="button" onClick={() => setActiveBranch(null)} className="min-h-11 px-2 text-[var(--accent-primary)]">
                پاک کردن
              </button>
            </div>
          ) : null}
        </div>

        {/* Breadcrumbs */}
        <div className="px-3 pt-3 text-xs text-[var(--text-faint)] sm:px-5" aria-label="مسیر صفحه">
          <nav className="flex flex-wrap items-center gap-1.5">
            <Link to="/app" className="hover:text-[var(--accent-primary)]">
              فضای کاری
            </Link>
            <ChevronLeft className="h-3 w-3" />
            <span>{template.nameFa}</span>
            {location.pathname !== "/app" ? (
              <>
                <ChevronLeft className="h-3 w-3" />
                <span className="font-semibold text-[var(--text-primary)]">{currentLabel}</span>
              </>
            ) : null}
          </nav>
        </div>

        <main className="min-w-0 flex-1 px-3 pb-28 pt-4 sm:px-5 lg:pb-10">{children}</main>

        <footer className="hidden border-t border-[var(--border-color)] px-5 py-4 text-[11px] text-[var(--text-faint)] lg:flex lg:items-center lg:justify-between">
          <span>PARAMIS Business Operating System — اطلاعات فقط از داده‌های واقعی همین سازمان محاسبه می‌شوند.</span>
          <span>امروز: {formatJalaliDate(new Date())}</span>
        </footer>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-color)] bg-[var(--bg-surface)]/95 backdrop-blur lg:hidden"
        aria-label="ناوبری پایین موبایل"
      >
        <div className="grid grid-cols-5 items-stretch px-1 pt-1">
          <BottomItem to="/app" icon="LayoutDashboard" label="خانه" active={normalizePath(location.pathname) === "/app"} />
          {customersModule ? (
            <BottomItem to={customersModule.path} icon={customersModule.icon} label={customersModule.labelFa.slice(0, 10)} active={normalizePath(location.pathname) === customersModule.path} />
          ) : (
            <BottomItem to="/app" icon="Users" label="مشتریان" active={false} />
          )}
          {contextualModule ? (
            <BottomItem to={contextualModule.path} icon={contextualModule.icon} label={contextualModule.labelFa.slice(0, 10)} active={normalizePath(location.pathname) === contextualModule.path} />
          ) : null}
          {tasksModule ? (
            <BottomItem to={tasksModule.path} icon={tasksModule.icon} label={tasksModule.labelFa.slice(0, 8)} active={normalizePath(location.pathname) === tasksModule.path} />
          ) : (
            <BottomItem to="/app" icon="CheckSquare" label="کارها" active={false} />
          )}
          <button
            type="button"
            onClick={() => setMobileDrawer(true)}
            className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium text-[var(--text-secondary)]"
          >
            <Menu className="h-4.5 w-4.5" />
            همه منو
          </button>
        </div>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onQuickCreate={() => { setPaletteOpen(false); setQuickCreateOpen(true); }} />
      <QuickCreateModal open={quickCreateOpen} onClose={() => setQuickCreateOpen(false)} />

      <ConfirmModal
        open={demoLoginConfirm}
        onClose={() => setDemoLoginConfirm(false)}
        onConfirm={() => quickDemoLoginMut.mutate({ industryKey: template.key })}
        title="ورود با حساب نمایشی کامل"
        description="با این کار وارد حساب کاربری مشترک مدیر دموی این صنف می‌شوید (اگر وارد حساب شخصی خود هستید، از آن خارج می‌شوید). تمام ماژول‌ها با نقش مدیر قابل آزمایش هستند."
        confirmLabel="ورود به حساب نمایشی"
        loading={quickDemoLoginMut.isPending}
      />
    </div>
  );
}

function BottomItem({ to, icon, label, active }: { to: string; icon: string; label: string; active: boolean }) {
  return (
    <Link
      to={to}
      className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium ${
        active ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"
      }`}
    >
      <IconByName name={icon} className="h-4.5 w-4.5" />
      <span className="max-w-full truncate px-0.5">{label}</span>
    </Link>
  );
}

function CommandPalette(props: { open: boolean; onClose: () => void; onQuickCreate: () => void }) {
  if (!props.open) return null;
  return <CommandPaletteInner key="palette" {...props} />;
}

function CommandPaletteInner({ open, onClose, onQuickCreate }: { open: boolean; onClose: () => void; onQuickCreate: () => void }) {
  const { tInput, visibleModules, template } = useWorkspace();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 220);
    return () => clearTimeout(t);
  }, [q]);

  const searchQuery = trpc.orgs.globalSearch.useQuery(tInput({ q: debouncedQ }), {
    enabled: open && debouncedQ.length >= 1,
    staleTime: 10_000,
  });

  const go = (href: string) => {
    onClose();
    navigate(href.startsWith("/app") || !href.startsWith("/") ? resolveWorkspaceHref(href, visibleModules, template) : href);
  };

  return (
    <Modal open={open} onClose={onClose} title="جست‌وجو و فرمان سریع" size="lg">
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="نام مشتری، موبایل، معامله، وظیفه، محصول..."
            className="min-h-12 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] pr-10 pl-3 text-sm outline-none focus:border-[var(--accent-primary)]"
          />
        </div>

        {!debouncedQ ? (
          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">دسترسی سریع به ماژول‌ها</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {visibleModules.slice(0, 10).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => go(m.path)}
                  className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-right text-sm hover:bg-[var(--bg-muted)]"
                >
                  <IconByName name={m.icon} className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span className="truncate">{m.labelFa}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onQuickCreate}
              className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl bg-[var(--accent-soft)] px-3 text-sm font-medium text-[var(--accent-on-soft)]"
            >
              <Plus className="h-4 w-4" /> ایجاد سریع مورد جدید
            </button>
          </div>
        ) : searchQuery.isLoading ? (
          <p className="py-8 text-center text-xs text-[var(--text-secondary)]">در حال جست‌وجو...</p>
        ) : searchQuery.data && searchQuery.data.length > 0 ? (
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {searchQuery.data.map((r, idx) => {
              const url = r.hrefPath.startsWith("/") ? r.hrefPath : `/app/${r.hrefPath}`;
              return (
                <li key={`${r.group}-${r.id}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => go(url)}
                    className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3 text-right hover:bg-[var(--bg-muted)]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{r.title}</span>
                      {r.subtitle ? <span className="block truncate text-xs text-[var(--text-secondary)]">{r.subtitle}</span> : null}
                    </span>
                    <Badge tone="neutral">{r.group}</Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-8 text-center text-xs text-[var(--text-secondary)]">نتیجه‌ای برای «{debouncedQ}» یافت نشد.</p>
        )}
      </div>
    </Modal>
  );
}

function QuickCreateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tInput, can, template, visibleModules, membersDirectory } = useWorkspace();
  const utils = trpc.useUtils();
  const navigate = useNavigate();

  const tabs = useMemo(() => {
    const out: { key: string; label: string }[] = [];
    if (can("crm.manage")) out.push({ key: "customer", label: "مشتری" });
    if (can("tasks.manage")) out.push({ key: "task", label: "وظیفه" });
    if (can("finance.manage")) out.push({ key: "finance", label: "تراکنش مالی" });
    return out;
  }, [can]);

  const [tab, setTabState] = useState("");
  const activeTab = tabs.some((t) => t.key === tab) ? tab : (tabs[0]?.key || "");
  const setTab = (next: string) => setTabState(next);

  // Customer form
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cSegment, setCSegment] = useState("new");

  // Task form
  const [tTitle, setTTitle] = useState("");
  const [tDate, setTDate] = useState("");
  const [tTime, setTTime] = useState("12:00");
  const [tPriority, setTPriority] = useState("medium");
  const [tAssignee, setTAssignee] = useState("");
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID());

  // Finance form
  const [fType, setFType] = useState<"income" | "expense">("income");
  const [fTitle, setFTitle] = useState("");
  const [fAmount, setFAmount] = useState(0);
  const [fCategory, setFCategory] = useState("فروش خدمات");

  const [err, setErr] = useState<string | null>(null);

  const invalidateAfter = () => {
    void utils.crm.invalidate();
    void utils.finance.invalidate();
    void utils.analytics.invalidate();
    void utils.gamification.invalidate();
  };

  const createCustomerMut = trpc.crm.createCustomer.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("مشتری جدید ثبت شد.");
      invalidateAfter();
      onClose();
      setCName("");
      setCPhone("");
    },
    onError: (e) => setErr(friendlyError(e)),
  });
  const createTaskMut = trpc.crm.createTask.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وظیفه ساخته شد.");
      invalidateAfter();
      setIdemKey(crypto.randomUUID());
      onClose();
      setTTitle("");
    },
    onError: (e) => setErr(friendlyError(e)),
  });
  const createFinanceMut = trpc.finance.create.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("تراکنش مالی ثبت شد.");
      invalidateAfter();
      setIdemKey(crypto.randomUUID());
      onClose();
      setFTitle("");
      setFAmount(0);
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  const targetPath = (view: string) => {
    const m = visibleModules.find((mod) => mod.view === view);
    return m?.path || `/app?target=${view}`;
  };

  const pending = createCustomerMut.isPending || createTaskMut.isPending || createFinanceMut.isPending;

  const submit = () => {
    setErr(null);
    if (activeTab === "customer") {
      createCustomerMut.mutate(tInput({ name: cName, phone: cPhone, segment: cSegment as "new" }));
    } else if (activeTab === "task") {
      if (!tDate) {
        setErr("لطفاً تاریخ سررسید وظیفه را انتخاب کنید.");
        return;
      }
      createTaskMut.mutate(
        tInput({
          title: tTitle,
          priority: tPriority as "low" | "medium" | "high" | "urgent",
          dueAt: toTehranIso(tDate, tTime || "12:00"),
          assignedToMemberId: tAssignee ? Number(tAssignee) : undefined,
          idempotencyKey: idemKey,
        }),
      );
    } else if (activeTab === "finance") {
      createFinanceMut.mutate(
        tInput({
          type: fType,
          title: fTitle,
          amount: fAmount,
          category: fCategory,
          idempotencyKey: idemKey,
        }),
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ایجاد سریع"
      subtitle={`ثبت مستقیم در داده‌های «${template.nameFa}»`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          {tabs.length ? (
            <Button onClick={submit} loading={pending}>ثبت و ذخیره</Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => { onClose(); navigate(targetPath("orders")); }}>
            ثبت سفارش / فاکتور در ماژول سفارش‌ها ←
          </Button>
          <Button size="sm" variant="secondary" onClick={() => { onClose(); navigate(`${targetPath("bookings")}?new=1`); }}>
            ثبت نوبت / رزرو در ماژول نوبت‌ها ←
          </Button>
        </div>

        {tabs.length > 0 ? (
          <Tabs items={tabs.map((t) => ({ key: t.key, label: t.label }))} value={activeTab} onChange={setTab} />
        ) : (
          <ErrorBanner message="نقش فعلی شما مجوز ثبت مستقیم ندارد. از دکمه‌های بالا می‌توانید ماژول‌های مربوطه را باز کنید." />
        )}

        {err ? <ErrorBanner message={err} /> : null}

        {activeTab === "customer" ? (
          <div className="space-y-3">
            <Field label="نام و نام خانوادگی" required>
              <Input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="مثلاً سارا محمدی" />
            </Field>
            <Field label="شماره موبایل" required hint="۱۱ رقم با پیش‌شماره ۰۹">
              <Input dir="ltr" value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="09123456789" />
            </Field>
            <Field label="بخش مشتری (Segment)">
              <Select value={cSegment} onChange={(e) => setCSegment(e.target.value)}>
                <option value="new">مشتری جدید</option>
                <option value="vip">مشتری VIP</option>
                <option value="loyal">وفادار</option>
                <option value="lead">سرنخ فروش</option>
              </Select>
            </Field>
          </div>
        ) : null}

        {activeTab === "task" ? (
          <div className="space-y-3">
            <Field label="عنوان وظیفه" required>
              <Input value={tTitle} onChange={(e) => setTTitle(e.target.value)} placeholder="مثلاً پیگیری پیش‌فاکتور مشتری" />
            </Field>
            <Field label="تاریخ و ساعت سررسید" required>
              <JalaliDatePicker value={tDate} onChange={setTDate} withTime time={tTime} onTimeChange={setTTime} required />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="اولویت">
                <Select value={tPriority} onChange={(e) => setTPriority(e.target.value)}>
                  <option value="low">کم</option>
                  <option value="medium">متوسط</option>
                  <option value="high">زیاد</option>
                  <option value="urgent">فوری</option>
                </Select>
              </Field>
              <Field label="مسئول انجام">
                <Select value={tAssignee} onChange={(e) => setTAssignee(e.target.value)}>
                  <option value="">خودم</option>
                  {membersDirectory.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName} — {m.jobRoleLabel}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
        ) : null}

        {activeTab === "finance" ? (
          <div className="space-y-3">
            <Field label="نوع تراکنش">
              <Select
                value={fType}
                onChange={(e) => {
                  const v = e.target.value as "income" | "expense";
                  setFType(v);
                  setFCategory(v === "income" ? "فروش خدمات" : "خرید کالا و موجودی");
                }}
              >
                <option value="income">درآمد</option>
                <option value="expense">هزینه</option>
              </Select>
            </Field>
            <Field label="عنوان تراکنش" required>
              <Input value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder="مثلاً واریز فاکتور خدمات" />
            </Field>
            <Field label="مبلغ (تومان)" required hint="حداقل ۱٬۰۰۰ تومان">
              <MoneyInput value={fAmount} onChange={setFAmount} />
            </Field>
            <Field label="دسته‌بندی">
              <Select value={fCategory} onChange={(e) => setFCategory(e.target.value)}>
                {(fType === "income"
                  ? ["فروش خدمات", "درآمد نوبت‌ها", "دریافت شهریه", "دریافت قرارداد", "حق‌الزحمه و کمیسیون", "درآمد سایر"]
                  : ["حقوق و دستمزد", "اجاره و ساختمان", "خرید مواد اولیه", "خرید کالا و موجودی", "قبوض و انرژی", "بازاریابی و تبلیغات", "سایر هزینه‌ها"]
                ).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
