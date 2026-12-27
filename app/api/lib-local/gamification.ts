import { and, desc, eq, gte, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "../queries/connection";
import {
  achievements,
  businessEvents,
  memberAchievements,
  memberMissions,
  memberships,
  missions,
  notifications,
  xpRules,
  xpTransactions,
} from "@db/schema";
import { getLevelInfo, METRIC_LABELS } from "@contracts/constants";
import { BASE_ACHIEVEMENTS, BASE_XP_RULES } from "@contracts/templates-core";
import { TEMPLATES } from "@contracts/templates";
import type { TenantCtx } from "./tenant";
import { audit } from "./tenant";
import { tehranDateKey, tehranDayStart, tehranMonthRange, tehranWeekStart } from "./time";

export const EVENT_TO_METRIC: Record<string, string> = {
  task_completed: "tasks_completed",
  deal_won: "deals_won",
  order_completed: "orders_completed",
  booking_completed: "bookings_completed",
  customer_added: "customers_added",
  activity_logged: "activities_logged",
  feedback_high: "feedback_high",
  project_completed: "projects_completed",
  lead_created: "leads_created",
  order_created: "orders_created",
};

export const METRIC_TO_EVENT: Record<string, string> = Object.fromEntries(
  Object.entries(EVENT_TO_METRIC).map(([k, v]) => [v, k]),
);

export interface Celebration {
  kind: "xp" | "mission" | "achievement" | "level_up";
  title: string;
  subtitle?: string;
  xp?: number;
  coins?: number;
  icon?: string;
  level?: number;
  levelNameFa?: string;
}

export interface EmitEventResult {
  eventId: number;
  duplicate: boolean;
  xpAwarded: number;
  coinsAwarded: number;
  celebrations: Celebration[];
}

const ALL_ACHIEVEMENT_DEFS = (() => {
  const map = new Map<string, { title: string; description: string; icon: string }>();
  for (const a of BASE_ACHIEVEMENTS) map.set(a.key, { title: a.title, description: a.description, icon: a.icon });
  for (const t of Object.values(TEMPLATES)) {
    for (const a of t.achievements) map.set(a.key, { title: a.title, description: a.description, icon: a.icon });
  }
  return map;
})();

function isDupError(err: unknown): boolean {
  const e = err as { code?: string; errno?: number; message?: string; cause?: { code?: string; errno?: number } };
  return e?.code === "ER_DUP_ENTRY" || e?.errno === 1062 || e?.cause?.code === "ER_DUP_ENTRY" || e?.cause?.errno === 1062 || String(e?.message || "").includes("Duplicate entry");
}

export function normalizeEventType(eventType: string): { trigger: string; metric: string } {
  if (EVENT_TO_METRIC[eventType]) return { trigger: eventType, metric: EVENT_TO_METRIC[eventType] };
  if (METRIC_TO_EVENT[eventType]) return { trigger: METRIC_TO_EVENT[eventType], metric: eventType };
  return { trigger: eventType, metric: METRIC_TO_EVENT[eventType] ?? eventType };
}

export function metricLabel(metric: string): string {
  return METRIC_LABELS[metric] || metric;
}

/** Atomic XP/coins credit helper with unique ledger eventKey. */
async function creditLedger(params: {
  orgId: number;
  memberId: number;
  eventKey: string;
  sourceType: string;
  sourceId?: string;
  ruleKey: string;
  xpDelta: number;
  coinsDelta: number;
  reason: string;
  requestedByMemberId?: number;
}): Promise<boolean> {
  const db = getDb();
  try {
    await db.insert(xpTransactions).values({
      orgId: params.orgId,
      memberId: params.memberId,
      eventKey: params.eventKey.slice(0, 155),
      sourceType: params.sourceType,
      sourceId: params.sourceId ?? null,
      ruleKey: params.ruleKey,
      xpDelta: params.xpDelta,
      coinsDelta: params.coinsDelta,
      reason: params.reason.slice(0, 250),
      status: "applied",
      requestedByMemberId: params.requestedByMemberId ?? params.memberId,
    });
  } catch (err) {
    if (isDupError(err)) return false;
    throw err;
  }

  const mRows = await db.select().from(memberships).where(eq(memberships.id, params.memberId)).limit(1);
  const m = mRows[0];
  if (!m) return false;

  const today = tehranDateKey();
  const yesterday = tehranDateKey(new Date(Date.now() - 86400000));
  let streak = m.streak;
  if (params.xpDelta > 0 || params.coinsDelta > 0) {
    if (m.lastActiveDate === today) {
      streak = Math.max(1, streak);
    } else if (m.lastActiveDate === yesterday) {
      streak = streak + 1;
    } else {
      streak = 1;
    }
  }

  const newXp = Math.max(0, m.xp + params.xpDelta);
  const newCoins = Math.max(0, m.coins + params.coinsDelta);
  const lvl = getLevelInfo(newXp).level;
  await db
    .update(memberships)
    .set({
      xp: newXp,
      coins: newCoins,
      level: lvl,
      streak,
      lastActiveDate: params.xpDelta > 0 || params.coinsDelta > 0 ? today : m.lastActiveDate,
      updatedAt: new Date(),
    })
    .where(and(eq(memberships.id, params.memberId), eq(memberships.orgId, params.orgId)));
  return true;
}

/**
 * Central gamification + event entry point.
 * - Deduplicated via unique (orgId, eventKey) in business_events.
 * - Respects XP rules, daily caps, and approval-required rules.
 * - Updates streaks, levels, mission progress, achievements.
 * - Triggers matching automations (unless skipWorkflows).
 */
export async function emitBusinessEvent(
  tctx: TenantCtx,
  opts: {
    eventType: string;
    eventKey: string;
    memberId?: number;
    value?: number;
    payload?: Record<string, unknown>;
    skipWorkflows?: boolean;
    reasonLabel?: string;
  },
): Promise<EmitEventResult> {
  const db = getDb();
  const orgId = tctx.org.id;
  const { trigger, metric } = normalizeEventType(opts.eventType);
  const memberId = opts.memberId ?? tctx.member.id;

  try {
    await db.insert(businessEvents).values({
      orgId,
      eventKey: opts.eventKey.slice(0, 175),
      eventType: trigger,
      memberId,
      value: opts.value ?? 0,
      payload: { ...(opts.payload ?? {}), metric },
    });
  } catch (err) {
    if (isDupError(err)) {
      return { eventId: 0, duplicate: true, xpAwarded: 0, coinsAwarded: 0, celebrations: [] };
    }
    throw err;
  }

  const evRows = await db
    .select({ id: businessEvents.id })
    .from(businessEvents)
    .where(and(eq(businessEvents.orgId, orgId), eq(businessEvents.eventKey, opts.eventKey.slice(0, 175))))
    .limit(1);
  const eventId = evRows[0]?.id ?? 0;

  const celebrations: Celebration[] = [];
  let xpAwarded = 0;
  let coinsAwarded = 0;

  const mRows = await db.select().from(memberships).where(and(eq(memberships.id, memberId), eq(memberships.orgId, orgId))).limit(1);
  const member = mRows[0];
  if (!member || member.status !== "active") {
    return { eventId, duplicate: false, xpAwarded: 0, coinsAwarded: 0, celebrations: [] };
  }
  const beforeLevel = getLevelInfo(member.xp).level;

  // XP rules matching this event
  const rules = await db.select().from(xpRules).where(and(eq(xpRules.orgId, orgId), eq(xpRules.isEnabled, true)));
  const rawOverrides = (tctx.org.xpRulesOverrides ?? {}) as Record<string, unknown>;
  const overrides: Record<string, { xpAmount?: number; dailyCap?: number; enabled?: boolean }> = {};
  for (const [k, v] of Object.entries(rawOverrides)) {
    overrides[k] = typeof v === "number" ? { xpAmount: v } : ((v as { xpAmount?: number; dailyCap?: number; enabled?: boolean }) ?? {});
  }
  const rawEnabled = tctx.org.xpRulesEnabled as unknown;
  const enabledMap: Record<string, boolean> =
    rawEnabled && typeof rawEnabled === "object" && !Array.isArray(rawEnabled) ? (rawEnabled as Record<string, boolean>) : {};
  const disabledArr: string[] = Array.isArray(rawEnabled) ? (rawEnabled as string[]) : [];
  const disabledSet = new Set<string>(disabledArr);

  const matching = rules.filter((r) => {
    const ov = overrides[r.ruleKey];
    if (ov && ov.enabled === false) return false;
    if (enabledMap[r.ruleKey] === false || disabledSet.has(r.ruleKey)) return false;
    return r.metric === metric || r.ruleKey === opts.eventType || r.ruleKey === trigger || r.metric === trigger;
  });

  const dayStart = tehranDayStart();
  for (const r of matching) {
    const ov = overrides[r.ruleKey];
    const xpAmount = ov?.xpAmount ?? r.xpAmount;
    const coinAmount = r.coinAmount;
    const cap = ov?.dailyCap ?? r.dailyCap;
    if (xpAmount <= 0) continue;

    if (cap > 0) {
      const sums = await db
        .select({ total: sql<number>`COUNT(*)` })
        .from(xpTransactions)
        .where(
          and(
            eq(xpTransactions.orgId, orgId),
            eq(xpTransactions.memberId, memberId),
            eq(xpTransactions.ruleKey, r.ruleKey),
            eq(xpTransactions.status, "applied"),
            gte(xpTransactions.createdAt, dayStart),
          ),
        );
      const alreadyCount = Number(sums[0]?.total ?? 0);
      if (alreadyCount >= cap) continue;
    }

    if (r.requiresApproval) {
      try {
        await db.insert(xpTransactions).values({
          orgId,
          memberId,
          eventKey: `pending:${opts.eventKey}:${r.ruleKey}`.slice(0, 155),
          sourceType: "event",
          sourceId: String(eventId),
          ruleKey: r.ruleKey,
          xpDelta: xpAmount,
          coinsDelta: coinAmount,
          reason: `${r.label} (نیازمند تأیید مدیر)`,
          status: "pending",
          requestedByMemberId: memberId,
        });
        celebrations.push({ kind: "xp", title: `${r.label} ثبت شد`, subtitle: `+${xpAmount} XP پس از تأیید مدیر`, xp: 0 });
      } catch (err) {
        if (!isDupError(err)) throw err;
      }
      continue;
    }

    const applied = await creditLedger({
      orgId,
      memberId,
      eventKey: `xp:${opts.eventKey}:${r.ruleKey}`,
      sourceType: "event",
      sourceId: String(eventId),
      ruleKey: r.ruleKey,
      xpDelta: xpAmount,
      coinsDelta: coinAmount,
      reason: opts.reasonLabel || r.label,
    });
    if (applied) {
      xpAwarded += xpAmount;
      coinsAwarded += coinAmount;
      celebrations.push({ kind: "xp", title: opts.reasonLabel || r.label, subtitle: r.label, xp: xpAmount, coins: coinAmount, icon: "Zap" });
    }
  }

  // Re-read member XP for achievements
  const afterRows = await db.select().from(memberships).where(eq(memberships.id, memberId)).limit(1);
  let currentMember = afterRows[0] ?? member;

  // Mission progress
  const now = new Date();
  const activeMissions = await db
    .select()
    .from(missions)
    .where(and(eq(missions.orgId, orgId), eq(missions.status, "active")));

  for (const ms of activeMissions) {
    if (ms.metric !== metric && ms.metric !== trigger) continue;
    if (ms.periodStart && ms.periodStart > now) continue;
    if (ms.periodEnd && ms.periodEnd < now) continue;
    if (ms.scopeMemberId && ms.scopeMemberId !== memberId) continue;
    if (ms.teamName && currentMember.teamName !== ms.teamName) continue;

    let mmRows = await db
      .select()
      .from(memberMissions)
      .where(and(eq(memberMissions.missionId, ms.id), eq(memberMissions.memberId, memberId)))
      .limit(1);
    let mm = mmRows[0];
    if (!mm) {
      await db.insert(memberMissions).values({
        orgId,
        missionId: ms.id,
        memberId,
        currentValue: 0,
        status: "in_progress",
      });
      mmRows = await db
        .select()
        .from(memberMissions)
        .where(and(eq(memberMissions.missionId, ms.id), eq(memberMissions.memberId, memberId)))
        .limit(1);
      mm = mmRows[0];
    }
    if (!mm || mm.status === "completed") continue;

    const inc = ms.metric === "revenue" || ms.metric === "order_revenue" ? (opts.value ?? 0) : 1;
    const nextVal = mm.currentValue + inc;
    const done = nextVal >= ms.targetValue;
    await db
      .update(memberMissions)
      .set({ currentValue: nextVal, status: done ? "completed" : "in_progress", claimedAt: done ? now : mm.claimedAt, updatedAt: now })
      .where(and(eq(memberMissions.id, mm.id), eq(memberMissions.orgId, orgId)));

    if (done) {
      const credited = await creditLedger({
        orgId,
        memberId,
        eventKey: `mission:${ms.id}:${memberId}`,
        sourceType: "mission",
        sourceId: String(ms.id),
        ruleKey: "mission_reward",
        xpDelta: ms.xpReward,
        coinsDelta: ms.coinReward,
        reason: `تکمیل ماموریت: ${ms.title}`,
      });
      if (credited) {
        xpAwarded += ms.xpReward;
        coinsAwarded += ms.coinReward;
        celebrations.push({
          kind: "mission",
          title: `ماموریت «${ms.title}» تکمیل شد!`,
          subtitle: `پاداش ویژه: ${ms.xpReward} XP و ${ms.coinReward} سکه`,
          xp: ms.xpReward,
          coins: ms.coinReward,
          icon: "Target",
        });
        await db.insert(notifications).values({
          orgId,
          memberId,
          category: "gamification",
          title: `تبریک! ماموریت «${ms.title}» کامل شد`,
          body: `پاداش ${ms.xpReward} امتیاز تجربه و ${ms.coinReward} سکه به حساب شما اضافه شد.`,
          href: "/app/missions",
        });
      }
    }
  }

  // Achievements evaluation
  const allAch = await db.select().from(achievements).where(and(eq(achievements.orgId, orgId), eq(achievements.isActive, true)));
  const unlocked = await db.select({ achievementId: memberAchievements.achievementId }).from(memberAchievements).where(eq(memberAchievements.memberId, memberId));
  const unlockedSet = new Set(unlocked.map((u) => u.achievementId));

  const freshM = await db.select().from(memberships).where(eq(memberships.id, memberId)).limit(1);
  currentMember = freshM[0] ?? currentMember;

  for (const a of allAch) {
    if (unlockedSet.has(a.id)) continue;
    let met = false;
    if (a.conditionType === "xp_total") {
      met = currentMember.xp >= a.conditionThreshold;
    } else if (a.conditionType === "streak_days") {
      met = currentMember.streak >= a.conditionThreshold;
    } else if (a.conditionType === "level") {
      met = currentMember.level >= a.conditionThreshold;
    } else {
      const targetMetric = normalizeEventType(a.conditionType).metric;
      const cnt = await db
        .select({ c: sql<number>`COUNT(*)` })
        .from(businessEvents)
        .where(and(eq(businessEvents.orgId, orgId), eq(businessEvents.memberId, memberId), eq(businessEvents.eventType, a.conditionType === trigger ? trigger : (METRIC_TO_EVENT[targetMetric] ?? a.conditionType))));
      let count = Number(cnt[0]?.c ?? 0);
      if (count < a.conditionThreshold) {
        // also sum metric alias
        const cnt2 = await db
          .select({ c: sql<number>`COUNT(*)` })
          .from(businessEvents)
          .where(and(eq(businessEvents.orgId, orgId), eq(businessEvents.memberId, memberId), sql`JSON_UNQUOTE(JSON_EXTRACT(${businessEvents.payload}, '$.metric')) = ${targetMetric}`));
        count = Math.max(count, Number(cnt2[0]?.c ?? 0));
      }
      met = count >= a.conditionThreshold;
    }
    if (!met) continue;

    try {
      await db.insert(memberAchievements).values({ orgId, memberId, achievementId: a.id, unlockedAt: now });
    } catch (err) {
      if (isDupError(err)) continue;
      throw err;
    }
    await creditLedger({
      orgId,
      memberId,
      eventKey: `achievement:${a.id}:${memberId}`,
      sourceType: "achievement",
      sourceId: String(a.id),
      ruleKey: "achievement_reward",
      xpDelta: a.xpReward,
      coinsDelta: a.coinReward,
      reason: `دستاورد: ${a.title}`,
    });
    xpAwarded += a.xpReward;
    coinsAwarded += a.coinReward;
    celebrations.push({ kind: "achievement", title: `نشان «${a.title}» باز شد`, subtitle: a.description ?? undefined, xp: a.xpReward, coins: a.coinReward, icon: a.icon || "Trophy" });
  }

  const finalM = await db.select().from(memberships).where(eq(memberships.id, memberId)).limit(1);
  const finalLevel = getLevelInfo(finalM[0]?.xp ?? currentMember.xp);
  if (finalLevel.level > beforeLevel) {
    celebrations.push({
      kind: "level_up",
      title: `ارتقای سطح به «${finalLevel.nameFa}»!`,
      subtitle: finalLevel.perk,
      level: finalLevel.level,
      levelNameFa: finalLevel.nameFa,
      icon: "Crown",
    });
    await db.insert(notifications).values({
      orgId,
      memberId,
      category: "gamification",
      title: `تبریک! به سطح ${finalLevel.level} (${finalLevel.nameFa}) رسیدید`,
      body: finalLevel.perk,
      href: "/app/achievements",
    });
  }

  // Dispatch automation workflows (never let workflow failure break core transaction)
  if (!opts.skipWorkflows) {
    try {
      const { dispatchEvent } = await import("./automation");
      await dispatchEvent(tctx, trigger, {
        ...(opts.payload ?? {}),
        eventId,
        memberId,
        value: opts.value ?? 0,
        metric,
      }, String(eventId));
    } catch {
      // logged inside dispatchEvent
    }
  }

  return { eventId, duplicate: false, xpAwarded, coinsAwarded, celebrations };
}

/** Manager manual bonus — enters pending state, requires approval. */
export async function requestManualBonus(tctx: TenantCtx, targetMemberId: number, xpAmount: number, reason: string) {
  const db = getDb();
  const target = (await db.select().from(memberships).where(and(eq(memberships.id, targetMemberId), eq(memberships.orgId, tctx.org.id))).limit(1))[0];
  if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "عضو موردنظر یافت نشد." });
  const key = `bonus:${targetMemberId}:${Date.now()}`;
  await db.insert(xpTransactions).values({
    orgId: tctx.org.id,
    memberId: targetMemberId,
    eventKey: key,
    sourceType: "manual_bonus",
    ruleKey: "manual_bonus",
    xpDelta: xpAmount,
    coinsDelta: Math.round(xpAmount / 5),
    reason: reason.slice(0, 250),
    status: "pending",
    requestedByMemberId: tctx.member.id,
  });
  return { ok: true, message: "پاداش ثبت شد و پس از تأیید مدیر اعمال می‌شود." };
}

