// ---- Types ----

export type HealthStatus = "healthy" | "watch" | "care";

export type TabKey = "farm" | "insights" | "messages" | "history";

export interface Farm {
  id: string;
  name: string;
  coops: number;
  chickens: number;
  status: HealthStatus;
  active: boolean;
  location: { latitude: number; longitude: number };
  zoom: number;
  timezone: string;
  coldThresholdC: number;
}

export interface Coop {
  id: string;
  name: string;
  status: HealthStatus;
  chickens: number;
  breed: string;
  caredForBy: string;
  cameraOn: boolean;
  note: string;
  farmId: string;
  location: { latitude: number; longitude: number };
}

export type AlertState = "watching" | "escalated" | "resolved" | "dismissed";

export interface Alert {
  id: string;
  group: string; // "Today", "Tuesday", "Last week"
  status: HealthStatus | "neutral";
  title: string;
  sentAt: string;
  reply: string;
  state: AlertState;
  showConnector: boolean;
}

// ---- Status helpers ----

export const statusColor: Record<HealthStatus, string> = {
  healthy: "var(--green)",
  watch: "var(--amber)",
  care: "var(--red)",
};

// ---- Mock data ----

export const farms: Farm[] = [
  { id: "chitwan", name: "Chitwan farm", coops: 3, chickens: 54, status: "care", active: true, location: { latitude: 27.6769, longitude: 84.4327 }, zoom: 15.5, timezone: "Asia/Kathmandu", coldThresholdC: 18 },
  { id: "pokhara", name: "Pokhara farm", coops: 2, chickens: 30, status: "healthy", active: false, location: { latitude: 28.2096, longitude: 83.9856 }, zoom: 14.5, timezone: "Asia/Kathmandu", coldThresholdC: 18 },
];

export const coops: Coop[] = [
  {
    id: "new",
    name: "New coop",
    status: "care",
    chickens: 12,
    breed: "Kadaknath",
    caredForBy: "Ramesh",
    cameraOn: true,
    note: "6 unwell · vet visit tomorrow",
    farmId: "chitwan",
    location: { latitude: 27.67745, longitude: 84.43195 },
  },
  {
    id: "riverside",
    name: "Riverside coop",
    status: "watch",
    chickens: 18,
    breed: "Giriraja",
    caredForBy: "Bikash",
    cameraOn: true,
    note: "4 eating less since Tuesday",
    farmId: "chitwan",
    location: { latitude: 27.67675, longitude: 84.43325 },
  },
  {
    id: "home",
    name: "Home coop",
    status: "healthy",
    chickens: 24,
    breed: "Sakini (local)",
    caredForBy: "Sita",
    cameraOn: true,
    note: "All healthy this week",
    farmId: "chitwan",
    location: { latitude: 27.67610, longitude: 84.43235 },
  },
];

export const breeds: string[] = [
  "Kadaknath",
  "Giriraja",
  "Sakini (local)",
  "Broiler",
  "Aseel",
];

// ---- Messages: WhatsApp group chats ----
// Finch is added to several WhatsApp groups. The Messages tab lists each group;
// opening one shows the questions people asked and how the bot replied — the
// agent pairs each detected question with Finch's answer.

export interface QAItem {
  id: string;
  askerName: string;
  askerInitials: string;
  askerColor: string;
  question: string;
  reply: string;
  time: string;
  topic: string; // e.g. "New coop"
}

export interface Group {
  id: string;
  name: string;
  initials: string;
  color: string;
  status: HealthStatus;
  members: string[];
  lastActive: string;
  preview: string; // last question asked, for the list card
  unread: number;
  qa: QAItem[];
}

