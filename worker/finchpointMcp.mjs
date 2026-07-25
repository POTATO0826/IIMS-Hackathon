// FinchPoint farm tools, as an MCP server for the Hermes agent.
//
// The WhatsApp bridge answers questions well because Convex hands it a prompt
// with the group's live numbers already in it plus a set of tools the model may
// call (see ../convex/agent.ts). Hermes on Telegram had neither, so it answered
// chicken questions from general knowledge and said it had no records on file.
//
// This closes that gap. Hermes spawns this process over stdio; it republishes
// the same tools Convex already defines — coop_status, farm_summary,
// open_alerts, who_is, coop_history, raise_alert, update_alert — and forwards
// each call to the backend. The tool list is not hardcoded here: it is fetched
// from /agent/brief, so adding a tool in convex/agent.ts is enough to give
// Hermes a new capability.
//
// Registered in ~/.hermes/config.yaml under mcp_servers.finchpoint, and exposed
// to Telegram by listing `finchpoint` in platform_toolsets.telegram.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { randomFrame, clipFrames } from "./coopFrames.mjs";
import { annotateFrame, buildClipBuffer, describeFrame } from "./annotate.mjs";
import "dotenv/config";

// Hermes spawns this from its own working directory, so .env is resolved
// against this file rather than cwd.
const here = dirname(fileURLToPath(import.meta.url));
process.loadEnvFile?.(join(here, ".env"));

const { CONVEX_SITE_URL, INGEST_SECRET } = process.env;

// Which chat this server speaks for, as `node finchpointMcp.mjs tg:-5507090710`.
// One process per Telegram group: Hermes has no way to scope a toolset to a
// channel, so instead each group gets its own server pinned to its own Convex
// group — and because Convex scopes coops by group, the Riverside chat's tools
// physically cannot return New coop's data.
const FINCHPOINT_GROUP_JID =
  process.argv[2] || process.env.FINCHPOINT_GROUP_JID || "tg:-5507090710";

if (!CONVEX_SITE_URL || !INGEST_SECRET) {
  // stderr only — stdout is the JSON-RPC channel and must stay clean.
  console.error(
    "finchpoint-mcp: set CONVEX_SITE_URL and INGEST_SECRET in worker/.env",
  );
  process.exit(1);
}

const site = CONVEX_SITE_URL.replace(/\/$/, "");
const headers = {
  "Content-Type": "application/json",
  "x-api-key": INGEST_SECRET,
};

async function brief() {
  const url = `${site}/agent/brief?groupJid=${encodeURIComponent(FINCHPOINT_GROUP_JID)}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`brief ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  return await res.json();
}

async function runTool(name, args) {
  const res = await fetch(`${site}/agent/tool`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name, args, groupJid: FINCHPOINT_GROUP_JID }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    throw new Error(body.error ?? `tool ${res.status}`);
  }
  return body.result;
}

/** Convex publishes OpenAI-style function specs; MCP wants a Zod shape. Only
 *  the flat string/number properties the farm tools actually use are handled —
 *  anything richer would mean the spec and this translation had drifted. */
function zodShapeFor(parameters) {
  const shape = {};
  const required = new Set(parameters?.required ?? []);

  for (const [key, spec] of Object.entries(parameters?.properties ?? {})) {
    let field = spec.type === "number" ? z.number() : z.string();
    if (spec.description) field = field.describe(spec.description);
    shape[key] = required.has(key) ? field : field.optional();
  }
  return shape;
}

// ---- Posting a coop's camera frame ----------------------------------------
//
// Hermes will not let an arbitrary tool attach media: gateway/run.py keeps a
// hardcoded allowlist (_AUTO_APPEND_MEDIA_TOOL_NAMES = text_to_speech,
// image_generate) and deliberately withholds send_message from agents, so a
// tool result containing MEDIA:<path> is ignored. Rather than have the model
// shell out to `hermes send`, this tool does the send itself with the bot token
// and reports back what it posted — one tool call, nothing for the model to get
// wrong, and it works on any model that can call a tool at all.

const { TELEGRAM_BOT_TOKEN } = process.env;
const chatId = FINCHPOINT_GROUP_JID.replace(/^tg:/, "");

const COOP_LABEL = { new: "New coop", riverside: "Riverside coop", home: "Home coop" };
const coopLabel = (slug) => COOP_LABEL[slug] ?? slug;

/** Upload a buffer to this server's chat. `kind` picks the Telegram method and
 *  the form field — sendPhoto/photo for a still, sendVideo/video for a clip. */
async function postMedia(kind, buffer, filename, caption) {
  const method = kind === "video" ? "sendVideo" : "sendPhoto";
  const form = new FormData();
  form.append("chat_id", chatId);
  if (caption) form.append("caption", caption);
  form.append(
    kind,
    new Blob([buffer], { type: kind === "video" ? "video/mp4" : "image/jpeg" }),
    filename,
  );
  if (kind === "video") form.append("supports_streaming", "true");

  const res = await fetch(
    `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`,
    { method: "POST", body: form },
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) {
    throw new Error(body.description ?? `${method} ${res.status}`);
  }
  return body.result;
}

