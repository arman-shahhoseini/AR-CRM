import { and, asc, eq, gte, lte, isNull, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type { WorkflowEdge, WorkflowNode, WorkflowStepLog } from "@contracts/domain";
import { getDb } from "../queries/connection";
import {
  bookings,
  contracts,
  customers,
  loyaltyTransactions,
  memberMissions,
  memberships,
  missions,
  notifications,
  organizations,
  tasks,
  webhookDeliveries,
  webhooks,
  workflowRuns,
  workflows,
} from "@db/schema";
import type { Organization, Workflow } from "@db/schema";
import { computeMemberPermissions, type TenantCtx } from "./tenant";
import { addDays, addMinutes, formatFaNum } from "./time";
import { sendChannelMessage } from "./messaging";
import { getTemplate } from "@contracts/templates";

const MAX_STEPS = 40;

function getPath(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split(".");
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur === null || cur === undefined || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

export function evaluateCondition(node: WorkflowNode, context: Record<string, unknown>): boolean {
  const field = node.config.field || "value";
  const actual = getPath(context, field) ?? context[field];
  const expected = node.config.value;
  const op = node.config.operator || "eq";

  const numA = Number(actual);
  const numB = Number(expected);
  const bothNumeric = actual !== "" && actual !== null && actual !== undefined && expected !== "" && expected !== null && expected !== undefined && Number.isFinite(numA) && Number.isFinite(numB);

  switch (op) {
    case "eq":
      return bothNumeric ? numA === numB : String(actual ?? "") === String(expected ?? "");
    case "neq":
      return bothNumeric ? numA !== numB : String(actual ?? "") !== String(expected ?? "");
    case "gt":
      return Number.isFinite(numA) && Number.isFinite(numB) ? numA > numB : false;
    case "gte":
      return Number.isFinite(numA) && Number.isFinite(numB) ? numA >= numB : false;
    case "lt":
      return Number.isFinite(numA) && Number.isFinite(numB) ? numA < numB : false;
    case "lte":
      return Number.isFinite(numA) && Number.isFinite(numB) ? numA <= numB : false;
    case "contains":
      return String(actual ?? "").includes(String(expected ?? ""));
    default:
      return false;
  }
}

function interpolate(text: string | undefined, context: Record<string, unknown>): string {
  if (!text) return "";
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => {
    const v = getPath(context, key) ?? context[key];
    return v === undefined || v === null ? "" : String(v);
  });
}

export function assertSafeWebhookUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("آدرس وب‌هوک معتبر نیست.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("فقط پروتکل‌های HTTP/HTTPS مجاز هستند.");
  }
  if (url.username || url.password) throw new Error("استفاده از نام کاربری/رمز در آدرس وب‌هوک مجاز نیست.");
  const rawHost = url.hostname.toLowerCase();
  const host = rawHost.startsWith("[") && rawHost.endsWith("]") ? rawHost.slice(1, -1) : rawHost;
  if (host === "localhost" || host.endsWith(".local") || host === "0.0.0.0" || host === "::1" || host === "::" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) {
    throw new Error("آدرس‌های محلی (localhost) برای امنیت شبکه مجاز نیستند.");
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224) {
      throw new Error("آدرس‌های IP خصوصی یا داخلی (مثل ۱۰.x یا ۱۹۲.۱۶۸.x) مجاز نیستند.");
    }
  }
  return url;
}

export async function postWebhookSafe(urlStr: string, body: Record<string, unknown>, secret?: string): Promise<{ statusCode: number; text: string }> {
  const url = assertSafeWebhookUrl(urlStr);
  const payload = JSON.stringify(body);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (secret) {
    const { createHmac } = await import("node:crypto");
    headers["X-Paramis-Signature"] = createHmac("sha256", secret).update(payload).digest("hex");
  }
  const res = await fetch(url.toString(), { method: "POST", headers, body: payload, signal: AbortSignal.timeout(10000) });
  const text = (await res.text()).slice(0, 400);
  return { statusCode: res.status, text };
}

