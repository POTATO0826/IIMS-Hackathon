import { query } from "./_generated/server";
import { v } from "convex/values";
import { dateKey, timeLabel } from "./lib";
import { resolveCoop } from "./coops";

/** Every coop's read for a date (default today) — the Insights tab.
 *  Needs-care coops lead, healthy ones sit at the bottom. */
export const forDate = query({
  args: { date: v.optional(v.string()) },
  handler: async (ctx, { date }) => {
    const day = date ?? dateKey(Date.now());
    const rows = await ctx.db
      .query("insights")
      .withIndex("by_date", (q) => q.eq("date", day))
      .collect();

    const rank = { care: 0, watch: 1, healthy: 2 };
    const decorated = await Promise.all(
      rows.map(async (row) => {
        const coop = await ctx.db.get(row.coopId);
        const group = coop
          ? (await ctx.db.query("groups").collect()).find((g) => g.coopIds.includes(coop._id))
          : undefined;
        return {
          ...row,
          id: row._id,
          coop: coop?.name ?? "Unknown coop",
          coopSlug: coop?.slug ?? "",
          group: group?.name ?? "",
          sentAtLabel: row.sentAt ? timeLabel(row.sentAt) : null,
        };
      }),
    );

    return decorated.sort((a, b) => rank[a.status] - rank[b.status]);
  },
});

/** One coop's history, newest day first — "has this been getting worse?". */
export const forCoop = query({
  args: { coopRef: v.string(), days: v.optional(v.number()) },
  handler: async (ctx, { coopRef, days }) => {
    const coop = await resolveCoop(ctx, coopRef);
    if (!coop) return [];
    return await ctx.db
      .query("insights")
      .withIndex("by_coop_date", (q) => q.eq("coopId", coop._id))
      .order("desc")
      .take(days ?? 7);
  },
});
