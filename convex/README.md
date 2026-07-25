# Finchpoint backend (Convex)

The backend behind the app **and** behind the Hermes WhatsApp bot. Both read the
same tables, so what the farmer sees in the app and what the bot says in the
group can never disagree.

## Run it

```bash
npx convex dev          # pushes convex/, generates types, watches for changes
npm run seed            # fills an empty deployment with the demo farm
```

`npx convex dev` writes the deployment URL into `.env.local`. Copy that same URL
into `worker/.env` as `CONVEX_URL`.

> The deployment currently configured in `.env.local` is a **local anonymous**
> one (`anonymous:anonymous-agent`) — it runs on your machine, needs no account,
> and is what the seeding and smoke tests above were run against. To move to a
> cloud deployment: `npx convex login`, then `npx convex dev --configure=new`.

## The shape of it

```
convex/
  schema.ts        every table and index
  lib.ts           shared helpers: farm-local dates, status ranking,
                   and summarise() — the one place readings become a verdict
  farms.ts         farms + their live totals
  coops.ts         coops, the "add a coop" form, coop detail
  people.ts        carers, owner, vet; lookup by WhatsApp number
  groups.ts        WhatsApp groups, which coops each covers, bot on/off
  messages.ts      the transcript, plus Hermes' after-the-fact classification
  qa.ts            question/answer pairs the Messages tab renders
  observations.ts  camera readings in, coop status + daily insight out
  insights.ts      the daily per-coop read
  digests.ts       the morning summary per group
  alerts.ts        what got pushed to WhatsApp, and what came back
  agent.ts         everything Hermes touches — prompt, tools, traces
  crons.ts         morning digest 07:12 Nepal time, hourly rollup
  http.ts          HTTP endpoints for the Python detector
  seed.ts          the demo farm
```

## How data flows

```
detector ──POST /observations──► observations ──► coop.status + note
                                      │                    │
                                      └──► insights ──► digests ──┐
                                                                  ▼
WhatsApp ──► worker ──► messages ──► agent.brief ──► Hermes ──► reply
                │                         ▲            │
                │                    agent.runTool ────┘
                └──► qa, agentRuns, alerts ◄───────────┘
```

Nothing sets a coop's status by hand. Readings go in, `summarise()` in `lib.ts`
decides, and the map, the insight, the digest and the bot all quote that one
answer.

## What Hermes calls

`agent.brief({ groupJid, botName })` returns everything needed for one reply:

- `system` — the prompt, with this group's live coop numbers and open alerts
  already written into it
- `tools` — OpenAI-shaped function specs, pass straight through
- `transcript` — the recent messages
- `botEnabled` — whether the bot is allowed to speak in this group at all

Each tool call goes back through `agent.runTool({ name, args, groupJid })`:

| Tool | Does |
| --- | --- |
| `coop_status` | current camera read on one coop |
| `farm_summary` | coop/chicken counts, which need care |
| `open_alerts` | what has already been raised, and any reply |
| `who_is` | a person's role and the coops they look after |
| `coop_history` | the last few days, for "is it getting worse?" |
| `raise_alert` | something the cameras can't see, reported in chat |
| `update_alert` | a carer's answer to an open alert |

Afterwards, `agent.finishRun(...)` records what happened — including the times it
stayed quiet or failed, which is what you want to look at when it misbehaves.

The prompt lives here, not in the worker, so the bot's voice can be changed
without touching the WhatsApp bridge.

## Classifying the group chat

Answering is live; labelling is a sweep, so a slow model never delays a reply.

```
agent.classificationBrief({ groupJid })   → prompt + unlabelled messages
                                          → Hermes returns strict JSON
messages.classifyMany({ items })          → writes topic + intent back
```

Then `messages.topics({ groupJid })` and `messages.byTopic({ groupJid, topic })`
give the app "what has this group been talking about".

## HTTP endpoints

For the Python detector and anything else that can't hold a Convex client. All
of them require a shared secret:

```bash
npx convex env set INGEST_SECRET <a-long-random-string>
```

| Route | Purpose |
| --- | --- |
| `GET /health` | liveness |
| `POST /observations` | `{ "readings": [ … ] }` from the detector |
| `POST /messages` | log a message from a webhook-style WhatsApp provider |
| `GET /agent/brief?groupJid=…` | the prompt bundle over HTTP |
| `POST /agent/tool` | `{ "name": …, "args": … }` |

Send the secret as `x-api-key`. Until `INGEST_SECRET` is set every route
returns 503 — an open write endpoint on a public URL is not a thing to leave
lying around.

Posting a reading:

```bash
curl -X POST "$CONVEX_SITE_URL/observations" \
  -H "x-api-key: $INGEST_SECRET" -H "Content-Type: application/json" \
  -d '{"readings":[{"coopRef":"riverside","activity":0.31,
       "counts":{"chickens":18,"atFeeder":2,"atDrinker":1},
       "signs":[{"label":"eye_half","count":3}]}]}'
```

Sign labels match the training protocol's class names (`eye_half`, `eye_closed`,
`comb_pale`, `comb_cyanotic`, `beak_open`, plus `puffed` and `huddled`). Their
severity and their plain-language phrasing live in `SIGN_MEANING` in `lib.ts` —
add a class there and the whole stack picks it up.

## Two rules the schema enforces

**A sign has to persist.** One frame showing a pale comb is a detector artefact;
`summarise()` only lets a sign move a coop's status if it appears in more than
one window. And a sign's count is the most birds seen showing it *at once*, not
the total across every frame — the same sick bird in forty frames is one bird.

**Symptoms, never diagnoses.** The prompt says it, and the wording helpers in
`observations.ts` are the only place farmer-facing text about a coop is written.
Nothing in here names a disease.
