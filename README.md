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

## Demo media

The Tier 2 feeder-camera view uses the Pexels video
[Close-up footage of a chicken coop with several hens and a red feeder](https://www.pexels.com/video/close-up-view-of-chickens-6726895/)
by Dr.Vivasayam YouTube Channel. It is stored locally as `public/media/feeder-pov.mp4`
for reliable offline demos and is used under the [Pexels license](https://www.pexels.com/license/).
The video is presentation footage only; the `Data3` COCO images remain the Tier 2 training and
annotation dataset.