async function notifyManagers(orgId: number, title: string, body: string, href = "/app/automation") {
  const db = getDb();
  const all = await db.select().from(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.status, "active")));
  const managers = all.filter((m) => m.jobRole === "owner" || (m.permissions ?? []).includes("team.manage")).slice(0, 12);
  for (const m of managers) {
    await db.insert(notifications).values({ orgId, memberId: m.id, category: "automation", title, body, href });
  }
}

function nextNodeIds(node: WorkflowNode, nodes: WorkflowNode[], edges: WorkflowEdge[], branchTaken?: "true" | "false"): string[] {
  const out = edges.filter((e) => e.from === node.id);
  if (branchTaken) {
    const branchEdges = out.filter((e) => e.branch === branchTaken).map((e) => e.to);
    if (branchEdges.length) return branchEdges;
    const cfgNext = branchTaken === "true" ? node.config.trueNextId : node.config.falseNextId;
    if (cfgNext) return [cfgNext];
    // Fallback: nodes without explicit branch edges follow default linear edge when true
    if (branchTaken === "false") return [];
  }
  const linear = out.filter((e) => !e.branch).map((e) => e.to);
  if (linear.length) return linear;
  // Auto chain by position.y if no edges exist at all
  if (edges.length === 0) {
    const idx = nodes.findIndex((n) => n.id === node.id);
    return nodes[idx + 1] ? [nodes[idx + 1].id] : [];
  }
  return out.map((e) => e.to);
}

export interface ExecutionOutcome {
  runId: number;
  status: string;
  steps: WorkflowStepLog[];
  durationMs: number;
  error?: string | null;
}

