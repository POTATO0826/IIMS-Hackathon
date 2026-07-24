import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { resolveCoop } from "./coops";
import {
  activityBars,
  activityLevel,
  dateKey,
  summarise,
  type Health,
} from "./lib";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

/** How far back a "current" read looks. Anything older is history, not now. */
const WINDOW_MS = 3 * 60 * 60 * 1000;

const observationFields = {
  coopRef: v.string(), // coop slug or id
  ts: v.optional(v.number()),
  source: v.optional(
    v.union(v.literal("detector"), v.literal("clinical"), v.literal("manual")),
  ),
  counts: v.object({
    chickens: v.number(),
    atFeeder: v.number(),
    atDrinker: v.number(),
  }),
  activity: v.number(),
  signs: v.optional(v.array(v.object({ label: v.string(), count: v.number() }))),
  frameUrl: v.optional(v.string()),
  confidence: v.optional(v.number()),
};

type Reading = {
  coopRef: string;
  ts?: number;
  source?: "detector" | "clinical" | "manual";
  counts: { chickens: number; atFeeder: number; atDrinker: number };
  activity: number;
  signs?: { label: string; count: number }[];
  frameUrl?: string;
  confidence?: number;
};

async function insert(ctx: MutationCtx, reading: Reading) {
  const coop = await resolveCoop(ctx, reading.coopRef);
  if (!coop) throw new Error(`No coop "${reading.coopRef}"`);
  const id = await ctx.db.insert("observations", {
    coopId: coop._id,
    ts: reading.ts ?? Date.now(),
    source: reading.source ?? "detector",
    counts: reading.counts,
    activity: reading.activity,
    signs: reading.signs ?? [],
    frameUrl: reading.frameUrl,
    confidence: reading.confidence,
  });
  return { id, coop };
}

/** Re-derive a coop's status from the last few hours of readings. This is the
 *  only place coop.status is set from sensor data, so the map, the insight and
 *  Hermes can never disagree about how a coop is doing. */
async function refreshStatus(
  ctx: MutationCtx,
  coopId: Id<"coops">,
  observationId?: Id<"observations">,
) {
  const coop = await ctx.db.get(coopId);
  if (!coop) return;

  const recent = await ctx.db
    .query("observations")
    .withIndex("by_coop", (q) => q.eq("coopId", coopId).gte("ts", Date.now() - WINDOW_MS))
    .collect();
  const read = summarise(recent);
  const note = describe(read);
  if (coop.status === read.status && coop.note === note) return;

  await ctx.db.patch(coopId, { status: read.status, note });

  // A coop turning red is the thing the farmer must hear about, and it should
  // not wait for the morning digest.
  if (read.status === "care" && coop.status !== "care") {
    await ctx.scheduler.runAfter(0, internal.alerts.raiseInternal, {
      coopId,
      status: "care" as const,
      title: `${describeChange(read)} · ${coop.name}`,
      body: note,
      observationId,
    });
  }
}

/** Re-derive one coop's status and note without adding a reading — used after a
 *  bulk import, and by the seed. */
export const refresh = internalMutation({
  args: { coopId: v.id("coops") },
  handler: async (ctx, { coopId }) => {
    await refreshStatus(ctx, coopId);
  },
});

/** Store one reading from the camera pipeline. */
export const record = mutation({
  args: observationFields,
  handler: async (ctx, args) => {
    const { id, coop } = await insert(ctx, args);
    await refreshStatus(ctx, coop._id, id);
    return id;
  },
});

/** Bulk ingest — one call per processed clip instead of one per frame. Status
 *  is re-derived once per coop at the end rather than per reading. */
export const recordBatch = mutation({
  args: { readings: v.array(v.object(observationFields)) },
  handler: async (ctx, { readings }) => {
    const touched = new Set<Id<"coops">>();
    for (const reading of readings) {
      const { coop } = await insert(ctx, reading);
      touched.add(coop._id);
    }
    for (const coopId of touched) await refreshStatus(ctx, coopId);
    return { stored: readings.length, coops: touched.size };
  },
});

/** The current read on one coop, already interpreted — the shape Hermes quotes. */
export const current = query({
  args: { coopRef: v.string(), windowMs: v.optional(v.number()) },
  handler: async (ctx, { coopRef, windowMs }) => {
    const coop = await resolveCoop(ctx, coopRef);
    if (!coop) return null;
    const since = Date.now() - (windowMs ?? WINDOW_MS);
    const rows = await ctx.db
      .query("observations")
      .withIndex("by_coop", (q) => q.eq("coopId", coop._id).gte("ts", since))
      .collect();
    const read = summarise(rows);
    return {
      coop: coop.name,
      coopSlug: coop.slug,
      status: read.status,
      chickens: coop.chickens,
      seen: Math.round(read.avgChickens),
      activity: Number(read.activity.toFixed(2)),
      activityLevel: activityLevel(read.activity),
      feedingRate: Number(read.feedingRate.toFixed(2)),
      drinkingRate: Number(read.drinkingRate.toFixed(2)),
      signs: read.signs,
      samples: read.samples,
      note: describe(read),
    };
  },
});

/** Raw readings for a coop over a range — for charts and for debugging what
 *  the detector actually saw. */
