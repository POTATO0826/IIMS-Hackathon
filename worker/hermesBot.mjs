// Hermes ⇄ WhatsApp bridge.
//
// An always-on Node process that links a second WhatsApp number (via Baileys)
// and connects it to the Convex backend:
//
//   • every group message is logged to Convex
//   • when someone asks something, Convex hands back a prompt with the live
//     farm facts already in it, plus the tools Hermes may call
//   • tool calls are forwarded to Convex and the answers fed back to the model
//   • alerts and morning digests queued by Convex get pushed into the group
//
// This file deliberately knows nothing about poultry. All of that lives in
// ../convex/agent.ts, so the prompt can change without touching the bridge.
//
// One-time: `node hermesBot.mjs`, then scan the QR from the 2nd phone's
// WhatsApp → Linked devices. Auth is cached in ./auth so it won't ask again.

import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import qrcode from "qrcode-terminal";
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import "dotenv/config";

const {
  CONVEX_URL,
  HERMES_BASE_URL = "https://openrouter.ai/api/v1",
  HERMES_API_KEY,
  HERMES_MODEL = "nousresearch/hermes-3-llama-3.1-70b",
  BOT_NAME = "Finch",
  PUSH_INTERVAL_MS = "30000",
} = process.env;

if (!CONVEX_URL) throw new Error("Set CONVEX_URL (from `npx convex dev`).");

const convex = new ConvexHttpClient(CONVEX_URL);

// Which groups the bot speaks in is a property of the group in Convex, not of
// this process — flip it from the app with groups:setBotEnabled.
const groupNames = new Map();

/** Run the model with the backend's tools available, resolving each tool call
 *  against Convex until it produces an answer. */
async function askHermes({ system, tools, transcript }, groupJid, trace) {
  if (!HERMES_API_KEY) {
    console.warn("No HERMES_API_KEY set — staying quiet.");
    return null;
  }

  const messages = [
    { role: "system", content: system },
    ...transcript.map((m) => ({
      role: m.senderIsBot ? "assistant" : "user",
      content: m.senderIsBot ? m.text : `${m.sender}: ${m.text}`,
    })),
  ];

  // Two rounds of tools is plenty for "how is X doing?"; the cap is what stops
  // a confused model looping forever on a farmer's phone bill.
  for (let round = 0; round < 3; round++) {
    const res = await fetch(`${HERMES_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${HERMES_API_KEY}`,
      },
      body: JSON.stringify({
        model: HERMES_MODEL,
        messages,
        tools,
        temperature: 0.4,
        max_tokens: 300,
      }),
    });

    if (!res.ok) throw new Error(`Hermes ${res.status}: ${await res.text()}`);

    const choice = (await res.json()).choices?.[0];
    const message = choice?.message;
    if (!message) return null;

    const calls = message.tool_calls ?? [];
    if (calls.length === 0) {
      const text = message.content?.trim();
      return text && text.toUpperCase() !== "SKIP" ? text : null;
    }

    messages.push(message);
    for (const call of calls) {
      let args = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        // A model that emits malformed JSON should be told so, not crashed on.
      }
      trace.push({ tool: call.function.name, args: JSON.stringify(args) });

      let result;
      try {
        result = await convex.action(anyApi.agent.runTool, {
          name: call.function.name,
          args,
          groupJid,
        });
      } catch (e) {
        result = { error: e.message };
      }
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }

  console.warn("Hermes kept calling tools; giving up on this message.");
  return null;
}

/** Worth answering? Only questions, or messages that name the bot. Never
 *  another bot's message — that is how two bots end up talking all night. */
function shouldAnswer(text, senderIsBot) {
  if (senderIsBot) return false;
  const t = text.toLowerCase();
  return t.includes(BOT_NAME.toLowerCase()) || text.trim().endsWith("?");
}

/** Groups from other platforms live in the same `groups` table — Telegram ones
 *  carry a `tg:` prefix and are pushed by telegramOutbox.mjs. Claiming one here
 *  would mark it delivered without anyone having received it. */
const isWhatsApp = (jid) => typeof jid === "string" && jid.endsWith("@g.us");

/** Push anything Convex has queued: alerts raised by the rollup, and the
 *  morning digest. Both are marked delivered only after WhatsApp accepts them,
 *  so a crash mid-send retries rather than drops. */