export async function reviewXpTransaction(tctx: TenantCtx, txId: number, approve: boolean) {
  const db = getDb();
  const tx = (await db.select().from(xpTransactions).where(and(eq(xpTransactions.id, txId), eq(xpTransactions.orgId, tctx.org.id))).limit(1))[0];
  if (!tx) throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش امتیاز یافت نشد." });
  if (tx.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "این درخواست قبلاً بررسی شده است." });
  if (approve) {
    const ok = await creditLedger({
      orgId: tctx.org.id,
      memberId: tx.memberId,
      eventKey: `approved:${tx.id}`,
      sourceType: tx.sourceType,
      sourceId: tx.sourceId ?? undefined,
      ruleKey: tx.ruleKey ?? "manual_bonus",
      xpDelta: tx.xpDelta,
      coinsDelta: tx.coinsDelta,
      reason: `تأییدشده توسط ${tctx.member.displayName}: ${tx.reason ?? ""}`,
      requestedByMemberId: tctx.member.id,
    });
    void ok;
  }
  await db
    .update(xpTransactions)
    .set({ status: approve ? "applied" : "rejected", reviewedByMemberId: tctx.member.id })
    .where(and(eq(xpTransactions.id, tx.id), eq(xpTransactions.orgId, tctx.org.id)));
  await audit(tctx, approve ? "xp.approve" : "xp.reject", "xp_transaction", tx.id, `${approve ? "تأیید" : "رد"} پاداش ${tx.xpDelta} XP برای عضو #${tx.memberId}`);
  return { ok: true };
}

