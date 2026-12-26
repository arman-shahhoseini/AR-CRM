import type {
  AchievementDef,
  MissionDef,
  ModuleDef,
  PermissionKey,
  XpRuleDef,
  WorkflowTemplateDef,
} from "./domain";

export const P_ALL: PermissionKey[] = [
  "crm.view", "crm.manage", "deals.view", "deals.manage", "tasks.view", "tasks.manage",
  "calendar.view", "orders.view", "orders.manage", "catalog.view", "catalog.manage",
  "bookings.view", "bookings.manage", "properties.view", "properties.manage",
  "contracts.view", "contracts.manage", "projects.view", "projects.manage",
  "inventory.view", "inventory.manage", "finance.view", "finance.manage",
  "team.view", "team.manage", "reports.view", "automation.view", "automation.manage",
  "gamification.view", "gamification.manage", "ai.use", "medical.view", "medical.manage",
  "integrations.manage", "billing.manage", "settings.manage",
];

export const P_MANAGER: PermissionKey[] = P_ALL.filter((p) => p !== "medical.manage" && p !== "medical.view" && p !== "billing.manage");

export const P_STAFF_BASE: PermissionKey[] = [
  "crm.view", "crm.manage", "tasks.view", "tasks.manage", "calendar.view",
  "gamification.view", "ai.use",
];

export function coreModules(customerLabel = "مشتریان", customerLabelEn = "Customers"): ModuleDef[] {
  return [
    { key: "dashboard", labelFa: "مرکز فرماندهی امروز", labelEn: "Daily Command Center", icon: "LayoutDashboard", group: "core", path: "/app", view: "dashboard", defaultEnabled: true, descriptionFa: "نمای روزانه، وظایف، KPI و اولویت‌های هوشمند" },
    { key: "customers", labelFa: customerLabel, labelEn: customerLabelEn, icon: "Users", group: "core", path: "/app/customers", view: "customers", defaultEnabled: true, permission: "crm.view", descriptionFa: "پرونده ۳۶۰ درجه مشتری، تعاملات، وفاداری و امتیاز هوشمند" },
    { key: "leads", labelFa: "سرنخ‌های فروش", labelEn: "Leads", icon: "Magnet", group: "core", path: "/app/leads", view: "leads", defaultEnabled: true, permission: "deals.view", descriptionFa: "ثبت، امتیازدهی و تبدیل سرنخ‌های ورودی به معامله" },
    { key: "sales", labelFa: "قیف فروش", labelEn: "Sales Pipeline", icon: "KanbanSquare", group: "core", path: "/app/sales", view: "deals", defaultEnabled: true, permission: "deals.view", descriptionFa: "برد کانبان معاملات، مراحل فروش و پیش‌بینی درآمد" },
    { key: "tasks", labelFa: "مرکز وظایف", labelEn: "Tasks", icon: "CheckSquare", group: "core", path: "/app/tasks", view: "tasks", defaultEnabled: true, permission: "tasks.view", descriptionFa: "وظایف شخصی و تیمی با اولویت و پاداش XP" },
    { key: "calendar", labelFa: "تقویم جلالی", labelEn: "Calendar", icon: "CalendarDays", group: "core", path: "/app/calendar", view: "calendar", defaultEnabled: true, permission: "calendar.view", descriptionFa: "تقویم شمسی فعالیت‌ها، قرارها و پیگیری‌ها" },
    { key: "team", labelFa: "تیم و سازمان", labelEn: "Team", icon: "Network", group: "system", path: "/app/team", view: "team", defaultEnabled: true, permission: "team.view", descriptionFa: "اعضا، دعوت‌ها، نقش‌ها، مجوزها و شعب" },
  ];
}

