import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  timestamp,
  bigint,
  int,
  boolean,
  json,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import type {
  CustomFieldDef,
  MemberPrefs,
  OrderLine,
  PermissionKey,
  PipelineStage,
  PlanLimits,
  ProposedAiAction,
  SavedView,
  WorkflowEdge,
  WorkflowNode,
  WorkflowStepLog,
} from "@contracts/domain";

const orgIdCol = () => bigint("orgId", { mode: "number", unsigned: true }).notNull();

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  passwordHash: varchar("passwordHash", { length: 255 }),
  phone: varchar("phone", { length: 32 }),
  emailVerified: boolean("emailVerified").default(false).notNull(),
  emailVerifyToken: varchar("emailVerifyToken", { length: 128 }),
  resetToken: varchar("resetToken", { length: 128 }),
  resetTokenExpiresAt: timestamp("resetTokenExpiresAt"),
  suspendedAt: timestamp("suspendedAt"),
  twoFactorSecret: varchar("twoFactorSecret", { length: 64 }),
    twoFactorEnabled: boolean("twoFactorEnabled").default(false).notNull(),
    preferredLocale: varchar("preferredLocale", { length: 8 }).default("fa").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export const plans = mysqlTable("plans", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  nameFa: varchar("nameFa", { length: 120 }).notNull(),
  nameEn: varchar("nameEn", { length: 120 }).notNull(),
  tagline: varchar("tagline", { length: 255 }).notNull().default(""),
  monthlyPrice: bigint("monthlyPrice", { mode: "number" }).notNull().default(0), // Toman
  yearlyPrice: bigint("yearlyPrice", { mode: "number" }).notNull().default(0), // Toman (per month billed yearly)
  limits: json("limits").$type<PlanLimits>().$defaultFn(() => ({ users: 2, branches: 1, storageMb: 200, aiCalls: 20, automations: 2, customFields: 5, reports: 3, integrations: 0 })).notNull(),
  features: json("features").$type<string[]>().$defaultFn(() => ([])).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const organizations = mysqlTable(
  "organizations",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    industry: varchar("industry", { length: 64 }).notNull(),
    templateVersion: int("templateVersion").default(1).notNull(),
    category: varchar("category", { length: 120 }),
    size: varchar("size", { length: 32 }).default("small"),
    employeeCount: int("employeeCount").default(1).notNull(),
    branchesCount: int("branchesCount").default(1).notNull(),
    province: varchar("province", { length: 64 }),
    city: varchar("city", { length: 64 }),
    address: text("address"),
    timezone: varchar("timezone", { length: 64 }).default("Asia/Tehran").notNull(),
    currency: varchar("currency", { length: 8 }).default("IRT").notNull(),
    calendar: varchar("calendar", { length: 16 }).default("jalali").notNull(),
    locale: varchar("locale", { length: 8 }).default("fa").notNull(),
    accentColor: varchar("accentColor", { length: 16 }).default("#6334EB").notNull(),
    enabledModules: json("enabledModules").$type<string[]>().$defaultFn(() => ([])).notNull(),
    pipelineStages: json("pipelineStages").$type<PipelineStage[]>().$defaultFn(() => ([])).notNull(),
    customFields: json("customFields").$type<CustomFieldDef[]>().notNull().$defaultFn(() => ([])),
    customViews: json("customViews").$type<SavedView[]>().notNull().$defaultFn(() => ([])),
    dashboardWidgets: json("dashboardWidgets").$type<string[]>().notNull().$defaultFn(() => ([])),
    navOrder: json("navOrder").$type<string[]>().notNull().$defaultFn(() => ([])),
    hiddenModules: json("hiddenModules").$type<string[]>().notNull().$defaultFn(() => ([])),
    xpRulesEnabled: json("xpRulesEnabled").$type<Record<string, boolean>>().notNull().$defaultFn(() => ({})),
    xpRulesOverrides: json("xpRulesOverrides").$type<Record<string, number>>().notNull().$defaultFn(() => ({})),
    planId: bigint("planId", { mode: "number", unsigned: true }),
    subscriptionStatus: varchar("subscriptionStatus", { length: 24 }).default("trialing").notNull(),
    trialEndsAt: timestamp("trialEndsAt"),
    currentPeriodEnd: timestamp("currentPeriodEnd"),
    couponCode: varchar("couponCode", { length: 40 }),
    isDemo: boolean("isDemo").default(false).notNull(),
    demoKey: varchar("demoKey", { length: 40 }).unique(),
    isSampleAllowed: boolean("isSampleAllowed").default(true).notNull(),
    aiQuotaOverride: int("aiQuotaOverride"),
    settings: json("settings").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
    suspendedAt: timestamp("suspendedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    industryIdx: index("org_industry_idx").on(t.industry),
    subIdx: index("org_sub_status_idx").on(t.subscriptionStatus),
  }),
);

export const memberships = mysqlTable(
  "memberships",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    userId: bigint("userId", { mode: "number", unsigned: true }),
    displayName: varchar("displayName", { length: 255 }).notNull(),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 32 }),
    jobRole: varchar("jobRole", { length: 64 }).notNull().default("member"),
    jobRoleLabel: varchar("jobRoleLabel", { length: 128 }).notNull().default("عضو تیم"),
    permissions: json("permissions").$type<PermissionKey[]>().$defaultFn(() => ([])).notNull(),
    customRoleId: bigint("customRoleId", { mode: "number", unsigned: true }),
    branchId: bigint("branchId", { mode: "number", unsigned: true }),
    branchName: varchar("branchName", { length: 128 }),
    teamName: varchar("teamName", { length: 128 }),
    department: varchar("department", { length: 128 }),
    status: varchar("status", { length: 20 }).default("active").notNull(),
    xp: int("xp").default(0).notNull(),
    coins: int("coins").default(0).notNull(),
    level: int("level").default(1).notNull(),
    streak: int("streak").default(0).notNull(),
    lastActiveDate: varchar("lastActiveDate", { length: 16 }),
    avatarColor: varchar("avatarColor", { length: 16 }).default("#6334EB"),
    prefs: json("prefs").$type<MemberPrefs>().notNull().$defaultFn(() => ({})),
    isDemoPersona: boolean("isDemoPersona").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgUserIdx: index("mem_org_user_idx").on(t.orgId, t.userId),
    orgEmailIdx: index("mem_org_email_idx").on(t.orgId, t.email),
    orgStatusIdx: index("mem_org_status_idx").on(t.orgId, t.status),
  }),
);

