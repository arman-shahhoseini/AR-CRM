import { createRouter } from "../middleware";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { WorkflowEdge, WorkflowNode } from "@contracts/domain";
import { getDb } from "../queries/connection";
import { workflowRuns, workflows } from "@db/schema";
import { tenantInputBase, tenantMutation, tenantQuery, audit, guardPublicDemoMutation } from "../lib-local/tenant";
import { approveOrRejectRun, executeWorkflow, runScheduledScans, validateWorkflowGraph } from "../lib-local/automation";
import { BASE_AUTOMATIONS } from "@contracts/templates-core";

const nodeSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["trigger", "condition", "action", "delay", "branch", "approval", "notification", "webhook"]),
  label: z.string().min(1).max(200),
  position: z.object({ x: z.number(), y: z.number() }),
  config: z.record(z.string(), z.unknown()),
});

const edgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  branch: z.enum(["true", "false"]).optional(),
});

export const automationRouter = createRouter({
  list: tenantQuery(z.object({ ...tenantInputBase }), "automation.view", async ({ tctx }) => {
    const rows = await getDb().select().from(workflows).where(eq(workflows.orgId, tctx.org.id)).orderBy(desc(workflows.id));
    return rows.map((w) => ({
      ...w,
      nodes: w.nodes as WorkflowNode[],
      edges: w.edges as WorkflowEdge[],
    }));
  }),

  get: tenantQuery(z.object({ ...tenantInputBase, workflowId: z.number().int().positive() }), "automation.view", async ({ input, tctx }) => {
    const w = (await getDb().select().from(workflows).where(and(eq(workflows.id, input.workflowId), eq(workflows.orgId, tctx.org.id))).limit(1))[0];
    if (!w) throw new TRPCError({ code: "NOT_FOUND", message: "گردش‌کار یافت نشد." });
    return { ...w, nodes: w.nodes as WorkflowNode[], edges: w.edges as WorkflowEdge[] };
  }),

  save: tenantMutation(
    z.object({
      ...tenantInputBase,
      workflowId: z.number().int().positive().optional(),
      name: z.string().min(2).max(200),
      description: z.string().max(1000).default(""),
      triggerType: z.string().min(2).max(48),
      nodes: z.array(nodeSchema).min(1),
      edges: z.array(edgeSchema),
      isActive: z.boolean().default(false),
    }),
    "automation.manage",
    async ({ input, tctx }) => {
      const nodes = input.nodes as WorkflowNode[];
      const edges = input.edges as WorkflowEdge[];
      const graphErr = validateWorkflowGraph(nodes, edges);
      if (graphErr) throw new TRPCError({ code: "BAD_REQUEST", message: graphErr });

      const db = getDb();
      if (input.workflowId) {
        const existing = (await db.select().from(workflows).where(and(eq(workflows.id, input.workflowId), eq(workflows.orgId, tctx.org.id))).limit(1))[0];
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "گردش‌کار یافت نشد." });
        await db
          .update(workflows)
          .set({
            name: input.name,
            description: input.description,
            triggerType: input.triggerType,
            nodes,
            edges,
            isActive: tctx.isPublicDemo ? false : input.isActive,
            version: existing.version + 1,
            updatedAt: new Date(),
          })
          .where(and(eq(workflows.id, input.workflowId), eq(workflows.orgId, tctx.org.id)));
        await audit(tctx, "workflow.update", "workflow", input.workflowId, `ویرایش گردش‌کار «${input.name}» به نسخه ${existing.version + 1}`);
        return { ok: true as const, id: input.workflowId, version: existing.version + 1 };
      }

      const ins = await db.insert(workflows).values({
        orgId: tctx.org.id,
        name: input.name,
        description: input.description,
        triggerType: input.triggerType,
        nodes,
        edges,
        isActive: tctx.isPublicDemo ? false : input.isActive,
        version: 1,
        runCount: 0,
        createdByMemberId: tctx.member.id,
        isTemplateInstalled: false,
      });
      const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      await audit(tctx, "workflow.create", "workflow", id, `ساخت گردش‌کار جدید «${input.name}»`);
      return { ok: true as const, id, version: 1 };
    },
  ),

  toggle: tenantMutation(z.object({ ...tenantInputBase, workflowId: z.number().int().positive(), isActive: z.boolean() }), "automation.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    await getDb().update(workflows).set({ isActive: tctx.isPublicDemo ? false : input.isActive, updatedAt: new Date() }).where(and(eq(workflows.id, input.workflowId), eq(workflows.orgId, tctx.org.id)));
    await audit(tctx, "workflow.toggle", "workflow", input.workflowId, `${input.isActive ? "فعال‌سازی" : "غیرفعال‌سازی"} گردش‌کار #${input.workflowId}`);
    return { ok: true as const };
  }),

  delete: tenantMutation(z.object({ ...tenantInputBase, workflowId: z.number().int().positive() }), "automation.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    const db = getDb();
    await db.delete(workflowRuns).where(and(eq(workflowRuns.workflowId, input.workflowId), eq(workflowRuns.orgId, tctx.org.id)));
    await db.delete(workflows).where(and(eq(workflows.id, input.workflowId), eq(workflows.orgId, tctx.org.id)));
    await audit(tctx, "workflow.delete", "workflow", input.workflowId, `حذف گردش‌کار #${input.workflowId}`);
    return { ok: true as const };
  }),

  installTemplate: tenantMutation(z.object({ ...tenantInputBase, templateKey: z.string() }), "automation.manage", async ({ input, tctx }) => {
    guardPublicDemoMutation(tctx, "org_settings");
    const allDefs = [...tctx.template.automationTemplates, ...BASE_AUTOMATIONS];
    const def = allDefs.find((w) => w.key === input.templateKey);
    if (!def) throw new TRPCError({ code: "NOT_FOUND", message: "قالب گردش‌کار انتخاب‌شده یافت نشد." });
    const ins = await getDb().insert(workflows).values({
      orgId: tctx.org.id,
      name: def.name,
      description: def.description,
      isActive: false,
      triggerType: def.triggerType,
      nodes: def.nodes,
      edges: def.edges,
      version: 1,
      runCount: 0,
      createdByMemberId: tctx.member.id,
      isTemplateInstalled: true,
    });
    const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    await audit(tctx, "workflow.install_template", "workflow", id, `نصب قالب اتوماسیون «${def.name}»`);
    return { ok: true as const, id };
  }),

  runTest: tenantMutation(
    z.object({
      ...tenantInputBase,
      workflowId: z.number().int().positive(),
      samplePayload: z.record(z.string(), z.unknown()).optional(),
      fastForwardDelays: z.boolean().default(true),
    }),
    "automation.manage",
    async ({ input, tctx }) => {
      const wf = (await getDb().select().from(workflows).where(and(eq(workflows.id, input.workflowId), eq(workflows.orgId, tctx.org.id))).limit(1))[0];
      if (!wf) throw new TRPCError({ code: "NOT_FOUND", message: "گردش‌کار یافت نشد." });
      const baseCtx: Record<string, unknown> = {
        value: 7500000,
        customerName: "مشتری آزمایشی پارامیس",
        customerPhone: "09120000000",
        daysSinceVisit: 42,
        daysLeft: 9,
        memberId: tctx.member.id,
        ...(input.samplePayload ?? {}),
      };
      return executeWorkflow(tctx, wf, baseCtx, { isTest: true, fastForwardDelays: input.fastForwardDelays });
    },
  ),

  runs: tenantQuery(z.object({ ...tenantInputBase, workflowId: z.number().int().positive().optional() }), "automation.view", async ({ input, tctx }) => {
    const conds = [eq(workflowRuns.orgId, tctx.org.id)];
    if (input.workflowId) conds.push(eq(workflowRuns.workflowId, input.workflowId));
    const rows = await getDb().select().from(workflowRuns).where(and(...conds)).orderBy(desc(workflowRuns.id)).limit(100);
    return rows.map((r) => ({ ...r, stepsLog: r.stepsLog as unknown[], stateSnapshot: r.stateSnapshot }));
  }),

  approveRun: tenantMutation(z.object({ ...tenantInputBase, runId: z.number().int().positive(), approve: z.boolean() }), "automation.manage", async ({ input, tctx }) => {
    const res = await approveOrRejectRun(tctx, input.runId, input.approve);
    await audit(tctx, "workflow.approve_step", "workflow_run", input.runId, `${input.approve ? "تأیید" : "رد"} مرحله تأیید در اجرای گردش‌کار #${input.runId}`);
    return res;
  }),

  retryRun: tenantMutation(z.object({ ...tenantInputBase, runId: z.number().int().positive() }), "automation.manage", async ({ input, tctx }) => {
    const db = getDb();
    const run = (await db.select().from(workflowRuns).where(and(eq(workflowRuns.id, input.runId), eq(workflowRuns.orgId, tctx.org.id))).limit(1))[0];
    if (!run) throw new TRPCError({ code: "NOT_FOUND", message: "رکورد اجرا یافت نشد." });
    const wf = (await db.select().from(workflows).where(and(eq(workflows.id, run.workflowId), eq(workflows.orgId, tctx.org.id))).limit(1))[0];
    if (!wf) throw new TRPCError({ code: "BAD_REQUEST", message: "گردش‌کار مربوطه حذف شده و قابل تلاش مجدد نیست." });
    const snap = (run.stateSnapshot ?? {}) as Record<string, unknown>;
    const ctxData = (snap.context as Record<string, unknown>) ?? { value: 0, memberId: tctx.member.id };
    return executeWorkflow(tctx, wf, ctxData, { triggerEventId: `retry:${run.id}:${Date.now()}`, isTest: run.isTest });
  }),

  runScans: tenantMutation(z.object({ ...tenantInputBase }), "automation.manage", async ({ tctx }) => {
    return runScheduledScans(tctx);
  }),
});
