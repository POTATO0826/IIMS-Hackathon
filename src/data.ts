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
    preview: "Ramesh: Is it serious?",
    unread: 3,
    qa: [
      {
        id: "q1",
        askerName: "Ramesh",
        askerInitials: "RA",
        askerColor: "oklch(0.55 0.11 30)",
        question: "Is it serious?",
        reply:
          "It may be. These 6 have also eaten less for two days. A vet visit is arranged for tomorrow — reply here if it gets worse tonight.",
        time: "7:04 am",
        topic: "New coop",
      },
      {
        id: "q2",
        askerName: "Ramesh",
        askerInitials: "RA",
        askerColor: "oklch(0.55 0.11 30)",
        question: "What are puffed feathers?",
        reply:
          "When a chicken fluffs its feathers to trap warmth. It often means it feels cold or unwell, especially if it sits still.",
        time: "7:06 am",
        topic: "Health",
      },
      {
        id: "q3",
        askerName: "Bikash",
        askerInitials: "BI",
        askerColor: "oklch(0.55 0.1 250)",
        question: "Should I refill the Riverside feeders?",
        reply: "Yes please. 4 chickens have eaten less since Tuesday — fresh feed and water will help.",
        time: "7:19 am",
        topic: "Riverside coop",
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
    preview: "Gita: Is the water enough for today?",
    unread: 0,
    qa: [
      {
        id: "q4",
        askerName: "Gita",
        askerInitials: "GI",
        askerColor: "oklch(0.55 0.09 160)",
        question: "Is the water enough for today?",
        reply: "Yes, both coops are topped up. Next refill suggested tomorrow morning.",
        time: "8:10 am",
        topic: "Water",
      },
      {
        id: "q5",
        askerName: "Hari",
        askerInitials: "HA",
        askerColor: "oklch(0.5 0.08 300)",
        question: "Any chickens unwell here?",
        reply: "None today — all 30 chickens across the 2 Pokhara coops are active and feeding well.",
        time: "8:12 am",
        topic: "Health",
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
    preview: "Dr. Anita: Any unusual droppings?",
    unread: 1,
    qa: [
      {
        id: "q6",
        askerName: "Dr. Anita",
        askerInitials: "AN",
        askerColor: "oklch(0.5 0.08 300)",
        question: "Any discharge or unusual droppings?",
        reply:
          "None reported by the carer. Symptoms are puffed feathers and sitting still near the corner, low feeding for 2 days.",
        time: "7:58 am",
        topic: "New coop",
      },
      {
        id: "q7",
        askerName: "Sita",
        askerInitials: "SI",
        askerColor: "oklch(0.5 0.09 160)",
        question: "When can the vet visit?",
        reply: "Dr. Anita confirmed a visit tomorrow morning for the New coop.",
        time: "8:03 am",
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
    care: { text: "Fed & watered by Ramesh at 7am", trend: "good" },
    behaviour: { text: "6 sitting still, puffed feathers", trend: "bad" },
    feeding: { text: "Eating low for 2 days", trend: "bad" },
    environment: { text: "Cold night expected tonight", trend: "watch" },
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
    care: { text: "Feeders refilled by Bikash", trend: "good" },
    behaviour: { text: "Active, moving normally", trend: "good" },
    feeding: { text: "4 eating less since Tuesday", trend: "watch" },
    environment: { text: "Shelter dry, temperature fine", trend: "good" },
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
    care: { text: "Cared for by Sita, camera on", trend: "good" },
    behaviour: { text: "Active and lively all day", trend: "good" },
    feeding: { text: "Eating well, water topped up", trend: "good" },
    environment: { text: "Coop covered for the night", trend: "good" },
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