export const customRoles = mysqlTable("customRoles", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  name: varchar("name", { length: 128 }).notNull(),
  permissions: json("permissions").$type<string[]>().$defaultFn(() => ([])).notNull(),
  isSystem: boolean("isSystem").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const invitations = mysqlTable("invitations", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 32 }),
  displayName: varchar("displayName", { length: 255 }).notNull(),
  jobRole: varchar("jobRole", { length: 64 }).notNull(),
  jobRoleLabel: varchar("jobRoleLabel", { length: 128 }).notNull(),
  permissions: json("permissions").$type<string[]>().$defaultFn(() => ([])).notNull(),
  token: varchar("token", { length: 80 }).notNull().unique(),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  invitedByMemberId: bigint("invitedByMemberId", { mode: "number", unsigned: true }),
  acceptedByUserId: bigint("acceptedByUserId", { mode: "number", unsigned: true }),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const branches = mysqlTable("branches", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  name: varchar("name", { length: 128 }).notNull(),
  city: varchar("city", { length: 64 }),
  address: text("address"),
  phone: varchar("phone", { length: 32 }),
  managerName: varchar("managerName", { length: 128 }),
  isMain: boolean("isMain").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const teams = mysqlTable("teams", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  name: varchar("name", { length: 128 }).notNull(),
  color: varchar("color", { length: 16 }).default("#6334EB"),
  leadMemberId: bigint("leadMemberId", { mode: "number", unsigned: true }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const onboardingDrafts = mysqlTable("onboardingDrafts", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull().unique(),
  currentStep: int("currentStep").default(1).notNull(),
  data: json("data").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
  orgId: bigint("orgId", { mode: "number", unsigned: true }),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const customers = mysqlTable(
  "customers",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 32 }).notNull(),
    email: varchar("email", { length: 320 }),
    company: varchar("company", { length: 255 }),
    city: varchar("city", { length: 64 }),
    province: varchar("province", { length: 64 }),
    address: text("address"),
    segment: varchar("segment", { length: 24 }).default("new").notNull(),
    source: varchar("source", { length: 64 }).default("مستقیم"),
    tags: json("tags").$type<string[]>().notNull().$defaultFn(() => ([])),
    notes: text("notes"),
    loyaltyPoints: int("loyaltyPoints").default(0).notNull(),
    totalSpend: bigint("totalSpend", { mode: "number" }).default(0).notNull(),
    visitCount: int("visitCount").default(0).notNull(),
    lastVisitAt: timestamp("lastVisitAt"),
    nextFollowUpAt: timestamp("nextFollowUpAt"),
    assignedToMemberId: bigint("assignedToMemberId", { mode: "number", unsigned: true }),
    customData: json("customData").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
    aiScore: int("aiScore").default(50).notNull(),
    isSample: boolean("isSample").default(false).notNull(),
    deletedAt: timestamp("deletedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgSegIdx: index("cust_org_seg_idx").on(t.orgId, t.segment),
    orgPhoneIdx: index("cust_org_phone_idx").on(t.orgId, t.phone),
    orgDelIdx: index("cust_org_del_idx").on(t.orgId, t.deletedAt),
  }),
);

export const deals = mysqlTable(
  "deals",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    title: varchar("title", { length: 255 }).notNull(),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    value: bigint("value", { mode: "number" }).default(0).notNull(),
    stage: varchar("stage", { length: 48 }).notNull(),
    probability: int("probability").default(20).notNull(),
    expectedCloseAt: timestamp("expectedCloseAt"),
    closedAt: timestamp("closedAt"),
    lostReason: text("lostReason"),
    assignedToMemberId: bigint("assignedToMemberId", { mode: "number", unsigned: true }),
    source: varchar("source", { length: 64 }).default("ورودی وب‌سایت"),
    notes: text("notes"),
    commissionAmount: bigint("commissionAmount", { mode: "number" }).default(0).notNull(),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgStageIdx: index("deals_org_stage_idx").on(t.orgId, t.stage),
    orgCustIdx: index("deals_org_cust_idx").on(t.orgId, t.customerId),
  }),
);

export const activities = mysqlTable(
  "activities",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    dealId: bigint("dealId", { mode: "number", unsigned: true }),
    type: varchar("type", { length: 24 }).default("note").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body"),
    outcome: varchar("outcome", { length: 64 }),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    createdByName: varchar("createdByName", { length: 255 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgCustIdx: index("act_org_cust_idx").on(t.orgId, t.customerId),
  }),
);