/** Reversal transaction — compensating entry, never deletes ledger history. */
export async function reverseXpTransaction(tctx: TenantCtx, txId: number, reason: string) {
  const db = getDb();
  const tx = (await db.select().from(xpTransactions).where(and(eq(xpTransactions.id, txId), eq(xpTransactions.orgId, tctx.org.id))).limit(1))[0];
  if (!tx) throw new TRPCError({ code: "NOT_FOUND", message: "تراکنش یافت نشد." });
  if (tx.status !== "applied") throw new TRPCError({ code: "BAD_REQUEST", message: "فقط تراکنش اعمال‌شده قابل برگشت است." });
  const ok = await creditLedger({
    orgId: tctx.org.id,
    memberId: tx.memberId,
    eventKey: `reversal:${tx.id}`,
    sourceType: "reversal",
    sourceId: String(tx.id),
    ruleKey: "reversal",
    xpDelta: -Math.abs(tx.xpDelta),
    coinsDelta: -Math.abs(tx.coinsDelta),
    reason: `برگشت تراکنش #${tx.id}: ${reason}`,
    requestedByMemberId: tctx.member.id,
  });
  if (!ok) throw new TRPCError({ code: "BAD_REQUEST", message: "این تراکنش قبلاً برگشت خورده است." });
  await db.update(xpTransactions).set({ status: "reversed" }).where(eq(xpTransactions.id, tx.id));
  await audit(tctx, "xp.reverse", "xp_transaction", tx.id, `برگشت ${tx.xpDelta} XP — ${reason}`);
  return { ok: true };
}

