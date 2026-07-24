import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { initialsOf } from "./lib";

export const list = query({
  args: { farmSlug: v.optional(v.string()) },
  handler: async (ctx, { farmSlug }) => {
    if (!farmSlug) return await ctx.db.query("people").collect();
    const farm = await ctx.db
      .query("farms")
      .withIndex("by_slug", (q) => q.eq("slug", farmSlug))
      .unique();
    if (!farm) return [];
    return await ctx.db
      .query("people")
      .withIndex("by_farm", (q) => q.eq("farmId", farm._id))
      .collect();
  },
});

/** Who is this WhatsApp number? Lets Hermes greet a carer by name and know
 *  whether it is talking to the owner, a carer, or the vet. */
export const byJid = query({
  args: { jid: v.string() },
  handler: async (ctx, { jid }) =>
    await ctx.db
      .query("people")
      .withIndex("by_jid", (q) => q.eq("jid", jid))
      .unique(),
});

export const upsert = mutation({
  args: {
    name: v.string(),
    role: v.union(v.literal("owner"), v.literal("carer"), v.literal("vet")),
    jid: v.optional(v.string()),
    color: v.string(),
    farmId: v.optional(v.id("farms")),
  },
  handler: async (ctx, args) => {
    const existing = (await ctx.db.query("people").collect()).find(
      (p) => p.name.toLowerCase() === args.name.toLowerCase(),
    );
    const doc = { ...args, initials: initialsOf(args.name) };
    if (existing) {
      await ctx.db.patch(existing._id, doc);
      return existing._id;
    }
    return await ctx.db.insert("people", doc);
  },
});