export const tasks = mysqlTable(
  "tasks",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    status: varchar("status", { length: 24 }).default("todo").notNull(),
    priority: varchar("priority", { length: 16 }).default("medium").notNull(),
    dueAt: timestamp("dueAt"),
    assignedToMemberId: bigint("assignedToMemberId", { mode: "number", unsigned: true }),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    relatedType: varchar("relatedType", { length: 32 }),
    relatedId: bigint("relatedId", { mode: "number", unsigned: true }),
    source: varchar("source", { length: 24 }).default("manual").notNull(),
    xpReward: int("xpReward").default(20).notNull(),
    completedAt: timestamp("completedAt"),
    completedByMemberId: bigint("completedByMemberId", { mode: "number", unsigned: true }),
    idempotencyKey: varchar("idempotencyKey", { length: 128 }),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgStatusIdx: index("task_org_status_idx").on(t.orgId, t.status),
    orgAssigneeIdx: index("task_org_assignee_idx").on(t.orgId, t.assignedToMemberId, t.status),
    orgIdemUq: uniqueIndex("task_org_idem_uq").on(t.orgId, t.idempotencyKey),
  }),
);

export const catalogItems = mysqlTable(
  "catalogItems",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    sku: varchar("sku", { length: 64 }),
    name: varchar("name", { length: 255 }).notNull(),
    category: varchar("category", { length: 120 }).notNull().default("عمومی"),
    kind: varchar("kind", { length: 24 }).default("product").notNull(),
    price: bigint("price", { mode: "number" }).default(0).notNull(),
    cost: bigint("cost", { mode: "number" }),
    durationMinutes: int("durationMinutes"),
    stockQty: int("stockQty"),
    reorderPoint: int("reorderPoint"),
    supplierId: bigint("supplierId", { mode: "number", unsigned: true }),
    unit: varchar("unit", { length: 24 }).default("عدد").notNull(),
    isAvailable: boolean("isAvailable").default(true).notNull(),
    popularity: int("popularity").default(0).notNull(),
    variants: json("variants").$type<string[]>().notNull().$defaultFn(() => ([])),
    addons: json("addons").$type<{ name: string; price: number }[]>().notNull().$defaultFn(() => ([])),
    customData: json("customData").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgCatIdx: index("cat_org_cat_idx").on(t.orgId, t.category),
    orgKindIdx: index("cat_org_kind_idx").on(t.orgId, t.kind),
  }),
);

export const suppliers = mysqlTable("suppliers", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 32 }).notNull(),
  contactName: varchar("contactName", { length: 128 }),
  category: varchar("category", { length: 120 }),
  leadTimeDays: int("leadTimeDays").default(3).notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const inventoryMovements = mysqlTable(
  "inventoryMovements",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    catalogItemId: bigint("catalogItemId", { mode: "number", unsigned: true }).notNull(),
    delta: int("delta").notNull(),
    reason: varchar("reason", { length: 128 }).notNull(),
    balanceAfter: int("balanceAfter").notNull(),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgItemIdx: index("inv_org_item_idx").on(t.orgId, t.catalogItemId),
  }),
);

export const orders = mysqlTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    orderNumber: varchar("orderNumber", { length: 32 }).notNull(),
    kind: varchar("kind", { length: 24 }).default("pos").notNull(),
    status: varchar("status", { length: 24 }).default("pending").notNull(),
    paymentStatus: varchar("paymentStatus", { length: 24 }).default("unpaid").notNull(),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    customerName: varchar("customerName", { length: 255 }).default("مشتری حضوری").notNull(),
    assignedToMemberId: bigint("assignedToMemberId", { mode: "number", unsigned: true }),
    branchId: bigint("branchId", { mode: "number", unsigned: true }),
    tableLabel: varchar("tableLabel", { length: 64 }),
    subtotal: bigint("subtotal", { mode: "number" }).default(0).notNull(),
    discount: bigint("discount", { mode: "number" }).default(0).notNull(),
    total: bigint("total", { mode: "number" }).default(0).notNull(),
    costTotal: bigint("costTotal", { mode: "number" }).default(0).notNull(),
    notes: text("notes"),
    items: json("items").$type<OrderLine[]>().notNull().$defaultFn(() => ([])),
    paidAt: timestamp("paidAt"),
    completedAt: timestamp("completedAt"),
    source: varchar("source", { length: 24 }).default("manual").notNull(),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgStatusIdx: index("ord_org_status_idx").on(t.orgId, t.status),
    orgCreatedIdx: index("ord_org_created_idx").on(t.orgId, t.createdAt),
    orgCustIdx: index("ord_org_cust_idx").on(t.orgId, t.customerId),
  }),
);

export const bookings = mysqlTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    kind: varchar("kind", { length: 24 }).default("appointment").notNull(),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    customerName: varchar("customerName", { length: 255 }).notNull(),
    customerPhone: varchar("customerPhone", { length: 32 }),
    staffMemberId: bigint("staffMemberId", { mode: "number", unsigned: true }),
    propertyId: bigint("propertyId", { mode: "number", unsigned: true }),
    catalogItemId: bigint("catalogItemId", { mode: "number", unsigned: true }),
    resourceLabel: varchar("resourceLabel", { length: 64 }),
    scheduledAt: timestamp("scheduledAt").notNull(),
    endAt: timestamp("endAt").notNull(),
    durationMinutes: int("durationMinutes").default(60).notNull(),
    partySize: int("partySize").default(1).notNull(),
    status: varchar("status", { length: 24 }).default("scheduled").notNull(),
    notes: text("notes"),
    amount: bigint("amount", { mode: "number" }).default(0).notNull(),
    paymentStatus: varchar("paymentStatus", { length: 20 }).default("unpaid").notNull(),
    paidAt: timestamp("paidAt"),
    paymentMethod: varchar("paymentMethod", { length: 32 }),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgSchedIdx: index("bk_org_sched_idx").on(t.orgId, t.scheduledAt),
    orgStaffIdx: index("bk_org_staff_idx").on(t.orgId, t.staffMemberId, t.scheduledAt),
    orgStatusIdx: index("bk_org_status_idx").on(t.orgId, t.status),
  }),
);