export function growthModules(includeFinanceReports = true): ModuleDef[] {
  return [
    { key: "missions", labelFa: "مرکز ماموریت‌ها", labelEn: "Missions", icon: "Target", group: "growth", path: "/app/missions", view: "missions", defaultEnabled: true, permission: "gamification.view", descriptionFa: "چالش‌های روزانه و هفتگی با پیگیری واقعی پیشرفت" },
    { key: "achievements", labelFa: "افتخارات و سطوح", labelEn: "Achievements", icon: "Award", group: "growth", path: "/app/achievements", view: "achievements", defaultEnabled: true, permission: "gamification.view", descriptionFa: "نشان‌های افتخار و نقشه راه سطوح" },
    { key: "leaderboard", labelFa: "جدول رتبه‌بندی", labelEn: "Leaderboard", icon: "Trophy", group: "growth", path: "/app/leaderboard", view: "leaderboard", defaultEnabled: true, permission: "gamification.view", descriptionFa: "رتبه‌بندی افراد و تیم‌ها و رقابت‌های تیمی" },
    { key: "rewards", labelFa: "فروشگاه پاداش", labelEn: "Rewards", icon: "Gift", group: "growth", path: "/app/rewards", view: "rewards", defaultEnabled: true, permission: "gamification.view", descriptionFa: "تبدیل سکه‌های پارامیس به پاداش‌های سازمانی" },
    { key: "ai", labelFa: "پارامیس AI", labelEn: "PARAMIS AI", icon: "Sparkles", group: "growth", path: "/app/ai", view: "ai", defaultEnabled: true, permission: "ai.use", descriptionFa: "دستیار هوشمند تجاری آگاه از داده‌های صنف شما" },
    { key: "automation", labelFa: "اتوماسیون گردش کار", labelEn: "Automation", icon: "Workflow", group: "growth", path: "/app/automation", view: "automation", defaultEnabled: true, permission: "automation.view", descriptionFa: "سازنده بصری گردش کار و اجرای خودکار فرایندها" },
    { key: "analytics", labelFa: "تحلیل و داشبوردها", labelEn: "Analytics", icon: "BarChart3", group: "system", path: "/app/analytics", view: "analytics", defaultEnabled: true, permission: "reports.view", descriptionFa: "نمودارهای تعاملی فروش، مشتریان و عملکرد تیم" },
    { key: "reports", labelFa: "گزارش‌های مدیریتی", labelEn: "Reports", icon: "FileSpreadsheet", group: "system", path: "/app/reports", view: "reports", viewConfig: includeFinanceReports ? {} : { nonFinancial: "1" }, defaultEnabled: true, permission: "reports.view", descriptionFa: "گزارش‌های قابل ذخیره با خروجی Excel و چاپ PDF" },
    { key: "settings", labelFa: "تنظیمات و سفارشی‌سازی", labelEn: "Settings", icon: "Settings2", group: "system", path: "/app/settings", view: "settings", defaultEnabled: true, permission: "settings.manage", descriptionFa: "استودیو سفارشی‌سازی، اشتراک، اتصال‌ها و امنیت" },
  ];
}

export const BASE_XP_RULES: XpRuleDef[] = [
  { ruleKey: "task_completed", label: "تکمیل وظیفه محوله", metric: "tasks_completed", xpAmount: 25, coinAmount: 5, dailyCap: 12 },
  { ruleKey: "deal_won", label: "بستن معامله موفق", metric: "deals_won", xpAmount: 150, coinAmount: 40, dailyCap: 5 },
  { ruleKey: "order_completed", label: "تکمیل و تحویل سفارش", metric: "orders_completed", xpAmount: 20, coinAmount: 4, dailyCap: 30 },
  { ruleKey: "booking_completed", label: "تکمیل نوبت / رزرو", metric: "bookings_completed", xpAmount: 30, coinAmount: 6, dailyCap: 16 },
  { ruleKey: "customer_added", label: "ثبت مشتری جدید", metric: "customers_added", xpAmount: 15, coinAmount: 3, dailyCap: 15 },
  { ruleKey: "activity_logged", label: "ثبت پیگیری و تعامل با مشتری", metric: "activities_logged", xpAmount: 10, coinAmount: 2, dailyCap: 20 },
  { ruleKey: "feedback_high", label: "دریافت بازخورد ۵ ستاره", metric: "feedback_high", xpAmount: 40, coinAmount: 10, dailyCap: 10 },
  { ruleKey: "onboarding_completed", label: "تکمیل راه‌اندازی فضای کاری", metric: "onboarding_completed", xpAmount: 100, coinAmount: 25, dailyCap: 1 },
  { ruleKey: "manual_bonus", label: "پاداش تشویقی مدیر (نیازمند تایید)", metric: "manual", xpAmount: 100, coinAmount: 20, dailyCap: 3, requiresApproval: true },
];