export async function getLeaderboard(orgId: number, period: "week" | "month" | "all" | "today", groupBy: "member" | "team" | "branch" = "member") {
  const db = getDb();
  const start =
    period === "today" ? tehranDayStart() : period === "week" ? tehranWeekStart() : period === "month" ? tehranMonthRange().start : null;

  const members = await db
    .select()
    .from(memberships)
    .where(and(eq(memberships.orgId, orgId), eq(memberships.status, "active")))
    .orderBy(desc(memberships.xp));

  let xpByMember = new Map<number, number>();
  if (start) {
    const rows = await db
      .select({ memberId: xpTransactions.memberId, xp: sql<number>`COALESCE(SUM(${xpTransactions.xpDelta}), 0)` })
      .from(xpTransactions)
      .where(and(eq(xpTransactions.orgId, orgId), eq(xpTransactions.status, "applied"), gte(xpTransactions.createdAt, start)))
      .groupBy(xpTransactions.memberId);
    xpByMember = new Map(rows.map((r) => [r.memberId, Number(r.xp)]));
  } else {
    xpByMember = new Map(members.map((m) => [m.id, m.xp]));
  }

  const enriched = members.map((m) => {
    const periodXp = xpByMember.get(m.id) ?? 0;
    const info = getLevelInfo(period === "all" ? m.xp : m.xp);
    return {
      memberId: m.id,
      name: m.displayName,
      jobRole: m.jobRole,
      jobRoleLabel: m.jobRoleLabel,
      teamName: m.teamName || "عمومی",
      branchName: m.branchName || "شعبه مرکزی",
      avatarColor: m.avatarColor,
      xp: periodXp,
      totalXp: m.xp,
      level: info.level,
      levelNameFa: info.nameFa,
      streak: m.streak,
    };
  });

  if (groupBy === "member") {
    return enriched.sort((a, b) => b.xp - a.xp || b.totalXp - a.totalXp);
  }
  const map = new Map<string, { key: string; label: string; xp: number; members: number }>();
  for (const e of enriched) {
    const key = groupBy === "team" ? e.teamName : e.branchName;
    const cur = map.get(key) ?? { key, label: key, xp: 0, members: 0 };
    cur.xp += e.xp;
    cur.members += 1;
    map.set(key, cur);
  }
  return Array.from(map.values()).sort((a, b) => b.xp - a.xp);
}

export function fallbackXpRuleForMetric(metric: string) {
  return BASE_XP_RULES.find((r) => r.metric === metric || r.ruleKey === metric);
}

export { ALL_ACHIEVEMENT_DEFS, fallbackXpRuleForMetric as _fallbackXpRule };
