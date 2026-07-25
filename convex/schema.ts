import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// The Finchpoint backend. Three concerns live here:
//
//   1. The farm itself — farms, coops, people. Slow-moving reference data.
//   2. What the cameras see — observations from the detector, rolled up into a
//      daily insight per coop and a digest per WhatsApp group.
//   3. The conversation — every WhatsApp message that flows through a watched
//      group, the question/answer pairs Hermes produced, and a trace of each
//      agent run.
//
// Hermes reads (2) and (3) to answer questions, and writes back into (3).

/** Health of a coop or a single alert. "neutral" only ever applies to alerts. */
export const healthStatus = v.union(
  v.literal("healthy"),
  v.literal("watch"),
  v.literal("care"),
);

/** Direction a metric moved, for the insight cards. */
export const trend = v.union(v.literal("good"), v.literal("watch"), v.literal("bad"));

export default defineSchema({
  // ---- 1. The farm ----------------------------------------------------

  farms: defineTable({
    slug: v.string(), // stable id used by the UI, e.g. "chitwan"
    name: v.string(),
    active: v.boolean(),
  }).index("by_slug", ["slug"]),

  coops: defineTable({
    slug: v.string(), // e.g. "riverside"
    farmId: v.id("farms"),
    name: v.string(),
    breed: v.string(),
    chickens: v.number(),
    status: healthStatus,
    note: v.string(), // one-line summary shown on the coop card
    cameraOn: v.boolean(),
    caredForBy: v.optional(v.id("people")),
    /** How old the flock is, in days. Sets the comfortable temperature band —
     *  chicks want it far warmer than grown birds. */
    ageDays: v.optional(v.number()),
    /** Latest reading from the coop sensor. Optional so a coop registered from
     *  a chat message before anyone fits a sensor still saves. */
    climate: v.optional(
      v.object({ tempC: v.number(), humidityPct: v.number() }),
    ),
    /** Position on the 2D farm map, as a percentage of the plot (0–100). */
    map: v.object({ x: v.number(), y: v.number() }),
  })
    .index("by_slug", ["slug"])
    .index("by_farm", ["farmId"]),

  people: defineTable({
    name: v.string(),
    role: v.union(v.literal("owner"), v.literal("carer"), v.literal("vet")),
    /** WhatsApp JID, e.g. "9779800000000@s.whatsapp.net". Links a chat sender
     *  to a known person so Hermes knows who it is talking to. */
    jid: v.optional(v.string()),
    initials: v.string(),
    color: v.string(), // oklch(...) used by the UI avatars
    farmId: v.optional(v.id("farms")),
  })
    .index("by_jid", ["jid"])
    .index("by_farm", ["farmId"]),

  // ---- 2. What the cameras see ---------------------------------------

  // One row per analysed frame-window from the detector. The Python side posts
  // these to /observations; everything Hermes says about behaviour is derived
  // from them, so keep them raw-ish and let the rollups interpret.
  observations: defineTable({
    coopId: v.id("coops"),
    ts: v.number(), // epoch ms
    source: v.union(
      v.literal("detector"), // flock model: chicken / feeder / drinker
      v.literal("clinical"), // close-up model: eye / beak / comb states
      v.literal("manual"), // a carer reported it in chat
    ),
    counts: v.object({
      chickens: v.number(),
      atFeeder: v.number(),
      atDrinker: v.number(),
    }),
    /** 0–1 movement level across the window. */
    activity: v.number(),
    /** Clinical signs seen in this window, e.g. { label: "comb_pale", count: 2 }.
     *  Label names match the training protocol's class names. */
    signs: v.array(v.object({ label: v.string(), count: v.number() })),
    /** Optional pointer back to the frame the reading came from. */
    frameUrl: v.optional(v.string()),
    confidence: v.optional(v.number()),
  })
    .index("by_coop", ["coopId", "ts"])
    .index("by_ts", ["ts"]),

  // The daily per-coop read, one row per coop per day. Written by the rollup,
  // read by the Insights tab and by Hermes when asked "how is X doing?".
  insights: defineTable({
    coopId: v.id("coops"),
    date: v.string(), // "2026-07-24", local farm date
    status: healthStatus,
    headline: v.string(), // "Needs attention"
    chickens: v.number(),
    breakdown: v.object({ healthy: v.number(), watch: v.number(), care: v.number() }),
    activity: v.object({ level: v.string(), bars: v.array(v.number()) }),
    care: v.object({ text: v.string(), trend }),
    behaviour: v.object({ text: v.string(), trend }),
    feeding: v.object({ text: v.string(), trend }),
    environment: v.object({ text: v.string(), trend }),
    summary: v.string(),
    sentAt: v.optional(v.number()), // when it went out to WhatsApp
  })
    .index("by_coop_date", ["coopId", "date"])
    .index("by_date", ["date"]),

  // The morning summary posted into one group, scoped to that group's coops.
  digests: defineTable({
    groupId: v.id("groups"),
    date: v.string(),
    status: healthStatus,
    lines: v.array(v.string()),
    sentAt: v.optional(v.number()),
    delivered: v.boolean(),
  })
    .index("by_group_date", ["groupId", "date"])
    .index("by_date", ["date"]),

  // ---- 3. The conversation -------------------------------------------

  groups: defineTable({
    jid: v.string(), // WhatsApp group JID, e.g. "1203...@g.us"
    name: v.string(),
    farmId: v.optional(v.id("farms")),
    /** Coops this group is responsible for — scopes digests and answers. */
    coopIds: v.array(v.id("coops")),
    /** False = Hermes logs the group but never speaks in it. */
    botEnabled: v.boolean(),
    initials: v.string(),
    color: v.string(),
  }).index("by_jid", ["jid"]),

  // Every message in a watched group, from people and from the bot alike, so
  // the app can replay the full transcript.
  messages: defineTable({
    groupJid: v.string(),
    groupName: v.string(),
    sender: v.string(), // display name, or the JID when unknown
    senderJid: v.optional(v.string()),
    senderIsBot: v.boolean(),
    text: v.string(),
    ts: v.number(), // epoch ms, from WhatsApp when available
    /** What produced this message: ordinary chat, or something Hermes sent. */
    kind: v.optional(
      v.union(
        v.literal("chat"),
        v.literal("answer"),
        v.literal("alert"),
        v.literal("digest"),
      ),
    ),
    /** WhatsApp's own message id, when the worker has it — lets us dedupe. */
    waId: v.optional(v.string()),
    /** Filled in by Hermes after the fact: what this message was about, and
     *  what the person was doing. Absent until it has been classified, which
     *  is what `messages.unclassified` looks for. */
    topic: v.optional(v.string()), // "New coop", "Feeding", "Vet visit"
    intent: v.optional(
      v.union(
        v.literal("question"), // asking something
        v.literal("report"), // telling us what they saw
        v.literal("instruction"), // telling someone to do something
        v.literal("answer"), // responding to the bot or each other
        v.literal("chitchat"), // social, nothing to act on
      ),
    ),
  })
    .index("by_group", ["groupJid", "ts"])
    .index("by_wa_id", ["waId"])
    .index("by_group_topic", ["groupJid", "topic"])
    .index("by_group_unclassified", ["groupJid", "topic", "ts"]),

  // A detected question paired with Hermes' reply. The Messages tab renders
  // these rather than the raw transcript.
  qa: defineTable({
    groupJid: v.string(),
    questionMessageId: v.optional(v.id("messages")),
    answerMessageId: v.optional(v.id("messages")),
    askerName: v.string(),
    askerInitials: v.string(),
    askerColor: v.string(),
    question: v.string(),
    reply: v.string(),
    topic: v.string(), // "New coop", "Health", "Vet visit"
    ts: v.number(),
  }).index("by_group", ["groupJid", "ts"]),

  // Everything Hermes pushed into WhatsApp unprompted, and what came back.
  alerts: defineTable({
    coopId: v.optional(v.id("coops")),
    groupJid: v.optional(v.string()),
    status: v.union(healthStatus, v.literal("neutral")),
    title: v.string(),
    body: v.optional(v.string()),
    /** When it was raised. `delivered` says whether it has reached WhatsApp —
     *  the worker polls for undelivered ones and pushes them. */
    sentAt: v.number(),
    delivered: v.boolean(),
    state: v.union(
      v.literal("watching"),
      v.literal("escalated"),
      v.literal("resolved"),
      v.literal("dismissed"),
    ),
    reply: v.optional(v.string()), // the carer's response, in their words
    /** Set when the alert was raised off a specific reading. */
    observationId: v.optional(v.id("observations")),
  })
    .index("by_sent", ["sentAt"])
    .index("by_coop", ["coopId", "sentAt"])
    .index("by_delivered", ["delivered", "sentAt"])
    .index("by_state", ["state", "sentAt"]),

  // One row per time Hermes was invoked. Kept so a failed or skipped reply is
  // visible instead of silent, and so the demo can show its working.
  agentRuns: defineTable({
    groupJid: v.string(),
    triggerMessageId: v.optional(v.id("messages")),
    triggerText: v.string(),
    model: v.string(),
    status: v.union(
      v.literal("replied"),
      v.literal("skipped"),
      v.literal("error"),
    ),
    reply: v.optional(v.string()),
    /** Backend functions the agent called while composing the reply. */
    toolCalls: v.array(v.object({ tool: v.string(), args: v.string() })),
    latencyMs: v.optional(v.number()),
    error: v.optional(v.string()),
    ts: v.number(),
  })
    .index("by_group", ["groupJid", "ts"])
    .index("by_ts", ["ts"]),
});
