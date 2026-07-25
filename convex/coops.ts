import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { healthStatus } from "./schema";
import { dateKey } from "./lib";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

/** Resolve a coop by its slug ("riverside") or its document id — Hermes tends
 *  to have the slug, the UI has the id. */
export async function resolveCoop(
  ctx: QueryCtx,
  ref: string,
): Promise<Doc<"coops"> | null> {
  const bySlug = await ctx.db
    .query("coops")
    .withIndex("by_slug", (q) => q.eq("slug", ref))
    .unique();
  if (bySlug) return bySlug;
  const id = ctx.db.normalizeId("coops", ref); // null when it isn't an id at all
  return id ? await ctx.db.get(id) : null;
}

async function decorate(ctx: QueryCtx, coop: Doc<"coops">) {
  const carer = coop.caredForBy ? await ctx.db.get(coop.caredForBy) : null;
  const farm = await ctx.db.get(coop.farmId);
  return {
    id: coop._id,
    slug: coop.slug,
    name: coop.name,
    farm: farm?.name ?? "",
    farmSlug: farm?.slug ?? "",
    status: coop.status,
    chickens: coop.chickens,
    breed: coop.breed,
    caredForBy: carer?.name ?? "Unassigned",
    cameraOn: coop.cameraOn,
    note: coop.note,
    map: coop.map,
  };
}

/** All coops, optionally scoped to one farm. Powers the farm map and coop list. */
export const list = query({
  args: { farmSlug: v.optional(v.string()) },
  handler: async (ctx, { farmSlug }) => {
    let coops: Doc<"coops">[];
    if (farmSlug) {
      const farm = await ctx.db
        .query("farms")
        .withIndex("by_slug", (q) => q.eq("slug", farmSlug))
        .unique();
      if (!farm) return [];
      coops = await ctx.db
        .query("coops")
        .withIndex("by_farm", (q) => q.eq("farmId", farm._id))
        .collect();
    } else {
      coops = await ctx.db.query("coops").collect();
    }
    return await Promise.all(coops.map((c) => decorate(ctx, c)));
  },
});

export const get = query({
  args: { ref: v.string() },
  handler: async (ctx, { ref }) => {
    const coop = await resolveCoop(ctx, ref);
    return coop ? await decorate(ctx, coop) : null;
  },
});

/** The coop plus today's insight and any alert still open on it — one round
 *  trip for the coop detail view, and the shape Hermes gets from its tool. */
export const detail = query({
  args: { ref: v.string() },
  handler: async (ctx, { ref }) => {
    const coop = await resolveCoop(ctx, ref);
    if (!coop) return null;

    const today = dateKey(Date.now());
    const insight = await ctx.db
      .query("insights")
      .withIndex("by_coop_date", (q) => q.eq("coopId", coop._id).eq("date", today))
      .unique();

    const openAlerts = (
      await ctx.db
        .query("alerts")
        .withIndex("by_coop", (q) => q.eq("coopId", coop._id))
        .order("desc")
        .take(10)
    ).filter((a) => a.state === "watching" || a.state === "escalated");

    return { ...(await decorate(ctx, coop)), insight, openAlerts };
  },
});

/** Register a coop — the "Add a coop" form. */
export const create = mutation({
  args: {
    farmSlug: v.string(),
    name: v.string(),
    breed: v.string(),
    chickens: v.number(),
    carerName: v.optional(v.string()),
    cameraOn: v.optional(v.boolean()),
    map: v.optional(v.object({ x: v.number(), y: v.number() })),
  },
  handler: async (ctx, args) => {
    const farm = await ctx.db
      .query("farms")
      .withIndex("by_slug", (q) => q.eq("slug", args.farmSlug))
      .unique();
    if (!farm) throw new Error(`No farm with slug "${args.farmSlug}"`);

    let carerId: Id<"people"> | undefined;
    if (args.carerName) {
      const carer = (await ctx.db.query("people").collect()).find(
        (p) => p.name.toLowerCase() === args.carerName!.toLowerCase(),
      );
      carerId = carer?._id;
    }

    // Slugs must stay unique — they are how Hermes names a coop out loud.
    const base = args.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    let slug = base || "coop";
    for (let n = 2; ; n++) {
      const clash = await ctx.db
        .query("coops")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique();
      if (!clash) break;
      slug = `${base}-${n}`;
    }

    return await ctx.db.insert("coops", {
      slug,
      farmId: farm._id,
      name: args.name,
      breed: args.breed,
      chickens: args.chickens,
      status: "healthy",
      note: "Just registered — watching for a first reading",
      cameraOn: args.cameraOn ?? true,
      caredForBy: carerId,
      map: args.map ?? { x: 50, y: 50 },
    });
  },
});

export const update = mutation({
  args: {
    coopId: v.id("coops"),
    status: v.optional(healthStatus),
    note: v.optional(v.string()),
    chickens: v.optional(v.number()),
    cameraOn: v.optional(v.boolean()),
    caredForBy: v.optional(v.id("people")),
    map: v.optional(v.object({ x: v.number(), y: v.number() })),
  },
  handler: async (ctx, { coopId, ...patch }) => {
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    );
    await ctx.db.patch(coopId, clean);
  },
});

/** Record a coop's room reading. The sensor posts here; the morning check-up
 *  compares it against the comfortable band for the flock's age, so `ageDays`
 *  is worth setting once per flock even though it rarely changes. */
export const setClimate = mutation({
  args: {
    slug: v.string(),
    tempC: v.number(),
    humidityPct: v.number(),
    ageDays: v.optional(v.number()),
  },
  handler: async (ctx, { slug, tempC, humidityPct, ageDays }) => {
    const coop = await ctx.db
      .query("coops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!coop) throw new Error(`No coop called "${slug}".`);

    await ctx.db.patch(coop._id, {
      climate: { tempC, humidityPct },
      ...(ageDays === undefined ? {} : { ageDays }),
    });
    return { slug, tempC, humidityPct };
  },
});