export const properties = mysqlTable(
  "properties",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    code: varchar("code", { length: 32 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    propertyType: varchar("propertyType", { length: 32 }).notNull().default("apartment"),
    transactionType: varchar("transactionType", { length: 24 }).notNull().default("sale"),
    status: varchar("status", { length: 24 }).notNull().default("available"),
    city: varchar("city", { length: 64 }),
    district: varchar("district", { length: 64 }),
    address: text("address"),
    areaSqm: int("areaSqm").default(0).notNull(),
    rooms: int("rooms").default(0).notNull(),
    yearBuilt: int("yearBuilt"),
    floor: int("floor"),
    price: bigint("price", { mode: "number" }).default(0).notNull(),
    deposit: bigint("deposit", { mode: "number" }).default(0).notNull(),
    rent: bigint("rent", { mode: "number" }).default(0).notNull(),
    amenities: json("amenities").$type<string[]>().notNull().$defaultFn(() => ([])),
    features: json("features").$type<Record<string, boolean>>().notNull().$defaultFn(() => ({})),
    ownerCustomerId: bigint("ownerCustomerId", { mode: "number", unsigned: true }),
    assignedAgentMemberId: bigint("assignedAgentMemberId", { mode: "number", unsigned: true }),
    description: text("description"),
    views: int("views").default(0).notNull(),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgStatusIdx: index("prop_org_status_idx").on(t.orgId, t.status),
    orgTxIdx: index("prop_org_tx_idx").on(t.orgId, t.transactionType),
  }),
);

export const contracts = mysqlTable(
  "contracts",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    contractNumber: varchar("contractNumber", { length: 40 }).notNull(),
    kind: varchar("kind", { length: 24 }).default("service").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    propertyId: bigint("propertyId", { mode: "number", unsigned: true }),
    dealId: bigint("dealId", { mode: "number", unsigned: true }),
    agentMemberId: bigint("agentMemberId", { mode: "number", unsigned: true }),
    value: bigint("value", { mode: "number" }).default(0).notNull(),
    commissionRate: int("commissionRate").default(0).notNull(), // basis points: 250 = 2.5%
    commissionAmount: bigint("commissionAmount", { mode: "number" }).default(0).notNull(),
    status: varchar("status", { length: 24 }).default("draft").notNull(),
    startsAt: timestamp("startsAt"),
    endsAt: timestamp("endsAt"),
    signedAt: timestamp("signedAt"),
    notes: text("notes"),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgStatusIdx: index("con_org_status_idx").on(t.orgId, t.status),
    orgEndsIdx: index("con_org_ends_idx").on(t.orgId, t.endsAt),
  }),
);

export const projects = mysqlTable(
  "projects",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    code: varchar("code", { length: 40 }).notNull(),
    kind: varchar("kind", { length: 40 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    customerName: varchar("customerName", { length: 255 }),
    ownerMemberId: bigint("ownerMemberId", { mode: "number", unsigned: true }),
    status: varchar("status", { length: 40 }).notNull(),
    priority: varchar("priority", { length: 16 }).default("medium").notNull(),
    budget: bigint("budget", { mode: "number" }).default(0).notNull(),
    cost: bigint("cost", { mode: "number" }).default(0).notNull(),
    progress: int("progress").default(0).notNull(),
    startsAt: timestamp("startsAt"),
    dueAt: timestamp("dueAt"),
    completedAt: timestamp("completedAt"),
    attrs: json("attrs").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
    tags: json("tags").$type<string[]>().notNull().$defaultFn(() => ([])),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgStatusIdx: index("prj_org_status_idx").on(t.orgId, t.status),
    orgKindIdx: index("prj_org_kind_idx").on(t.orgId, t.kind),
  }),
);

export const promotions = mysqlTable("promotions", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  title: varchar("title", { length: 255 }).notNull(),
  code: varchar("code", { length: 48 }).notNull(),
  kind: varchar("kind", { length: 24 }).default("discount").notNull(),
  discountPercent: int("discountPercent").default(10).notNull(),
  discountAmount: bigint("discountAmount", { mode: "number" }).default(0).notNull(),
  usedCount: int("usedCount").default(0).notNull(),
  maxUses: int("maxUses"),
  minOrderAmount: bigint("minOrderAmount", { mode: "number" }).default(0).notNull(),
  startsAt: timestamp("startsAt"),
  endsAt: timestamp("endsAt"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const shifts = mysqlTable(
  "shifts",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
    branchName: varchar("branchName", { length: 128 }),
    date: varchar("date", { length: 16 }).notNull(),
    startTime: varchar("startTime", { length: 8 }).notNull(),
    endTime: varchar("endTime", { length: 8 }).notNull(),
    roleLabel: varchar("roleLabel", { length: 64 }),
    status: varchar("status", { length: 20 }).default("scheduled").notNull(),
    notes: varchar("notes", { length: 255 }),
    checkInAt: timestamp("checkInAt"),
    checkOutAt: timestamp("checkOutAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgDateIdx: index("shift_org_date_idx").on(t.orgId, t.date),
  }),
);

export const feedback = mysqlTable(
  "feedback",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    customerName: varchar("customerName", { length: 255 }).notNull(),
    rating: int("rating").notNull(),
    channel: varchar("channel", { length: 24 }).default("in_person").notNull(),
    comment: text("comment"),
    response: text("response"),
    status: varchar("status", { length: 24 }).default("new").notNull(),
    relatedType: varchar("relatedType", { length: 24 }),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgStatusIdx: index("fb_org_status_idx").on(t.orgId, t.status),
  }),
);