export async function executeWorkflow(
  tctx: TenantCtx,
  wf: Workflow,
  context: Record<string, unknown>,
  opts: {
    triggerEventId?: string | null;
    isTest?: boolean;
    fastForwardDelays?: boolean;
    resume?: { queue: string[]; steps: WorkflowStepLog[]; snapshot: Record<string, unknown> };
  } = {},
): Promise<ExecutionOutcome> {
  const db = getDb();
  const started = Date.now();
  const nodes = (wf.nodes ?? []) as WorkflowNode[];
  const edges = (wf.edges ?? []) as WorkflowEdge[];

  if (!nodes.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "گردش‌کار فاقد گره است و قابل اجرا نیست." });
  }

  let runId: number;
  if (opts.resume && opts.triggerEventId) {
    // Existing run row resumes (approval / delay)
    runId = Number(opts.triggerEventId);
  } else {
    const triggerEventId = opts.triggerEventId ?? `manual:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await db.insert(workflowRuns).values({
        orgId: tctx.org.id,
        workflowId: wf.id,
        workflowName: wf.name,
        triggerEventId,
        triggerType: wf.triggerType,
        status: "running",
        stepsLog: [],
        stateSnapshot: {},
        isTest: Boolean(opts.isTest),
        triggeredByMemberId: tctx.member.id,
        durationMs: 0,
      });
      runId = Number((res as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
      if (!runId) {
        const rows = await db.select({ id: workflowRuns.id }).from(workflowRuns).where(eq(workflowRuns.orgId, tctx.org.id)).orderBy(asc(workflowRuns.id));
        // Fallback using max id below
        const mx = await db.select({ m: sql<number>`MAX(${workflowRuns.id})` }).from(workflowRuns).where(eq(workflowRuns.workflowId, wf.id));
        runId = Number(mx[0]?.m ?? rows.length ? mx[0]?.m ?? 0 : 0);
      }
    } catch (err) {
      const e = err as { code?: string; errno?: number; message?: string; cause?: { code?: string; errno?: number } };
      if (e?.code === "ER_DUP_ENTRY" || e?.errno === 1062 || e?.cause?.code === "ER_DUP_ENTRY" || e?.cause?.errno === 1062 || String(e?.message || "").includes("Duplicate entry")) {
        const existing = await db
          .select()
          .from(workflowRuns)
          .where(and(eq(workflowRuns.workflowId, wf.id), eq(workflowRuns.triggerEventId, triggerEventId as string)))
          .limit(1);
        return {
          runId: existing[0]?.id ?? 0,
          status: "duplicate_skipped",
          steps: [],
          durationMs: 0,
          error: "این رویداد قبلاً برای این گردش‌کار پردازش شده است (Idempotency).",
        };
      }
      throw err;
    }
  }

  const steps: WorkflowStepLog[] = opts.resume ? [...opts.resume.steps] : [];
  let queue: string[] = [];
  if (opts.resume) {
    queue = [...opts.resume.queue];
  } else {
    const startNode = nodes.find((n) => n.type === "trigger") ?? nodes[0];
    queue = [startNode.id];
  }

  const visitedCount = new Map<string, number>();
  const log = (node: { id: string; type: string; label: string }, status: WorkflowStepLog["status"], detail: string) => {
    steps.push({ nodeId: node.id, type: node.type, label: node.label, status, detail, at: new Date().toISOString() });
  };

  try {
    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      const count = (visitedCount.get(nodeId) ?? 0) + 1;
      visitedCount.set(nodeId, count);
      if (count > 4 || steps.length >= MAX_STEPS) {
        log({ id: nodeId, type: "system", label: "محدودیت اجرا" }, "skipped", "تعداد مراحل از سقف امنیتی اجرا عبور کرد؛ اجرای حلقه متوقف شد.");
        break;
      }
      const node = nodes.find((n) => n.id === nodeId);
      if (!node) continue;

      if (node.type === "trigger") {
        log(node, "ok", `محرک «${node.label}» فعال شد و داده‌های رویداد دریافت گردید.`);
        queue.push(...nextNodeIds(node, nodes, edges));
        continue;
      }

      if (node.type === "condition" || node.type === "branch") {
        const passed = evaluateCondition(node, context);
        log(node, "ok", passed ? "نتیجه شرط: برقرار است (مسیر درست / True) — ادامه در شاخه اول" : "نتیجه شرط: برقرار نیست (مسیر False)");
        queue.push(...nextNodeIds(node, nodes, edges, passed ? "true" : "false"));
        continue;
      }

      if (node.type === "delay") {
        const mins = Math.max(1, Number(node.config.delayMinutes ?? 30));
        if (opts.fastForwardDelays || opts.isTest) {
          log(node, "skipped", `در اجرای آزمایشی، تأخیر ${formatFaNum(mins)} دقیقه‌ای به‌صورت فوری رد شد (در اجرای واقعی ادامه گردش‌کار تا ${mins} دقیقه دیگر به تعویق می‌افتاد).`);
          queue.push(...nextNodeIds(node, nodes, edges));
          continue;
        }
        const resumeAt = addMinutes(new Date(), mins).toISOString();
        log(node, "waiting", `گردش‌کار تا ${formatFaNum(mins)} دقیقه دیگر متوقف شد و در زمان مقرر خودکار از سر گرفته می‌شود.`);
        await db
          .update(workflowRuns)
          .set({ status: "waiting", stepsLog: steps, stateSnapshot: { queue, context, resumeAt, stepsCount: steps.length }, durationMs: Date.now() - started, updatedAt: new Date() })
          .where(eq(workflowRuns.id, runId));
        return { runId, status: "waiting", steps, durationMs: Date.now() - started };
      }

      if (node.type === "approval") {
        log(node, "waiting", `منتظر تأیید مدیر: «${node.label}». پس از تأیید، اجرا از همین نقطه ادامه می‌یابد.`);
        await db
          .update(workflowRuns)
          .set({ status: "pending_approval", stepsLog: steps, stateSnapshot: { queue, context, pendingNodeId: node.id, pendingLabel: node.label }, durationMs: Date.now() - started, updatedAt: new Date() })
          .where(eq(workflowRuns.id, runId));
        await notifyManagers(tctx.org.id, `درخواست تأیید گردش‌کار: ${wf.name}`, `مرحله «${node.label}» منتظر تأیید شماست. برای ادامه به بخش اتوماسیون مراجعه کنید.`);
        return { runId, status: "pending_approval", steps, durationMs: Date.now() - started };
      }

      if (node.type === "notification") {
        const msg = interpolate(node.config.message || node.label, context) || node.label;
        const targetId = node.config.assigneeMemberId ?? (typeof context.memberId === "number" ? context.memberId : undefined);
        if (targetId) {
          await db.insert(notifications).values({
            orgId: tctx.org.id,
            memberId: targetId,
            category: "automation",
            title: `اعلان خودکار: ${wf.name}`,
            body: msg,
            href: "/app",
          });
        } else {
          await notifyManagers(tctx.org.id, `اعلان خودکار: ${wf.name}`, msg, "/app");
        }
        log(node, "ok", `اعلان ثبت شد: «${msg}»`);
        queue.push(...nextNodeIds(node, nodes, edges));
        continue;
      }

      if (node.type === "webhook" || (node.type === "action" && node.config.actionType === "webhook")) {
        const urlStr = String(node.config.webhookUrl || node.config.url || "");
        const safeUrl = assertSafeWebhookUrl(urlStr);
        const { statusCode, text } = await postWebhookSafe(safeUrl.toString(), { workflow: wf.name, orgId: tctx.org.id, context, at: new Date().toISOString() });
        const matchedHooks = await db.select({ id: webhooks.id }).from(webhooks).where(and(eq(webhooks.orgId, tctx.org.id), eq(webhooks.url, safeUrl.toString()))).limit(1);
        if (matchedHooks[0]) {
          await db.insert(webhookDeliveries).values({
            orgId: tctx.org.id,
            webhookId: matchedHooks[0].id,
            eventType: "workflow.webhook",
            statusCode,
            success: statusCode >= 200 && statusCode < 300,
            responseText: text,
          });
        }
        log(node, statusCode < 400 ? "ok" : "error", `درخواست وب‌هوک به ${safeUrl.hostname} ارسال شد — کد پاسخ HTTP ${statusCode}`);
        queue.push(...nextNodeIds(node, nodes, edges));
        continue;
      }

      // action nodes
      const actionType = node.config.actionType || "create_task";
      if (actionType === "create_task") {
        const titleRaw = node.config.taskTitle || node.label || "وظیفه خودکار";
        const title = interpolate(titleRaw, context) || titleRaw;
        const assignee = node.config.assigneeMemberId ?? (typeof context.memberId === "number" ? context.memberId : tctx.member.id);
        const customerId = typeof context.customerId === "number" ? context.customerId : null;
        const extraNote = interpolate(node.config.message, context);
        await db.insert(tasks).values({
          orgId: tctx.org.id,
          title: title.slice(0, 250),
          description: extraNote || `ایجادشده خودکار توسط گردش‌کار «${wf.name}»`,
          status: "todo",
          priority: node.config.taskPriority || "medium",
          dueAt: addDays(new Date(), 1),
          assignedToMemberId: assignee,
          createdByMemberId: tctx.member.id,
          customerId,
          relatedType: "workflow",
          relatedId: wf.id,
          source: "automation",
          xpReward: 25,
        });
        await db.insert(notifications).values({
          orgId: tctx.org.id,
          memberId: assignee,
          category: "task",
          title: "وظیفه جدید از گردش‌کار هوشمند",
          body: `${title} — به شما محول شد.`,
          href: "/app/tasks",
        });
        log(node, "ok", `وظیفه «${title}» ساخته شد و به عضو #${assignee} محول گردید.`);
      } else if (actionType === "create_mission") {
        const metric = node.config.missionMetric || "activities_logged";
        const prohibited = tctx.template.prohibitedMetrics ?? [];
        if (prohibited.includes(metric)) {
          log(node, "skipped", `ساخت ماموریت متوقف شد: متریک «${metric}» در صنعت شما به دلیل ملاحظات اخلاقی و حرفه‌ای مجاز نیست.`);
        } else {
          const mTitle = interpolate(node.config.missionTitle || node.label, context).slice(0, 250);
          const target = Number(node.config.missionTarget ?? 5);
          const reward = Number(node.config.missionReward ?? 100);
          const scopeMemberId = node.config.assigneeMemberId ?? (typeof context.memberId === "number" ? context.memberId : null);
          const mRes = await db.insert(missions).values({
            orgId: tctx.org.id,
            title: mTitle || "ماموریت خودکار رشد",
            description: interpolate(node.config.message, context) || `ایجادشده توسط گردش‌کار «${wf.name}»`,
            kind: "personal",
            metric,
            targetValue: target,
            xpReward: reward,
            coinReward: Math.round(reward / 4),
            unitLabel: "مورد",
            status: "active",
            scopeMemberId,
            periodStart: new Date(),
            periodEnd: addDays(new Date(), 7),
            createdByMemberId: tctx.member.id,
            isAiGenerated: false,
          });
          const missionId = Number((mRes as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
          const mList = scopeMemberId
            ? [scopeMemberId]
            : (await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.orgId, tctx.org.id), eq(memberships.status, "active")))).map((m) => m.id);
          for (const mid of mList.slice(0, 30)) {
            if (!missionId) break;
            await db.insert(memberMissions).values({ orgId: tctx.org.id, missionId, memberId: mid, currentValue: 0, status: "in_progress" });
          }
          log(node, "ok", `ماموریت «${mTitle}» با هدف ${formatFaNum(target)} و پاداش ${formatFaNum(reward)} XP ایجاد شد.`);
        }
      } else if (actionType === "update_customer") {
        const cid = typeof context.customerId === "number" ? context.customerId : null;
        if (!cid) {
          log(node, "skipped", "شناسه مشتری در داده‌های رویداد وجود نداشت؛ بروزرسانی مشتری انجام نشد.");
        } else {
          const patch: { segment?: string; updatedAt: Date } = { updatedAt: new Date() };
          if (node.config.targetSegment) patch.segment = node.config.targetSegment;
          await db.update(customers).set(patch).where(and(eq(customers.id, cid), eq(customers.orgId, tctx.org.id)));
          log(node, "ok", `اطلاعات مشتری #${cid} بروزرسانی شد (بخش: ${patch.segment || "بدون تغییر"}).`);
        }
      } else if (actionType === "add_loyalty") {
        const cid = typeof context.customerId === "number" ? context.customerId : null;
        const delta = Number(node.config.pointsDelta ?? 30);
        if (!cid) {
          log(node, "skipped", "شناسه مشتری موجود نبود؛ امتیاز وفاداری تغییری نکرد.");
        } else {
          await db.update(customers).set({ loyaltyPoints: sql`${customers.loyaltyPoints} + ${delta}`, updatedAt: new Date() }).where(and(eq(customers.id, cid), eq(customers.orgId, tctx.org.id)));
          const c = (await db.select({ loyaltyPoints: customers.loyaltyPoints }).from(customers).where(eq(customers.id, cid)).limit(1))[0];
          await db.insert(loyaltyTransactions).values({ orgId: tctx.org.id, customerId: cid, pointsDelta: delta, balanceAfter: c?.loyaltyPoints ?? delta, reason: `گردش‌کار: ${wf.name}`, createdByMemberId: tctx.member.id });
          log(node, "ok", `${formatFaNum(delta)} امتیاز وفاداری به مشتری اضافه شد.`);
        }
      } else if (actionType === "send_message") {
        const channel = node.config.channel || "internal";
        const customerId = typeof context.customerId === "number" ? context.customerId : null;
        let recipient = String(node.config.recipient ?? "");
        if (!recipient && customerId) {
          const c = (await db.select({ phone: customers.phone }).from(customers).where(eq(customers.id, customerId)).limit(1))[0];
          recipient = c?.phone ?? "";
        }
        if (!recipient && typeof context.customerPhone === "string") recipient = context.customerPhone;
        const msg = interpolate(node.config.message || node.label, context) || wf.name;
        if (channel === "internal" || !recipient) {
          const mid = node.config.assigneeMemberId ?? (typeof context.memberId === "number" ? context.memberId : tctx.member.id);
          await db.insert(notifications).values({ orgId: tctx.org.id, memberId: mid, category: "automation", title: `پیام خودکار (${wf.name})`, body: msg, href: "/app" });
          log(node, "ok", "پیام به‌صورت اعلان داخلی ثبت شد.");
        } else {
          const r = await sendChannelMessage(tctx.org.id, channel, recipient, msg, tctx.member.id);
          log(node, r.status === "sent" ? "ok" : "skipped", r.message);
        }
      } else {
        log(node, "skipped", `نوع اقدام «${actionType}» پشتیبانی نمی‌شود.`);
      }

      queue.push(...nextNodeIds(node, nodes, edges));
    }

    await db
      .update(workflowRuns)
      .set({ status: "completed", stepsLog: steps, stateSnapshot: { context, finished: true }, durationMs: Date.now() - started, updatedAt: new Date() })
      .where(eq(workflowRuns.id, runId));
    await db.update(workflows).set({ runCount: sql`${workflows.runCount} + 1`, lastRunAt: new Date() }).where(eq(workflows.id, wf.id));

    return { runId, status: "completed", steps, durationMs: Date.now() - started };
  } catch (err) {
    const message = err instanceof Error ? err.message : "خطای غیرمنتظره در اجرای گردش‌کار";
    log({ id: "error", type: "system", label: "خطا" }, "error", message);
    await db
      .update(workflowRuns)
      .set({ status: "failed", error: message, stepsLog: steps, durationMs: Date.now() - started, updatedAt: new Date() })
      .where(eq(workflowRuns.id, runId));
    return { runId, status: "failed", steps, durationMs: Date.now() - started, error: message };
  }
}

