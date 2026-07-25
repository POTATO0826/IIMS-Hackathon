// Telegram ingest.
//
// The WhatsApp side of the app has a worker that owns the socket, so it can log
// messages with the Convex client directly (../worker/hermesBot.mjs). Telegram
// is different: the Hermes gateway already holds the bot's `getUpdates` stream,
// and Telegram only lets one process do that. So instead of a second reader,
// Hermes pushes what it saw here through a gateway hook (~/.hermes/hooks/
// finchpoint), and this module writes it into the same tables the WhatsApp
// worker writes into. The app cannot tell the two chat platforms apart.
//
// Group JIDs are prefixed `tg:` — "tg:-5507090710". That keeps the two
// platforms unambiguous in one `groups` table, and lets each outbound worker
// skip rows that are not its own.

import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

/** Convex group JID for a Telegram chat id. */
export function telegramJid(chatId: string): string {
  return `tg:${chatId}`;
}

/** One turn of a Telegram conversation, as the Hermes hook saw it: the inbound
 *  message and — when Hermes answered — its reply. Writes the message, the
 *  reply, the Q&A pair and the agent run in one transaction, so the app never
 *  renders half a turn.
 *
 *  `eventId` is the hook's dedupe key. The gateway can fire `agent:end` twice
 *  for one message on a reconnect; re-posting the same event is a no-op. */
export const ingest = internalMutation({
  args: {
    chatId: v.string(),
    chatName: v.string(),
    sender: v.string(),
    senderId: v.optional(v.string()),
    text: v.string(),
    reply: v.optional(v.string()),
    model: v.optional(v.string()),
    latencyMs: v.optional(v.number()),
    error: v.optional(v.string()),
    eventId: v.string(),
    botName: v.optional(v.string()),
    ts: v.optional(v.number()),
  },
  // The return type is spelled out because this mutation calls other modules
  // through `api`, which includes this file — without it TypeScript cannot
  // break the cycle and falls back to `any`.
  handler: async (
    ctx,
    args,
  ): Promise<{
    groupJid: string;
    messageId: Id<"messages">;
    replyId: Id<"messages"> | null;
    qaId: Id<"qa"> | null;
  }> => {
    const groupJid = telegramJid(args.chatId);
    const ts = args.ts ?? Date.now();
    const botName = args.botName ?? "Finch";

    // messages.log dedupes on waId and registers an unseen group (muted), so a
    // group Hermes is dropped into shows up in the app without any setup.
    const messageId: Id<"messages"> = await ctx.runMutation(api.messages.log, {
      groupJid,
      groupName: args.chatName,
      sender: args.sender,
      senderJid: args.senderId,
      senderIsBot: false,
      text: args.text,
      ts,
      waId: args.eventId,
    });

    let replyId: Id<"messages"> | undefined;
    let qaId: Id<"qa"> | undefined;

    if (args.reply) {
      // Telegram does not echo a bot's own sends back to it, so unlike the
      // WhatsApp worker we have to record the reply ourselves. +1ms keeps it
      // after the question when the transcript is sorted by ts.
      replyId = await ctx.runMutation(api.messages.log, {
        groupJid,
        groupName: args.chatName,
        sender: botName,
        senderIsBot: true,
        text: args.reply,
        ts: ts + 1,
        kind: "answer",
        waId: `${args.eventId}:reply`,
      });

      qaId = await ctx.runMutation(api.qa.record, {
        groupJid,
        askerName: args.sender,
        question: args.text,
        reply: args.reply,
        ts,
        questionMessageId: messageId,
        answerMessageId: replyId,
      });
    }

    await ctx.runMutation(api.agent.finishRun, {
      groupJid,
      triggerText: args.text,
      model: args.model ?? "hermes",
      status: args.error ? "error" : args.reply ? "replied" : "skipped",
      reply: args.reply,
      latencyMs: args.latencyMs,
      error: args.error,
    });

    return { groupJid, messageId, replyId: replyId ?? null, qaId: qaId ?? null };
  },
});
