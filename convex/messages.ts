import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

/** Append one message to a group's record. Called by the WhatsApp worker for
 *  every message it sees, including the bot's own. Re-delivering the same
 *  WhatsApp message (reconnects do this) is a no-op. */
export const log = mutation({
  args: {
    groupJid: v.string(),
    groupName: v.string(),
    sender: v.string(),
    senderJid: v.optional(v.string()),
    senderIsBot: v.boolean(),
    text: v.string(),
    ts: v.number(),
    kind: v.optional(
      v.union(
        v.literal("chat"),
        v.literal("answer"),
        v.literal("alert"),
        v.literal("digest"),
      ),
    ),
    waId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.waId) {
      const dupe = await ctx.db
        .query("messages")
        .withIndex("by_wa_id", (q) => q.eq("waId", args.waId))
        .unique();
      if (dupe) return dupe._id;
    }

    // First sighting of a group registers it, muted. Turn the bot on from the
    // app (groups.setBotEnabled) rather than editing the worker's config.
    const known = await ctx.db
      .query("groups")
      .withIndex("by_jid", (q) => q.eq("jid", args.groupJid))
      .unique();
    if (!known) {
      await ctx.db.insert("groups", {
        jid: args.groupJid,
        name: args.groupName,
        coopIds: [],
        botEnabled: false,
        initials: args.groupName.slice(0, 2).toUpperCase(),
        color: "oklch(0.55 0.1 250)",
      });
    }

    return await ctx.db.insert("messages", { kind: "chat", ...args });
  },
});

/** Full transcript for one group, oldest → newest. Reactive: the UI re-renders
 *  whenever the worker logs a new message. */
export const listByGroup = query({
  args: { groupJid: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { groupJid, limit }) => {
    const rows = await ctx.db
      .query("messages")
      .withIndex("by_group", (q) => q.eq("groupJid", groupJid))
      .order("desc")
      .take(limit ?? 200);
    return rows.reverse();
  },
});

// ---- Classification ---------------------------------------------------
// Hermes labels the group's chat after the fact: what each message was about
// and what the person was doing with it. Answering happens live; labelling is a
// sweep, so a slow model never delays a reply.

const intent = v.union(
  v.literal("question"),
  v.literal("report"),
  v.literal("instruction"),
  v.literal("answer"),
  v.literal("chitchat"),
);

/** Messages in a group that have not been labelled yet, oldest first. The
 *  worker asks for a batch, sends them to Hermes, and posts back the labels. */
export const unclassified = query({
  args: { groupJid: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { groupJid, limit }) => {
    const rows = await ctx.db
      .query("messages")
      .withIndex("by_group_unclassified", (q) =>
        q.eq("groupJid", groupJid).eq("topic", undefined),
      )
      .order("asc")
      .take(limit ?? 30);
    return rows.map((m) => ({
      id: m._id,
      sender: m.sender,
      senderIsBot: m.senderIsBot,
      text: m.text,
      ts: m.ts,
    }));
  },
});

/** Label one message. */
export const classify = mutation({
  args: {
    messageId: v.id("messages"),
    topic: v.string(),
    intent: v.optional(intent),
  },
  handler: async (ctx, { messageId, topic, intent: kind }) => {
    await ctx.db.patch(messageId, { topic, ...(kind ? { intent: kind } : {}) });
  },
});

/** Label a whole batch — one round trip per sweep instead of one per message. */
export const classifyMany = mutation({
  args: {
    items: v.array(
      v.object({
        messageId: v.id("messages"),
        topic: v.string(),
        intent: v.optional(intent),
      }),
    ),
  },
  handler: async (ctx, { items }) => {
    for (const item of items) {
      await ctx.db.patch(item.messageId, {
        topic: item.topic,
        ...(item.intent ? { intent: item.intent } : {}),
      });
    }
    return items.length;
  },
});

/** What this group talks about: each topic with its message count and the most
 *  recent example. Powers a "what's been discussed" view. */
export const topics = query({
  args: { groupJid: v.string() },
  handler: async (ctx, { groupJid }) => {
    const rows = await ctx.db
      .query("messages")
      .withIndex("by_group", (q) => q.eq("groupJid", groupJid))
      .order("desc")
      .take(500);

    const byTopic = new Map<
      string,
      { topic: string; count: number; questions: number; lastText: string; lastTs: number }
    >();
    for (const m of rows) {
      if (!m.topic) continue;
      const entry = byTopic.get(m.topic);
      if (!entry) {
        byTopic.set(m.topic, {
          topic: m.topic,
          count: 1,
          questions: m.intent === "question" ? 1 : 0,
          lastText: m.text,
          lastTs: m.ts,
        });
      } else {
        entry.count++;
        if (m.intent === "question") entry.questions++;
        if (m.ts > entry.lastTs) {
          entry.lastText = m.text;
          entry.lastTs = m.ts;
        }
      }
    }
    return [...byTopic.values()].sort((a, b) => b.lastTs - a.lastTs);
  },
});

/** Every message in a group filed under one topic. */
export const byTopic = query({
  args: { groupJid: v.string(), topic: v.string() },
  handler: async (ctx, { groupJid, topic }) =>
    await ctx.db
      .query("messages")
      .withIndex("by_group_topic", (q) => q.eq("groupJid", groupJid).eq("topic", topic))
      .collect(),
});

/** The last N messages of a group, oldest → newest — the short context window
 *  the worker hands to Hermes. */
export const recentContext = query({
  args: { groupJid: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { groupJid, limit }) => {
    const rows = await ctx.db
      .query("messages")
      .withIndex("by_group", (q) => q.eq("groupJid", groupJid))
      .order("desc")
      .take(limit ?? 12);
    return rows.reverse().map((m) => ({
      sender: m.sender,
      senderIsBot: m.senderIsBot,
      text: m.text,
      ts: m.ts,
    }));
  },
});
