import { useLocation, useNavigate } from "react-router";
import type { ModuleDef } from "@contracts/domain";
import { EmptyState } from "@/components/common";
import { Suspense, lazy, type ReactNode } from "react";
import { PageLoading } from "@/components/common";

const DashboardView = lazy(() => import("./DashboardView").then((m) => ({ default: m.DashboardView })));
const CustomersView = lazy(() => import("./CrmViews").then((m) => ({ default: m.CustomersView })));
const LeadsView = lazy(() => import("./CrmViews").then((m) => ({ default: m.LeadsView })));
const DealsView = lazy(() => import("./CrmViews").then((m) => ({ default: m.DealsView })));
const CalendarView = lazy(() => import("./TasksViews").then((m) => ({ default: m.CalendarView })));
const TasksView = lazy(() => import("./TasksViews").then((m) => ({ default: m.TasksView })));
const ShiftsView = lazy(() => import("./TeamViews").then((m) => ({ default: m.ShiftsView })));
const TeamView = lazy(() => import("./TeamViews").then((m) => ({ default: m.TeamView })));
const CatalogView = lazy(() => import("./SalesCatalogViews").then((m) => ({ default: m.CatalogView })));
const OrdersView = lazy(() => import("./SalesCatalogViews").then((m) => ({ default: m.OrdersView })));
const TablesView = lazy(() => import("./SalesCatalogViews").then((m) => ({ default: m.TablesView })));
const BookingsView = lazy(() => import("./BookingInventoryViews").then((m) => ({ default: m.BookingsView })));
const FeedbackView = lazy(() => import("./BookingInventoryViews").then((m) => ({ default: m.FeedbackView })));
const InventoryView = lazy(() => import("./BookingInventoryViews").then((m) => ({ default: m.InventoryView })));
const LoyaltyView = lazy(() => import("./BookingInventoryViews").then((m) => ({ default: m.LoyaltyView })));
const PromotionsView = lazy(() => import("./BookingInventoryViews").then((m) => ({ default: m.PromotionsView })));
const ContractsView = lazy(() => import("./PropertiesContractsViews").then((m) => ({ default: m.ContractsView })));
const PropertiesView = lazy(() => import("./PropertiesContractsViews").then((m) => ({ default: m.PropertiesView })));
const ProjectsView = lazy(() => import("./ProjectsView").then((m) => ({ default: m.ProjectsView })));
const AchievementsView = lazy(() => import("./GamificationViews").then((m) => ({ default: m.AchievementsView })));
const LeaderboardView = lazy(() => import("./GamificationViews").then((m) => ({ default: m.LeaderboardView })));
const MissionsView = lazy(() => import("./GamificationViews").then((m) => ({ default: m.MissionsView })));
const RewardsView = lazy(() => import("./GamificationViews").then((m) => ({ default: m.RewardsView })));
const AiView = lazy(() => import("./AiAutomationViews").then((m) => ({ default: m.AiView })));
const AutomationView = lazy(() => import("./AiAutomationViews").then((m) => ({ default: m.AutomationView })));
const AnalyticsView = lazy(() => import("./AnalyticsFinanceViews").then((m) => ({ default: m.AnalyticsView })));
const BillingView = lazy(() => import("./AnalyticsFinanceViews").then((m) => ({ default: m.BillingView })));
const FinanceView = lazy(() => import("./AnalyticsFinanceViews").then((m) => ({ default: m.FinanceView })));
const ReportsView = lazy(() => import("./AnalyticsFinanceViews").then((m) => ({ default: m.ReportsView })));
const SettingsView = lazy(() => import("./SettingsView").then((m) => ({ default: m.SettingsView })));

export const SUPPORTED_VIEWS = [
  "dashboard", "customers", "leads", "deals", "tasks", "calendar", "team",
  "orders", "catalog", "bookings", "tables", "shifts", "inventory",
  "loyalty", "promotions", "feedback", "properties", "contracts", "projects",
  "missions", "achievements", "leaderboard", "rewards", "ai", "automation",
  "analytics", "reports", "settings", "finance", "billing",
] as const;

export function ModuleViewRenderer({ view, moduleDef }: { view: string; moduleDef: ModuleDef }) {
  return <Suspense fallback={<PageLoading label="در حال بارگذاری بخش..." />}><ModuleViewSwitch view={view} moduleDef={moduleDef} /></Suspense>;
}

function ModuleViewSwitch({ view, moduleDef }: { view: string; moduleDef: ModuleDef }): ReactNode {
  switch (view) {
    case "dashboard":
      return <DashboardView />;
    case "customers":
      return <CustomersView />;
    case "leads":
      return <LeadsView />;
    case "deals":
      return <DealsView />;
    case "tasks":
      return <TasksView />;
    case "calendar":
      return <CalendarView />;
    case "team":
      return <TeamView />;
    case "orders":
      return <OrdersView moduleDef={moduleDef} />;
    case "catalog":
      return <CatalogView />;
    case "bookings":
      return <BookingsView moduleDef={moduleDef} />;
    case "tables":
      return <TablesView />;
    case "shifts":
      return <ShiftsView />;
    case "inventory":
      return <InventoryView moduleDef={moduleDef} />;
    case "loyalty":
      return <LoyaltyView />;
    case "promotions":
      return <PromotionsView />;
    case "feedback":
      return <FeedbackView />;
    case "properties":
      return <PropertiesView moduleDef={moduleDef} />;
    case "contracts":
      return <ContractsView moduleDef={moduleDef} />;
    case "projects":
      return <ProjectsView moduleDef={moduleDef} />;
    case "missions":
      return <MissionsView />;
    case "achievements":
      return <AchievementsView />;
    case "leaderboard":
      return <LeaderboardView />;
    case "rewards":
      return <RewardsView />;
    case "ai":
      return <AiView />;
    case "automation":
      return <AutomationView />;
    case "analytics":
      return <AnalyticsView />;
    case "reports":
      return <ReportsView />;
    case "settings":
      return <SettingsView />;
    case "finance":
      return <FinanceView />;
    case "billing":
      return <BillingView />;
    default:
      return <UnsupportedViewFallback />;
  }
}

function UnsupportedViewFallback() {
  const navigate = useNavigate();
  const location = useLocation();
  const orgParam = new URLSearchParams(location.search).get("org");
  const target = orgParam ? `/app?org=${encodeURIComponent(orgParam)}` : "/app";
  return (
    <EmptyState
      title="نمای انتخاب‌شده معتبر نیست"
      description="برای بازگشت به فضای کاری از لینک زیر استفاده کنید."
      actionLabel="بازگشت به داشبورد"
      onAction={() => navigate(target)}
    />
  );
}

export default ModuleViewRenderer;