export function makeTenantCtxForOrg(org: Organization, member: typeof memberships.$inferSelect): TenantCtx {
  const templateKey = org.industry === "restaurant" ? "cafe" : org.industry;
  return {
    org,
    member,
    realMember: member,
    permissions: computeMemberPermissions(org, member, getTemplate(templateKey)),
    isPublicDemo: false,
    template: getTemplate(templateKey),
    ip: "system",
  };
}

export async function getSystemTenantCtx(orgId: number): Promise<TenantCtx | null> {
  const db = getDb();
  const org = (await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1))[0];
  if (!org || org.suspendedAt) return null;
  const allMembers = await db.select().from(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.status, "active")));
  const member = allMembers.find((m) => m.jobRole === "owner") ?? allMembers[0];
  if (!member) return null;
  return makeTenantCtxForOrg(org, member);
}

export async function dispatchEvent(tctx: TenantCtx, triggerType: string, context: Record<string, unknown>, triggerEventId?: string) {
  const db = getDb();
  const active = await db.select().from(workflows).where(and(eq(workflows.orgId, tctx.org.id), eq(workflows.isActive, true), eq(workflows.triggerType, triggerType)));
  const results: ExecutionOutcome[] = [];
  for (const wf of active) {
    try {
      const out = await executeWorkflow(tctx, wf, context, { triggerEventId: triggerEventId as string });
      results.push(out);
    } catch (err) {
      await db.insert(workflowRuns).values({
        orgId: tctx.org.id,
        workflowId: wf.id,
        workflowName: wf.name,
        triggerEventId: triggerEventId ?? `err:${Date.now()}:${wf.id}`,
        triggerType,
        status: "failed",
        stepsLog: [],
        stateSnapshot: {},
        error: err instanceof Error ? err.message : "خطای اجرا",
        durationMs: 0,
        triggeredByMemberId: tctx.member.id,
      });
    }
  }
  return results;
}

