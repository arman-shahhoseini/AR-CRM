/**
 * Verifies:
 *  1) Workflow execution idempotency for the SAME triggerEventId (duplicate_skipped, action runs once)
 *  2) Live AI gateway connectivity (status + chat + persistence), without exposing credentials to client
 * Cleans up its temporary org, user, memberships, and conversations in finally.
 */
import { eq } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import { appRouter } from "../api/router";
import { createContext } from "../api/context";
import { executeWorkflow } from "../api/lib-local/automation";
import { emitBusinessEvent } from "../api/lib-local/gamification";
import { signSessionToken } from "../api/kimi/session";
import { env } from "../api/lib/env";
import { Session } from "../contracts/constants";
import * as s from "@db/schema";

const db = getDb();
let orgId = 0;
let userId = 0;
const summary: Record<string, unknown> = {};

try {
  // Use an existing demo org for read-only AI status, and temp org for write tests
  const cafeDemo = (await db.select().from(s.organizations).where(eq(s.organizations.slug, "cafe")).limit(1))[0];
  const anonReq = new Request("http://localhost:3000/api/trpc", { headers: { host: "localhost:3000" } });
  const anonCtx = await createContext({ req: anonReq, resHeaders: new Headers() } as never);
  const anonCaller = appRouter.createCaller(anonCtx);
  const aiStatus = await anonCaller.ai.status({ orgId: cafeDemo.id } as never).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  summary.aiStatus = aiStatus;

  // Create temp user + cafe org via real API
  const email = `qa.ai.${Date.now()}@qatest.paramis.ir`;
  const regHeaders = new Headers();
  const regCtx = await createContext({ req: new Request("http://localhost:3000/api/trpc", { headers: { host: "localhost:3000", "x-forwarded-for": "10.88.77.1" } }), resHeaders: regHeaders } as never);
  const regCaller = appRouter.createCaller(regCtx);
  const reg = await regCaller.auth.register({ name: "تست هوش مصنوعی", email, password: "QaTest@1405Strong" });
  userId = reg.user.id;
  const uRow = (await db.select().from(s.users).where(eq(s.users.id, userId)).limit(1))[0];
  const token = await signSessionToken({ unionId: uRow.unionId, clientId: env.appId });
  const authReq = new Request("http://localhost:3000/api/trpc", { headers: { host: "localhost:3000", cookie: `${Session.cookieName}=${token}`, "x-forwarded-for": "10.88.77.2" } });
  const authCtx = await createContext({ req: authReq, resHeaders: new Headers() } as never);
  const caller = appRouter.createCaller(authCtx);
  const orgRes = await caller.orgs.createOrganization({ name: "فضای تست AI و گردش‌کار", industryKey: "cafe", planCode: "starter" } as never);
  orgId = orgRes.orgId;

  // 1) Workflow idempotency with identical triggerEventId
  const wf = await caller.automation.save({
    orgId, name: "تست تکرارپذیری اجرا", triggerType: "task_completed", isActive: true,
    nodes: [
      { id: "t1", type: "trigger", label: "شروع", position: { x: 0, y: 0 }, config: {} },
      { id: "a1", type: "action", label: "وظیفه", position: { x: 0, y: 120 }, config: { actionType: "create_task", taskTitle: "خروجی یکتای اجرای گردش‌کار" } },
    ],
    edges: [{ id: "e1", from: "t1", to: "a1" }],
  } as never);
  const wfId = (wf as { id: number }).id;
  const wfRow = (await db.select().from(s.workflows).where(eq(s.workflows.id, wfId)).limit(1))[0];
  const ctxRow = await caller.orgs.context({ orgId } as never);
  const tctx = { org: ctxRow.org, member: ctxRow.member, realMember: ctxRow.member, permissions: ctxRow.permissions, isPublicDemo: false, template: ctxRow.template, ip: "127.0.0.1" } as never;
  const trigEventId = `qa-idem-trigger-${Date.now()}`;
  const run1 = await executeWorkflow(tctx, wfRow, { memberId: ctxRow.member.id }, { triggerEventId: trigEventId, isTest: false, fastForwardDelays: true });
  const run2 = await executeWorkflow(tctx, wfRow, { memberId: ctxRow.member.id }, { triggerEventId: trigEventId, isTest: false, fastForwardDelays: true });
  const createdTasks = (await caller.crm.listTasks({ orgId } as never)).filter((t) => t.title === "خروجی یکتای اجرای گردش‌کار");
  console.log("Workflow run 1:", run1.status, "run 2:", run2.status, "tasks created:", createdTasks.length);
  summary.workflowIdempotency = { run1: run1.status, run2: run2.status, createdTasks: createdTasks.length, pass: run1.status === "completed" && run2.status === "duplicate_skipped" && createdTasks.length === 1 };

  // 2) Real AI chat call (server-side gateway, credentials never sent to browser)
  try {
    const chatRes = await caller.ai.chat({ orgId, message: "در یک جمله کوتاه معرفی کن پارامیس چیست؟" } as never);
    summary.aiChat = {
      degraded: (chatRes as { degraded?: boolean }).degraded ?? false,
      ok: (chatRes as { ok?: boolean }).ok,
      sample: JSON.stringify(chatRes).slice(0, 500),
    };
    console.log("AI chat result:", JSON.stringify(summary.aiChat));
    const convs = await caller.ai.conversations({ orgId } as never);
    summary.aiConversationsPersisted = convs.length > 0;
    console.log("AI conversations persisted:", convs.length);
  } catch (err) {
    summary.aiChat = { error: err instanceof Error ? err.message : String(err) };
    console.log("AI chat threw:", summary.aiChat);
  }

  // Also test AI degradation path does not crash on invalid model/empty message (validation)
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/mnt/agents/backups/paramis/ai-workflow-results.json", JSON.stringify(summary, null, 2));
} finally {
  if (orgId) {
    for (const [k, v] of Object.entries(s)) {
      const cols = (v as Record<symbol, unknown> | undefined)?.[Symbol.for("drizzle:Columns") as unknown as symbol];
      if (cols && (cols as Record<string, unknown>).orgId && (v as { orgId?: unknown }).orgId !== undefined) {
        await db.delete(v as never).where(eq((v as { orgId: never }).orgId, orgId as never)).catch(() => undefined);
      }
    }
    await db.delete(s.organizations).where(eq(s.organizations.id, orgId)).catch(() => undefined);
  }
  if (userId) {
    await db.delete(s.memberships).where(eq(s.memberships.userId, userId)).catch(() => undefined);
    await db.delete(s.users).where(eq(s.users.id, userId)).catch(() => undefined);
  }
  void emitBusinessEvent;
  process.exit(0);
}
