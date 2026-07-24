import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { healthStatus } from "./schema";
import { dateKey, timeLabel } from "./lib";
import { resolveCoop } from "./coops";
import type { Doc } from "./_generated/dataModel";

const alertStatus = v.union(healthStatus, v.literal("neutral"));

const alertState = v.union(
  v.literal("watching"),
  v.literal("escalated"),
  v.literal("resolved"),
  v.literal("dismissed"),
);

/** "Today", "Tuesday", "Last week" — how the History timeline buckets alerts. */
function bucket(ts: number, now: number): string {
  const days = Math.floor(
    (Date.parse(`${dateKey(now)}T00:00:00Z`) - Date.parse(`${dateKey(ts)}T00:00:00Z`)) /
      86_400_000,
  );
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) {
    return new Date(ts + 345 * 60_000).toLocaleDateString("en-GB", {
      weekday: "long",
      timeZone: "UTC",
    });
  }
  return "Last week";
}

/** The History tab: everything Hermes pushed to WhatsApp, newest first. */
export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    const rows = await ctx.db
      .query("alerts")
      .withIndex("by_sent")
      .order("desc")
      .take(limit ?? 50);
    const now = Date.now();

    return await Promise.all(
      rows.map(async (a: Doc<"alerts">, i: number) => {
        const coop = a.coopId ? await ctx.db.get(a.coopId) : null;
        return {
          id: a._id,
          group: bucket(a.sentAt, now),
          status: a.status,
          title: a.title,
          body: a.body ?? "",
          coop: coop?.name ?? null,
          sentAt: timeLabel(a.sentAt),
          sentTs: a.sentAt,
          reply: a.reply ?? "",
          state: a.state,
          delivered: a.delivered,
          // The timeline draws a connector to the next card in the same bucket.
          showConnector:
            i < rows.length - 1 && bucket(rows[i + 1]!.sentAt, now) === bucket(a.sentAt, now),
        };
      }),
    );
  },
});

/** Raise an alert. Called by the app, by Hermes when a carer reports something
 *  in chat, and by the rollup when a coop turns red. */
export const raise = mutation({
  args: {
    coopRef: v.optional(v.string()),
    groupJid: v.optional(v.string()),
    status: alertStatus,
    title: v.string(),
    body: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const coop = args.coopRef ? await resolveCoop(ctx, args.coopRef) : null;
    return await ctx.db.insert("alerts", {
      coopId: coop?._id,
      groupJid: args.groupJid,
      status: args.status,
      title: args.title,
      body: args.body,
      sentAt: Date.now(),
      delivered: false,
      state: "watching",
    });
  },
});

/** Same thing, from the scheduler — it already holds a coop id and must not go
 *  through argument resolution. Deduped: one open alert per coop at a time, so
 *  a flapping reading can't spam the group. */
export const raiseInternal = internalMutation({
  args: {
    coopId: v.id("coops"),
    status: alertStatus,
    title: v.string(),
    body: v.optional(v.string()),
    observationId: v.optional(v.id("observations")),
  },
  handler: async (ctx, args) => {
    const recent = await ctx.db
      .query("alerts")
      .withIndex("by_coop", (q) =>
        q.eq("coopId", args.coopId).gte("sentAt", Date.now() - 6 * 60 * 60 * 1000),
      )
      .collect();
    if (recent.some((a) => a.state === "watching" || a.state === "escalated")) return null;

    // Send it into the group that owns this coop, if one does.
    const group = (await ctx.db.query("groups").collect()).find((g) =>
      g.coopIds.includes(args.coopId),
    );

    return await ctx.db.insert("alerts", {
      coopId: args.coopId,
      groupJid: group?.jid,
      status: args.status,
      title: args.title,
      body: args.body,
      sentAt: Date.now(),
      delivered: false,
      state: "watching",
      observationId: args.observationId,
    });
  },
});

/** Alerts that have not reached WhatsApp yet. The worker polls this and pushes
 *  each one, then calls markDelivered. */
export const pending = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("alerts")
      .withIndex("by_delivered", (q) => q.eq("delivered", false))
      .order("asc")
      .take(20);
    return await Promise.all(
      rows.map(async (a) => {
        const coop = a.coopId ? await ctx.db.get(a.coopId) : null;
        return {
          id: a._id,
          groupJid: a.groupJid,
          status: a.status,
          title: a.title,
          body: a.body ?? "",
          coop: coop?.name ?? null,
          sentAt: a.sentAt,
        };
      }),
    );
  },
});

export const markDelivered = mutation({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, { alertId }) => {
    await ctx.db.patch(alertId, { delivered: true });
  },
});

export const setState = mutation({
  args: { alertId: v.id("alerts"), state: alertState },
  handler: async (ctx, { alertId, state }) => {
    await ctx.db.patch(alertId, { state });
  },
});

/** Record what the carer said back, in their own words. Hermes calls this when
 *  a reply in the group clearly answers an open alert. */
export const recordReply = mutation({
  args: {
    alertId: v.id("alerts"),
    reply: v.string(),
    state: v.optional(alertState),
  },
  handler: async (ctx, { alertId, reply, state }) => {
    await ctx.db.patch(alertId, { reply, ...(state ? { state } : {}) });
  },
});

/** Open alerts, optionally scoped to one group — what Hermes needs to know
 *  before answering "is it serious?" or "did anyone deal with this?". */
export const open = query({
  args: { groupJid: v.optional(v.string()) },
  handler: async (ctx, { groupJid }) => {
    const watching = await ctx.db
      .query("alerts")
      .withIndex("by_state", (q) => q.eq("state", "watching"))
      .order("desc")
      .take(25);
    const escalated = await ctx.db
      .query("alerts")
      .withIndex("by_state", (q) => q.eq("state", "escalated"))
      .order("desc")
      .take(25);

    const rows = [...watching, ...escalated]
      .filter((a) => !groupJid || a.groupJid === groupJid)
      .sort((a, b) => b.sentAt - a.sentAt);

    return await Promise.all(
      rows.map(async (a) => {
        const coop = a.coopId ? await ctx.db.get(a.coopId) : null;
        return {
          id: a._id,
          coop: coop?.name ?? null,
          status: a.status,
          title: a.title,
          body: a.body ?? "",
          state: a.state,
          sentAt: timeLabel(a.sentAt),
          reply: a.reply ?? null,
        };
      }),
    );
  },
});