export async function approveOrRejectRun(tctx: TenantCtx, runId: number, approve: boolean): Promise<ExecutionOutcome> {
  const db = getDb();
  const run = (await db.select().from(workflowRuns).where(and(eq(workflowRuns.id, runId), eq(workflowRuns.orgId, tctx.org.id))).limit(1))[0];
  if (!run) throw new TRPCError({ code: "NOT_FOUND", message: "رکورد اجرای گردش‌کار یافت نشد." });
  if (run.status !== "pending_approval") throw new TRPCError({ code: "BAD_REQUEST", message: "این اجرا در وضعیت انتظار تأیید نیست." });
  const wf = (await db.select().from(workflows).where(and(eq(workflows.id, run.workflowId), eq(workflows.orgId, tctx.org.id))).limit(1))[0];
  if (!wf) throw new TRPCError({ code: "NOT_FOUND", message: "گردش‌کار یافت نشد." });
  const snap = (run.stateSnapshot ?? {}) as { queue?: string[]; context?: Record<string, unknown>; pendingLabel?: string; pendingNodeId?: string };

  if (!approve) {
    const steps = ((run.stepsLog ?? []) as WorkflowStepLog[]).concat([
      { nodeId: "approval", type: "approval", label: "تأیید مدیر", status: "skipped", detail: `توسط ${tctx.member.displayName} رد شد؛ اجرای گردش‌کار خاتمه یافت.`, at: new Date().toISOString() },
    ]);
    await db.update(workflowRuns).set({ status: "rejected", stepsLog: steps, updatedAt: new Date() }).where(eq(workflowRuns.id, run.id));
    return { runId: run.id, status: "rejected", steps, durationMs: run.durationMs };
  }

  const steps = ((run.stepsLog ?? []) as WorkflowStepLog[]).concat([
    { nodeId: String(snap.pendingNodeId ?? "approval"), type: "approval", label: "تأیید مدیر", status: "ok", detail: `توسط ${tctx.member.displayName} تأیید شد.`, at: new Date().toISOString() },
  ]);
  return executeWorkflow(tctx, wf, snap.context ?? {}, {
    triggerEventId: String(run.id),
    resume: { queue: snap.queue ?? [], steps, snapshot: snap as Record<string, unknown> },
  });
}