export const BASE_ACHIEVEMENTS: AchievementDef[] = [
  { key: "first_step", title: "قدم اول", description: "اولین وظیفه خود را با موفقیت تکمیل کن", icon: "Footprints", category: "general", xpReward: 50, coinReward: 10, conditionType: "tasks_completed", conditionThreshold: 1 },
  { key: "task_10", title: "منظم و پیگیر", description: "۱۰ وظیفه را تکمیل کن", icon: "CheckCheck", category: "consistency", xpReward: 120, coinReward: 25, conditionType: "tasks_completed", conditionThreshold: 10 },
  { key: "task_50", title: "قهرمان پیگیری", description: "۵۰ وظیفه تکمیل‌شده در کارنامه ثبت کن", icon: "ListChecks", category: "consistency", xpReward: 400, coinReward: 80, conditionType: "tasks_completed", conditionThreshold: 50 },
  { key: "first_deal", title: "اولین معامله", description: "اولین معامله موفق خود را ببند", icon: "Handshake", category: "sales", xpReward: 200, coinReward: 40, conditionType: "deals_won", conditionThreshold: 1 },
  { key: "sales_master", title: "استاد فروش", description: "۱۰ معامله موفق به ثبت برسان", icon: "Trophy", category: "sales", xpReward: 600, coinReward: 150, conditionType: "deals_won", conditionThreshold: 10 },
  { key: "customer_hero", title: "قهرمان مشتری‌مداری", description: "۲۰ مشتری جدید به خانواده کسب‌وکار اضافه کن", icon: "HeartHandshake", category: "customer", xpReward: 250, coinReward: 50, conditionType: "customers_added", conditionThreshold: 20 },
  { key: "orders_25", title: "موتور عملیات", description: "۲۵ سفارش را به مرحله تکمیل برسان", icon: "PackageCheck", category: "operations", xpReward: 200, coinReward: 40, conditionType: "orders_completed", conditionThreshold: 25 },
  { key: "bookings_20", title: "استاد زمان‌بندی", description: "۲۰ نوبت یا رزرو را با موفقیت انجام بده", icon: "CalendarCheck2", category: "operations", xpReward: 200, coinReward: 40, conditionType: "bookings_completed", conditionThreshold: 20 },
  { key: "five_star", title: "رضایت بی‌نظیر", description: "۵ بازخورد ۵ ستاره از مشتریان دریافت کن", icon: "Star", category: "customer", xpReward: 300, coinReward: 60, conditionType: "feedback_high", conditionThreshold: 5 },
  { key: "streak_5", title: "قهرمان پیوستگی", description: "۵ روز متوالی در فضای کاری فعالیت داشته باش", icon: "Flame", category: "consistency", xpReward: 150, coinReward: 30, conditionType: "streak_days", conditionThreshold: 5 },
  { key: "xp_1000", title: "هزار امتیازی", description: "مجموع XP کسب‌شده را به ۱٬۰۰۰ برسان", icon: "Zap", category: "growth", xpReward: 200, coinReward: 50, conditionType: "xp_total", conditionThreshold: 1000 },
  { key: "team_player", title: "روحیه تیمی", description: "در ثبت تعاملات و پیگیری مشتریان فعال باش (۳۰ پیگیری)", icon: "Users2", category: "team", xpReward: 250, coinReward: 50, conditionType: "activities_logged", conditionThreshold: 30 },
];

