import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { worstStatus, type Health } from "./lib";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

export async function byJidOrThrow(ctx: QueryCtx, jid: string): Promise<Doc<"groups">> {
  const group = await ctx.db
    .query("groups")
    .withIndex("by_jid", (q) => q.eq("jid", jid))
    .unique();
  if (!group) throw new Error(`No group registered for JID "${jid}"`);
  return group;
}

/** The Messages tab list: each group with its status, last question, and how
 *  many messages have arrived since anyone opened it. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const groups = await ctx.db.query("groups").collect();
    const cards = await Promise.all(
      groups.map(async (group) => {
        const coops = await Promise.all(group.coopIds.map((id) => ctx.db.get(id)));
        const recent = await ctx.db
          .query("messages")
          .withIndex("by_group", (q) => q.eq("groupJid", group.jid))
          .order("desc")
          .take(1);
        const last = recent[0];
        const members = await ctx.db.query("people").collect();

        return {
          id: group._id,
          jid: group.jid,
          name: group.name,
          initials: group.initials,
          color: group.color,
          botEnabled: group.botEnabled,
          status: worstStatus(
            coops.flatMap((c) => (c ? [c.status as Health] : [])),
          ),
          members: members
            .filter((p) => coops.some((c) => c && c.caredForBy === p._id))
            .map((p) => p.name),
          coops: coops.flatMap((c) => (c ? [c.name] : [])),
          preview: last ? `${last.sender}: ${last.text}` : "No messages yet",
          lastTs: last?.ts ?? 0,
        };
      }),
    );
    return cards.sort((a, b) => b.lastTs - a.lastTs);
  },
});

export const byJid = query({
  args: { jid: v.string() },
  handler: async (ctx, { jid }) =>
    await ctx.db
      .query("groups")
      .withIndex("by_jid", (q) => q.eq("jid", jid))
      .unique(),
});

/** Register a WhatsApp group, or update the one already on that JID. The worker
 *  calls this the first time it sees a group so nothing has to be set up by
 *  hand before the bot is dropped into a chat. */
export const upsert = mutation({
  args: {
    jid: v.string(),
    name: v.string(),
    farmSlug: v.optional(v.string()),
    coopSlugs: v.optional(v.array(v.string())),
    botEnabled: v.optional(v.boolean()),
    color: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const farm = args.farmSlug
      ? await ctx.db
          .query("farms")
          .withIndex("by_slug", (q) => q.eq("slug", args.farmSlug!))
          .unique()
      : null;

    const coopIds = [];
    for (const slug of args.coopSlugs ?? []) {
      const coop = await ctx.db
        .query("coops")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique();
      if (coop) coopIds.push(coop._id);
    }

    const initials = args.name
      .split(/\s+/)
      .filter((w) => /^[A-Za-z]/.test(w))
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("");

    const existing = await ctx.db
      .query("groups")
      .withIndex("by_jid", (q) => q.eq("jid", args.jid))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        name: args.name,
        ...(farm ? { farmId: farm._id } : {}),
        ...(args.coopSlugs ? { coopIds } : {}),
        ...(args.botEnabled === undefined ? {} : { botEnabled: args.botEnabled }),
        ...(args.color ? { color: args.color } : {}),
      });
      return existing._id;
    }

    return await ctx.db.insert("groups", {
      jid: args.jid,
      name: args.name,
      farmId: farm?._id,
      coopIds,
      botEnabled: args.botEnabled ?? false,
      initials: initials || "WA",
      color: args.color ?? "oklch(0.55 0.1 250)",
    });
  },
});

/** Turn Hermes on or off for one group without touching the worker's config. */
export const setBotEnabled = mutation({
  args: { jid: v.string(), enabled: v.boolean() },
  handler: async (ctx, { jid, enabled }) => {
    const group = await byJidOrThrow(ctx, jid);
    await ctx.db.patch(group._id, { botEnabled: enabled });
  },
});