export const groups: Group[] = [
  {
    id: "chitwan",
    name: "Chitwan farm group",
    initials: "CF",
    color: "oklch(0.55 0.11 30)",
    status: "care",
    members: ["Sita", "Ramesh", "Bikash"],
    lastActive: "7:41 am",
    preview: "Sita: Is New coop's activity better or worse than yesterday?",
    unread: 3,
    qa: [
      {
        id: "q1",
        askerName: "Ramesh",
        askerInitials: "RA",
        askerColor: "oklch(0.55 0.11 30)",
        question: "How did you spot this before I'd even opened the coop door?",
        reply:
          "The camera caught 6 birds going quiet and puffing up at first light, well before your usual check. That early catch is the whole point — the earlier it's seen, the cheaper it is to fix.",
        time: "6:52 am",
        topic: "Early detection",
      },
      {
        id: "q2",
        askerName: "Ramesh",
        askerInitials: "RA",
        askerColor: "oklch(0.55 0.11 30)",
        question: "Should I add another cloth layer, or check the brooder first?",
        reply:
          "Start with the cloth layer — it's free and covers a draught too. If they're still bunched after that, check the brooder's still working.",
        time: "7:00 am",
        topic: "New coop",
      },
      {
        id: "q3",
        askerName: "Ramesh",
        askerInitials: "RA",
        askerColor: "oklch(0.55 0.11 30)",
        question: "Cloth's on and the lamp's fine, but 3 are still by the door.",
        reply:
          "That side takes the most draught — cover just that opening too. If they're still off their feed by this evening, it's worth a vet look.",
        time: "7:12 am",
        topic: "New coop",
      },
      {
        id: "q4",
        askerName: "Bikash",
        askerInitials: "BI",
        askerColor: "oklch(0.55 0.1 250)",
        question: "Riverside's eating less since Tuesday too — same thing as New coop?",
        reply:
          "Different pattern — Riverside's still moving normally on camera, just fewer birds at the feeder. Check the drinker line before assuming it's connected to New coop.",
        time: "7:25 am",
        topic: "Riverside coop",
      },
      {
        id: "q5",
        askerName: "Sita",
        askerInitials: "SI",
        askerColor: "oklch(0.5 0.09 160)",
        question: "Is New coop's activity better or worse than yesterday?",
        reply:
          "Better — this morning's camera read has them back up from low to fair activity. Keep the cloth layer on tonight and I'll flag it if that slips again.",
        time: "7:41 am",
        topic: "Trend",
      },
    ],
  },
  {
    id: "pokhara",
    name: "Pokhara farm group",
    initials: "PF",
    color: "oklch(0.55 0.1 250)",
    status: "healthy",
    members: ["Sita", "Hari", "Gita"],
    lastActive: "Yesterday",
    preview: "Gita: We vaccinated Tuesday and a couple are sneezing today.",
    unread: 0,
    qa: [
      {
        id: "q6",
        askerName: "Hari",
        askerInitials: "HA",
        askerColor: "oklch(0.5 0.08 300)",
        question: "Camera's showing 2 birds slower than the rest today — worry?",
        reply:
          "Keep an eye on those two through the day — the rest of the flock is moving normally. Flag it here if they're still slow and off their feed by evening.",
        time: "7:50 am",
        topic: "Early detection",
      },
      {
        id: "q7",
        askerName: "Gita",
        askerInitials: "GI",
        askerColor: "oklch(0.55 0.09 160)",
        question: "How can you tell they're actually unwell and not just resting?",
        reply:
          "Resting birds still get up to feed and drink through the day. I flag it when the same birds stay still across several checks and skip feeding — that pattern is what matters, not one quiet moment.",
        time: "8:05 am",
        topic: "Early detection",
      },
      {
        id: "q8",
        askerName: "Gita",
        askerInitials: "GI",
        askerColor: "oklch(0.55 0.09 160)",
        question: "We vaccinated Tuesday and a couple are sneezing today — worried?",
        reply:
          "Mild sneezing 2–7 days after a vaccine is expected, not a sign something's wrong. Only call the vet if it turns into laboured breathing or spreads through the flock.",
        time: "Yesterday · 6:45 pm",
        topic: "Vaccination",
      },
    ],
  },
  {
    id: "vet",
    name: "Vet & health group",
    initials: "VH",
    color: "oklch(0.5 0.08 300)",
    status: "care",
    members: ["Sita", "Dr. Anita"],
    lastActive: "8:02 am",
    preview: "Sita: Is tomorrow's vet visit still on for New coop?",
    unread: 1,
    qa: [
      {
        id: "q9",
        askerName: "Dr. Anita",
        askerInitials: "AN",
        askerColor: "oklch(0.5 0.08 300)",
        question: "Can you check comb colour on the two you flagged this morning?",
        reply:
          "Both are still a normal red, not pale or blue — a good sign for now. I'll flag it straight away if that changes.",
        time: "7:41 am",
        topic: "Bird condition",
      },
      {
        id: "q10",
        askerName: "Sita",
        askerInitials: "SI",
        askerColor: "oklch(0.5 0.09 160)",
        question: "One bird's had its eyes half shut since this morning.",
        reply:
          "That's often the earliest sign something's off, even before they go off their feed. Worth a closer look, and watch whether it's still drinking.",
        time: "7:52 am",
        topic: "Bird condition",
      },
      {
        id: "q11",
        askerName: "Dr. Anita",
        askerInitials: "AN",
        askerColor: "oklch(0.5 0.08 300)",
        question: "Any blood in this morning's droppings from New coop?",
        reply:
          "None so far — today's droppings look normal, no blood or unusual colour. I'll flag it the moment that changes.",
        time: "7:58 am",
        topic: "Droppings",
      },
      {
        id: "q12",
        askerName: "Sita",
        askerInitials: "SI",
        askerColor: "oklch(0.5 0.09 160)",
        question: "Is tomorrow's vet visit still on for New coop?",
        reply:
          "Yes, still booked for tomorrow morning. I'll keep watching overnight and let you know if anything changes before then.",
        time: "8:02 am",
        topic: "Vet visit",
      },
    ],
  },
];

