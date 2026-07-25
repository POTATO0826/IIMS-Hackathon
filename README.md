# Finchpoint

A poultry-farm monitoring app. Cameras watch each coop, a detector counts the
chickens and flags the ones behaving oddly, and an AI assistant called **Finch**
answers questions about the flock in the farm's own Telegram and WhatsApp
groups — from the farm's real records, not from general knowledge.

Every morning each group gets a check-up: what the cameras saw, how the coop's
temperature compares to the comfortable band for that flock's age, and which
coops want looking at first, with an annotated camera frame attached.

## Stack

- **React 18 + TypeScript, Vite** — the phone app
- **Convex** — the backend (`convex/`), shared by the app and every bridge
- **Hermes** (Nous Research) — the agent that talks in Telegram
- **Node workers** (`worker/`) — the WhatsApp bridge, the Telegram outbox, and
  the MCP servers that give Hermes the farm's tools
- **FastAPI + YOLO** (`backend/`, `model_training/`) — the detector

## Run

```bash
npm install
npm run backend   # convex dev — pushes convex/ and writes .env.local
npm run seed      # fill an empty deployment with the demo farm
npm run dev       # the app
npm run stack     # convex dev + vite together

cd worker && npm install
npm run telegram  # the Telegram outbox (morning check-ups + alerts)
npm start         # the WhatsApp bridge (needs a QR scan the first time)
```

The detector is optional — the app and the bots run without it:

```bash
uvicorn backend.main:app --port 8000   # /api/* , proxied by vite.config.ts
```

## Screens

| Tab | Screen |
| --- | --- |
| **Farm** | Coop photo slideshow, farm switcher, coop cards. Tap a coop → two live cameras + Finch chat |
| **Insights** | Daily per-coop read — flock breakdown, activity, care, behaviour, feeding, environment |
| **Messages** | Every chat group, on either platform. Tap one → its latest check-up, the Q&A Finch handled, and the full transcript |
| **History** | Alert timeline |

The Messages tab reads Convex live. The other tabs read `src/data.ts` through
`DataContext`, upgrading to `/api/state` when the FastAPI backend answers.

## Chat platforms

Finch runs in two chat platforms at once, and the app renders both identically.
Group JIDs carry a `tg:` prefix for Telegram (`tg:-5507090710`) and end in
`@g.us` for WhatsApp, so one `groups` table holds both and each worker skips
rows that are not its own.

### WhatsApp

`worker/hermesBot.mjs` links a second WhatsApp number with Baileys. It owns the
socket, so it logs messages and answers questions directly with the Convex
client.

### Telegram

Telegram allows only one process to hold a bot's `getUpdates` stream, and the
Hermes gateway already holds it. So the two directions are split:

| Direction | Path |
| --- | --- |
| **In** — every message and Finch's reply | Hermes gateway hook (`~/.hermes/hooks/finchpoint/`) → `POST /telegram/ingest` → `convex/telegram.ts` |
| **Out** — morning check-ups and alerts | `worker/telegramOutbox.mjs` polls Convex → `sendPhoto` / `sendMessage` |

Sharing one bot token across both is safe: only `getUpdates` is exclusive, and
the outbox only ever sends.

### One group per coop

Each coop has its own Telegram group, plus an admin group that sees everything:

| Group | Covers |
| --- | --- |
| FinchPoint | admin — every coop, gets the full check-up |
| New Coop | `new` |
| Riverside Coop | `riverside` |
| Home Coop | `home` |

Hermes cannot scope a toolset to one channel, so each group runs **its own MCP
server** (`worker/finchpointMcp.mjs <groupJid>`) pinned to its own Convex group.
Because Convex scopes coops by group, the Riverside chat's tools cannot return
New coop's data — that part is structural. Which server the model reaches for is
prompt-level, set per chat in `telegram.channel_prompts`.

Register a group, then point it at its coops:

```bash
npx convex run groups:upsert '{"jid":"tg:-5061202712","name":"Riverside Coop","farmSlug":"chitwan","coopSlugs":["riverside"],"botEnabled":true}'
```

## The agent's tools

`convex/agent.ts` defines them once; the WhatsApp bridge gets them in its brief
and the MCP servers republish them, so adding one there gives every platform a
new capability.

| Tool | Does |
| --- | --- |
| `farm_overview` | No arguments — the farm and every coop this chat covers, with slugs, status and room temperature. Call it first |
| `coop_status` | Current camera read on one coop |
| `farm_summary` | Headline numbers for a farm |
| `coop_history` | The last few days, for "is it getting better?" |
| `open_alerts` / `raise_alert` / `update_alert` | The alert loop |
| `who_is` | A person's role and the coops they look after |
| `show_coop_photo` | Posts an annotated still into the chat |
| `show_coop_clip` | Posts a few seconds of annotated footage |

`farm_overview` exists because a model with no farm vocabulary guesses coop
names, gets nothing back, and tells the farmer it has no records — which reads
as broken when the data was there all along.

Media is posted by the tool itself rather than returned for Hermes to attach:
Hermes keeps a hardcoded allowlist of media-producing tools
(`text_to_speech`, `image_generate`) and withholds `send_message` from agents,
so a tool result containing `MEDIA:<path>` is ignored.

## Cameras and the boxes

`scripts/build-live-frames.mjs` reads `Data2/annotations.xml` and writes
`src/liveFrames.ts` plus the JPEGs in `public/frames`.

