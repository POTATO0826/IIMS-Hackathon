import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { healthStatus } from "./schema";
import { worstStatus, type Health } from "./lib";

/** Every farm with its live coop/chicken totals — the Farm tab's top cards.
 *  Counts are derived rather than stored so they can't drift. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const farms = await ctx.db.query("farms").collect();
    return await Promise.all(
      farms.map(async (farm) => {
        const coops = await ctx.db
          .query("coops")
          .withIndex("by_farm", (q) => q.eq("farmId", farm._id))
          .collect();
        return {
          id: farm._id,
          slug: farm.slug,
          name: farm.name,
          active: farm.active,
          coops: coops.length,
          chickens: coops.reduce((t, c) => t + c.chickens, 0),
          status: worstStatus(coops.map((c) => c.status as Health)),
        };
      }),
    );
  },
});

export const bySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) =>
    await ctx.db
      .query("farms")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique(),
});

/** Create or update by slug, so seeding and re-seeding are the same operation. */
export const upsert = mutation({
  args: { slug: v.string(), name: v.string(), active: v.optional(v.boolean()) },
  handler: async (ctx, { slug, name, active }) => {
    const existing = await ctx.db
      .query("farms")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { name, ...(active === undefined ? {} : { active }) });
      return existing._id;
    }
    return await ctx.db.insert("farms", { slug, name, active: active ?? false });
  },
});

/** Only one farm is "active" (selected) at a time in the UI. */
export const setActive = mutation({
  args: { farmId: v.id("farms") },
  handler: async (ctx, { farmId }) => {
    for (const farm of await ctx.db.query("farms").collect()) {
      await ctx.db.patch(farm._id, { active: farm._id === farmId });
    }
  },
});

/** A farm's headline numbers in one object — what Hermes quotes when someone
 *  asks "how is the farm doing?". */
export const summary = query({
  args: { slug: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      farm: v.string(),
      coops: v.number(),
      chickens: v.number(),
      status: healthStatus,
      needsCare: v.array(v.string()),
      watching: v.array(v.string()),
    }),
  ),
  handler: async (ctx, { slug }) => {
    const farm = await ctx.db
      .query("farms")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!farm) return null;

    const coops = await ctx.db
      .query("coops")
      .withIndex("by_farm", (q) => q.eq("farmId", farm._id))
      .collect();

    return {
      farm: farm.name,
      coops: coops.length,
      chickens: coops.reduce((t, c) => t + c.chickens, 0),
      status: worstStatus(coops.map((c) => c.status as Health)),
      needsCare: coops.filter((c) => c.status === "care").map((c) => c.name),
      watching: coops.filter((c) => c.status === "watch").map((c) => c.name),
    };
  },
});