/** Telegram never echoes a bot's own sends, so the app would show a gap where
 *  the picture was. Recorded through the same HTTP surface the hook uses. */
async function recordPhoto(text, messageId) {
  await fetch(`${site}/messages`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      groupJid: FINCHPOINT_GROUP_JID,
      groupName: "",
      sender: process.env.BOT_NAME ?? "Finch",
      senderIsBot: true,
      text,
      kind: "answer",
      ts: Date.now(),
      waId: messageId ? `tg:${chatId}:${messageId}` : undefined,
    }),
  }).catch(() => {}); // a missed transcript line must not fail the send
}

const server = new McpServer({ name: "finchpoint", version: "1.0.0" });

const { tools } = await brief();
if (!Array.isArray(tools) || tools.length === 0) {
  console.error(
    `finchpoint-mcp: no tools for group ${FINCHPOINT_GROUP_JID}. ` +
      "Is it registered? npx convex run groups:upsert …",
  );
  process.exit(1);
}

for (const spec of tools) {
  const fn = spec.function ?? spec;
  server.registerTool(
    fn.name,
    {
      description: fn.description,
      inputSchema: zodShapeFor(fn.parameters),
    },
    async (args) => {
      try {
        const result = await runTool(fn.name, args ?? {});
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      } catch (e) {
        // Reported as tool output, not a transport error: the model can say
        // "I could not reach the farm records" instead of the turn dying.
        return {
          content: [{ type: "text", text: `Error: ${e.message}` }],
          isError: true,
        };
      }
    },
  );
}

if (TELEGRAM_BOT_TOKEN) {
  server.registerTool(
    "show_coop_photo",
    {
      description:
        "Post the latest camera picture of one coop into the group chat, so people can see the birds rather than only read about them. Use it whenever someone asks to see, show, or look at a coop or its camera. Takes the coop slug from farm_overview. The picture is sent for you — just tell the group what it shows afterwards.",
      inputSchema: {
        coop: z
          .string()
          .describe('Coop slug from farm_overview, e.g. "new" or "riverside".'),
      },
    },
    async ({ coop }) => {
      const slug = String(coop ?? "").trim().toLowerCase();
      const frame = randomFrame(slug);
      if (!frame) {
        return {
          content: [
            {
              type: "text",
              text: `No camera frames are available for "${coop}". Call farm_overview for the coop slugs.`,
            },
          ],
          isError: true,
        };
      }

      try {
        const summary = describeFrame(frame.boxes);
        // Boxes are burned into the JPEG: a chat cannot overlay them the way
        // the app does, and a picture of undifferentiated chickens next to a
        // claim that three are sick proves nothing.
        const jpeg = await annotateFrame(frame.path, frame.boxes, summary);
        const sent = await postMedia("photo", jpeg, `${slug}-frame-${frame.id}.jpg`);
        await recordPhoto(`[camera frame — ${slug}: ${summary}]`, sent?.message_id);
        return {
          content: [
            {
              type: "text",
              text:
                `Posted an annotated ${slug} camera frame to the group — ${summary}. ` +
                `Green boxes are healthy chickens, amber worth watching, red needs care. ` +
                `Now tell the group what it shows, using coop_status for the detail.`,
            },
          ],
        };
      } catch (e) {
        return {
          content: [{ type: "text", text: `Could not post the picture: ${e.message}` }],
          isError: true,
        };
      }
    },
  );

  server.registerTool(
    "show_coop_clip",
    {
      description:
        "Post a few seconds of camera footage from one coop into the group chat, with the detection boxes drawn on every chicken. Use it when someone asks for a clip, a video, footage, or to watch a coop rather than see one picture. Takes the coop slug from farm_overview. The clip is sent for you.",
      inputSchema: {
        coop: z
          .string()
          .describe('Coop slug from farm_overview, e.g. "new" or "riverside".'),
      },
    },
    async ({ coop }) => {
      const slug = String(coop ?? "").trim().toLowerCase();
      const frames = clipFrames(slug, 8);
      if (frames.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: `No camera footage is available for "${coop}". Call farm_overview for the coop slugs.`,
            },
          ],
          isError: true,
        };
      }

      try {
        const summary = describeFrame(frames[0].boxes);
        const mp4 = await buildClipBuffer(frames, { fps: 2 });
        const sent = await postMedia(
          "video",
          mp4,
          `${slug}-clip.mp4`,
          `${coopLabel(slug)} · ${summary}`,
        );
        await recordPhoto(`[camera clip — ${slug}: ${summary}]`, sent?.message_id);
        return {
          content: [
            {
              type: "text",
              text:
                `Posted a ${frames.length}-frame ${slug} clip to the group — ${summary}. ` +
                `Now say what it shows, using coop_status for the detail.`,
            },
          ],
        };
      } catch (e) {
        return {
          content: [{ type: "text", text: `Could not post the clip: ${e.message}` }],
          isError: true,
        };
      }
    },
  );
}

console.error(
  `finchpoint-mcp: serving ${tools.length}${TELEGRAM_BOT_TOKEN ? " + 2 media" : ""}` +
    ` tools for ${FINCHPOINT_GROUP_JID}`,
);

await server.connect(new StdioServerTransport());