export const range = query({
  args: { coopRef: v.string(), from: v.number(), to: v.optional(v.number()) },
  handler: async (ctx, { coopRef, from, to }) => {
    const coop = await resolveCoop(ctx, coopRef);
    if (!coop) return [];
    return await ctx.db
      .query("observations")
      .withIndex("by_coop", (q) =>
        q.eq("coopId", coop._id).gte("ts", from).lte("ts", to ?? Date.now()),
      )
      .collect();
  },
});

/** Fold a day of readings into that coop's insight row. Idempotent — running it
 *  again for the same date overwrites rather than duplicates. */
export const rollupDay = internalMutation({
  args: { coopId: v.id("coops"), date: v.optional(v.string()) },
  handler: async (ctx, { coopId, date }) => {
    const coop = await ctx.db.get(coopId);
    if (!coop) return null;

    const day = date ?? dateKey(Date.now());
    const start = Date.parse(`${day}T00:00:00.000Z`) - 345 * 60_000;
    const end = start + 24 * 60 * 60 * 1000;

    const rows = await ctx.db
      .query("observations")
      .withIndex("by_coop", (q) => q.eq("coopId", coopId).gte("ts", start).lt("ts", end))
      .collect();
    const read = summarise(rows);

    // Split the flock across the three states from how many birds showed a
    // sign — a bird can only be counted once, worst sign wins.
    const affected = Math.min(
      coop.chickens,
      read.signs.filter((s) => s.severity === "care").reduce((t, s) => t + s.count, 0),
    );
    const watching = Math.min(
      coop.chickens - affected,
      read.signs.filter((s) => s.severity === "watch").reduce((t, s) => t + s.count, 0),
    );

    const carer = coop.caredForBy ? await ctx.db.get(coop.caredForBy) : null;
    const doc = {
      coopId,
      date: day,
      status: read.status as Health,
      headline:
        read.status === "care"
          ? "Needs attention"
          : read.status === "watch"
            ? "Worth a look"
            : "Doing well",
      chickens: coop.chickens,
      breakdown: {
        healthy: Math.max(0, coop.chickens - affected - watching),
        watch: watching,
        care: affected,
      },
      activity: { level: activityLevel(read.activity), bars: activityBars(rows) },
      care: {
        text: carer ? `Cared for by ${carer.name}` : "No carer assigned",
        trend: (carer ? "good" : "watch") as "good" | "watch" | "bad",
      },
      behaviour: {
        text: read.signs.length
          ? read.signs
              .slice(0, 2)
              .map((s) => `${s.count} with ${s.phrase}`)
              .join(", ")
          : "Active, moving normally",
        trend: (read.status === "care" ? "bad" : read.status === "watch" ? "watch" : "good") as
          | "good"
          | "watch"
          | "bad",
      },
      feeding: {
        text:
          read.samples === 0
            ? "No readings today"
            : `${Math.round(read.feedingRate * 100)}% at the feeders on average`,
        trend: (read.feedingRate >= 0.25
          ? "good"
          : read.feedingRate >= 0.12
            ? "watch"
            : "bad") as "good" | "watch" | "bad",
      },
      environment: {
        text: coop.cameraOn ? "Camera on, shelter in view" : "Camera off — no readings",
        trend: (coop.cameraOn ? "good" : "watch") as "good" | "watch" | "bad",
      },
      summary: describe(read),
    };

    const existing = await ctx.db
      .query("insights")
      .withIndex("by_coop_date", (q) => q.eq("coopId", coopId).eq("date", day))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, doc);
      return existing._id;
    }
    return await ctx.db.insert("insights", doc);
  },
});

/** Roll up every coop for a date. The daily cron's first step. */
export const rollupAll = internalMutation({
  args: { date: v.optional(v.string()) },
  handler: async (ctx, { date }): Promise<number> => {
    const coops = await ctx.db.query("coops").collect();
    for (const coop of coops) {
      await ctx.runMutation(internal.observations.rollupDay, { coopId: coop._id, date });
    }
    return coops.length;
  },
});

// ---- Wording -----------------------------------------------------------
// Everything the farmer reads about a coop comes from these two functions, so
// the phrasing stays consistent: describe the symptom, never diagnose.

function describe(read: ReturnType<typeof summarise>): string {
  if (read.samples === 0) return "No camera readings yet";
  const worst = read.signs[0];
  if (read.status === "healthy") {
    return `All ${Math.round(read.avgChickens)} active and feeding well`;
  }
  if (worst) {
    return `${worst.count} with ${worst.phrase}, activity ${activityLevel(read.activity).toLowerCase()}`;
  }
  return `Activity ${activityLevel(read.activity).toLowerCase()} across the flock`;
}

function describeChange(read: ReturnType<typeof summarise>): string {
  const worst = read.signs[0];
  if (worst) return `${worst.phrase[0]!.toUpperCase()}${worst.phrase.slice(1)}`;
  return "Activity dropped sharply";
}

/** Convenience for the app: the latest reading time per coop, so the UI can say
 *  how fresh the camera data is. */
export const freshness = query({
  args: {},
  handler: async (ctx) => {
    const coops = await ctx.db.query("coops").collect();
    return await Promise.all(
      coops.map(async (coop: Doc<"coops">) => {
        const last = await ctx.db
          .query("observations")
          .withIndex("by_coop", (q) => q.eq("coopId", coop._id))
          .order("desc")
          .take(1);
        return { coop: coop.slug, lastTs: last[0]?.ts ?? null };
      }),
    );
  },
});