// ---- Insights: daily per-coop summary ----

export type Trend = "good" | "watch" | "bad";

export interface CoopInsight {
  id: string;
  coop: string;
  status: HealthStatus;
  headline: string;
  chickens: number;
  /** How the flock splits across the three health states. */
  breakdown: { healthy: number; watch: number; care: number };
  /** Day's activity level + a small bar chart (0–1 per bar). */
  activity: { level: string; bars: number[] };
  care: { text: string; trend: Trend };
  behaviour: { text: string; trend: Trend };
  feeding: { text: string; trend: Trend };
  environment: { text: string; trend: Trend };
  /** Species + how old the flock is (in days), for the environment panel. */
  flock: { species: string; ageDays: number };
  /** Coop floor area, ft². Combined with `chickens` gives stocking density. */
  space: { areaSqFt: number };
  /** Measured coop climate. Compared against the ideal band for the flock age. */
  climate: { tempC: number; humidityPct: number };
  summary: string;
  /** Which WhatsApp group this coop's summary was sent into, and when. */
  group: string;
  sentAt: string;
}

export const coopInsights: CoopInsight[] = [
  {
    id: "new",
    coop: "New coop",
    status: "care",
    headline: "Needs attention",
    chickens: 12,
    breakdown: { healthy: 6, watch: 0, care: 6 },
    activity: { level: "Low", bars: [0.9, 0.8, 0.3, 0.2, 0.15, 0.2] },
    care: { text: "Fed 1.6kg feed & watered by Ramesh at 7am", trend: "good" },
    behaviour: { text: "6 of 12 sitting still 3+ hrs, puffed feathers", trend: "bad" },
    feeding: { text: "210g left over per round (usual <30g) — low for 2 days", trend: "bad" },
    environment: { text: "Forecast: cold, clear night, 9–12°C — below the 18–24°C ideal", trend: "watch" },
    flock: { species: "Kadaknath", ageDays: 45 },
    space: { areaSqFt: 20 },
    climate: { tempC: 14, humidityPct: 72 },
    summary: "Behaviour changed sharply — vet visit arranged for tomorrow.",
    group: "Chitwan farm group",
    sentAt: "7:12 am",
  },
  {
    id: "riverside",
    coop: "Riverside coop",
    status: "watch",
    headline: "Worth a look",
    chickens: 18,
    breakdown: { healthy: 14, watch: 4, care: 0 },
    activity: { level: "Normal", bars: [0.5, 0.7, 0.6, 0.8, 0.6, 0.7] },
    care: { text: "Feeders refilled by Bikash — 3.2kg added at 6:40am", trend: "good" },
    behaviour: { text: "Active, moving normally — 91% at feeder/drinker checks", trend: "good" },
    feeding: { text: "4 of 18 leaving ~150g leftovers since Tue (usual <20g)", trend: "watch" },
    environment: { text: "Forecast: 60% rain this afternoon, 19–24°C — within ideal", trend: "good" },
    flock: { species: "Giriraja", ageDays: 60 },
    space: { areaSqFt: 55 },
    climate: { tempC: 22, humidityPct: 60 },
    summary: "Mostly settled, but feeding is slightly down — watching today.",
    group: "Chitwan farm group",
    sentAt: "7:12 am",
  },
  {
    id: "home",
    coop: "Home coop",
    status: "healthy",
    headline: "Doing well",
    chickens: 24,
    breakdown: { healthy: 24, watch: 0, care: 0 },
    activity: { level: "High", bars: [0.7, 0.85, 0.8, 0.9, 0.85, 0.95] },
    care: { text: "Fed 4.5kg feed & watered by Sita at 6:50am", trend: "good" },
    behaviour: { text: "Active all day — 97% at feeder/drinker checks", trend: "good" },
    feeding: { text: "Feed cleared each round, <15g leftovers — normal", trend: "good" },
    environment: { text: "Forecast: clear, mild, 19–23°C overnight — within ideal", trend: "good" },
    flock: { species: "Sakini (local)", ageDays: 90 },
    space: { areaSqFt: 80 },
    climate: { tempC: 23, humidityPct: 55 },
    summary: "All 24 chickens taken care of and healthy this week.",
    group: "Chitwan farm group",
    sentAt: "7:12 am",
  },
];

