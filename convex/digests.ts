import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  dateKey,
  statusEmoji,
  tempEmoji,
  tempVerdict,
  timeLabel,
  worstStatus,
  type Health,
} from "./lib";

/** Same arrows the Insights card uses, so the chat and the app read alike. */
const trendGlyph: Record<string, string> = { good: "↑", watch: "→", bad: "↓" };

/** The activity bar chart from the Insights card, as text. The card plots six
 *  buckets across the day at `height: h * 100%` — an absolute 0–1 scale, not one
 *  normalised per coop. Matched here deliberately: scaling to each coop's own
 *  peak would draw a quiet coop's flat line as full-height bars, so "Low" would
 *  arrive next to a chart that looks busy. */
function sparkline(bars: number[]): string {
  const blocks = "▁▂▃▄▅▆▇█";
  return bars
    .map((v) => blocks[Math.max(0, Math.min(7, Math.round(v * 7)))])
    .join("");
}

/** "New coop and Riverside coop", not "New coop, Riverside coop". */
function listOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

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

    const status = worstStatus(rows.map((r) => r.insight.status as Health));
    const birds = rows.reduce((n, r) => n + r.insight.chickens, 0);
    const needsCare = rows.filter((r) => r.insight.status !== "healthy");

    // The check-up is the Insights tab, written out for a chat: the same
    // headline, flock breakdown, activity level and the four metric rows the
    // card shows, with the same trend arrows. Someone reading this on their
    // phone should not have to open the app to know what to do — but if they
    // do open it, it should say exactly the same thing.
    // Coops whose sensor reads outside the comfortable band for their flock
    // age — worth saying up front, because it is the one thing on this list a
    // carer can fix before breakfast.
    const offBand: string[] = [];

    // A per-coop group reads "1 coop", not "1 coops" — and since it only ever
    // covers one, the count adds nothing there.
    const scope =
      rows.length === 1
        ? `${birds} chickens`
        : `${rows.length} coops · ${birds} chickens`;

    const lines = [
      `☀️ ${group.name} morning check-up`,
      `${pretty} · ${scope} · ${
        needsCare.length === 0 ? "all steady" : `${needsCare.length} needing a look`
      }`,
    ];

    for (const { coop, insight } of rows) {
      const health = insight.status as Health;
      const b = insight.breakdown;
      const flock = [
        b.care ? `${b.care} care` : null,
        b.watch ? `${b.watch} watch` : null,
        b.healthy ? `${b.healthy} healthy` : null,
      ].filter(Boolean);

      lines.push(
        "",
        `${statusEmoji[health]} ${coop.name} — ${insight.headline}`,
        `${insight.chickens} ${coop.breed} · ${insight.care.text}`,
        `Flock: ${flock.length ? flock.join(" · ") : "no chickens counted yet"}`,
        `Activity: ${insight.activity.level} ${sparkline(insight.activity.bars)}`,
      );

      if (coop.climate) {
        const t = tempVerdict(coop.climate.tempC, coop.ageDays ?? 90);
        lines.push(
          `${tempEmoji[t.state]} Room: ${coop.climate.tempC}°C, ` +
            `${coop.climate.humidityPct}% humidity — ${t.note} (${t.min}–${t.max}°C)`,
        );
        if (t.state !== "ok") offBand.push(`${coop.name} is ${t.state}`);
      }

      lines.push(
        `${trendGlyph[insight.behaviour.trend]} Behaviour: ${insight.behaviour.text}`,
        `${trendGlyph[insight.feeding.trend]} Feeding: ${insight.feeding.text}`,
        `${trendGlyph[insight.environment.trend]} Environment: ${insight.environment.text}`,
      );
    }

    lines.push("");
    if (offBand.length > 0) {
      lines.push(`🌡️ Temperature: ${listOf(offBand)} — sort that first.`);
    }
    lines.push(
      needsCare.length === 0
        ? "👉 Everything looks steady. Anything different this morning? Reply here 🐔"
        : `👉 Check ${listOf(needsCare.map((r) => r.coop.name))} first, then reply here with what you find 🐔`,
      "📱 Full breakdown, with the camera view, in the Insights tab.",
    );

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

        // The coop the check-up is really about — the worst one today. The
        // worker attaches that coop's camera frame, so the picture matches the
        // line the farmer is being asked to act on.
        let focusCoop: { slug: string; name: string } | null = null;
        if (group) {
          const rank = { care: 0, watch: 1, healthy: 2 };
          let best: { slug: string; name: string; rank: number } | null = null;
          for (const coopId of group.coopIds) {
            const coop = await ctx.db.get(coopId);
            if (!coop) continue;
            const insight = await ctx.db
              .query("insights")
              .withIndex("by_coop_date", (q) =>
                q.eq("coopId", coopId).eq("date", day),
              )
              .unique();
            const score = rank[(insight?.status ?? coop.status) as Health];
            if (!best || score < best.rank) {
              best = { slug: coop.slug, name: coop.name, rank: score };
            }
          }
          if (best) focusCoop = { slug: best.slug, name: best.name };
        }

        return {
          id: d._id,
          groupJid: group?.jid ?? null,
          groupName: group?.name ?? "",
          text: d.lines.join("\n"),
          status: d.status,
          focusCoop,
        };
      }),
    );
  },
});

/** Put today's check-up back in the queue so the worker posts it again.
 *
 *  The cron fires once at 08:00, which is no use when you want to show someone
 *  the morning message at four in the afternoon:
 *    npx convex run digests:requeue '{"groupJid":"tg:-5507090710"}'
 *  Omit groupJid to re-send every group's. */
export const requeue = mutation({
  args: { groupJid: v.optional(v.string()), date: v.optional(v.string()) },
  handler: async (ctx, { groupJid, date }) => {
    const day = date ?? dateKey(Date.now());
    const rows = await ctx.db
      .query("digests")
      .withIndex("by_date", (q) => q.eq("date", day))
      .collect();

    let requeued = 0;
    for (const digest of rows) {
      if (groupJid) {
        const group = await ctx.db.get(digest.groupId);
        if (group?.jid !== groupJid) continue;
      }
      await ctx.db.patch(digest._id, { delivered: false });
      requeued++;
    }
    return { requeued };
  },
});

export const markDelivered = mutation({
  args: { digestId: v.id("digests") },
  handler: async (ctx, { digestId }) => {
    await ctx.db.patch(digestId, { delivered: true, sentAt: Date.now() });
  },
});

/** The latest check-up for one group, newest first.
 *
 *  Every group has one of these from the moment it is registered, whereas a
 *  group only has Q&A once somebody has asked something — so this is what the
 *  Messages tab can always show as the group's summary. */
export const latestForGroup = query({
  args: { groupJid: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { groupJid, limit }) => {
    const group = await ctx.db
      .query("groups")
      .withIndex("by_jid", (q) => q.eq("jid", groupJid))
      .unique();
    if (!group) return [];

    const rows = await ctx.db
      .query("digests")
      .withIndex("by_group_date", (q) => q.eq("groupId", group._id))
      .order("desc")
      .take(limit ?? 3);

    return rows.map((d) => ({
      id: d._id,
      date: d.date,
      status: d.status,
      lines: d.lines,
      delivered: d.delivered,
      sentAt: d.sentAt ? timeLabel(d.sentAt) : null,
    }));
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
