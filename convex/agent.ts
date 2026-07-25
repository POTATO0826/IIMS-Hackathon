// Everything the Hermes agent touches lives here.
//
// The worker's loop is meant to be thin:
//
//   1. `agent.brief({ groupJid })`      → a system prompt with live farm facts
//                                          baked in, plus the recent transcript
//                                          and the OpenAI-style tool specs.
//   2. hand that to Hermes; for each tool call it makes,
//      `agent.runTool({ name, args })`  → the result, as JSON.
//   3. `agent.finishRun(...)`           → a trace of what happened.
//
// All the farm knowledge stays on this side, so swapping the model — Hermes on
// OpenRouter, a self-hosted Hermes, anything else — changes nothing here.

import { action, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { api } from "./_generated/api";
import {
  activityLevel,
  dateKey,
  summarise,
  tempVerdict,
  timeLabel,
  worstStatus,
  type Health,
} from "./lib";
import { resolveCoop } from "./coops";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

// ---- Tool specs -------------------------------------------------------
// OpenAI-compatible function definitions. Pass straight into the `tools` field
// of a chat completion request.

const READ_TOOLS = [
  "farm_overview",
  "coop_status",
  "farm_summary",
  "open_alerts",
  "who_is",
  "coop_history",
];

export const TOOL_SPECS = [
  {
    type: "function",
    function: {
      // Listed first, and deliberately argument-free. A model that does not
      // already know this farm's vocabulary will otherwise guess coop names
      // and get nothing back — which reads to the farmer as "the bot has no
      // data", when in fact it just had no way to learn the names.
      name: "farm_overview",
      description:
        "Start here whenever you do not already know this chat's farm and coops. Takes no arguments. Returns the farm this chat belongs to and every coop it covers: the display name, the slug to pass to the other tools, breed, how many chickens, current status, today's one-line note, and the coop's room temperature and humidity against the comfortable band for that flock's age. Never guess a coop or farm name — call this first.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "coop_status",
      description:
        "The current camera read on one coop: how many chickens are visible, how active they are, how many are at the feeders, and any clinical signs seen in the last few hours.",
      parameters: {
        type: "object",
        properties: {
          coop: { type: "string", description: 'Coop name or slug, e.g. "riverside".' },
        },
        required: ["coop"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "farm_summary",
      description:
        "Headline numbers for a farm: coop count, chicken count, which coops need care and which are being watched.",
      parameters: {
        type: "object",
        properties: {
          farm: { type: "string", description: 'Farm name or slug, e.g. "chitwan".' },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_alerts",
      description:
        "Alerts still open for this group — what has already been reported and whether anyone has responded. Check before saying something is new.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "who_is",
      description:
        "Look up a person by name or WhatsApp number: their role (owner, carer, vet) and which coops they look after.",
      parameters: {
        type: "object",
        properties: { name: { type: "string" } },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "coop_history",
      description:
        "The last few days of daily reads for one coop — use when asked whether something is getting better or worse.",
      parameters: {
        type: "object",
        properties: {
          coop: { type: "string" },
          days: { type: "number", description: "Default 7." },
        },
        required: ["coop"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "raise_alert",
      description:
        "Raise an alert when a carer reports something the cameras cannot see (an injury, a predator, a death). Do not use it to repeat something already in open_alerts.",
      parameters: {
        type: "object",
        properties: {
          coop: { type: "string" },
          status: { type: "string", enum: ["healthy", "watch", "care"] },
          title: { type: "string", description: "One short line, symptom not diagnosis." },
          body: { type: "string" },
        },
        required: ["status", "title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_alert",
      description:
        "Record a carer's response to an open alert, in their own words, and move it on: resolved when they say it is handled, escalated when it needs the vet.",
      parameters: {
        type: "object",
        properties: {
          alertId: { type: "string" },
          reply: { type: "string" },
          state: {
            type: "string",
            enum: ["watching", "escalated", "resolved", "dismissed"],
          },
        },
        required: ["alertId", "reply"],
      },
    },
  },
] as const;

export const tools = query({
  args: {},
  handler: async () => TOOL_SPECS,
});

// ---- The brief --------------------------------------------------------

async function coopReads(ctx: QueryCtx, coopIds: Id<"coops">[]) {
  const out = [];
  for (const id of coopIds) {
    const coop = await ctx.db.get(id);
    if (!coop) continue;
    const rows = await ctx.db
      .query("observations")
      .withIndex("by_coop", (q) =>
        q.eq("coopId", coop._id).gte("ts", Date.now() - 3 * 60 * 60 * 1000),
      )
      .collect();
    const read = summarise(rows);
    const carer = coop.caredForBy ? await ctx.db.get(coop.caredForBy) : null;
    out.push({
      name: coop.name,
      slug: coop.slug,
      breed: coop.breed,
      chickens: coop.chickens,
      status: coop.status as Health,
      note: coop.note,
      carer: carer?.name ?? null,
      activity: activityLevel(read.activity),
      signs: read.signs.map((s) => `${s.count} with ${s.phrase}`),
      readingsToday: read.samples,
    });
  }
  return out;
}

/** Everything Hermes needs to answer a question in one group, as structured
 *  data. A plain function rather than a query calling a query, so `brief` can
 *  reuse it without the two of them inferring each other's types in a circle. */
async function buildContext(ctx: QueryCtx, groupJid: string, transcript?: number) {
  const group = await ctx.db
    .query("groups")
    .withIndex("by_jid", (q) => q.eq("jid", groupJid))
    .unique();
  if (!group) return null;

  const farm = group.farmId ? await ctx.db.get(group.farmId) : null;
  const coops = await coopReads(ctx, group.coopIds);

  const alerts = (
    await ctx.db
      .query("alerts")
      .withIndex("by_state", (q) => q.eq("state", "watching"))
      .order("desc")
      .take(20)
  )
    .concat(
      await ctx.db
        .query("alerts")
        .withIndex("by_state", (q) => q.eq("state", "escalated"))
        .order("desc")
        .take(20),
    )
    .filter((a) => a.groupJid === groupJid)
    .sort((a, b) => b.sentAt - a.sentAt)
    .slice(0, 8);

  const messages = (
    await ctx.db
      .query("messages")
      .withIndex("by_group", (q) => q.eq("groupJid", groupJid))
      .order("desc")
      .take(transcript ?? 12)
  ).reverse();

  return {
    group: { jid: group.jid, name: group.name, botEnabled: group.botEnabled },
    farm: farm ? { name: farm.name, slug: farm.slug } : null,
    status: worstStatus(coops.map((c) => c.status)),
    coops,
    openAlerts: await Promise.all(
      alerts.map(async (a) => {
        const coop = a.coopId ? await ctx.db.get(a.coopId) : null;
        return {
          id: a._id,
          coop: coop?.name ?? null,
          title: a.title,
          state: a.state,
          sentAt: timeLabel(a.sentAt),
          reply: a.reply ?? null,
        };
      }),
    ),
    transcript: messages.map((m) => ({
      sender: m.sender,
      senderIsBot: m.senderIsBot,
      text: m.text,
      at: timeLabel(m.ts),
    })),
  };
}

/** The same thing over the wire, for the app's "what does the agent know?" view. */
export const context = query({
  args: { groupJid: v.string(), transcript: v.optional(v.number()) },
  handler: async (ctx, { groupJid, transcript }) =>
    await buildContext(ctx, groupJid, transcript),
});

/** The whole prompt, ready to send. The worker should not have to know anything
 *  about poultry — the voice rules and the live facts both come from here. */
export const brief = query({
  args: {
    groupJid: v.string(),
    botName: v.optional(v.string()),
    transcript: v.optional(v.number()),
  },
  handler: async (ctx, { groupJid, botName, transcript }) => {
    const c = await buildContext(ctx, groupJid, transcript);
    if (!c) return null;

    const name = botName ?? "Finch";
    const coopLines = c.coops.map((coop) => {
      const bits = [
        `${coop.name} (${coop.slug}): ${coop.chickens} ${coop.breed}`,
        `status ${coop.status}`,
        `activity ${coop.activity.toLowerCase()}`,
        coop.carer ? `cared for by ${coop.carer}` : "no carer assigned",
      ];
      if (coop.signs.length) bits.push(`seen today: ${coop.signs.join("; ")}`);
      if (coop.readingsToday === 0) bits.push("no camera readings in the last few hours");
      return `- ${bits.join(" · ")}`;
    });

    const alertLines = c.openAlerts.map(
      (a) =>
        `- [${a.id}] ${a.title} (${a.state}, sent ${a.sentAt}${a.reply ? `, they replied: "${a.reply}"` : ""})`,
    );

    const system = [
      `You are ${name}, the assistant in the WhatsApp group "${c.group.name}"${
        c.farm ? ` for ${c.farm.name}` : ""
      }. The people here are poultry farmers and carers; some read slowly and most are on a phone.`,
      "",
      "How to answer:",
      "- One or two short sentences. Plain words. No lists, no headings, no emoji unless the farmer used one.",
      "- Only state what the data below supports. If it does not cover the question, say so and offer what you do know.",
      "- Describe symptoms, never diagnose and never name a disease. A vet does that.",
      "- Never suggest medication or dosage.",
      "- Name the coop and how many chickens when you can — 'the 6 in New coop', not 'some chickens'.",
      "- If the message is not for you, or adds nothing, reply with exactly SKIP.",
      "- If someone reports something the cameras cannot see, call raise_alert once.",
      "- If someone answers an open alert, call update_alert with their words.",
      "",
      `Right now (${timeLabel(Date.now())}, ${dateKey(Date.now())}), overall status is ${c.status}.`,
      "",
      "Coops this group looks after:",
      ...(coopLines.length ? coopLines : ["- (none linked to this group yet)"]),
      "",
      "Open alerts:",
      ...(alertLines.length ? alertLines : ["- (none)"]),
      "",
      "Use the tools when you need a number that is not above. Do not invent one.",
    ].join("\n");

    return {
      system,
      tools: TOOL_SPECS,
      transcript: c.transcript,
      botEnabled: c.group.botEnabled,
      context: c,
    };
  },
});

/** The prompt for the labelling sweep, plus the batch of messages waiting to be
 *  labelled. Hermes gets asked for strict JSON here rather than prose, so the
 *  worker can post the result straight back to `messages.classifyMany`. */
export const classificationBrief = query({
  args: { groupJid: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { groupJid, limit }) => {
    const rows = await ctx.db
      .query("messages")
      .withIndex("by_group_unclassified", (q) =>
        q.eq("groupJid", groupJid).eq("topic", undefined),
      )
      .order("asc")
      .take(limit ?? 30);
    const pending = rows.map((m) => ({
      id: m._id,
      sender: m.sender,
      senderIsBot: m.senderIsBot,
      text: m.text,
    }));
    if (pending.length === 0) return { pending, system: null, topics: [] };

    const group = await ctx.db
      .query("groups")
      .withIndex("by_jid", (q) => q.eq("jid", groupJid))
      .unique();
    const coops = group
      ? (await Promise.all(group.coopIds.map((id) => ctx.db.get(id)))).flatMap((c) =>
          c ? [c.name] : [],
        )
      : [];

    // Coop names are topics too, so "the Riverside birds are off their feed"
    // files under the coop it is about rather than a generic bucket.
    const topics = [...coops, "Health", "Feeding", "Water", "Vet visit", "Weather", "Other"];

    const system = [
      "You are labelling messages from a poultry farm's WhatsApp group so they can be filed in an app.",
      "",
      "For each message, return its topic and what the person was doing.",
      `Topic must be exactly one of: ${topics.join(", ")}.`,
      "Intent must be exactly one of: question, report, instruction, answer, chitchat.",
      "  question — asking for something they don't know",
      "  report — telling the group what they saw or did",
      "  instruction — asking someone to do something",
      "  answer — replying to a question, including the bot's own replies",
      "  chitchat — greetings, thanks, anything with nothing to act on",
      "",
      'Reply with JSON only, no prose: {"labels":[{"id":"<id>","topic":"<topic>","intent":"<intent>"}]}',
      "Include every message you were given, in the same order.",
    ].join("\n");

    return { system, topics, pending };
  },
});

// ---- Tool dispatch ----------------------------------------------------

/** Read-only tools. Split from the writes so the common case stays a query and
 *  the app can call it without side effects. */
export const readTool = query({
  args: { name: v.string(), args: v.any(), groupJid: v.optional(v.string()) },
  // Annotated because the handler calls other functions through `api`, which
  // TypeScript cannot resolve while still inferring this one.
  handler: async (ctx, { name, args, groupJid }): Promise<unknown> => {
    const input = (args ?? {}) as Record<string, unknown>;

    switch (name) {
      case "farm_overview": {
        const group = groupJid
          ? await ctx.db
              .query("groups")
              .withIndex("by_jid", (q) => q.eq("jid", groupJid))
              .unique()
          : null;
        if (!group) return { error: "This chat is not registered to a group yet." };

        const farm = group.farmId ? await ctx.db.get(group.farmId) : null;
        const coops = [];
        for (const coopId of group.coopIds) {
          const coop = await ctx.db.get(coopId);
          if (!coop) continue;
          const carer = coop.caredForBy ? await ctx.db.get(coop.caredForBy) : null;
          const temp = coop.climate
            ? tempVerdict(coop.climate.tempC, coop.ageDays ?? 90)
            : null;
          coops.push({
            name: coop.name,
            slug: coop.slug,
            breed: coop.breed,
            chickens: coop.chickens,
            status: coop.status,
            note: coop.note,
            carer: carer && "name" in carer ? carer.name : null,
            ...(coop.climate && temp
              ? {
                  roomTempC: coop.climate.tempC,
                  humidityPct: coop.climate.humidityPct,
                  tempVerdict: `${temp.state} — ${temp.note}`,
                  idealTempC: `${temp.min}–${temp.max}`,
                  flockAgeDays: coop.ageDays ?? null,
                }
              : {}),
          });
        }

        return {
          group: group.name,
          farm: farm && "name" in farm ? farm.name : null,
          farmSlug: farm && "slug" in farm ? farm.slug : null,
          coops,
          hint: "Pass a coop's slug to coop_status or coop_history.",
        };
      }

      case "coop_status": {
        const ref = String(input.coop ?? "");
        return (
          (await ctx.runQuery(api.observations.current, { coopRef: slugify(ref) })) ?? {
            error: `I have no coop called "${ref}".`,
          }
        );
      }

      case "farm_summary": {
        const slug = input.farm ? slugify(String(input.farm)) : null;
        if (slug) {
          return (
            (await ctx.runQuery(api.farms.summary, { slug })) ?? {
              error: `I have no farm called "${input.farm}".`,
            }
          );
        }
        // No farm named: summarise the one this group belongs to.
        const group = groupJid
          ? await ctx.db
              .query("groups")
              .withIndex("by_jid", (q) => q.eq("jid", groupJid))
              .unique()
          : null;
        const farm = group?.farmId ? await ctx.db.get(group.farmId) : null;
        if (!farm || !("slug" in farm)) return { error: "This group is not linked to a farm." };
        return await ctx.runQuery(api.farms.summary, { slug: farm.slug });
      }

      case "open_alerts":
        return await ctx.runQuery(api.alerts.open, { groupJid });

      case "who_is": {
        const needle = String(input.name ?? "").toLowerCase();
        const people = await ctx.db.query("people").collect();
        const person = people.find(
          (p) => p.name.toLowerCase().includes(needle) || p.jid === needle,
        );
        if (!person) return { error: `I do not know anyone called "${input.name}".` };
        const coops = (await ctx.db.query("coops").collect()).filter(
          (c) => c.caredForBy === person._id,
        );
        return { name: person.name, role: person.role, coops: coops.map((c) => c.name) };
      }

      case "coop_history": {
        const rows = await ctx.runQuery(api.insights.forCoop, {
          coopRef: slugify(String(input.coop ?? "")),
          days: typeof input.days === "number" ? input.days : 7,
        });
        return rows.map((r) => ({
          date: r.date,
          status: r.status,
          summary: r.summary,
          activity: r.activity.level,
          breakdown: r.breakdown,
        }));
      }

      default:
        return { error: `Unknown tool "${name}".` };
    }
  },
});

/** Tools that change something. Deliberately few, and each one is visible in
 *  the app afterwards — nothing the agent does happens invisibly. */
export const writeTool = mutation({
  args: { name: v.string(), args: v.any(), groupJid: v.optional(v.string()) },
  handler: async (ctx, { name, args, groupJid }) => {
    const input = (args ?? {}) as Record<string, unknown>;

    switch (name) {
      case "raise_alert": {
        const coopRef = input.coop ? slugify(String(input.coop)) : undefined;
        const coop = coopRef ? await resolveCoop(ctx, coopRef) : null;
        const id = await ctx.db.insert("alerts", {
          coopId: coop?._id,
          groupJid,
          status: (input.status as Health) ?? "watch",
          title: String(input.title ?? "Reported in chat"),
          body: input.body ? String(input.body) : undefined,
          sentAt: Date.now(),
          delivered: true, // it was raised in the chat it belongs to
          state: "watching",
        });
        return { ok: true, alertId: id };
      }

      case "update_alert": {
        const alertId = ctx.db.normalizeId("alerts", String(input.alertId ?? ""));
        const target = alertId ? await ctx.db.get(alertId) : null;
        if (!target) return { error: `No alert with id "${input.alertId}".` };
        const states = ["watching", "escalated", "resolved", "dismissed"] as const;
        const state = states.find((s) => s === input.state);
        await ctx.db.patch(target._id, {
          reply: String(input.reply ?? ""),
          ...(state ? { state } : {}),
        });
        return { ok: true };
      }

      default:
        return { error: `Unknown tool "${name}".` };
    }
  },
});

/** One entry point for the worker: routes to the read or the write dispatcher
 *  so the model's tool calls can be forwarded without a lookup table. */
export const runTool = action({
  args: { name: v.string(), args: v.any(), groupJid: v.optional(v.string()) },
  handler: async (ctx, { name, args, groupJid }): Promise<unknown> => {
    if (READ_TOOLS.includes(name)) {
      return await ctx.runQuery(api.agent.readTool, { name, args, groupJid });
    }
    return await ctx.runMutation(api.agent.writeTool, { name, args, groupJid });
  },
});

// ---- Traces -----------------------------------------------------------

/** Record one invocation of the agent — including the ones where it stayed
 *  quiet or failed, which is exactly what you want to see when it misbehaves. */
export const finishRun = mutation({
  args: {
    groupJid: v.string(),
    triggerText: v.string(),
    model: v.string(),
    status: v.union(v.literal("replied"), v.literal("skipped"), v.literal("error")),
    reply: v.optional(v.string()),
    toolCalls: v.optional(v.array(v.object({ tool: v.string(), args: v.string() }))),
    latencyMs: v.optional(v.number()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) =>
    await ctx.db.insert("agentRuns", {
      ...args,
      toolCalls: args.toolCalls ?? [],
      ts: Date.now(),
    }),
});

export const runs = query({
  args: { groupJid: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, { groupJid, limit }) => {
    const rows = groupJid
      ? await ctx.db
          .query("agentRuns")
          .withIndex("by_group", (q) => q.eq("groupJid", groupJid))
          .order("desc")
          .take(limit ?? 25)
      : await ctx.db
          .query("agentRuns")
          .withIndex("by_ts")
          .order("desc")
          .take(limit ?? 25);
    return rows.map((r) => ({ ...r, at: timeLabel(r.ts) }));
  },
});

/** "New coop", "Riverside coop" and "riverside" should all find the same coop. */
function slugify(ref: string): string {
  return ref
    .trim()
    .toLowerCase()
    .replace(/\s+coop$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