export const loyaltyTransactions = mysqlTable(
  "loyaltyTransactions",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    customerId: bigint("customerId", { mode: "number", unsigned: true }).notNull(),
    pointsDelta: int("pointsDelta").notNull(),
    balanceAfter: int("balanceAfter").notNull(),
    reason: varchar("reason", { length: 255 }).notNull(),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgCustIdx: index("lt_org_cust_idx").on(t.orgId, t.customerId),
  }),
);

// ---------- Gamification ----------
export const xpRules = mysqlTable(
  "xpRules",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    ruleKey: varchar("ruleKey", { length: 64 }).notNull(),
    label: varchar("label", { length: 255 }).notNull(),
    metric: varchar("metric", { length: 48 }).notNull(),
    xpAmount: int("xpAmount").notNull(),
    coinAmount: int("coinAmount").default(0).notNull(),
    dailyCap: int("dailyCap").default(5).notNull(),
    isEnabled: boolean("isEnabled").default(true).notNull(),
    requiresApproval: boolean("requiresApproval").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgRuleUq: uniqueIndex("xprule_org_key_uq").on(t.orgId, t.ruleKey),
  }),
);

export const xpTransactions = mysqlTable(
  "xpTransactions",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
    eventKey: varchar("eventKey", { length: 160 }).notNull(),
    sourceType: varchar("sourceType", { length: 32 }).notNull(),
    sourceId: varchar("sourceId", { length: 64 }),
    ruleKey: varchar("ruleKey", { length: 64 }),
    xpDelta: int("xpDelta").notNull(),
    coinsDelta: int("coinsDelta").default(0).notNull(),
    reason: varchar("reason", { length: 255 }).notNull(),
    status: varchar("status", { length: 20 }).default("applied").notNull(),
    requestedByMemberId: bigint("requestedByMemberId", { mode: "number", unsigned: true }),
    reviewedByMemberId: bigint("reviewedByMemberId", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgEventUq: uniqueIndex("xp_org_event_uq").on(t.orgId, t.eventKey),
    orgMemberIdx: index("xp_org_member_idx").on(t.orgId, t.memberId, t.createdAt),
    orgCreatedIdx: index("xp_org_created_idx").on(t.orgId, t.createdAt),
  }),
);

export const businessEvents = mysqlTable(
  "businessEvents",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    eventKey: varchar("eventKey", { length: 180 }).notNull(),
    eventType: varchar("eventType", { length: 48 }).notNull(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }),
    value: bigint("value", { mode: "number" }).default(0).notNull(),
    payload: json("payload").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgEventUq: uniqueIndex("bevent_org_key_uq").on(t.orgId, t.eventKey),
    orgTypeIdx: index("bevent_org_type_idx").on(t.orgId, t.eventType),
  }),
);

export const missions = mysqlTable(
  "missions",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    kind: varchar("kind", { length: 24 }).notNull().default("daily"),
    metric: varchar("metric", { length: 48 }).notNull(),
    targetValue: int("targetValue").notNull(),
    xpReward: int("xpReward").notNull(),
    coinReward: int("coinReward").default(0).notNull(),
    unitLabel: varchar("unitLabel", { length: 32 }).default("").notNull(),
    status: varchar("status", { length: 24 }).default("active").notNull(),
    scopeMemberId: bigint("scopeMemberId", { mode: "number", unsigned: true }),
    teamName: varchar("teamName", { length: 128 }),
    periodStart: timestamp("periodStart").notNull(),
    periodEnd: timestamp("periodEnd").notNull(),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    isAiGenerated: boolean("isAiGenerated").default(false).notNull(),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgStatusIdx: index("mis_org_status_idx").on(t.orgId, t.status),
    orgKindIdx: index("mis_org_kind_idx").on(t.orgId, t.kind),
  }),
);

export const memberMissions = mysqlTable(
  "memberMissions",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    missionId: bigint("missionId", { mode: "number", unsigned: true }).notNull(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
    currentValue: int("currentValue").default(0).notNull(),
    status: varchar("status", { length: 24 }).default("in_progress").notNull(),
    claimedAt: timestamp("claimedAt"),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    misMemUq: uniqueIndex("mm_mis_mem_uq").on(t.missionId, t.memberId),
    orgMemIdx: index("mm_org_mem_idx").on(t.orgId, t.memberId),
  }),
);

export const achievements = mysqlTable(
  "achievements",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    key: varchar("key", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    icon: varchar("icon", { length: 40 }).default("award").notNull(),
    category: varchar("category", { length: 32 }).default("sales").notNull(),
    xpReward: int("xpReward").default(100).notNull(),
    coinReward: int("coinReward").default(0).notNull(),
    conditionType: varchar("conditionType", { length: 48 }).notNull(),
    conditionThreshold: int("conditionThreshold").notNull(),
    isActive: boolean("isActive").default(true).notNull(),
  },
  (t) => ({
    orgKeyUq: uniqueIndex("ach_org_key_uq").on(t.orgId, t.key),
  }),
);

export const memberAchievements = mysqlTable(
  "memberAchievements",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
    achievementId: bigint("achievementId", { mode: "number", unsigned: true }).notNull(),
    unlockedAt: timestamp("unlockedAt").defaultNow().notNull(),
  },
  (t) => ({
    memAchUq: uniqueIndex("ma_mem_ach_uq").on(t.memberId, t.achievementId),
    orgMemIdx: index("ma_org_mem_idx").on(t.orgId, t.memberId),
  }),
);

