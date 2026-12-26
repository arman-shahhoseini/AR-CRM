import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { ProposedAiAction } from "@contracts/domain";
import { getDb } from "../queries/connection";
import { aiConversations, aiMessages, tasks, workflows, missions } from "@db/schema";
import { publicQuery, createRouter } from "../middleware";
import { tenantInputBase, tenantMutation, tenantQuery, audit, requirePerm, hasPerm, type TenantCtx } from "../lib-local/tenant";
import { checkRateLimit, getClientIp } from "../lib-local/security";
import { ensureDatabase } from "../lib-local/bootstrap";
import {
  buildWorkflowFromPrompt,
  chatWithAssistant,
  customerIntelligenceInsight,
  getAiUsageSummary,
  getOrCreateDailyBrief,
  generateAiMissions,
  onboardingAiRecommendations,
  salesCopilotDraft,
  mapAiDegradation,
} from "../lib-local/ai";
import { getAvailableModels, isGatewayEnvPresent } from "../ai/provider";
import { addDays } from "../lib-local/time";

function rateLimitAi(tctx: TenantCtx) {
  const key = `ai-call:${tctx.org.id}:${tctx.member.id}`;
  const rl = checkRateLimit(key, 30, 10 * 60 * 1000);
  if (!rl.ok) {
    return {
      ok: false as const,
      degraded: true as const,
      code: "rate_limited" as const,
      titleFa: "تعداد درخواست‌های متوالی زیاد است",
      messageFa: `برای حفظ کیفیت سرویس، حداکثر ۳۰ درخواست در هر ۱۰ دقیقه مجاز است. لطفاً ${rl.retryAfterSec} ثانیه صبر کنید.`,
      hintFa: "از پرسش‌های ترکیبی و دقیق‌تر استفاده کنید.",
      retryable: true,
    };
  }
  return null;
}

