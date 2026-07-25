# Finchpoint

React + TypeScript implementation of the **Finchpoint v3** mobile app design — a
poultry-farm monitoring app (live coop cameras, an AI assistant "Finch", and a
WhatsApp alert history).

## Stack

- React 18 + TypeScript
- Vite

## Run

```bash
bun install
bun run dev      # start the dev server
bun run build    # type-check + production build
```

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
```

## Demo media

The Tier 2 feeder-camera view uses the Pexels video
[Close-up footage of a chicken coop with several hens and a red feeder](https://www.pexels.com/video/close-up-view-of-chickens-6726895/)
by Dr.Vivasayam YouTube Channel. It is stored locally as `public/media/feeder-pov.mp4`
for reliable offline demos and is used under the [Pexels license](https://www.pexels.com/license/).
The video is presentation footage only; the `Data3` COCO images remain the Tier 2 training and
annotation dataset.
