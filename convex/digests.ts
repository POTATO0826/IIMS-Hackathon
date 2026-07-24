import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { dateKey, statusEmoji, timeLabel, worstStatus, type Health } from "./lib";

/** Build the morning summary for one group from today's insights, scoped to the
 *  coops that group is responsible for. Needs-care coops lead; healthy ones get
 *  a single line. Idempotent per group per day. */
export const build = internalMutation({
  args: { groupId: v.id("groups"), date: v.optional(v.string()) },
  handler: async (ctx, { groupId, date }) => {
    const group = await ctx.db.get(groupId);
    if (!group || group.coopIds.length === 0) return null;

    const day = date ?? dateKey(Date.now());
    const rows = [];
    for (const coopId of group.coopIds) {
      const coop = await ctx.db.get(coopId);
      if (!coop) continue;
      const insight = await ctx.db
        .query("insights")
        .withIndex("by_coop_date", (q) => q.eq("coopId", coopId).eq("date", day))
        .unique();
      if (insight) rows.push({ coop, insight });
    }
    if (rows.length === 0) return null;

    const rank = { care: 0, watch: 1, healthy: 2 };
    rows.sort((a, b) => rank[a.insight.status] - rank[b.insight.status]);

    const pretty = new Date(Date.parse(`${day}T00:00:00Z`)).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });

    const lines = [
      `☀️ Good morning! ${group.name} digest · ${pretty}`,
      ...rows.map(({ coop, insight }) => {
        const status = insight.status as Health;
        return `${statusEmoji[status]} ${coop.name} — ${insight.summary}`;
      }),
    ];

    const status = worstStatus(rows.map((r) => r.insight.status as Health));
    const existing = await ctx.db
      .query("digests")
      .withIndex("by_group_date", (q) => q.eq("groupId", groupId).eq("date", day))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, { lines, status });
      return existing._id;
    }
    return await ctx.db.insert("digests", {
      groupId,
      date: day,
      status,
      lines,
      delivered: false,
    });
  },
});

/** The daily job: roll up every coop, then queue one digest per group. The
 *  worker picks the undelivered ones up and posts them to WhatsApp. */
export const runDaily = internalMutation({
  args: { date: v.optional(v.string()) },
  handler: async (ctx, { date }): Promise<{ coops: number; digests: number }> => {
    const coops: number = await ctx.runMutation(internal.observations.rollupAll, { date });
    const groups = await ctx.db.query("groups").collect();
    let digests = 0;
    for (const group of groups) {
      const id = await ctx.runMutation(internal.digests.build, { groupId: group._id, date });
      if (id) digests++;
    }
    return { coops, digests };
  },
});

/** Digests not yet posted to WhatsApp — polled by the worker. */
export const pending = query({
  args: {},
  handler: async (ctx) => {
    const day = dateKey(Date.now());
    const rows = await ctx.db
      .query("digests")
      .withIndex("by_date", (q) => q.eq("date", day))
      .collect();
    const undelivered = rows.filter((d) => !d.delivered);
    return await Promise.all(
      undelivered.map(async (d) => {
        const group = await ctx.db.get(d.groupId);
        return {
          id: d._id,
          groupJid: group?.jid ?? null,
          groupName: group?.name ?? "",
          text: d.lines.join("\n"),
          status: d.status,
        };
      }),
    );
  },
});

export const markDelivered = mutation({
  args: { digestId: v.id("digests") },
  handler: async (ctx, { digestId }) => {
    await ctx.db.patch(digestId, { delivered: true, sentAt: Date.now() });
  },
});

/** Today's digest for each group — shown in the app so the farmer sees exactly
 *  what went out. */
export const forDate = query({
  args: { date: v.optional(v.string()) },
  handler: async (ctx, { date }) => {
    const day = date ?? dateKey(Date.now());
    const rows = await ctx.db
      .query("digests")
      .withIndex("by_date", (q) => q.eq("date", day))
      .collect();
    return await Promise.all(
      rows.map(async (d) => {
        const group = await ctx.db.get(d.groupId);
        return {
          id: d._id,
          group: group?.name ?? "",
          groupJid: group?.jid ?? null,
          status: d.status,
          lines: d.lines,
          delivered: d.delivered,
          sentAt: d.sentAt ? timeLabel(d.sentAt) : null,
        };
      }),
    );
  },
});