export const rewards = mysqlTable("rewards", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  costCoins: int("costCoins").notNull(),
  category: varchar("category", { length: 24 }).default("perk").notNull(),
  stock: int("stock").default(-1).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const redemptions = mysqlTable(
  "redemptions",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
    rewardId: bigint("rewardId", { mode: "number", unsigned: true }).notNull(),
    rewardTitle: varchar("rewardTitle", { length: 255 }).notNull(),
    costCoins: int("costCoins").notNull(),
    status: varchar("status", { length: 24 }).default("pending").notNull(),
    reviewedByMemberId: bigint("reviewedByMemberId", { mode: "number", unsigned: true }),
    reviewedAt: timestamp("reviewedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgStatusIdx: index("red_org_status_idx").on(t.orgId, t.status),
  }),
);

export const teamBattles = mysqlTable("teamBattles", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  title: varchar("title", { length: 255 }).notNull(),
  metric: varchar("metric", { length: 32 }).default("xp").notNull(),
  teamAName: varchar("teamAName", { length: 128 }).notNull(),
  teamBName: varchar("teamBName", { length: 128 }).notNull(),
  startsAt: timestamp("startsAt").notNull(),
  endsAt: timestamp("endsAt").notNull(),
  status: varchar("status", { length: 24 }).default("active").notNull(),
  xpReward: int("xpReward").default(300).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ---------- Automation ----------
export const workflows = mysqlTable(
  "workflows",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    isActive: boolean("isActive").default(false).notNull(),
    triggerType: varchar("triggerType", { length: 48 }).notNull(),
    nodes: json("nodes").$type<WorkflowNode[]>().$defaultFn(() => ([])).notNull(),
    edges: json("edges").$type<WorkflowEdge[]>().$defaultFn(() => ([])).notNull(),
    version: int("version").default(1).notNull(),
    runCount: int("runCount").default(0).notNull(),
    lastRunAt: timestamp("lastRunAt"),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    isTemplateInstalled: boolean("isTemplateInstalled").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgActiveIdx: index("wf_org_active_idx").on(t.orgId, t.isActive),
  }),
);

export const workflowRuns = mysqlTable(
  "workflowRuns",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    workflowId: bigint("workflowId", { mode: "number", unsigned: true }).notNull(),
    workflowName: varchar("workflowName", { length: 255 }).notNull(),
    triggerEventId: varchar("triggerEventId", { length: 180 }).notNull(),
    triggerType: varchar("triggerType", { length: 48 }).notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    stepsLog: json("stepsLog").$type<WorkflowStepLog[]>().notNull().$defaultFn(() => ([])),
    stateSnapshot: json("stateSnapshot").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
    error: text("error"),
    durationMs: int("durationMs").default(0).notNull(),
    isTest: boolean("isTest").default(false).notNull(),
    triggeredByMemberId: bigint("triggeredByMemberId", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    wfTrigUq: uniqueIndex("wfrun_wf_trig_uq").on(t.workflowId, t.triggerEventId),
    orgCreatedIdx: index("wfrun_org_created_idx").on(t.orgId, t.createdAt),
  }),
);

// ---------- AI ----------
export const aiConversations = mysqlTable(
  "aiConversations",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgMemIdx: index("aic_org_mem_idx").on(t.orgId, t.memberId),
  }),
);

export const aiMessages = mysqlTable(
  "aiMessages",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    conversationId: bigint("conversationId", { mode: "number", unsigned: true }).notNull(),
    role: varchar("role", { length: 16 }).notNull(),
    content: text("content").notNull(),
    proposedActions: json("proposedActions").$type<ProposedAiAction[]>().notNull().$defaultFn(() => ([])),
    model: varchar("model", { length: 64 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    convIdx: index("aimsg_conv_idx").on(t.conversationId),
  }),
);

export const aiUsageLogs = mysqlTable(
  "aiUsageLogs",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }),
    feature: varchar("feature", { length: 40 }).notNull(),
    model: varchar("model", { length: 64 }),
    inputTokens: int("inputTokens").default(0).notNull(),
    outputTokens: int("outputTokens").default(0).notNull(),
    latencyMs: int("latencyMs").default(0).notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    errorType: varchar("errorType", { length: 64 }),
    isPublicDemo: boolean("isPublicDemo").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgCreatedIdx: index("aiu_org_created_idx").on(t.orgId, t.createdAt),
  }),
);

export const aiBriefs = mysqlTable(
  "aiBriefs",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
    dateKey: varchar("dateKey", { length: 16 }).notNull(),
    content: json("content").$type<Record<string, unknown>>().$defaultFn(() => ({})).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    memDateUq: uniqueIndex("aib_mem_date_uq").on(t.memberId, t.dateKey),
  }),
);

// ---------- Billing ----------
export const subscriptions = mysqlTable(
  "subscriptions",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    planId: bigint("planId", { mode: "number", unsigned: true }).notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    billingCycle: varchar("billingCycle", { length: 16 }).default("monthly").notNull(),
    startedAt: timestamp("startedAt").defaultNow().notNull(),
    currentPeriodEnd: timestamp("currentPeriodEnd").notNull(),
    trialEndsAt: timestamp("trialEndsAt"),
    cancelledAt: timestamp("cancelledAt"),
    couponCode: varchar("couponCode", { length: 40 }),
    discountPercent: int("discountPercent").default(0).notNull(),
    autoRenew: boolean("autoRenew").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgIdx: index("sub_org_idx").on(t.orgId),
  }),
);

