import { z } from "zod";
import { and, desc, eq, sql } from "drizzle-orm";
import { createRouter } from "../middleware";
import { getDb } from "../queries/connection";
import { memberships, notifications } from "@db/schema";
import { tenantInputBase, tenantMutation, tenantQuery } from "../lib-local/tenant";

export const notificationsRouter = createRouter({
  list: tenantQuery(
    z.object({ ...tenantInputBase, limit: z.number().int().min(5).max(100).default(40) }),
    undefined,
    async ({ input, tctx }) => {
      return getDb()
        .select()
        .from(notifications)
        .where(and(eq(notifications.orgId, tctx.org.id), eq(notifications.memberId, tctx.member.id)))
        .orderBy(desc(notifications.id))
        .limit(input.limit);
    },
  ),

  unreadCount: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    const rows = await getDb()
      .select({ count: sql<number>`COUNT(*)` })
      .from(notifications)
      .where(and(eq(notifications.orgId, tctx.org.id), eq(notifications.memberId, tctx.member.id), eq(notifications.isRead, false)));
    return Number(rows[0]?.count ?? 0);
  }),

  markRead: tenantMutation(z.object({ ...tenantInputBase, id: z.number().int().positive() }), undefined, async ({ input, tctx }) => {
    await getDb()
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(
        and(
          eq(notifications.id, input.id),
          eq(notifications.orgId, tctx.org.id),
          eq(notifications.memberId, tctx.member.id),
        ),
      );
    return { ok: true };
  }),

  markAllRead: tenantMutation(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    await getDb()
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.orgId, tctx.org.id), eq(notifications.memberId, tctx.member.id)));
    return { ok: true };
  }),

  prefs: tenantQuery(z.object({ ...tenantInputBase }), undefined, async ({ tctx }) => {
    return tctx.realMember.prefs ?? {};
  }),

  updatePrefs: tenantMutation(
    z.object({
      ...tenantInputBase,
      prefs: z.record(z.string(), z.union([z.boolean(), z.string(), z.number()])),
    }),
    undefined,
    async ({ input, tctx }) => {
      const merged = { ...(tctx.realMember.prefs ?? {}), ...input.prefs };
      await getDb()
        .update(memberships)
        .set({ prefs: merged })
        .where(and(eq(memberships.id, tctx.realMember.id), eq(memberships.orgId, tctx.org.id)));
      return { ok: true, prefs: merged };
    },
  ),
});