- **New coop** → annotation frames 192–212
- **Riverside coop** → 0–190
- **Home coop** → everything else

Each coop's range spans several captures — different cameras, angles and times
of day. Mixing them made the morning still and the clip look like two different
places, and let a single clip cut between cameras mid-playback, so each coop is
pinned to its busiest capture and everything downstream reads that one. A coop
has one camera.

Frames with no annotated chicken are dropped; they play as a camera that
periodically sees nothing, and post as "0 chickens detected".

> **The per-chicken health verdict is mock.** The dataset labels every box
> `activity_state="unknown"`, so there is no real per-bird condition to read.
> Each box is assigned healthy / watch / care from a hash of the frame id and
> box index, using a per-coop mix that matches that coop's status. It is
> deterministic, so a chicken does not change colour between frames, and the
> same data drives the app's camera and the pictures posted to chat. The box
> *coordinates* are the dataset's real annotations.

`worker/annotate.mjs` burns those boxes into the JPEG with `sharp`, and stitches
frames into an MP4 with `ffmpeg` — a chat can only show a flat picture, and a
photo of undifferentiated chickens next to a claim that three are sick proves
nothing.

Rebuild after changing a range:

```bash
node scripts/build-live-frames.mjs
```

## The morning check-up

`convex/crons.ts` fires `digests.runDaily` at 00:00 UTC (08:00 UTC+8). It rolls
up every coop, then queues one digest per group scoped to that group's coops.
Whichever worker owns the group posts it within one poll (~30s).

The text is the Insights card written out for a chat — the same headline, flock
breakdown, activity sparkline and metric arrows, plus the room reading against
the ideal band for the flock's age:

```
☀️ FinchPoint morning check-up
Sat 25 Jul · 3 coops · 54 chickens · 2 needing a look

🔴 New coop — Needs attention
12 Kadaknath · Cared for by Ramesh
Flock: 5 care · 7 watch
Activity: Low ▂▂▂▂▂▂
🥶 Room: 14°C, 72% humidity — below ideal — keep them warm tonight (18–24°C)
↓ Behaviour: 7 with half-closed eyes, 7 with puffed feathers
↓ Feeding: 5% at the feeders on average
↑ Environment: Camera on, shelter in view

🌡️ Temperature: New coop is cold — sort that first.
👉 Check New coop and Riverside coop first, then reply here with what you find 🐔
📱 Full breakdown, with the camera view, in the Insights tab.
```

It rides as the photo's caption when it fits Telegram's 1024-character limit —
the single-coop groups do; the admin one is longer and arrives as text plus a
picture.

To re-send during a demo rather than waiting for 08:00:

```bash
npx convex run digests:requeue '{"groupJid":"tg:-5507090710"}'
```

Room readings come from `coops.climate`, compared against `idealTempRange`,
which narrows with flock age. A sensor posts them:

```bash
npx convex run coops:setClimate '{"slug":"new","tempC":14,"humidityPct":72,"ageDays":45}'
```

## Setup for Telegram

```bash
# 1. the shared secret the gateway hook authenticates with
npx convex env set INGEST_SECRET "<long-random-string>"

# 2. fill CONVEX_SITE_URL + INGEST_SECRET in
#    ~/.hermes/hooks/finchpoint/config.json
#    NOTE: .convex.site, not .convex.cloud — HTTP actions live on the .site domain

# 3. worker/.env needs CONVEX_URL, CONVEX_SITE_URL, INGEST_SECRET and
#    TELEGRAM_BOT_TOKEN (the same token the gateway uses, from ~/.hermes/.env)

# 4. restart the gateway so it loads the hook and the MCP servers
hermes gateway restart
```

## Structure

```
src/
  components/   LiveCamera (annotated playback), FeederOverlay, FarmMap,
                CoverflowGallery, PhoneFrame, StatusPill, icons
  screens/      FarmScreen, CoopView, AddCoopScreen, InsightsScreen,
                MessagesScreen, GroupDetailScreen, HistoryScreen
  liveFrames.ts GENERATED — frames + boxes per coop
  data.ts       Types + mock farm data
  DataContext   Mock state, upgraded from /api/state when it answers

convex/
  schema.ts     farms, coops, people, observations, insights, digests,
                groups, messages, qa, alerts, agentRuns
  agent.ts      Tool specs, the brief, tool execution, run traces
  digests.ts    The morning check-up
  telegram.ts   Ingest from the Hermes gateway hook
  http.ts       /observations, /messages, /telegram/ingest, /agent/*

worker/
  hermesBot.mjs      WhatsApp bridge (Baileys)
  telegramOutbox.mjs Check-ups and alerts → Telegram
  finchpointMcp.mjs  Farm tools as an MCP server, one per group
  coopFrames.mjs     Which frame belongs to which coop
  annotate.mjs       Burns boxes into stills, builds clips

scripts/build-live-frames.mjs   Data2/annotations.xml → src/liveFrames.ts
backend/main.py                 FastAPI detector, /api/*
model_training/                 YOLO training + the clinical protocol
```

## Demo media

The feeder camera uses the Pexels video
[Close-up footage of a chicken coop with several hens and a red feeder](https://www.pexels.com/video/close-up-view-of-chickens-6726895/)
by Dr.Vivasayam YouTube Channel, stored locally as
`public/media/feeder-pov.mp4` for offline demos and used under the
[Pexels license](https://www.pexels.com/license/). It is presentation footage
only — the `Data2` / `Data3` COCO images remain the training and annotation
dataset.