export const paymentTransactions = mysqlTable(
  "paymentTransactions",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    subscriptionId: bigint("subscriptionId", { mode: "number", unsigned: true }),
    planId: bigint("planId", { mode: "number", unsigned: true }),
    gateway: varchar("gateway", { length: 24 }).notNull(),
    authority: varchar("authority", { length: 80 }).notNull().unique(),
    refId: varchar("refId", { length: 80 }),
    amountToman: bigint("amountToman", { mode: "number" }).notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    description: varchar("description", { length: 255 }).notNull(),
    invoiceNumber: varchar("invoiceNumber", { length: 40 }).notNull(),
    callbackStatus: varchar("callbackStatus", { length: 24 }),
    verifiedAt: timestamp("verifiedAt"),
    paidAt: timestamp("paidAt"),
    rawResponse: json("rawResponse").$type<Record<string, unknown>>().$defaultFn(() => ({})),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgCreatedIdx: index("pay_org_created_idx").on(t.orgId, t.createdAt),
    statusIdx: index("pay_status_idx").on(t.status),
  }),
);

export const coupons = mysqlTable("coupons", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  percentOff: int("percentOff").notNull(),
  maxUses: int("maxUses").default(100).notNull(),
  usedCount: int("usedCount").default(0).notNull(),
  validUntil: timestamp("validUntil"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ---------- Notifications / Integrations / Admin / CMS ----------
export const notifications = mysqlTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
    category: varchar("category", { length: 32 }).default("system").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body"),
    href: varchar("href", { length: 255 }),
    isRead: boolean("isRead").default(false).notNull(),
    readAt: timestamp("readAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgMemReadIdx: index("notif_org_mem_read_idx").on(t.orgId, t.memberId, t.isRead),
  }),
);

export const pushSubscriptions = mysqlTable("pushSubscriptions", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  memberId: bigint("memberId", { mode: "number", unsigned: true }).notNull(),
  endpoint: text("endpoint").notNull(),
  keys: json("keys").$type<Record<string, string>>().notNull().$defaultFn(() => ({})),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const integrations = mysqlTable(
  "integrations",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    provider: varchar("provider", { length: 48 }).notNull(),
    category: varchar("category", { length: 32 }).notNull(),
    status: varchar("status", { length: 24 }).default("not_configured").notNull(),
    credentials: json("credentials").$type<Record<string, string>>().notNull().$defaultFn(() => ({})),
    settings: json("settings").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
    lastCheckedAt: timestamp("lastCheckedAt"),
    lastError: text("lastError"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    orgProvUq: uniqueIndex("int_org_prov_uq").on(t.orgId, t.provider),
  }),
);

export const integrationLogs = mysqlTable(
  "integrationLogs",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    provider: varchar("provider", { length: 48 }).notNull(),
    action: varchar("action", { length: 64 }).notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    requestSummary: text("requestSummary"),
    responseSummary: text("responseSummary"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgCreatedIdx: index("ilog_org_created_idx").on(t.orgId, t.createdAt),
  }),
);

export const apiKeys = mysqlTable(
  "apiKeys",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    name: varchar("name", { length: 128 }).notNull(),
    prefix: varchar("prefix", { length: 24 }).notNull(),
    keyHash: varchar("keyHash", { length: 128 }).notNull().unique(),
    scopes: json("scopes").$type<string[]>().$defaultFn(() => ([])).notNull(),
    lastUsedAt: timestamp("lastUsedAt"),
    revokedAt: timestamp("revokedAt"),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgIdx: index("apikey_org_idx").on(t.orgId),
  }),
);

export const webhooks = mysqlTable("webhooks", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  url: text("url").notNull(),
  events: json("events").$type<string[]>().$defaultFn(() => ([])).notNull(),
  secret: varchar("secret", { length: 80 }).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  lastStatus: int("lastStatus"),
  lastTriggeredAt: timestamp("lastTriggeredAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const webhookDeliveries = mysqlTable(
  "webhookDeliveries",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    webhookId: bigint("webhookId", { mode: "number", unsigned: true }).notNull(),
    eventType: varchar("eventType", { length: 48 }).notNull(),
    statusCode: int("statusCode"),
    success: boolean("success").default(false).notNull(),
    responseText: text("responseText"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgIdx: index("whd_org_idx").on(t.orgId),
  }),
);

export const communicationLogs = mysqlTable(
  "communicationLogs",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    channel: varchar("channel", { length: 24 }).notNull(),
    recipient: varchar("recipient", { length: 120 }).notNull(),
    message: text("message").notNull(),
    provider: varchar("provider", { length: 32 }).notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    externalId: varchar("externalId", { length: 80 }),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgCreatedIdx: index("comm_org_created_idx").on(t.orgId, t.createdAt),
  }),
);

export const templateRegistry = mysqlTable("templateRegistry", {
  id: serial("id").primaryKey(),
  templateKey: varchar("templateKey", { length: 48 }).notNull().unique(),
  version: int("version").default(1).notNull(),
  status: varchar("status", { length: 24 }).default("published").notNull(),
  nameFa: varchar("nameFa", { length: 128 }).notNull(),
  nameEn: varchar("nameEn", { length: 128 }).notNull(),
  overrides: json("overrides").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
  updatedByUserId: bigint("updatedByUserId", { mode: "number", unsigned: true }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const blogPosts = mysqlTable(
  "blogPosts",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 160 }).notNull().unique(),
    title: varchar("title", { length: 255 }).notNull(),
    excerpt: text("excerpt").notNull(),
    content: text("content").notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    tags: json("tags").$type<string[]>().notNull().$defaultFn(() => ([])),
    coverAccent: varchar("coverAccent", { length: 16 }).default("#6334EB").notNull(),
    authorName: varchar("authorName", { length: 120 }).default("تیم پارامیس").notNull(),
    seoTitle: varchar("seoTitle", { length: 255 }),
    seoDescription: text("seoDescription"),
    status: varchar("status", { length: 20 }).default("draft").notNull(),
    publishedAt: timestamp("publishedAt"),
    readingMinutes: int("readingMinutes").default(5).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    statusIdx: index("blog_status_idx").on(t.status),
  }),
);

