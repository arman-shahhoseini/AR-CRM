import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import type { OrgContext, WorkspaceMember, WorkspaceOrg, BranchRow, PersonaRow } from "@/lib/router-types";
import type { IndustryTemplate, PermissionKey, ModuleDef } from "@contracts/domain";
import { buildVisibleModules } from "@/lib/nav";
import { PageLoading, PermissionNotice, Button, ErrorBanner } from "@/components/common";

const STORAGE_KEY = "paramis_active_org";

export interface WorkspaceContextValue {
  orgId: number;
  setOrgId: (id: number | null) => void;
  org: WorkspaceOrg;
  template: IndustryTemplate;
  member: WorkspaceMember;
  realMember: OrgContext["realMember"];
  permissions: string[];
  allPermissions: OrgContext["allPermissions"];
  roles: OrgContext["roles"];
  plan: OrgContext["plan"];
  membersDirectory: OrgContext["membersDirectory"];
  can: (p?: string | null) => boolean;
  isPublicDemo: boolean;
  asMemberId: number | null;
  setAsMemberId: (id: number | null) => void;
  activeBranch: string | null;
  setActiveBranch: (b: string | null) => void;
  branches: BranchRow[];
  personas: PersonaRow[];
  visibleModules: ModuleDef[];
  tInput: <T extends Record<string, unknown>>(extra?: T) => T & { orgId: number; asMemberId?: number };
  refreshContext: () => void;
  myOrgs: Array<{ orgId: number; name: string; slug: string; industry: string; accentColor: string; memberId: number; jobRoleLabel: string; subscriptionStatus: string }>;
  user: ReturnType<typeof useAuth>["user"];
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [orgId, setOrgIdState] = useState<number | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = Number(params.get("org"));
    if (Number.isInteger(fromUrl) && fromUrl > 0) return fromUrl;
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isInteger(stored) && stored > 0 ? stored : null;
  });
  const [asMemberId, setAsMemberId] = useState<number | null>(null);
  const [activeBranch, setActiveBranch] = useState<string | null>(null);
  const autoEnterAttemptedRef = useRef(false);
  const recoveryRef = useRef<Set<number>>(new Set());

  const setOrgId = useCallback((id: number | null) => {
    setOrgIdState(id);
    setAsMemberId(null);
    setActiveBranch(null);
    if (id) localStorage.setItem(STORAGE_KEY, String(id));
    else localStorage.removeItem(STORAGE_KEY);
  }, []);

  const utils = trpc.useUtils();
  const enterDemoMut = trpc.orgs.enterDemo.useMutation();
  const enterDemoMutate = enterDemoMut.mutate;

  // Keep URL ?org= in sync with state (replace, no history spam)
  useEffect(() => {
    if (!orgId) return;
    const params = new URLSearchParams(location.search);
    if (params.get("org") !== String(orgId)) {
      params.set("org", String(orgId));
      navigate({ pathname: location.pathname, search: `?${params.toString()}` }, { replace: true });
    }
  }, [orgId, location.pathname, location.search, navigate]);

  // Sync URL -> state when user opens link with explicit different ?org=
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const u = Number(params.get("org"));
    if (Number.isInteger(u) && u > 0 && u !== orgId) {
      setOrgIdState(u);
      localStorage.setItem(STORAGE_KEY, String(u));
      setAsMemberId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  const myOrgsQuery = trpc.orgs.myOrgs.useQuery(undefined, {
    enabled: !authLoading && isAuthenticated,
    retry: false,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (orgId || authLoading || enterDemoMut.isPending) return;
    if (isAuthenticated) {
      if (!myOrgsQuery.isLoading && myOrgsQuery.data) {
        if (myOrgsQuery.data.length > 0) {
          setOrgId(myOrgsQuery.data[0].orgId);
          return;
        }
        if (!autoEnterAttemptedRef.current) {
          autoEnterAttemptedRef.current = true;
          enterDemoMutate({ slug: "cafe" }, { onSuccess: (res) => setOrgId(res.orgId) });
        }
      }
      return;
    }
    if (!autoEnterAttemptedRef.current) {
      autoEnterAttemptedRef.current = true;
      enterDemoMutate({ slug: "cafe" }, { onSuccess: (res) => setOrgId(res.orgId) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, authLoading, isAuthenticated, myOrgsQuery.isLoading, myOrgsQuery.data, enterDemoMut.isPending, setOrgId]);

  const contextQuery = trpc.orgs.context.useQuery(
    { orgId: orgId as number, ...(asMemberId ? { asMemberId } : {}) },
    { enabled: orgId !== null, retry: false, refetchOnWindowFocus: false },
  );

  useEffect(() => {
    const err = contextQuery.error;
    if (!err || orgId === null) return;
    if (recoveryRef.current.has(orgId)) return;
    recoveryRef.current.add(orgId);
    const code = (err.data as { code?: string } | undefined)?.code;
    if (code === "NOT_FOUND" || code === "FORBIDDEN" || code === "UNAUTHORIZED") {
      if (isAuthenticated && myOrgsQuery.data && myOrgsQuery.data.length > 0) {
        const fallback = myOrgsQuery.data.find((o) => o.orgId !== orgId);
        if (fallback) {
          setOrgId(fallback.orgId);
          return;
        }
      }
      setOrgId(null);
      if (!isAuthenticated) {
        localStorage.removeItem(STORAGE_KEY);
        autoEnterAttemptedRef.current = false;
      } else {
        void utils.orgs.myOrgs.invalidate();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextQuery.error, orgId]);

  const branchesQuery = trpc.team.listBranches.useQuery(
    { orgId: orgId as number },
    { enabled: orgId !== null && contextQuery.isSuccess, staleTime: 60_000 },
  );
  const personasQuery = trpc.orgs.personas.useQuery(
    { orgId: orgId as number },
    { enabled: orgId !== null && contextQuery.isSuccess, staleTime: 60_000 },
  );

  const contextData = contextQuery.data;
  const refetchContext = contextQuery.refetch;
  const value = useMemo<WorkspaceContextValue | null>(() => {
    const data = contextData;
    if (!data || orgId === null) return null;
    const perms = data.permissions as string[];
    const can = (p?: string | null) => !p || perms.includes(p);
    const visibleModules = buildVisibleModules(data.template, data.org, can);
    const tInput = <T extends Record<string, unknown>>(extra?: T): T & { orgId: number; asMemberId?: number } =>
      ({
        orgId: data.org.id,
        ...(asMemberId ? { asMemberId } : {}),
        ...(extra ?? {}),
      }) as T & { orgId: number; asMemberId?: number };
    return {
      orgId: data.org.id,
      setOrgId,
      org: data.org,
      template: data.template as IndustryTemplate,
      member: data.member,
      realMember: data.realMember,
      permissions: perms,
      allPermissions: data.allPermissions,
      roles: data.roles,
      plan: data.plan,
      membersDirectory: data.membersDirectory,
      can,
      isPublicDemo: data.isPublicDemo,
      asMemberId,
      setAsMemberId,
      activeBranch,
      setActiveBranch,
      branches: branchesQuery.data ?? [],
      personas: personasQuery.data ?? [],
      visibleModules,
      tInput,
      refreshContext: () => {
        void refetchContext();
      },
      myOrgs: myOrgsQuery.data ?? [],
      user,
    };
  }, [
    contextData,
    refetchContext,
    orgId,
    setOrgId,
    asMemberId,
    activeBranch,
    branchesQuery.data,
    personasQuery.data,
    myOrgsQuery.data,
    user,
  ]);

  if (!orgId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg-page)] p-6 text-center">
        {enterDemoMut.isError ? (
          <>
            <ErrorBanner message="ارتباط با سرور برای بارگذاری محیط دمو برقرار نشد. لطفاً دوباره تلاش کنید." />
            <Button
              onClick={() => {
                autoEnterAttemptedRef.current = true;
                enterDemoMutate({ slug: "cafe" }, { onSuccess: (res) => setOrgId(res.orgId) });
              }}
            >
              تلاش مجدد
            </Button>
          </>
        ) : (
          <PageLoading label="در حال آماده‌سازی فضای کاری پارامیس..." />
        )}
      </div>
    );
  }

  if (contextQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)]">
        <PageLoading label="در حال بارگذاری ماژول‌ها و سطوح دسترسی..." />
      </div>
    );
  }

  if (contextQuery.isError || !value) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
        <PermissionNotice
          title="دسترسی به این فضای کاری امکان‌پذیر نیست"
          description={
            contextQuery.error?.message ||
            "ممکن است عضو این سازمان نباشید یا فضای کاری تعلیق شده باشد. می‌توانید به فضای دموی عمومی وارد شوید یا یک فضای کاری جدید بسازید."
          }
        />
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            onClick={() =>
              enterDemoMutate(
                { slug: "cafe" },
                {
                  onSuccess: (r) => {
                    setOrgId(r.orgId);
                    contextQuery.refetch();
                  },
                },
              )
            }
            loading={enterDemoMut.isPending}
          >
            ورود به فضای دموی عمومی
          </Button>
          <Link to="/onboarding">
            <Button variant="outline">ساخت فضای کاری جدید</Button>
          </Link>
          <Link to="/">
            <Button variant="ghost">صفحه اصلی</Button>
          </Link>
        </div>
      </div>
    );
  }

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}

export function hasWorkspacePermission(permissions: string[], p?: PermissionKey | string): boolean {
  return !p || permissions.includes(p);
}
