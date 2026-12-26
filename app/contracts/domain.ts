// Shared domain types crossing frontend <-> backend via tRPC (superjson).
// Monetary values are ALWAYS stored in Toman (IRT) as integer numbers unless stated otherwise.

export type PermissionKey =
  | "crm.view"
  | "crm.manage"
  | "deals.view"
  | "deals.manage"
  | "tasks.view"
  | "tasks.manage"
  | "calendar.view"
  | "orders.view"
  | "orders.manage"
  | "catalog.view"
  | "catalog.manage"
  | "bookings.view"
  | "bookings.manage"
  | "properties.view"
  | "properties.manage"
  | "contracts.view"
  | "contracts.manage"
  | "projects.view"
  | "projects.manage"
  | "inventory.view"
  | "inventory.manage"
  | "finance.view"
  | "finance.manage"
  | "team.view"
  | "team.manage"
  | "reports.view"
  | "automation.view"
  | "automation.manage"
  | "gamification.view"
  | "gamification.manage"
  | "ai.use"
  | "medical.view"
  | "medical.manage"
  | "integrations.manage"
  | "billing.manage"
  | "settings.manage";

export type ModuleGroup = "core" | "industry" | "growth" | "system";

export interface ModuleDef {
  key: string;
  labelFa: string;
  labelEn: string;
  icon: string;
  group: ModuleGroup;
  path: string; // e.g. /app/cafe/orders or /app/customers
  view: string; // renderer view key: dashboard, customers, orders, catalog, ...
  viewConfig?: Record<string, string>;
  defaultEnabled: boolean;
  permission?: PermissionKey;
  descriptionFa: string;
}

export interface RoleDef {
  key: string;
  labelFa: string;
  permissions: PermissionKey[];
  dashboardFocus: string; // Persian explanation of what matters for this role
  suggestedQuestions?: string[];
}

export interface PipelineStage {
  key: string;
  label: string;
  color: string;
  probability: number;
}

export type CustomFieldType =
  | "text"
  | "number"
  | "date"
  | "select"
  | "multiselect"
  | "checkbox"
  | "currency"
  | "phone"
  | "email"
  | "relation";

export interface CustomFieldDef {
  id: string;
  entity: "customer" | "property" | "project" | "catalog";
  key: string;
  label: string;
  type: CustomFieldType;
  options?: string[];
  required?: boolean;
  placeholder?: string;
}

export interface SavedView {
  id: string;
  name: string;
  segment?: string;
  search?: string;
  tag?: string;
}

export interface OrderLine {
  catalogItemId?: number;
  name: string;
  qty: number;
  unitPrice: number;
  unitCost?: number;
  addonText?: string;
}

export interface MissionDef {
  title: string;
  description: string;
  kind: "daily" | "weekly" | "monthly" | "team" | "personal" | "industry";
  metric: string;
  targetValue: number;
  xpReward: number;
  coinReward: number;
  unitLabel: string;
}

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  xpReward: number;
  coinReward: number;
  conditionType: string;
  conditionThreshold: number;
}

export interface XpRuleDef {
  ruleKey: string;
  label: string;
  metric: string;
  xpAmount: number;
  coinAmount?: number;
  dailyCap: number;
  requiresApproval?: boolean;
}

export interface WorkflowNode {
  id: string;
  type:
    | "trigger"
    | "condition"
    | "action"
    | "delay"
    | "branch"
    | "approval"
    | "notification"
    | "webhook";
  label: string;
  position: { x: number; y: number };
  config: {
    field?: string;
    operator?: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains";
    value?: string | number;
    actionType?: string;
    taskTitle?: string;
    taskPriority?: string;
    assigneeMemberId?: number;
    targetStatus?: string;
    targetSegment?: string;
    pointsDelta?: number;
    missionMetric?: string;
    missionTarget?: number;
    missionTitle?: string;
    message?: string;
    channel?: string;
    webhookUrl?: string;
    delayMinutes?: number;
    trueNextId?: string;
    falseNextId?: string;
    [key: string]: unknown;
  };
}

export interface WorkflowEdge {
  id: string;
  from: string;
  to: string;
  branch?: "true" | "false";
}

export interface WorkflowTemplateDef {
  key: string;
  name: string;
  description: string;
  triggerType: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface WorkflowStepLog {
  nodeId: string;
  type: string;
  label: string;
  status: "ok" | "skipped" | "waiting" | "error";
  detail: string;
  at: string;
}

export interface ProposedAiAction {
  id: string;
  kind: "create_task" | "create_mission" | "create_workflow" | "send_reminder";
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  executed?: boolean;
}

export interface PlanLimits {
  users: number;
  branches: number;
  storageMb: number;
  aiCalls: number;
  automations: number;
  customFields: number;
  reports: number;
  integrations: number;
}

export interface MemberPrefs {
  inApp?: boolean;
  tasks?: boolean;
  missions?: boolean;
  achievements?: boolean;
  automation?: boolean;
  payments?: boolean;
  sms?: boolean;
  email?: boolean;
}

export interface IndustrySeo {
  title: string;
  description: string;
  keywords: string;
  heroHeadline: string;
  heroSub: string;
  pains: { title: string; desc: string }[];
  solutions: { title: string; desc: string; moduleKey: string }[];
  workflowSteps: { title: string; desc: string }[];
  aiCapabilities: string[];
  gamificationExamples: string[];
  faqs: { q: string; a: string }[];
  scenario: { business: string; context: string; actions: string[]; outcome: string };
}

export interface ProjectFieldDef {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "date";
  options?: string[];
}

export interface IndustryTemplate {
  key: string;
  version: number;
  nameFa: string;
  nameEn: string;
  slug: string; // public /solutions/<slug>
  demoSlug: string;
  category: string;
  taglineFa: string;
  descriptionFa: string;
  accent: string;
  accentSoft: string;
  icon: string;
  audienceLabel: string; // e.g. "مشتریان و مهمان‌ها", "موجران و خریداران"
  entityNoun: string; // e.g. "سفارش" for cafe, "پرونده" for legal
  catalogNoun: string; // "منو و محصولات", "خدمات سالن"
  bookingNoun: string; // "رزرو میز", "نوبت‌دهی"
  catalogKind: "menu_item" | "product" | "service" | "course";
  bookingKind: "reservation" | "appointment" | "property_visit" | "session";
  projectKind: string;
  projectNoun: string;
  projectStatuses: { key: string; label: string; color: string }[];
  projectFields?: ProjectFieldDef[];
  hasProperties?: boolean;
  hasInventory?: boolean;
  hasTables?: boolean;
  hasShifts?: boolean;
  medicalPrivacy?: boolean;
  prohibitedMetrics?: string[];
  prohibitedMetricLabels?: string[];
  roles: RoleDef[];
  modules: ModuleDef[];
  pipelineStages: PipelineStage[];
  kpis: { key: string; label: string; format: "currency" | "number" | "percent" }[];
  missions: MissionDef[];
  achievements: AchievementDef[];
  xpRules: XpRuleDef[];
  automationTemplates: WorkflowTemplateDef[];
  aiInstructions: string;
  aiSuggestedPrompts: string[];
  marketScores: {
    marketSize: number;
    complexity: number;
    dailyUsage: number;
    customerIntensity: number;
    automation: number;
    gamification: number;
    easeOfEntry: number;
  };
  seo: IndustrySeo;
}
