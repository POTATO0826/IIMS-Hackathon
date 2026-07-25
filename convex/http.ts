// HTTP surface, for the things that cannot hold a Convex client:
//
//   • the Python detector, posting what the cameras saw
//   • any agent runtime that speaks HTTP rather than Convex
//
// The worker in ../worker uses the Convex client directly and does not need
// these. Everything here is behind a shared secret: set it once with
// `npx convex env set INGEST_SECRET <a-long-random-string>` and send it as an
// `x-api-key` header. Until it is set, these routes refuse to run — an open
// write endpoint on a public URL is not a thing to leave lying around.

import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api, internal } from "./_generated/api";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/** Convex wraps thrown errors with "Uncaught Error:" and a stack. Callers only
 *  need the sentence — the stack is in the deployment logs. */
function message(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return raw.split("\n")[0]!.replace(/^Uncaught (Convex)?Error:\s*/, "").trim();
}

/** Returns a Response when the caller should be turned away, null when fine. */
function reject(request: Request): Response | null {
  const secret = process.env.INGEST_SECRET;
  if (!secret) {
    return json(
      { error: "INGEST_SECRET is not set on this deployment; HTTP routes are disabled." },
      503,
    );
  }
  if (request.headers.get("x-api-key") !== secret) {
    return json({ error: "Bad or missing x-api-key." }, 401);
  }
  return null;
}

const http = httpRouter();

http.route({
  path: "/health",
  method: "GET",
  handler: httpAction(async () => json({ ok: true, service: "finchpoint" })),
});

// The detector posts here. One reading or many:
//   { "readings": [ { coopRef, ts, counts:{chickens,atFeeder,atDrinker},
//                     activity, signs:[{label,count}] } ] }
http.route({
  path: "/observations",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const denied = reject(request);
    if (denied) return denied;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Body must be JSON." }, 400);
    }

    const payload = body as { readings?: unknown[] };
    const readings = Array.isArray(payload.readings) ? payload.readings : [body];
    try {
      const result = await ctx.runMutation(api.observations.recordBatch, {
        readings: readings as never,
      });
      return json(result);
    } catch (e) {
      return json({ error: message(e) }, 400);
    }
  }),
});

// Log a WhatsApp message from a webhook-style provider (Twilio, Cloud API)
// instead of the Baileys worker.
http.route({
  path: "/messages",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const denied = reject(request);
    if (denied) return denied;
    try {
      const body = (await request.json()) as Record<string, unknown>;
      const kinds = ["chat", "answer", "alert", "digest"] as const;
      const kind = kinds.find((k) => k === body.kind);
      const id = await ctx.runMutation(api.messages.log, {
        groupJid: String(body.groupJid ?? ""),
        groupName: String(body.groupName ?? body.groupJid ?? ""),
        sender: String(body.sender ?? "Unknown"),
        senderJid: body.senderJid ? String(body.senderJid) : undefined,
        senderIsBot: Boolean(body.senderIsBot),
        text: String(body.text ?? ""),
        ts: typeof body.ts === "number" ? body.ts : Date.now(),
        kind,
        waId: body.waId ? String(body.waId) : undefined,
      });
      return json({ ok: true, id });
    } catch (e) {
      return json({ error: message(e) }, 400);
    }
  }),
});

// The Hermes gateway hook posts one Telegram turn here — the message it saw and
// the reply it gave. See ./telegram.ts for why this is a push rather than a
// second reader.
http.route({
  path: "/telegram/ingest",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const denied = reject(request);
    if (denied) return denied;

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "Body must be JSON." }, 400);
    }

    const str = (key: string): string | undefined => {
      const value = body[key];
      return typeof value === "string" && value.length > 0 ? value : undefined;
    };
    const num = (key: string): number | undefined =>
      typeof body[key] === "number" ? (body[key] as number) : undefined;

    const chatId = str("chatId");
    const text = str("text");
    const eventId = str("eventId");
    if (!chatId || !text || !eventId) {
      return json({ error: "chatId, text and eventId are required." }, 400);
    }

    try {
      const result = await ctx.runMutation(internal.telegram.ingest, {
        chatId,
        chatName: str("chatName") ?? chatId,
        sender: str("sender") ?? "Unknown",
        senderId: str("senderId"),
        text,
        reply: str("reply"),
        model: str("model"),
        latencyMs: num("latencyMs"),
        error: str("error"),
        eventId,
        botName: str("botName"),
        ts: num("ts"),
      });
      return json({ ok: true, ...result });
    } catch (e) {
      return json({ error: message(e) }, 400);
    }
  }),
});

// The prompt + tool specs + transcript for one group: GET /agent/brief?groupJid=…
http.route({
  path: "/agent/brief",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const denied = reject(request);
    if (denied) return denied;

    const groupJid = new URL(request.url).searchParams.get("groupJid");
    if (!groupJid) return json({ error: "Pass ?groupJid=…" }, 400);

    const brief = await ctx.runQuery(api.agent.brief, {
      groupJid,
      botName: process.env.BOT_NAME ?? undefined,
    });
    return brief ? json(brief) : json({ error: `No group "${groupJid}".` }, 404);
  }),
});

// Run one tool call: { "name": "coop_status", "args": { "coop": "riverside" } }
http.route({
  path: "/agent/tool",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const denied = reject(request);
    if (denied) return denied;
    try {
      const body = (await request.json()) as {
        name?: string;
        args?: unknown;
        groupJid?: string;
      };
      if (!body.name) return json({ error: "Pass a tool name." }, 400);
      const result = await ctx.runAction(api.agent.runTool, {
        name: body.name,
        args: body.args ?? {},
        groupJid: body.groupJid,
      });
      return json({ result });
    } catch (e) {
      return json({ error: message(e) }, 400);
    }
  }),
});

export default http;
