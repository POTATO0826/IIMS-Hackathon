// FinchPoint → Telegram outbox.
//
// The counterpart to the Hermes gateway hook. Inbound Telegram messages reach
// Convex through that hook (see ../convex/telegram.ts); this process handles
// the other direction — the morning check-up digest and any alert the rollup
// raised — by polling Convex and pushing what is queued.
//
// Why a separate process rather than letting Hermes do it: Hermes can only say
// what a language model invents at the moment a cron fires. The digest is built
// from the actual camera rollups, is the same text the app shows on the Digest
// view, and is marked delivered only once Telegram has accepted it — so a crash
// mid-send retries instead of silently dropping the farmer's morning message.
//
// Sharing the bot token with the Hermes gateway is safe. Telegram only
// serialises `getUpdates`, which the gateway owns; `sendMessage` is an ordinary
// request that any number of processes may make with the same token.
//
//   node telegramOutbox.mjs

import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import { frameOfTheDay } from "./coopFrames.mjs";
import { annotateFrame, describeFrame } from "./annotate.mjs";
import "dotenv/config";

const {
  CONVEX_URL,
  TELEGRAM_BOT_TOKEN,
  BOT_NAME = "Finch",
  PUSH_INTERVAL_MS = "30000",
} = process.env;

if (!CONVEX_URL) throw new Error("Set CONVEX_URL (from `npx convex dev`).");
if (!TELEGRAM_BOT_TOKEN) {
  throw new Error(
    "Set TELEGRAM_BOT_TOKEN — the same token the Hermes gateway uses " +
      "(it is in ~/.hermes/.env).",
  );
}

const convex = new ConvexHttpClient(CONVEX_URL);
const API = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;

/** Groups carry a `tg:` prefix on their JID so one `groups` table can hold both
 *  platforms. Anything without it belongs to the WhatsApp worker. */
const chatIdOf = (jid) =>
  typeof jid === "string" && jid.startsWith("tg:") ? jid.slice(3) : null;

async function sendMessage(chatId, text) {
  const res = await fetch(`${API}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // No parse_mode: coop names and a vet's notes are not Markdown, and an
    // unescaped underscore would otherwise cost us the whole message.
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) {
    throw new Error(
      `Telegram ${res.status}: ${body.description ?? "unknown error"}`,
    );
  }
  return body.result;
}

// A photo caption cannot exceed this, so a long check-up is sent as its own
// message with the picture following rather than being truncated.
const CAPTION_LIMIT = 1024;

/** Post an image buffer as a native photo. multipart/form-data, because Telegram
 *  only accepts a file upload that way — a JSON body can carry a URL or a
 *  previously uploaded file_id, neither of which we have for a rendered frame. */
async function sendPhoto(chatId, jpeg, caption, filename = "coop.jpg") {
  const form = new FormData();
  form.append("chat_id", chatId);
  if (caption) form.append("caption", caption);
  form.append("photo", new Blob([jpeg], { type: "image/jpeg" }), filename);

  const res = await fetch(`${API}/sendPhoto`, { method: "POST", body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) {
    throw new Error(
      `Telegram sendPhoto ${res.status}: ${body.description ?? "unknown error"}`,
    );
  }
  return body.result;
}

// Alerts carry no group name — resolve it once per chat so pushed messages sit
// in the transcript looking like every other message.
const groupNames = new Map();

async function groupNameOf(chatId) {
  const jid = `tg:${chatId}`;
  if (!groupNames.has(jid)) {
    const group = await convex.query(anyApi.groups.byJid, { jid }).catch(() => null);
    groupNames.set(jid, group?.name ?? jid);
  }
  return groupNames.get(jid);
}

/** Telegram does not echo a bot's own sends back to it, so anything we push has
 *  to be written to the transcript here or the app would show a gap. */
async function record(chatId, groupName, text, kind, messageId) {
  await convex
    .mutation(anyApi.messages.log, {
      groupJid: `tg:${chatId}`,
      groupName: groupName || (await groupNameOf(chatId)),
      sender: BOT_NAME,
      senderIsBot: true,
      text,
      ts: Date.now(),
      kind,
      waId: messageId ? `tg:${chatId}:${messageId}` : undefined,
    })
    .catch((e) => console.error("Transcript write failed:", e.message));
}

/** Push everything Convex has queued for a Telegram chat. Marked delivered only
 *  after Telegram accepts it, so a failure retries on the next tick. */
async function flush() {
  try {
    for (const alert of await convex.query(anyApi.alerts.pending, {})) {
      const chatId = chatIdOf(alert.groupJid);
      if (!chatId) continue; // a WhatsApp alert — not ours to send

      const text = alert.body
        ? `⚠️ ${alert.title}\n${alert.body}`
        : `⚠️ ${alert.title}`;
      const sent = await sendMessage(chatId, text);
      await convex.mutation(anyApi.alerts.markDelivered, { alertId: alert.id });
      await record(chatId, "", text, "alert", sent?.message_id);
      console.log("Sent alert:", alert.title);
    }

    for (const digest of await convex.query(anyApi.digests.pending, {})) {
      const chatId = chatIdOf(digest.groupJid);
      if (!chatId) continue;

      // Attach the camera frame for the coop the check-up is about — seeing the
      // chickens is the point of a camera, and it lands as one notification when
      // the text fits in a caption.
      const frame = digest.focusCoop ? frameOfTheDay(digest.focusCoop.slug) : null;
      // Boxes are drawn onto the frame, so the morning picture shows which
      // chickens the check-up is talking about, not just that there are some.
      const jpeg = frame
        ? await annotateFrame(frame.path, frame.boxes, describeFrame(frame.boxes))
        : null;
      const filename = frame ? `${digest.focusCoop.slug}-${frame.id}.jpg` : undefined;
      let sent;

      if (jpeg && digest.text.length <= CAPTION_LIMIT) {
        sent = await sendPhoto(chatId, jpeg, digest.text, filename);
      } else {
        sent = await sendMessage(chatId, digest.text);
        if (jpeg) {
          await sendPhoto(
            chatId,
            jpeg,
            `${digest.focusCoop.name} — ${describeFrame(frame.boxes)}`,
            filename,
          );
        }
      }

      await convex.mutation(anyApi.digests.markDelivered, {
        digestId: digest.id,
      });
      await record(chatId, digest.groupName, digest.text, "digest", sent?.message_id);
      console.log(
        `Sent daily check-up to ${digest.groupName}` +
          (frame ? ` with ${digest.focusCoop.name} frame (${frame.birds} chickens)` : ""),
      );
    }
  } catch (e) {
    console.error("Outbox flush failed:", e.message);
  }
}

const me = await fetch(`${API}/getMe`).then((r) => r.json());
if (!me.ok) throw new Error(`Bad TELEGRAM_BOT_TOKEN: ${me.description}`);
console.log(
  `Outbox running as @${me.result.username}. ` +
    `Polling Convex every ${Number(PUSH_INTERVAL_MS) / 1000}s.`,
);

await flush();
setInterval(flush, Number(PUSH_INTERVAL_MS));
