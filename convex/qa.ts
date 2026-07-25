import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { initialsOf, timeLabel } from "./lib";

/** The detected question/answer pairs for one group — what the Messages tab
 *  actually shows, rather than the raw transcript. */
export const listByGroup = query({
  args: { groupJid: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { groupJid, limit }) => {
    const rows = await ctx.db
      .query("qa")
      .withIndex("by_group", (q) => q.eq("groupJid", groupJid))
      .order("desc")
      .take(limit ?? 50);
    return rows.reverse().map((r) => ({ ...r, time: timeLabel(r.ts) }));
  },
});

/** Record that Hermes answered someone. Called right after the reply is sent,
 *  so the app shows the pair as one unit. */
export const record = mutation({
  args: {
    groupJid: v.string(),
    askerName: v.string(),
    question: v.string(),
    reply: v.string(),
    topic: v.optional(v.string()),
    ts: v.optional(v.number()),
    questionMessageId: v.optional(v.id("messages")),
    answerMessageId: v.optional(v.id("messages")),
  },
  handler: async (ctx, args) => {
    // Reuse the asker's colour from their person record so the avatar in the
    // Q&A list matches the one everywhere else.
    const person = (await ctx.db.query("people").collect()).find(
      (p) => p.name.toLowerCase() === args.askerName.toLowerCase(),
    );

    return await ctx.db.insert("qa", {
      groupJid: args.groupJid,
      askerName: args.askerName,
      askerInitials: person?.initials ?? initialsOf(args.askerName),
      askerColor: person?.color ?? "oklch(0.55 0.1 250)",
      question: args.question,
      reply: args.reply,
      topic: args.topic ?? "General",
      ts: args.ts ?? Date.now(),
      questionMessageId: args.questionMessageId,
      answerMessageId: args.answerMessageId,
    });
  },
});
