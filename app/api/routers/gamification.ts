import { createRouter } from "../middleware";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getLevelInfo, METRIC_LABELS } from "@contracts/constants";
import { getDb } from "../queries/connection";
import {
  achievements,
  memberAchievements,
  memberMissions,
  memberships,
  missions,
  redemptions,
  rewards,
  teamBattles,
  xpRules,
  xpTransactions,
} from "@db/schema";
import { tenantInputBase, tenantMutation, tenantQuery, audit, guardPublicDemoMutation } from "../lib-local/tenant";
import {
  emitBusinessEvent,
  getLeaderboard,
  requestManualBonus,
  reviewXpTransaction,
  reverseXpTransaction,
} from "../lib-local/gamification";
import { assertMetricAllowed as aiMetricGuard } from "../lib-local/ai";
import { addDays, toFaDigits } from "../lib-local/time";

void emitBusinessEvent;

const METRIC_ENUM = z.enum([
  "tasks_completed",
  "activities_logged",
  "customers_added",
  "orders_completed",
  "bookings_completed",
  "deals_won",
  "feedback_high",
]);

export const gamificationRouter = createRouter({
  overview: tenantQuery(z.object({ ...tenantInputBase }), "gamification.view", async ({ tctx }) => {
    const db = getDb();
    const orgId = tctx.org.id;
    const memberId = tctx.member.id;

    const allMembers = await db.select({ id: memberships.id, xp: memberships.xp, teamName: memberships.teamName }).from(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.status, "active")));
    const sortedXp = [...allMembers].sort((a, b) => b.xp - a.xp);
    const rank = sortedXp.findIndex((m) => m.id === memberId) + 1 || sortedXp.length;

    const mList = await db.select().from(missions).where(and(eq(missions.orgId, orgId), eq(missions.status, "active"))).orderBy(desc(missions.id)).limit(40);
    const myMm = await db.select().from(memberMissions).where(eq(memberMissions.memberId, memberId));
    const mmMap = new Map(myMm.map((x) => [x.missionId, x]));

    const achList = await db.select().from(achievements).where(and(eq(achievements.orgId, orgId), eq(achievements.isActive, true)));
    const myUnlocked = await db.select({ achievementId: memberAchievements.achievementId, unlockedAt: memberAchievements.unlockedAt }).from(memberAchievements).where(eq(memberAchievements.memberId, memberId));
    const unlockedMap = new Map(myUnlocked.map((u) => [u.achievementId, u.unlockedAt]));

    const myInfo = getLevelInfo(tctx.member.xp);
    const rewardsList = await db.select().from(rewards).where(and(eq(rewards.orgId, orgId), eq(rewards.isActive, true))).orderBy(rewards.costCoins);
    const myRedemptions = await db.select().from(redemptions).where(eq(redemptions.memberId, memberId)).orderBy(desc(redemptions.id)).limit(30);
    const battles = await db.select().from(teamBattles).where(eq(teamBattles.orgId, orgId)).orderBy(desc(teamBattles.id)).limit(5);

    const battlesWithScore = battles.map((b) => {
      const teamAMembers = allMembers.filter((m) => m.teamName === b.teamAName).map((m) => m.id);
      const teamBMembers = allMembers.filter((m) => m.teamName === b.teamBName).map((m) => m.id);
      // Use total XP of team members in battle teams for demo clarity or period ledger below
      const scoreA = sortedXp.filter((m) => teamAMembers.includes(m.id)).reduce((s, m) => s + m.xp, 0);
      const scoreB = sortedXp.filter((m) => teamBMembers.includes(m.id)).reduce((s, m) => s + m.xp, 0);
      return { ...b, scoreA, scoreB };
    });

    const rules = await db.select().from(xpRules).where(and(eq(xpRules.orgId, orgId), eq(xpRules.isEnabled, true))).orderBy(xpRules.id);

    return {
      my: {
        xp: tctx.member.xp,
        coins: tctx.member.coins,
        level: myInfo.level,
        levelNameFa: myInfo.nameFa,
        perk: myInfo.perk,
        progress: myInfo.progress,
        nextMin: myInfo.nextMin,
        nextNameFa: myInfo.nextNameFa,
        streak: tctx.member.streak,
        rank,
        totalMembers: allMembers.length,
      },
      missions: mList.map((m) => {
        const mm = mmMap.get(m.id);
        const currentValue = mm?.currentValue ?? 0;
        return {
          ...m,
          currentValue,
          progressStatus: mm?.status ?? "in_progress",
          percent: Math.min(100, Math.round((currentValue / Math.max(1, m.targetValue)) * 100)),
          metricLabelFa: METRIC_LABELS[m.metric] || m.metric,
        };
      }),
      achievements: achList.map((a) => ({
        ...a,
        unlocked: unlockedMap.has(a.id),
        unlockedAt: unlockedMap.get(a.id) ?? null,
      })),
      rewards: rewardsList,
      myRedemptions,
      battles: battlesWithScore,
      xpRules: rules,
      pendingRedemptionsCount: (await db.select({ c: sql<number>`COUNT(*)` }).from(redemptions).where(and(eq(redemptions.orgId, orgId), eq(redemptions.status, "pending"))))[0]?.c ?? 0,
    };
  }),

  leaderboard: tenantQuery(
    z.object({
      ...tenantInputBase,
      period: z.enum(["today", "week", "month", "all"]).default("week"),
      groupBy: z.enum(["member", "team", "branch"]).default("member"),
    }),
    "gamification.view",
    async ({ input, tctx }) => getLeaderboard(tctx.org.id, input.period, input.groupBy),
  ),

  createMission: tenantMutation(
    z.object({
      ...tenantInputBase,
      title: z.string().min(2).max(200),
      description: z.string().max(1000).default(""),
      kind: z.enum(["daily", "weekly", "monthly", "team", "personal", "industry"]).default("weekly"),
      metric: METRIC_ENUM,
      targetValue: z.number().int().min(1).max(10000),
      xpReward: z.number().int().min(10).max(5000),
      coinReward: z.number().int().min(0).max(2000),
      unitLabel: z.string().max(32).default("مورد"),
      scopeMemberId: z.number().int().positive().optional().nullable(),
      teamName: z.string().max(128).optional().nullable(),
      isAiGenerated: z.boolean().default(false),
    }),
    "gamification.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
      try {
        aiMetricGuard(tctx, input.metric);
      } catch (err) {
        throw new TRPCError({ code: "FORBIDDEN", message: err instanceof Error ? err.message : "این معیار مجاز نیست." });
      }
      const db = getDb();
      const now = new Date();
      const days = input.kind === "daily" ? 1 : input.kind === "monthly" ? 30 : 7;
      const ins = await db.insert(missions).values({
        orgId: tctx.org.id,
        title: input.title,
        description: input.description,
        kind: input.kind,
        metric: input.metric,
        targetValue: input.targetValue,
        xpReward: input.xpReward,
        coinReward: input.coinReward,
        unitLabel: input.unitLabel,
        status: "active",
        scopeMemberId: input.scopeMemberId ?? null,
        teamName: input.teamName || null,
        periodStart: now,
        periodEnd: addDays(now, days),
        createdByMemberId: tctx.member.id,
        isAiGenerated: input.isAiGenerated,
      });
      const missionId = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);

      const allActive = await db.select().from(memberships).where(and(eq(memberships.orgId, tctx.org.id), eq(memberships.status, "active")));
      for (const m of allActive) {
        if (input.scopeMemberId && m.id !== input.scopeMemberId) continue;
        if (input.teamName && m.teamName !== input.teamName) continue;
        await db.insert(memberMissions).values({ orgId: tctx.org.id, missionId, memberId: m.id, currentValue: 0, status: "in_progress" });
      }
      await audit(tctx, "mission.create", "mission", missionId, `ایجاد ماموریت «${input.title}» با معیار ${input.metric}`);
      return { ok: true as const, id: missionId };
    },
  ),

  archiveMission: tenantMutation(z.object({ ...tenantInputBase, missionId: z.number().int().positive() }), "gamification.manage", async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
    await getDb().update(missions).set({ status: "archived", updatedAt: new Date() }).where(and(eq(missions.id, input.missionId), eq(missions.orgId, tctx.org.id)));
    return { ok: true as const };
  }),

  redeemReward: tenantMutation(z.object({ ...tenantInputBase, rewardId: z.number().int().positive() }), "gamification.view", async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
    const db = getDb();
    const r = (await db.select().from(rewards).where(and(eq(rewards.id, input.rewardId), eq(rewards.orgId, tctx.org.id), eq(rewards.isActive, true))).limit(1))[0];
    if (!r) throw new TRPCError({ code: "NOT_FOUND", message: "جایزه انتخاب‌شده موجود نیست یا غیرفعال است." });
    if (r.stock === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "موجودی این جایزه به پایان رسیده است." });

    // Atomic coin deduction — impossible to go negative even under concurrent clicks
    const claim = await db
      .update(memberships)
      .set({ coins: sql`${memberships.coins} - ${r.costCoins}`, updatedAt: new Date() })
      .where(and(eq(memberships.id, tctx.member.id), eq(memberships.orgId, tctx.org.id), gte(memberships.coins, r.costCoins)));
    const affected = Number((claim as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);
    if (affected === 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `سکه کافی ندارید! این جایزه ${toFaDigits(r.costCoins)} سکه می‌خواهد. با تکمیل وظایف و ماموریت‌ها سکه جمع کنید (خرید جایزه سطح XP شما را کم نمی‌کند).` });
    }

    if (r.stock > 0) {
      await db.update(rewards).set({ stock: sql`${rewards.stock} - 1` }).where(and(eq(rewards.id, r.id), sql`${rewards.stock} > 0`));
    }

    // Record ledger entry for coin spend (xpDelta=0 so XP level never decreases)
    await db.insert(xpTransactions).values({
      orgId: tctx.org.id,
      memberId: tctx.member.id,
      eventKey: `redeem:${tctx.member.id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
      sourceType: "reward_redeem",
      sourceId: String(r.id),
      ruleKey: "reward_redeem",
      xpDelta: 0,
      coinsDelta: -r.costCoins,
      reason: `درخواست جایزه: ${r.title}`,
      status: "applied",
      requestedByMemberId: tctx.member.id,
    });

    await db.insert(redemptions).values({
      orgId: tctx.org.id,
      memberId: tctx.member.id,
      rewardId: r.id,
      rewardTitle: r.title,
      costCoins: r.costCoins,
      status: "pending",
    });

    // Notify managers
    const mgrs = await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.orgId, tctx.org.id), eq(memberships.jobRole, "owner")));
    const { notifications } = await import("@db/schema");
    for (const m of mgrs) {
      await db.insert(notifications).values({
        orgId: tctx.org.id,
        memberId: m.id,
        category: "rewards",
        title: "درخواست جدید استفاده از جایزه",
        body: `${tctx.member.displayName} برای «${r.title}» (${toFaDigits(r.costCoins)} سکه) درخواست ثبت کرد.`,
        href: "/app/rewards",
      });
    }

    const updated = (await db.select({ coins: memberships.coins }).from(memberships).where(eq(memberships.id, tctx.member.id)).limit(1))[0];
    await audit(tctx, "reward.redeem", "reward", r.id, `ثبت درخواست جایزه «${r.title}» به مبلغ ${r.costCoins} سکه`);
    return { ok: true as const, balanceAfter: updated?.coins ?? tctx.member.coins - r.costCoins, message: "درخواست شما ثبت شد و پس از تأیید مدیر تحویل می‌شود. سطح XP شما تغییری نکرده است." };
  }),

  reviewRedemption: tenantMutation(
    z.object({
      ...tenantInputBase,
      redemptionId: z.number().int().positive(),
      decision: z.enum(["approved", "rejected", "fulfilled"]),
    }),
    "gamification.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
      const db = getDb();
      const red = (await db.select().from(redemptions).where(and(eq(redemptions.id, input.redemptionId), eq(redemptions.orgId, tctx.org.id))).limit(1))[0];
      if (!red) throw new TRPCError({ code: "NOT_FOUND", message: "درخواست جایزه یافت نشد." });
      if (red.status === "rejected" || red.status === "fulfilled") throw new TRPCError({ code: "BAD_REQUEST", message: "این درخواست قبلاً به نتیجه نهایی رسیده است." });

      if (input.decision === "rejected") {
        // Refund coins atomically
        await db.update(memberships).set({ coins: sql`${memberships.coins} + ${red.costCoins}`, updatedAt: new Date() }).where(and(eq(memberships.id, red.memberId), eq(memberships.orgId, tctx.org.id)));
        await db.insert(xpTransactions).values({
          orgId: tctx.org.id,
          memberId: red.memberId,
          eventKey: `refund:redemption:${red.id}`,
          sourceType: "reward_refund",
          sourceId: String(red.id),
          ruleKey: "reward_refund",
          xpDelta: 0,
          coinsDelta: red.costCoins,
          reason: `بازگشت سکه بابت رد جایزه: ${red.rewardTitle}`,
          status: "applied",
          reviewedByMemberId: tctx.member.id,
        });
        await db.update(rewards).set({ stock: sql`CASE WHEN ${rewards.stock} >= 0 THEN ${rewards.stock} + 1 ELSE -1 END` }).where(eq(rewards.id, red.rewardId));
      }
      if (input.decision === "fulfilled" && red.status !== "approved") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "فقط درخواست‌های تأییدشده می‌توانند تحویل داده‌شده علامت بخورند." });
      }

      await db.update(redemptions).set({ status: input.decision, reviewedByMemberId: tctx.member.id, reviewedAt: new Date() }).where(eq(redemptions.id, red.id));
      await audit(tctx, "reward.review", "redemption", red.id, `بررسی درخواست جایزه #${red.id} با نتیجه ${input.decision}`);
      return { ok: true as const };
    },
  ),

  listRedemptions: tenantQuery(z.object({ ...tenantInputBase }), "gamification.view", async ({ tctx }) => {
    const rows = await getDb().select().from(redemptions).where(eq(redemptions.orgId, tctx.org.id)).orderBy(desc(redemptions.id)).limit(100);
    const ms = await getDb().select({ id: memberships.id, name: memberships.displayName }).from(memberships).where(eq(memberships.orgId, tctx.org.id));
    const mMap = new Map(ms.map((m) => [m.id, m.name]));
    const isMgr = tctx.permissions.includes("gamification.manage");
    return rows.filter((r) => isMgr || r.memberId === tctx.member.id).map((r) => ({ ...r, memberName: mMap.get(r.memberId) ?? `عضو #${r.memberId}` }));
  }),

  createReward: tenantMutation(z.object({ ...tenantInputBase, title: z.string().min(2), description: z.string().default(""), costCoins: z.number().int().min(10).max(100000), category: z.string().default("gift"), stock: z.number().int().min(-1).default(-1) }), "gamification.manage", async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
    await getDb().insert(rewards).values({ orgId: tctx.org.id, title: input.title, description: input.description, costCoins: input.costCoins, category: input.category, stock: input.stock, isActive: true });
    return { ok: true as const };
  }),

  toggleReward: tenantMutation(z.object({ ...tenantInputBase, rewardId: z.number().int().positive(), isActive: z.boolean() }), "gamification.manage", async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
    await getDb().update(rewards).set({ isActive: input.isActive }).where(and(eq(rewards.id, input.rewardId), eq(rewards.orgId, tctx.org.id)));
    return { ok: true as const };
  }),

  createBattle: tenantMutation(z.object({ ...tenantInputBase, title: z.string().min(3), teamAName: z.string().min(2), teamBName: z.string().min(2), metric: z.string().default("tasks_completed"), days: z.number().int().min(1).max(30).default(7), xpReward: z.number().int().min(50).max(5000).default(500) }), "gamification.manage", async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
    if (input.teamAName === input.teamBName) throw new TRPCError({ code: "BAD_REQUEST", message: "نام دو تیم شرکت‌کننده در چالش نمی‌تواند یکسان باشد." });
    await getDb().insert(teamBattles).values({
      orgId: tctx.org.id,
      title: input.title,
      metric: input.metric,
      teamAName: input.teamAName,
      teamBName: input.teamBName,
      startsAt: new Date(),
      endsAt: addDays(new Date(), input.days),
      status: "active",
      xpReward: input.xpReward,
    });
    return { ok: true as const };
  }),

  awardManualBonus: tenantMutation(z.object({ ...tenantInputBase, targetMemberId: z.number().int().positive(), xpAmount: z.number().int().min(10).max(2000), reason: z.string().min(3).max(250) }), "gamification.manage", async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
    return requestManualBonus(tctx, input.targetMemberId, input.xpAmount, input.reason);
  }),

  listPendingXp: tenantQuery(z.object({ ...tenantInputBase }), "gamification.manage", async ({ tctx }) => {
    return getDb().select().from(xpTransactions).where(and(eq(xpTransactions.orgId, tctx.org.id), eq(xpTransactions.status, "pending"))).orderBy(desc(xpTransactions.id)).limit(100);
  }),

  reviewXpBonus: tenantMutation(z.object({ ...tenantInputBase, txId: z.number().int().positive(), approve: z.boolean() }), "gamification.manage", async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
    return reviewXpTransaction(tctx, input.txId, input.approve);
  }),

  reverseXp: tenantMutation(z.object({ ...tenantInputBase, txId: z.number().int().positive(), reason: z.string().min(2) }), "gamification.manage", async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
    return reverseXpTransaction(tctx, input.txId, input.reason);
  }),

  configureXpRule: tenantMutation(
    z.object({
      ...tenantInputBase,
      ruleId: z.number().int().positive(),
      xpAmount: z.number().int().min(0).max(10000).optional(),
      coinAmount: z.number().int().min(0).max(5000).optional(),
      dailyCap: z.number().int().min(0).max(10000).optional(),
      isEnabled: z.boolean().optional(),
      requiresApproval: z.boolean().optional(),
    }),
    "gamification.manage",
    async ({ input, tctx }) => {
      guardPublicDemoMutation(tctx, "org_settings");
      await getDb()
        .update(xpRules)
        .set({
          ...(input.xpAmount !== undefined ? { xpAmount: input.xpAmount } : {}),
          ...(input.coinAmount !== undefined ? { coinAmount: input.coinAmount } : {}),
          ...(input.dailyCap !== undefined ? { dailyCap: input.dailyCap } : {}),
          ...(input.isEnabled !== undefined ? { isEnabled: input.isEnabled } : {}),
          ...(input.requiresApproval !== undefined ? { requiresApproval: input.requiresApproval } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(xpRules.id, input.ruleId), eq(xpRules.orgId, tctx.org.id)));
      return { ok: true as const };
    },
  ),

  ledger: tenantQuery(z.object({ ...tenantInputBase, limit: z.number().int().min(10).max(200).default(50) }), "gamification.view", async ({ input, tctx }) => {
    const rows = await getDb().select().from(xpTransactions).where(eq(xpTransactions.orgId, tctx.org.id)).orderBy(desc(xpTransactions.id)).limit(input.limit);
    const isMgr = tctx.permissions.includes("gamification.manage");
    return rows.filter((r) => isMgr || r.memberId === tctx.member.id || r.requestedByMemberId === tctx.member.id);
  })

});