export async function runScheduledScans(tctx: TenantCtx): Promise<{ resumed: number; inactiveTriggered: number; contractsTriggered: number; appointmentsTriggered: number }> {
  const db = getDb();
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  let resumed = 0, inactiveTriggered = 0, contractsTriggered = 0, appointmentsTriggered = 0;

  // 1) Resume delayed workflows whose time has arrived
  const waiting = await db.select().from(workflowRuns).where(and(eq(workflowRuns.orgId, tctx.org.id), eq(workflowRuns.status, "waiting"))).limit(25);
  for (const run of waiting) {
    const snap = (run.stateSnapshot ?? {}) as { queue?: string[]; context?: Record<string, unknown>; resumeAt?: string };
    if (snap.resumeAt && new Date(snap.resumeAt) <= now) {
      const wf = (await db.select().from(workflows).where(eq(workflows.id, run.workflowId)).limit(1))[0];
      if (!wf) continue;
      await executeWorkflow(tctx, wf, snap.context ?? {}, {
        triggerEventId: String(run.id),
        resume: { queue: snap.queue ?? [], steps: (run.stepsLog ?? []) as WorkflowStepLog[], snapshot: snap as Record<string, unknown> },
      });
      resumed++;
    }
  }

  const active = await db.select().from(workflows).where(and(eq(workflows.orgId, tctx.org.id), eq(workflows.isActive, true)));

  // 2) Customer inactive > 30 days
  const inactiveWfs = active.filter((w) => w.triggerType === "customer_inactive");
  if (inactiveWfs.length) {
    const cutoff = addDays(now, -30);
    const inactives = await db
      .select()
      .from(customers)
      .where(and(eq(customers.orgId, tctx.org.id), isNull(customers.deletedAt), lte(customers.lastVisitAt, cutoff)))
      .limit(30);
    for (const c of inactives) {
      const last = c.lastVisitAt ?? c.createdAt;
      const daysSinceVisit = Math.floor((now.getTime() - last.getTime()) / 86400000);
      for (const wf of inactiveWfs) {
        const res = await executeWorkflow(tctx, wf, { customerId: c.id, customerName: c.name, customerPhone: c.phone, daysSinceVisit, memberId: c.assignedToMemberId ?? tctx.member.id }, { triggerEventId: `scan:inactive:${todayKey}:${c.id}` });
        if (res.status !== "duplicate_skipped") inactiveTriggered++;
      }
    }
  }

  // 3) Contracts expiring within 14 days
  const contractWfs = active.filter((w) => w.triggerType === "contract_expiring");
  if (contractWfs.length) {
    const exp = await db
      .select()
      .from(contracts)
      .where(and(eq(contracts.orgId, tctx.org.id), gte(contracts.endsAt, now), lte(contracts.endsAt, addDays(now, 14))))
      .limit(30);
    for (const c of exp) {
      if (!c.endsAt || c.status === "cancelled" || c.status === "terminated") continue;
      const daysLeft = Math.max(0, Math.ceil((c.endsAt.getTime() - now.getTime()) / 86400000));
      for (const wf of contractWfs) {
        const res = await executeWorkflow(tctx, wf, { customerId: c.customerId ?? undefined, contractId: c.id, title: c.title, daysLeft, memberId: c.agentMemberId ?? tctx.member.id }, { triggerEventId: `scan:contract:${todayKey}:${c.id}` });
        if (res.status !== "duplicate_skipped") contractsTriggered++;
      }
    }
  }

  // 4) Appointments in next 24h
  const apptWfs = active.filter((w) => w.triggerType === "appointment_upcoming");
  if (apptWfs.length) {
    const upcoming = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.orgId, tctx.org.id), gte(bookings.scheduledAt, now), lte(bookings.scheduledAt, addMinutes(now, 1440))))
      .limit(40);
    for (const b of upcoming) {
      if (b.status === "cancelled" || b.status === "completed") continue;
      for (const wf of apptWfs) {
        const res = await executeWorkflow(tctx, wf, { customerId: b.customerId ?? undefined, bookingId: b.id, customerName: b.customerName, customerPhone: b.customerPhone ?? "", memberId: b.staffMemberId ?? tctx.member.id }, { triggerEventId: `scan:appt:${todayKey}:${b.id}` });
        if (res.status !== "duplicate_skipped") appointmentsTriggered++;
      }
    }
  }

  return { resumed, inactiveTriggered, contractsTriggered, appointmentsTriggered };
}

/** Validates a workflow graph before saving. */
export function validateWorkflowGraph(nodes: WorkflowNode[], edges: WorkflowEdge[]): string | null {
  if (!nodes.length) return "گردش‌کار باید حداقل یک گره داشته باشد.";
  if (!nodes.some((n) => n.type === "trigger")) return "گره شروع (Trigger) در گردش‌کار وجود ندارد.";
  const ids = new Set(nodes.map((n) => n.id));
  if (ids.size !== nodes.length) return "شناسه گره‌ها تکراری است.";
  for (const e of edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) return "یکی از اتصالات گره به گره نامعتبر است.";
    if (e.from === e.to) return "اتصال گره به خودش مجاز نیست.";
  }
  for (const n of nodes) {
    if (n.type === "webhook" || n.config.actionType === "webhook") {
      try {
        assertSafeWebhookUrl(String(n.config.webhookUrl || ""));
      } catch (err) {
        return err instanceof Error ? err.message : "آدرس وب‌هوک نامعتبر است.";
      }
    }
  }
  return null;
}