async function flushOutbox(sock) {
  try {
    for (const alert of await convex.query(anyApi.alerts.pending, {})) {
      if (!isWhatsApp(alert.groupJid)) continue;
      const text = alert.body ? `⚠️ ${alert.title}\n${alert.body}` : `⚠️ ${alert.title}`;
      await sock.sendMessage(alert.groupJid, { text });
      await convex.mutation(anyApi.alerts.markDelivered, { alertId: alert.id });
      console.log("Sent alert:", alert.title);
    }

    for (const digest of await convex.query(anyApi.digests.pending, {})) {
      if (!isWhatsApp(digest.groupJid)) continue;
      await sock.sendMessage(digest.groupJid, { text: digest.text });
      await convex.mutation(anyApi.digests.markDelivered, { digestId: digest.id });
      console.log("Sent digest to", digest.groupName);
    }
  } catch (e) {
    console.error("Outbox flush failed:", e.message);
  }
}

async function handleMessage(sock, msg) {
  const jid = msg.key.remoteJid || "";
  if (!jid.endsWith("@g.us")) return; // groups only

  const text =
    msg.message?.conversation || msg.message?.extendedTextMessage?.text || "";
  if (!text) return;

  const senderIsBot = !!msg.key.fromMe;
  const sender = senderIsBot ? BOT_NAME : msg.pushName || msg.key.participant || "Unknown";

  if (!groupNames.has(jid)) {
    const meta = await sock.groupMetadata(jid).catch(() => null);
    groupNames.set(jid, meta?.subject || jid);
  }
  const groupName = groupNames.get(jid);

  // 1) Record it, always — the transcript is the product, not a side effect.
  await convex
    .mutation(anyApi.messages.log, {
      groupJid: jid,
      groupName,
      sender,
      senderJid: msg.key.participant ?? undefined,
      senderIsBot,
      text,
      ts:
        (msg.messageTimestamp ? Number(msg.messageTimestamp) : Date.now() / 1000) * 1000,
      waId: msg.key.id ?? undefined,
    })
    .catch((e) => console.error("Convex log failed:", e.message));

  if (!shouldAnswer(text, senderIsBot)) return;

  // 2) The backend decides whether this group is one the bot speaks in, and
  //    hands over everything needed to answer.
  const brief = await convex.query(anyApi.agent.brief, { groupJid: jid, botName: BOT_NAME });
  if (!brief || !brief.botEnabled) return;

  const started = Date.now();
  const trace = [];
  try {
    const reply = await askHermes(brief, jid, trace);
    if (!reply) {
      await convex.mutation(anyApi.agent.finishRun, {
        groupJid: jid,
        triggerText: text,
        model: HERMES_MODEL,
        status: "skipped",
        toolCalls: trace,
        latencyMs: Date.now() - started,
      });
      return;
    }

    await sock.sendMessage(jid, { text: reply });
    // The outgoing message comes back through messages.upsert with fromMe set,
    // so it gets logged there — no need to log it twice.

    await convex.mutation(anyApi.qa.record, {
      groupJid: jid,
      askerName: sender,
      question: text,
      reply,
    });
    await convex.mutation(anyApi.agent.finishRun, {
      groupJid: jid,
      triggerText: text,
      model: HERMES_MODEL,
      status: "replied",
      reply,
      toolCalls: trace,
      latencyMs: Date.now() - started,
    });
    console.log(`${sender}: ${text}\n${BOT_NAME}: ${reply}\n`);
  } catch (e) {
    console.error("Reply failed:", e.message);
    await convex
      .mutation(anyApi.agent.finishRun, {
        groupJid: jid,
        triggerText: text,
        model: HERMES_MODEL,
        status: "error",
        toolCalls: trace,
        error: e.message,
        latencyMs: Date.now() - started,
      })
      .catch(() => {});
  }
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState("./auth");
  const sock = makeWASocket({ auth: state, printQRInTerminal: false });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log("Scan this QR with the 2nd phone (WhatsApp → Linked devices):");
      qrcode.generate(qr, { small: true });
    }
    if (connection === "close") {
      const code = new Boom(lastDisconnect?.error)?.output?.statusCode;
      const loggedOut = code === DisconnectReason.loggedOut;
      console.log("Connection closed.", loggedOut ? "Logged out." : "Reconnecting…");
      if (!loggedOut) start();
    } else if (connection === "open") {
      console.log(`${BOT_NAME} connected. Groups are enabled from the app.`);
      flushOutbox(sock);
      setInterval(() => flushOutbox(sock), Number(PUSH_INTERVAL_MS));
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      await handleMessage(sock, msg).catch((e) =>
        console.error("Message handling failed:", e.message),
      );
    }
  });
}

start().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