export const BASE_AUTOMATIONS: WorkflowTemplateDef[] = [
  {
    key: "new_lead_assign",
    name: "تخصیص خودکار سرنخ جدید و پیگیری",
    description: "هنگام ثبت سرنخ جدید، یک وظیفه تماس فوری بساز و مدیر فروش را مطلع کن.",
    triggerType: "lead_created",
    nodes: [
      { id: "n1", type: "trigger", label: "سرنخ جدید ثبت شد", position: { x: 40, y: 40 }, config: {} },
      { id: "n2", type: "condition", label: "ارزش سرنخ بیش از ۵ میلیون تومان؟", position: { x: 40, y: 170 }, config: { field: "value", operator: "gte", value: 5000000 } },
      { id: "n3", type: "action", label: "ساخت وظیفه پیگیری فوری", position: { x: 20, y: 320 }, config: { actionType: "create_task", taskTitle: "پیگیری اولیه سرنخ پرارزش", taskPriority: "high", message: "سرنخ جدید با ارزش بالا نیاز به تماس در اولین ساعت دارد" } },
      { id: "n4", type: "notification", label: "اعلان به مدیران", position: { x: 330, y: 320 }, config: { message: "یک سرنخ جدید وارد قیف فروش شد و آماده بررسی است" } },
    ],
    edges: [
      { id: "e1", from: "n1", to: "n2" },
      { id: "e2", from: "n2", to: "n3", branch: "true" },
      { id: "e3", from: "n2", to: "n4", branch: "false" },
    ],
  },
  {
    key: "vip_retention",
    name: "بازگردانی مشتریان کم‌رفرانس",
    description: "اگر مشتری بیش از ۳۰ روز مراجعه نکرده باشد، ماموریت حفظ مشتری بساز.",
    triggerType: "customer_inactive",
    nodes: [
      { id: "n1", type: "trigger", label: "بررسی مشتریان غایب", position: { x: 40, y: 40 }, config: {} },
      { id: "n2", type: "condition", label: "بیش از ۳۰ روز غیبت", position: { x: 40, y: 170 }, config: { field: "daysSinceVisit", operator: "gte", value: 30 } },
      { id: "n3", type: "action", label: "ایجاد ماموریت حفظ مشتری", position: { x: 40, y: 320 }, config: { actionType: "create_mission", missionTitle: "ماموریت بازگردانی مشتریان VIP", missionMetric: "activities_logged", missionTarget: 5, missionReward: 120, message: "با مشتریانی که بیش از ۳۰ روز غایب هستند تماس بگیر" } },
    ],
    edges: [{ id: "e1", from: "n1", to: "n2" }, { id: "e2", from: "n2", to: "n3" }],
  },
];

export const BASE_MISSIONS: MissionDef[] = [
  { title: "پیکگیری طلایی امروز", description: "امروز ۳ وظیفه محوله خود را تکمیل کن", kind: "daily", metric: "tasks_completed", targetValue: 3, xpReward: 80, coinReward: 20, unitLabel: "وظیفه" },
  { title: "چالش هفتگی پیگیری مشتری", description: "در این هفته ۱۰ پیگیری یا تماس با مشتریان ثبت کن", kind: "weekly", metric: "activities_logged", targetValue: 10, xpReward: 200, coinReward: 50, unitLabel: "پیگیری" },
  { title: "گسترش خانواده مشتریان", description: "این هفته ۵ مشتری جدید ثبت کن", kind: "weekly", metric: "customers_added", targetValue: 5, xpReward: 160, coinReward: 40, unitLabel: "مشتری" },
];
