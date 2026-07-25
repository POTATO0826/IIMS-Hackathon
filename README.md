# Finchpoint

React + TypeScript implementation of the **Finchpoint v3** mobile app design — a
poultry-farm monitoring app (live coop cameras, an AI assistant "Finch", and a
WhatsApp alert history).

## Stack

- React 18 + TypeScript, Vite — the app
- Convex — the backend (`convex/`), shared by the app and the bot
- Baileys + an open tool-calling LLM — the WhatsApp bot (`worker/`)

## Run

```bash
npm install
npm run dev      # the app
npm run backend  # convex dev — pushes convex/ and watches for changes
npm run seed     # fill an empty deployment with the demo farm
npm run stack    # both: convex dev + vite together
```

The screens still read the mock data in `src/data.ts`; wiring them to Convex is
the next step.

## Screens & navigation

The bottom nav bar has **4 tabs**:

| Tab          | Screen                                                             |
| ------------ | ----------------------------------------------------------------- |
| **Farm**     | 2D farm map + coop list. Tap a coop → live camera + Finch chat. "Add a coop" → registration form |
| **Insights** | Daily per-coop summary — care, behaviour changes, feeding trends  |
| **Messages** | The different WhatsApp group chats. Tap a group → the questions people asked and how Finch replied (detected Q&A) |
| **History**  | Alert history timeline (everything sent to WhatsApp)              |

Sub-pages (coop camera view, add-coop form, person detail) take over the full
frame and hide the nav.

## Structure

```
src/
  components/   PhoneFrame, StatusBar, BottomNav, FarmMap, Logo, icons
  screens/      FarmScreen, CoopView, AddCoopScreen,
                InsightsScreen, MessagesScreen, GroupDetailScreen,
                HistoryScreen
  data.ts       Types + mock farm/coop/alert/people/insight data
  App.tsx       Tab + sub-page navigation shell

convex/        The backend — schema, queries, the agent's tools. See convex/README.md
worker/        The chat bridges that run the bot. See worker/.env.example
model_training/  The poultry detector that feeds convex/observations
```

## How the pieces connect

The detector posts what the cameras see into Convex; Convex turns that into each
coop's status, the daily insight, and the morning digest. The worker links a
second WhatsApp number, logs every group message, and when someone asks
something it fetches a ready-made prompt (with that group's live numbers already
in it) plus the tools the model may call. Answers, tool calls and alerts all land
back in Convex, which is what the app renders.

## Telegram

Telegram runs through the **Hermes desktop agent** rather than a bridge of our
own, because Telegram lets only one process hold a bot's `getUpdates` stream and
the Hermes gateway already holds it. So the two directions are split:

| Direction | Path |
| --------- | ---- |
| **In** — every group message + Hermes' reply | Hermes gateway hook (`~/.hermes/hooks/finchpoint/`) → `POST /telegram/ingest` → `convex/telegram.ts` |
| **Out** — the daily check-up and alerts | `worker/telegramOutbox.mjs` polls Convex → Telegram `sendMessage` |

Sharing one bot token across both is safe: only `getUpdates` is exclusive, and
the outbox only ever calls `sendMessage`.

Telegram groups are stored in the same `groups` table with a `tg:` prefix on the
JID (`tg:-5507090710`), so the app renders both platforms identically and each
worker can skip rows that are not its own.

### Setup

```bash
# 1. The shared secret the hook authenticates with
npx convex env set INGEST_SECRET "$(openssl rand -hex 24)"

# 2. Point the Telegram group at the coops its check-up should cover.
#    Without coops linked, digests.build produces nothing.
npx convex run groups:upsert '{"jid":"tg:-5507090710","name":"FinchPoint","farmSlug":"chitwan","coopSlugs":["new","riverside","home"],"botEnabled":true}'

# 3. Fill CONVEX_SITE_URL + INGEST_SECRET in
#    ~/.hermes/hooks/finchpoint/config.json, then restart the gateway.
#    Note: the .convex.site domain, NOT .convex.cloud.

# 4. Run the outbox (TELEGRAM_BOT_TOKEN in worker/.env, copied from ~/.hermes/.env)
cd worker && npm run telegram
```

The check-up itself is built by `digests.build` from each coop's rolled-up
`insights` row, so it says what the cameras actually saw — and it closes by
naming the coops that need looking at, so the group has something to reply to.
`convex/crons.ts` queues it at 00:00 UTC (08:00 UTC+8); the outbox posts it
within one poll.