export const faqs = mysqlTable("faqs", {
  id: serial("id").primaryKey(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  category: varchar("category", { length: 80 }).default("عمومی").notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  isPublished: boolean("isPublished").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const cmsPages = mysqlTable("cmsPages", {
  id: serial("id").primaryKey(),
  pageKey: varchar("pageKey", { length: 120 }).notNull().unique(),
  seoTitle: varchar("seoTitle", { length: 255 }),
  seoDescription: text("seoDescription"),
  heroTitle: varchar("heroTitle", { length: 255 }),
  heroSubtitle: text("heroSubtitle"),
  extra: json("extra").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const contactMessages = mysqlTable("contactMessages", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 32 }).notNull(),
  email: varchar("email", { length: 320 }),
  businessName: varchar("businessName", { length: 255 }),
  industry: varchar("industry", { length: 64 }),
  message: text("message").notNull(),
  kind: varchar("kind", { length: 24 }).default("contact").notNull(),
  status: varchar("status", { length: 24 }).default("new").notNull(),
  adminNote: text("adminNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const supportTickets = mysqlTable("supportTickets", {
  id: serial("id").primaryKey(),
  orgId: bigint("orgId", { mode: "number", unsigned: true }),
  userId: bigint("userId", { mode: "number", unsigned: true }),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }),
  subject: varchar("subject", { length: 255 }).notNull(),
  body: text("body").notNull(),
  priority: varchar("priority", { length: 16 }).default("normal").notNull(),
  status: varchar("status", { length: 24 }).default("open").notNull(),
  adminReply: text("adminReply"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const auditLogs = mysqlTable(
  "auditLogs",
  {
    id: serial("id").primaryKey(),
    orgId: bigint("orgId", { mode: "number", unsigned: true }),
    actorUserId: bigint("actorUserId", { mode: "number", unsigned: true }),
    actorMemberId: bigint("actorMemberId", { mode: "number", unsigned: true }),
    actorName: varchar("actorName", { length: 255 }),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entityType", { length: 48 }),
    entityId: varchar("entityId", { length: 64 }),
    summary: text("summary"),
    metadata: json("metadata").$type<Record<string, unknown>>().$defaultFn(() => ({})),
    ip: varchar("ip", { length: 64 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    orgCreatedIdx: index("audit_org_created_idx").on(t.orgId, t.createdAt),
    actionIdx: index("audit_action_idx").on(t.action),
  }),
);

export const savedReports = mysqlTable("savedReports", {
  id: serial("id").primaryKey(),
  orgId: orgIdCol(),
  name: varchar("name", { length: 255 }).notNull(),
  reportType: varchar("reportType", { length: 48 }).notNull(),
  filters: json("filters").$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
  createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});


export const financeTransactions = mysqlTable(
  "financeTransactions",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    branchId: bigint("branchId", { mode: "number", unsigned: true }),
    type: varchar("type", { length: 16 }).default("income").notNull(),
    category: varchar("category", { length: 80 }).default("عمومی").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentMethod: varchar("paymentMethod", { length: 32 }).default("cash").notNull(),
    status: varchar("status", { length: 20 }).default("paid").notNull(),
    invoiceNumber: varchar("invoiceNumber", { length: 64 }),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    originType: varchar("originType", { length: 32 }).default("manual").notNull(),
    originId: bigint("originId", { mode: "number", unsigned: true }),
    notes: text("notes"),
    occurredAt: timestamp("occurredAt").defaultNow().notNull(),
    createdByMemberId: bigint("createdByMemberId", { mode: "number", unsigned: true }),
    idempotencyKey: varchar("idempotencyKey", { length: 128 }),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    finOrgIdemUq: uniqueIndex("fin_org_idem_uq").on(t.orgId, t.idempotencyKey),
    finOrgTypeDateIdx: index("fin_org_type_date_idx").on(t.orgId, t.type, t.status, t.occurredAt),
    finOrgOriginIdx: index("fin_org_origin_idx").on(t.orgId, t.originType, t.originId),
  }),
);

export const taskComments = mysqlTable(
  "taskComments",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    taskId: bigint("taskId", { mode: "number", unsigned: true }).notNull(),
    memberId: bigint("memberId", { mode: "number", unsigned: true }),
    authorName: varchar("authorName", { length: 255 }).notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    taskCommentOrgTaskIdx: index("task_comment_org_task_idx").on(t.orgId, t.taskId),
  }),
);

export const files = mysqlTable(
  "files",
  {
    id: serial("id").primaryKey(),
    orgId: orgIdCol(),
    key: varchar("key", { length: 512 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    size: int("size").notNull(),
    contentType: varchar("contentType", { length: 120 }).notNull(),
    taskId: bigint("taskId", { mode: "number", unsigned: true }),
    customerId: bigint("customerId", { mode: "number", unsigned: true }),
    projectId: bigint("projectId", { mode: "number", unsigned: true }),
    uploadedByMemberId: bigint("uploadedByMemberId", { mode: "number", unsigned: true }),
    uploadedByUserId: bigint("uploadedByUserId", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    filesKeyUq: uniqueIndex("files_key_uq").on(t.key),
    filesOrgTaskIdx: index("files_org_task_idx").on(t.orgId, t.taskId),
  }),
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Organization = typeof organizations.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Deal = typeof deals.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type CatalogItem = typeof catalogItems.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type Property = typeof properties.$inferSelect;
export type Contract = typeof contracts.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Workflow = typeof workflows.$inferSelect;
export type WorkflowRun = typeof workflowRuns.$inferSelect;

export type FinanceTransaction = typeof financeTransactions.$inferSelect;
export type TaskComment = typeof taskComments.$inferSelect;
export type StoredFile = typeof files.$inferSelect;