// ---- Tier 2 feeder camera: per-bird Finch assessment ----
// Pairs with the pre-computed detection overlay on the feeder close-up
// (public/media/feeder-pov-boxes.json): the flagged bird carries the red box.

export interface FeederAssessment {
  id: string; // coop id
  headline: string;
  flagged: { label: string; findings: string[] };
  normalText: string;
}

export const feederAssessments: FeederAssessment[] = [
  {
    id: "new",
    headline: "1 bird flagged at the feeder",
    flagged: {
      label: "Dark hen (red box)",
      findings: [
        "Abnormal behaviour — hasn't eaten for the past 30 minutes, stays at the back while the others feed",
        "Possible eye infection — the eye stays half-closed in the close-up",
      ],
    },
    normalText: "The other birds at the feeder are eating normally.",
  },
];

// ---- Daily digest sent to each WhatsApp group ----
// A short morning summary is posted into each group, scoped to that group's
// coops. Needs-care coops lead; healthy ones are a one-liner.

export interface GroupDigest {
  id: string;
  group: string;
  status: HealthStatus;
  sentAt: string;
  delivered: boolean;
  lines: string[];
}

export const groupDigests: GroupDigest[] = [
  {
    id: "chitwan",
    group: "Chitwan farm group",
    status: "care",
    sentAt: "7:12 am",
    delivered: true,
    lines: [
      "☀️ Good morning! Chitwan farm digest · Thu 24 Jul",
      "🔴 New coop — 6 of 12 low activity, eating less. Vet visit tomorrow, keep them warm tonight.",
      "🟡 Riverside coop — 4 of 18 eating less since Tuesday. Feeders refilled.",
      "🟢 Home coop — all 24 healthy and active.",
    ],
  },
  {
    id: "pokhara",
    group: "Pokhara farm group",
    status: "healthy",
    sentAt: "7:15 am",
    delivered: true,
    lines: [
      "☀️ Good morning! Pokhara farm digest · Thu 24 Jul",
      "🟢 Both coops healthy — all 30 chickens active and feeding well.",
      "💧 Water topped up. Next refill tomorrow morning.",
    ],
  },
];

export const alerts: Alert[] = [
  {
    id: "a1",
    group: "Today",
    status: "watch",
    title: "Eating below usual · Riverside coop",
    sentAt: "7:12 am",
    reply: "Some are slow to feed",
    state: "watching",
    showConnector: true,
  },
  {
    id: "a2",
    group: "Tuesday",
    status: "care",
    title: "Sharp eating drop · New coop",
    sentAt: "6:40 am",
    reply: "Please call the vet",
    state: "escalated",
    showConnector: true,
  },
  {
    id: "a3",
    group: "Tuesday",
    status: "healthy",
    title: "Water running low · Home coop",
    sentAt: "6:38 am",
    reply: "Refilled it",
    state: "resolved",
    showConnector: true,
  },
  {
    id: "a4",
    group: "Last week",
    status: "neutral",
    title: "Cold night expected · all coops",
    sentAt: "Fri 5:02 pm",
    reply: "All fine, covered them",
    state: "dismissed",
    showConnector: false,
  },
];