export const aiRouter = createRouter({
  status: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    const envPresent = isGatewayEnvPresent();
    let modelsCount = 0;
    let modelAvailable = false;
    let errorCode: string | null = null;
    if (envPresent) {
      try {
        const ml = await getAvailableModels();
        modelsCount = ml.models.length;
        modelAvailable = Boolean(ml.defaultModelId);
      } catch (err) {
        errorCode = (err as { name?: string })?.name || "error";
      }
    }
    const usage = await getAiUsageSummary(tctx.org.id);
    return { envPresent, modelAvailable, modelsCount, errorCode, usage, permissionAllowed: hasPerm(tctx, "ai.use") };
  }),

  chat: tenantMutation(z.object({ ...tenantInputBase, message: z.string().min(2).max(3000), conversationId: z.number().int().positive().optional() }), "ai.use", async ({ input, tctx }) => {
    await ensureDatabase();
    const rl = rateLimitAi(tctx);
    if (rl) return rl;
    return chatWithAssistant(tctx, input.message, input.conversationId);
  }),

  conversations: tenantQuery(z.object({ ...tenantInputBase }), "ai.use", async ({ tctx }) => {
    return getDb().select().from(aiConversations).where(and(eq(aiConversations.orgId, tctx.org.id), eq(aiConversations.memberId, tctx.member.id))).orderBy(desc(aiConversations.updatedAt)).limit(30);
  }),

  messages: tenantQuery(z.object({ ...tenantInputBase, conversationId: z.number().int().positive() }), "ai.use", async ({ input, tctx }) => {
    const db = getDb();
    const conv = (await db.select().from(aiConversations).where(and(eq(aiConversations.id, input.conversationId), eq(aiConversations.orgId, tctx.org.id), eq(aiConversations.memberId, tctx.member.id))).limit(1))[0];
    if (!conv) throw new TRPCError({ code: "NOT_FOUND", message: "گفتگو یافت نشد." });
    return db.select().from(aiMessages).where(eq(aiMessages.conversationId, conv.id)).orderBy(aiMessages.id).limit(100);
  }),

  dailyBrief: tenantQuery(z.object({ ...tenantInputBase, forceRefresh: z.boolean().default(false) }), undefined, async ({ input, tctx }) => {
    await ensureDatabase();
    if (input.forceRefresh) {
      const rl = rateLimitAi(tctx);
      if (rl) return rl;
    }
    return getOrCreateDailyBrief(tctx, input.forceRefresh);
  }),

  generateMissions: tenantMutation(z.object({ ...tenantInputBase, goal: z.string().max(500).optional() }), "ai.use", async ({ input, tctx }) => {
    const rl = rateLimitAi(tctx);
    if (rl) return rl;
    return generateAiMissions(tctx, input.goal);
  }),

  buildWorkflow: tenantMutation(z.object({ ...tenantInputBase, prompt: z.string().min(5).max(2000) }), "automation.manage", async ({ input, tctx }) => {
    const rl = rateLimitAi(tctx);
    if (rl) return rl;
    return buildWorkflowFromPrompt(tctx, input.prompt);
  }),

  salesCopilot: tenantMutation(z.object({ ...tenantInputBase, customerId: z.number().int().positive(), goal: z.string().max(400).optional() }), "crm.view", async ({ input, tctx }) => {
    const rl = rateLimitAi(tctx);
    if (rl) return rl;
    return salesCopilotDraft(tctx, input.customerId, input.goal);
  }),

  customerInsight: tenantQuery(z.object({ ...tenantInputBase, customerId: z.number().int().positive().optional() }), "crm.view", async ({ input, tctx }) => {
    const rl = rateLimitAi(tctx);
    if (rl) return rl;
    return customerIntelligenceInsight(tctx, input.customerId);
  }),

  executeProposedAction: tenantMutation(
    z.object({
      ...tenantInputBase,
      messageId: z.number().int().positive(),
      actionId: z.string().min(3),
      confirmed: z.literal(true),
    }),
    "ai.use",
    async ({ input, tctx }) => {
      const db = getDb();
      const msg = (await db.select().from(aiMessages).where(and(eq(aiMessages.id, input.messageId), eq(aiMessages.orgId, tctx.org.id))).limit(1))[0];
      if (!msg) throw new TRPCError({ code: "NOT_FOUND", message: "پیام پیشنهادی یافت نشد." });

      // Verify conversation belongs to this member
      const conv = (await db.select().from(aiConversations).where(and(eq(aiConversations.id, msg.conversationId), eq(aiConversations.memberId, tctx.member.id))).limit(1))[0];
      if (!conv) throw new TRPCError({ code: "FORBIDDEN", message: "این پیشنهاد متعلق به گفتگوی شما نیست." });

      const list = (msg.proposedActions ?? []) as ProposedAiAction[];
      const target = list.find((a) => a.id === input.actionId);
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "مورد پیشنهادی در این پیام یافت نشد." });
      if (target.executed) throw new TRPCError({ code: "BAD_REQUEST", message: "این پیشنهاد قبلاً اجرا شده است و تکرار آن امکان‌پذیر نیست." });

      let resultSummary = "";
      if (target.kind === "create_task") {
        if (!hasPerm(tctx, "tasks.manage") && !hasPerm(tctx, "crm.manage")) requirePerm(tctx, "tasks.manage");
        const p = target.payload as Record<string, unknown>;
        const title = String(p.taskTitle || target.title).slice(0, 240);
        const ins = await db.insert(tasks).values({
          orgId: tctx.org.id,
          title,
          description: `ساخته‌شده با تأیید کاربر از پیشنهاد دستیار هوش مصنوعی: ${target.summary}`,
          status: "todo",
          priority: ["low", "medium", "high", "urgent"].includes(String(p.taskPriority)) ? String(p.taskPriority) : "medium",
          dueAt: addDays(new Date(), 1),
          assignedToMemberId: tctx.member.id,
          createdByMemberId: tctx.member.id,
          source: "ai",
          xpReward: 25,
        });
        const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
        resultSummary = `وظیفه «${title}» با شناسه #${id} ایجاد شد.`;
      } else if (target.kind === "create_mission") {
        requirePerm(tctx, "gamification.manage");
        const p = target.payload as Record<string, unknown>;
        const metric = String(p.missionMetric || "tasks_completed");
        const allowed = ["tasks_completed", "activities_logged", "customers_added", "orders_completed", "bookings_completed", "deals_won", "feedback_high"];
        if (!allowed.includes(metric) || (tctx.template.prohibitedMetrics ?? []).includes(metric)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "معیار پیشنهادی در این صنعت مجاز نیست." });
        }
        const now = new Date();
        const ins = await db.insert(missions).values({
          orgId: tctx.org.id,
          title: String(p.missionTitle || target.title).slice(0, 200),
          description: target.summary,
          kind: "weekly",
          metric,
          targetValue: Math.max(1, Math.min(200, Number(p.missionTarget ?? 5))),
          xpReward: Math.min(1000, Math.max(50, Number(p.missionReward ?? 150))),
          coinReward: 30,
          unitLabel: "مورد",
          status: "active",
          periodStart: now,
          periodEnd: addDays(now, 7),
          createdByMemberId: tctx.member.id,
          isAiGenerated: true,
        });
        const missionId = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
        resultSummary = `ماموریت جدید با شناسه #${missionId} فعال شد.`;
      } else if (target.kind === "create_workflow") {
        requirePerm(tctx, "automation.manage");
        const p = target.payload as Record<string, unknown>;
        const built = await buildWorkflowFromPrompt(tctx, `${String(p.workflowName || target.title)} — ${target.summary} — محرک: ${String(p.triggerType || "order_completed")}`);
        if (!built.ok) return built;
        const ins = await db.insert(workflows).values({
          orgId: tctx.org.id,
          name: built.name,
          description: built.description,
          isActive: false,
          triggerType: built.triggerType,
          nodes: built.nodes,
          edges: built.edges,
          version: 1,
          runCount: 0,
          createdByMemberId: tctx.member.id,
          isTemplateInstalled: false,
        });
        const wfId = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
        resultSummary = `گردش‌کار «${built.name}» (#${wfId}) به‌صورت پیش‌نویس غیرفعال ساخته شد تا پس از بازبینی فعال کنید.`;
      } else {
        // send_reminder -> creates internal notification reminder task
        const p = target.payload as Record<string, unknown>;
        const title = String(p.reminderMessage || target.title).slice(0, 240);
        const ins = await db.insert(tasks).values({
          orgId: tctx.org.id,
          title: `یادآوری هوشمند: ${title}`,
          description: target.summary,
          status: "todo",
          priority: "high",
          dueAt: new Date(Date.now() + 3600000 * 4),
          assignedToMemberId: tctx.member.id,
          createdByMemberId: tctx.member.id,
          source: "ai",
          xpReward: 20,
        });
        const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
        resultSummary = `یادآوری در قالب وظیفه فوری (#${id}) برای ۴ ساعت آینده ثبت شد.`;
      }

      const updatedList = list.map((a) => (a.id === target.id ? { ...a, executed: true } : a));
      await db.update(aiMessages).set({ proposedActions: updatedList }).where(eq(aiMessages.id, msg.id));
      await audit(tctx, "ai.action_executed", "ai_proposal", target.id, `اجرای اقدام تأییدشده هوش مصنوعی: ${target.title}`);
      return { ok: true as const, degraded: false as const, summary: resultSummary };
    },
  ),

  usage: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => getAiUsageSummary(tctx.org.id)),

  onboardingRecommendations: publicQuery
    .input(z.object({ industryKey: z.string().min(2), businessName: z.string().min(2).max(120), goal: z.string().max(400).default(""), teamSize: z.string().max(40).default("small") }))
    .mutation(async ({ ctx, input }) => {
      await ensureDatabase();
      const ip = getClientIp(ctx.req.headers);
      const rl = checkRateLimit(`onb-ai:${ip}`, 12, 15 * 60 * 1000);
      if (!rl.ok) {
        return mapAiDegradation(new Error("rate limit onboarding"));
      }
      try {
        return await onboardingAiRecommendations(input.industryKey, input.businessName, input.goal, input.teamSize);
      } catch (err) {
        return mapAiDegradation(err);
      }
    }),
});
