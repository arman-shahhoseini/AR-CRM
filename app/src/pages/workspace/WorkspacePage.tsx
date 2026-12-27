import { useLocation, useNavigate, Link } from "react-router";
import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { ModuleViewRenderer } from "@/components/workspace/views";
import { findModuleForPath } from "@/lib/nav";
import { Button, PageHeader, PermissionNotice } from "@/components/common";

function WorkspaceRouterBody() {
  const { visibleModules, template, can } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const match = findModuleForPath(location.pathname, visibleModules, template);

  const orgParam = new URLSearchParams(location.search).get("org");
  const withOrg = (path: string, extra?: Record<string, string>) => {
    const sp = new URLSearchParams();
    if (orgParam) sp.set("org", orgParam);
    if (extra) for (const [k, v] of Object.entries(extra)) sp.set(k, v);
    const q = sp.toString();
    return q ? `${path}?${q}` : path;
  };

  if (match.status === "missing") {
    return (
      <div className="space-y-4">
        <PageHeader title="صفحه در فضای کاری یافت نشد" description="نشانی وارد شده با هیچ یک از ماژول‌های فعال این فضای کاری مطابقت ندارد." />
        <Link to={withOrg("/app")}>
          <Button>بازگشت به داشبورد اصلی</Button>
        </Link>
      </div>
    );
  }

  if (match.status === "forbidden_or_disabled") {
    const m = match.module;
    const lacksPerm = Boolean(m.permission && !can(m.permission));
    return (
      <div className="space-y-4">
        <PermissionNotice
          title={lacksPerm ? "این ماژول برای نقش شما غیرفعال است" : "این ماژول در فضای کاری فعال نیست"}
          description={
            lacksPerm
              ? `برای مشاهده «${m.labelFa}» به مجوز لازم نیاز دارید. از مدیر فضای کاری بخواهید نقش شما را تنظیم کند.`
              : `ماژول «${m.labelFa}» در تنظیمات سفارشی‌سازی این فضای کاری غیرفعال شده است.`
          }
          actionLabel={can("settings.manage") && !lacksPerm ? "رفتن به تنظیمات ماژول‌ها" : undefined}
          onAction={can("settings.manage") && !lacksPerm ? () => navigate(withOrg("/app/settings", { tab: "customization" })) : undefined}
        />
        <Link to={withOrg("/app")}>
          <Button variant="outline">بازگشت به داشبورد</Button>
        </Link>
      </div>
    );
  }

  return <ModuleViewRenderer key={`${match.module.key}-${match.module.view}`} view={match.module.view} moduleDef={match.module} />;
}

export default function WorkspacePage() {
  return (
    <WorkspaceProvider>
      <WorkspaceShell>
        <WorkspaceRouterBody />
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}
