import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { Lock, ShieldAlert } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button, PageLoading } from "@/components/common";
import { ParamisLogo } from "@/lib/brand";

export function RouteLoading({ label = "در حال بارگذاری..." }: { label?: string }) {
  return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
      <div className="w-full max-w-md">
        <PageLoading label={label} />
      </div>
    </div>
  );
}

/**
 * Requires a signed-in user session. Redirects to /login?next=<full path+query>
 * preserving the intended destination. Authorization for private data is ALSO
 * enforced on the backend (authedQuery / tenant resolveTenant), never client-only.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <RouteLoading label="در حال بررسی نشست کاربری..." />;

  if (!isAuthenticated) {
    const target = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/login?next=${encodeURIComponent(target)}`} state={{ from: target }} replace />;
  }

  return <>{children}</>;
}

/**
 * Super-admin route guard: checks authentication + role === "admin" on the client
 * for UX, and AdminConsolePage independently verifies via adminQuery endpoints on
 * the server (never trusts a client flag for privileged data).
 */
export function RequireSuperAdmin({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <RouteLoading label="در حال بررسی دسترسی مدیر پلتفرم..." />;

  if (!isAuthenticated || !user) {
    const target = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(target)}`} replace />;
  }

  if (user.role !== "admin") {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#0B1220] px-4 py-12 text-slate-100">
        <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <div className="flex justify-center rounded-2xl bg-white py-3">
            <ParamisLogo />
          </div>
          <div className="mx-auto mt-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs font-bold tracking-widest text-amber-300">
            <Lock className="h-3.5 w-3.5" /> HTTP 403 • SUPER ADMIN ONLY
          </p>
          <h1 className="mt-2 text-2xl font-black text-white">دسترسی مدیر پلتفرم لازم است</h1>
          <p className="mt-3 text-sm leading-8 text-slate-300">
            حساب کاربری فعلی شما نقش «مدیر پلتفرم» ندارد. کنسول مدیریت فقط برای مدیران ارشد پلتفرم قابل دسترسی است و تمام داده‌های آن در سمت سرور با مجوزهای اختصاصی محافظت می‌شوند.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/app">
              <Button>رفتن به فضای کاری من</Button>
            </Link>
            <Link to="/">
              <Button variant="outline">صفحه اصلی</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function RedirectPreserveSearch({ to, replace = true }: { to: string; replace?: boolean }) {
  const location = useLocation();
  return <Navigate to={{ pathname: to, search: location.search }} replace={replace} />;
}
