import { authRouter } from "./auth-router";
import { createRouter, publicQuery } from "./middleware";
import { orgsRouter } from "./routers/orgs";
import { crmRouter } from "./routers/crm";
import { industryRouter } from "./routers/industry";
import { teamRouter } from "./routers/team";
import { gamificationRouter } from "./routers/gamification";
import { automationRouter } from "./routers/automation";
import { aiRouter } from "./routers/ai";
import { analyticsRouter } from "./routers/analytics";
import { billingRouter } from "./routers/billing";
import { integrationsRouter } from "./routers/integrations";
import { notificationsRouter } from "./routers/notifications";
import { cmsRouter } from "./routers/cms";
import { adminRouter } from "./routers/admin";
import { financeRouter } from "./routers/finance";
import { filesRouter } from "./routers/files";
import { ensureDatabase } from "./lib-local/bootstrap";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  health: publicQuery.query(async () => {
    await ensureDatabase();
    return { ok: true, db: "up", ts: Date.now() };
  }),
  auth: authRouter,
  orgs: orgsRouter,
  crm: crmRouter,
  industry: industryRouter,
  team: teamRouter,
  gamification: gamificationRouter,
  automation: automationRouter,
  ai: aiRouter,
  analytics: analyticsRouter,
  billing: billingRouter,
  integrations: integrationsRouter,
  notifications: notificationsRouter,
  cms: cmsRouter,
  admin: adminRouter,
  finance: financeRouter,
  files: filesRouter,
});

export type AppRouter = typeof appRouter;
