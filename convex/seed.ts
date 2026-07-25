// Fills an empty deployment with the demo farm: two farms, six people, five
// coops, three WhatsApp groups, half a day of camera readings, and the chat
// history that goes with them. Rolls the readings up afterwards, so the
// Insights tab and Hermes both have something real to work from.
//
//   npx convex run seed:run          # wipe and reseed
//   npx convex run seed:run '{"wipe": false}'
//
// Safe to re-run. Not wired to any cron — it is only ever called by hand.

import { internal } from "./_generated/api";
import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { dateKey, initialsOf } from "./lib";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

const TABLES = [
  "observations",
  "insights",
  "digests",
  "messages",
  "qa",
  "alerts",
  "agentRuns",
  "coops",
  "groups",
  "people",
  "farms",
] as const;

const HOUR = 60 * 60 * 1000;

export const run = mutation({
  args: { wipe: v.optional(v.boolean()) },
  handler: async (ctx, { wipe }) => {
    if (wipe !== false) {
      for (const table of TABLES) {
        for (const doc of await ctx.db.query(table).collect()) {
          await ctx.db.delete(doc._id);
        }
      }
    }

    // ---- Farms and people ----
    const chitwan = await ctx.db.insert("farms", {
      slug: "chitwan",
      name: "Chitwan farm",
      active: true,
    });
    const pokhara = await ctx.db.insert("farms", {
      slug: "pokhara",
      name: "Pokhara farm",
      active: false,
    });

    const person = async (
      name: string,
      role: "owner" | "carer" | "vet",
      color: string,
      farmId?: Id<"farms">,
    ) =>
      await ctx.db.insert("people", {
        name,
        role,
        color,
        initials: initialsOf(name),
        farmId,
      });

    const sita = await person("Sita", "owner", "oklch(0.5 0.09 160)", chitwan);
    const ramesh = await person("Ramesh", "carer", "oklch(0.55 0.11 30)", chitwan);
    const bikash = await person("Bikash", "carer", "oklch(0.55 0.1 250)", chitwan);
    const hari = await person("Hari", "carer", "oklch(0.5 0.08 300)", pokhara);
    const gita = await person("Gita", "carer", "oklch(0.55 0.09 160)", pokhara);
    await person("Dr. Anita", "vet", "oklch(0.5 0.08 300)");

    // ---- Coops ----
    const coop = async (
      slug: string,
      farmId: Id<"farms">,
      name: string,
      breed: string,
      chickens: number,
      caredForBy: Id<"people">,
      map: { x: number; y: number },
      // Flock age sets the comfortable temperature band; the sensor reading is
      // what the morning check-up compares against it.
      climate?: { ageDays: number; tempC: number; humidityPct: number },
    ) =>
      await ctx.db.insert("coops", {
        slug,
        farmId,
        name,
        breed,
        chickens,
        caredForBy,
        map,
        status: "healthy",
        note: "No camera readings yet",
        cameraOn: true,
        ...(climate
          ? {
              ageDays: climate.ageDays,
              climate: { tempC: climate.tempC, humidityPct: climate.humidityPct },
            }
          : {}),
      });

    // Climate matches src/data.ts, so the app's environment panel and the
    // morning check-up quote the same reading.
    const newCoop = await coop("new", chitwan, "New coop", "Kadaknath", 12, ramesh, { x: 26, y: 30 }, { ageDays: 45, tempC: 14, humidityPct: 72 });
    const riverside = await coop("riverside", chitwan, "Riverside coop", "Giriraja", 18, bikash, { x: 68, y: 48 }, { ageDays: 60, tempC: 22, humidityPct: 60 });
    const home = await coop("home", chitwan, "Home coop", "Sakini (local)", 24, sita, { x: 44, y: 74 }, { ageDays: 90, tempC: 23, humidityPct: 55 });
    const lakeside = await coop("lakeside", pokhara, "Lakeside coop", "Broiler", 16, hari, { x: 35, y: 40 }, { ageDays: 35, tempC: 26, humidityPct: 58 });
    const hillside = await coop("hillside", pokhara, "Hillside coop", "Aseel", 14, gita, { x: 62, y: 62 }, { ageDays: 120, tempC: 21, humidityPct: 63 });

    // ---- WhatsApp groups ----
    // Placeholder JIDs. Replace with the real ones (groups:upsert, or just let
    // the worker register them the first time it sees a message).
    const chitwanGroup = await ctx.db.insert("groups", {
      jid: "120363000000000001@g.us",
      name: "Chitwan farm group",
      farmId: chitwan,
      coopIds: [newCoop, riverside, home],
      botEnabled: true,
      initials: "CF",
      color: "oklch(0.55 0.11 30)",
    });
    const pokharaGroup = await ctx.db.insert("groups", {
      jid: "120363000000000002@g.us",
      name: "Pokhara farm group",
      farmId: pokhara,
      coopIds: [lakeside, hillside],
      botEnabled: true,
      initials: "PF",
      color: "oklch(0.55 0.1 250)",
    });
    const vetGroup = await ctx.db.insert("groups", {
      jid: "120363000000000003@g.us",
      name: "Vet & health group",
      farmId: chitwan,
      coopIds: [newCoop],
      botEnabled: true,
      initials: "VH",
      color: "oklch(0.5 0.08 300)",
    });

    // ---- Camera readings ----
    // Twelve hours at half-hour windows, shaped so each coop lands on the
    // status the demo wants: New coop sick, Riverside off its feed, the rest
    // fine. The status itself is derived, never set here.
    const now = Date.now();
    const shapes: {
      coopId: Id<"coops">;
      chickens: number;
      activity: number;
      feedShare: number;
      signs?: { label: string; count: number }[];
    }[] = [
      {
        coopId: newCoop,
        chickens: 12,
        activity: 0.18,
        feedShare: 0.06,
        signs: [
          { label: "eye_half", count: 6 },
          { label: "eye_closed", count: 4 },
          { label: "puffed", count: 6 },
        ],
      },
      { coopId: riverside, chickens: 18, activity: 0.62, feedShare: 0.11, signs: [{ label: "beak_open", count: 4 }] },
      { coopId: home, chickens: 24, activity: 0.82, feedShare: 0.3 },
      { coopId: lakeside, chickens: 16, activity: 0.74, feedShare: 0.28 },
      { coopId: hillside, chickens: 14, activity: 0.7, feedShare: 0.26 },
    ];

    let seed = 42;
    const jitter = (spread: number) => {
      // Deterministic wobble, so a reseed produces the same demo every time.
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return ((seed / 2147483648) * 2 - 1) * spread;
    };

    for (const shape of shapes) {
      for (let i = 24; i >= 0; i--) {
        const ts = now - i * (HOUR / 2);
        const activity = Math.min(1, Math.max(0, shape.activity + jitter(0.08)));
        const seen = Math.max(0, Math.round(shape.chickens + jitter(1.5)));
        await ctx.db.insert("observations", {
          coopId: shape.coopId,
          ts,
          source: "detector",
          activity,
          counts: {
            chickens: seen,
            atFeeder: Math.round(seen * Math.max(0, shape.feedShare + jitter(0.04))),
            atDrinker: Math.round(seen * Math.max(0, shape.feedShare * 0.6 + jitter(0.03))),
          },
          signs: (shape.signs ?? []).map((s) => ({
            label: s.label,
            count: Math.max(0, Math.round(s.count + jitter(1))),
          })),
          confidence: 0.86,
        });
      }
    }

    // Let the shared code decide each coop's status and note from what was
    // just written, rather than asserting them here — if that logic is wrong,
    // the demo should show it.
    for (const { coopId } of shapes) {
      await ctx.runMutation(internal.observations.refresh, { coopId });
    }
    await ctx.runMutation(internal.observations.rollupAll, {});

    // ---- Alerts ----
    await ctx.db.insert("alerts", {
      coopId: newCoop,
      groupJid: "120363000000000001@g.us",
      status: "care",
      title: "Sharp eating drop · New coop",
      body: "6 of 12 barely at the feeders for two days, several sitting still.",
      sentAt: now - 26 * HOUR,
      delivered: true,
      state: "escalated",
      reply: "Please call the vet",
    });
    await ctx.db.insert("alerts", {
      coopId: riverside,
      groupJid: "120363000000000001@g.us",
      status: "watch",
      title: "Eating below usual · Riverside coop",
      body: "4 of 18 eating less since Tuesday.",
      sentAt: now - 3 * HOUR,
      delivered: true,
      state: "watching",
      reply: "Some are slow to feed",
    });
    await ctx.db.insert("alerts", {
      coopId: home,
      groupJid: "120363000000000001@g.us",
      status: "healthy",
      title: "Water running low · Home coop",
      body: "Drinker use dropped off in the afternoon.",
      sentAt: now - 27 * HOUR,
      delivered: true,
      state: "resolved",
      reply: "Refilled it",
    });

    // ---- Chat history ----
    const chat = async (
      groupId: Id<"groups">,
      sender: string,
      senderIsBot: boolean,
      text: string,
      minutesAgo: number,
    ) => {
      const group = (await ctx.db.get(groupId))!;
      return await ctx.db.insert("messages", {
        groupJid: group.jid,
        groupName: group.name,
        sender,
        senderIsBot,
        text,
        ts: now - minutesAgo * 60_000,
        kind: senderIsBot ? "answer" : "chat",
      });
    };

    await chat(chitwanGroup, "Ramesh", false, "Some of the new coop birds are just sitting there", 190);
    await chat(chitwanGroup, "Finch", true, "6 of the 12 in New coop have barely been at the feeders for two days, and several are sitting still with puffed feathers. Worth showing a vet.", 188);
    const q1 = await chat(chitwanGroup, "Ramesh", false, "Is it serious?", 186);
    const a1 = await chat(chitwanGroup, "Finch", true, "It may be. Those 6 have also eaten less for two days. Keep them warm tonight and reply here if it gets worse.", 185);
    const q2 = await chat(chitwanGroup, "Ramesh", false, "What are puffed feathers?", 184);
    const a2 = await chat(chitwanGroup, "Finch", true, "When a chicken fluffs its feathers to trap warmth. It often means it feels cold or unwell, especially if it sits still.", 183);
    const q3 = await chat(chitwanGroup, "Bikash", false, "Should I refill the Riverside feeders?", 100);
    const a3 = await chat(chitwanGroup, "Finch", true, "Yes please. 4 of the 18 have eaten less since Tuesday — fresh feed and water will help.", 99);

    const q4 = await chat(pokharaGroup, "Gita", false, "Is the water enough for today?", 320);
    const a4 = await chat(pokharaGroup, "Finch", true, "Yes, both coops are topped up. Next refill suggested tomorrow morning.", 319);

    const q5 = await chat(vetGroup, "Dr. Anita", false, "Any discharge or unusual droppings?", 60);
    const a5 = await chat(vetGroup, "Finch", true, "None reported by the carer. What the camera sees is puffed feathers, sitting still, and low feeding for 2 days.", 59);

    const pair = async (
      groupId: Id<"groups">,
      askerName: string,
      question: string,
      reply: string,
      topic: string,
      minutesAgo: number,
      questionMessageId: Id<"messages">,
      answerMessageId: Id<"messages">,
    ) => {
      const group = (await ctx.db.get(groupId))!;
      const asker = (await ctx.db.query("people").collect()).find((p) => p.name === askerName);
      await ctx.db.insert("qa", {
        groupJid: group.jid,
        askerName,
        askerInitials: asker?.initials ?? initialsOf(askerName),
        askerColor: asker?.color ?? "oklch(0.55 0.1 250)",
        question,
        reply,
        topic,
        ts: now - minutesAgo * 60_000,
        questionMessageId,
        answerMessageId,
      });
    };

    await pair(chitwanGroup, "Ramesh", "Is it serious?", "It may be. Those 6 have also eaten less for two days. Keep them warm tonight and reply here if it gets worse.", "New coop", 186, q1, a1);
    await pair(chitwanGroup, "Ramesh", "What are puffed feathers?", "When a chicken fluffs its feathers to trap warmth. It often means it feels cold or unwell, especially if it sits still.", "Health", 184, q2, a2);
    await pair(chitwanGroup, "Bikash", "Should I refill the Riverside feeders?", "Yes please. 4 of the 18 have eaten less since Tuesday — fresh feed and water will help.", "Riverside coop", 100, q3, a3);
    await pair(pokharaGroup, "Gita", "Is the water enough for today?", "Yes, both coops are topped up. Next refill suggested tomorrow morning.", "Water", 320, q4, a4);
    await pair(vetGroup, "Dr. Anita", "Any discharge or unusual droppings?", "None reported by the carer. What the camera sees is puffed feathers, sitting still, and low feeding for 2 days.", "New coop", 60, q5, a5);

    // ---- Today's digests ----
    for (const groupId of [chitwanGroup, pokharaGroup, vetGroup]) {
      await ctx.runMutation(internal.digests.build, { groupId });
    }

    return {
      date: dateKey(now),
      farms: 2,
      coops: shapes.length,
      groups: 3,
      observations: shapes.length * 25,
    };
  },
});

/** Empty every table. Separate from `run` so wiping is always deliberate. */
export const wipe = mutation({
  args: { confirm: v.string() },
  handler: async (ctx: MutationCtx, { confirm }) => {
    if (confirm !== "yes") throw new Error('Pass {"confirm": "yes"} to wipe.');
    let deleted = 0;
    for (const table of TABLES) {
      for (const doc of await ctx.db.query(table).collect()) {
        await ctx.db.delete(doc._id);
        deleted++;
      }
    }
    return { deleted };
  },
});
