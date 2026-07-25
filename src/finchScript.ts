// The scripted brain behind the Finch chat — now one scenario per coop.
//
// It is deliberately not a language model: it keyword-matches what the farmer
// typed and returns a short sequence of "beats" — a thinking status, a pause,
// then a reply — so the conversation feels like Finch is looking things up,
// while staying entirely offline and predictable for a demo.
//
// Each coop has its own fixed demo:
//   - new       → cold / temperature (huddling, puffed feathers)
//   - riverside → feed & water access + wet litter
//   - home      → healthy read + a midday-heat watch
//
// Finch's voice follows the Finch Point system prompt: cheap-first triage,
// plain words, describes signs but never diagnoses, always points to a vet.

export type ChatMessage =
  | { id: number; role: "user"; kind: "text"; text: string }
  | { id: number; role: "finch"; kind: "text"; text: string }
  | { id: number; role: "finch"; kind: "clip" }
  | { id: number; role: "finch"; kind: "flag"; flagId: string };

export type FinchReply =
  | { kind: "text"; text: string }
  | { kind: "clip" }
  | { kind: "flag"; flagId: string };

export interface Beat {
  /** Status shown in the thinking bubble before this reply. Empty = plain dots. */
  think: string;
  /** How long Finch "thinks" before the reply lands (ms). */
  ms: number;
  reply: FinchReply;
}

export interface CoopScenario {
  coopId: string;
  /** How many detected birds to flag red in the camera + clip. */
  flagged: number;
  /** The clip Finch drops into the chat. */
  clip: { caption: string; timestamp: string; tone: "flag" | "good" };
  /** The thread Finch opens with. */
  opening: ChatMessage[];
  /** Starter chips under the opening message. */
  suggestions: string[];
  /** Intent engine for this coop. */
  respond: (input: string) => Beat[];
  /** Follow-up chips after a reply. */
  nextSuggestions: (reply: FinchReply) => string[];
}

const has = (text: string, re: RegExp) => re.test(text);

// ---- New coop — cold / temperature -------------------------------------

const newCoop: CoopScenario = {
  coopId: "new",
  flagged: 6,
  clip: { caption: "6 birds moving less than usual", timestamp: "today · 6:17 am", tone: "flag" },
  opening: [
    {
      id: 1,
      role: "finch",
      kind: "text",
      text: "6 birds are sitting still in the corner with puffed-up feathers while the rest move around. I flagged a short clip — want to see it?",
    },
  ],
  suggestions: ["Show me the flagged clip", "Why are they doing that?", "What do I do now?"],
  respond: (input) => {
    const t = input.toLowerCase().trim();
    if (has(t, /clip|flag|footage|video|show|see|pull up|alert|recording|camera/)) {
      return [
        { think: "Finding the clip I flagged in New coop…", ms: 1100, reply: { kind: "clip" } },
        {
          think: "",
          ms: 650,
          reply: {
            kind: "text",
            text: "That's the moment I flagged — 6 birds bunched in the corner, moving less than the rest. Want to know why?",
          },
        },
      ];
    }
    if (has(t, /why|serious|puffed|cold|reason|doing|mean|happen|wrong/)) {
      return [
        { think: "", ms: 550, reply: { kind: "text", text: "It may be the cold. Here's my read." } },
        { think: "Checking the shed conditions…", ms: 1200, reply: { kind: "flag", flagId: "cold" } },
      ];
    }
    if (has(t, /do|solve|help|fix|now|action|should|warm|handle/)) {
      return [
        {
          think: "Working out the cheapest fix first…",
          ms: 1000,
          reply: { kind: "flag", flagId: "cold" },
        },
      ];
    }
    return [
      {
        think: "",
        ms: 700,
        reply: {
          kind: "text",
          text: "I can show you the clip I flagged in New coop, or walk through what the birds' signs mean. Ask me either way.",
        },
      },
    ];
  },
  nextSuggestions: (reply) => {
    if (reply.kind === "clip") return ["Why are they doing that?", "What do I do now?"];
    if (reply.kind === "flag") return ["Show me the flagged clip", "Is it serious?"];
    return newCoop.suggestions;
  },
};

// ---- Riverside coop — feed & water + wet litter -------------------------

const riverside: CoopScenario = {
  coopId: "riverside",
  flagged: 4,
  clip: { caption: "4 birds hanging back from the line", timestamp: "today · 7:02 am", tone: "flag" },
  opening: [
    {
      id: 1,
      role: "finch",
      kind: "text",
      text: "Fewer birds are at the drinker line than usual and the litter under it looks damp. 4 have been eating less since Tuesday — I saved a clip. Want to see it?",
    },
  ],
  suggestions: ["Show me the flagged clip", "Why are they eating less?", "What should I check?"],
  respond: (input) => {
    const t = input.toLowerCase().trim();
    if (has(t, /clip|flag|footage|video|show|see|pull up|recording|camera/)) {
      return [
        { think: "Pulling the clip from Riverside…", ms: 1100, reply: { kind: "clip" } },
        {
          think: "",
          ms: 650,
          reply: {
            kind: "text",
            text: "There it is — 4 birds hanging back from the line while the rest feed. Want to know why?",
          },
        },
      ];
    }
    if (has(t, /why|eat|feed|drink|water|less|reason|hungry|appetite|serious/)) {
      return [
        {
          think: "",
          ms: 550,
          reply: {
            kind: "text",
            text: "Most of the time this is water or litter, not illness. Here's my read.",
          },
        },
        {
          think: "Checking feed, water and litter…",
          ms: 1200,
          reply: { kind: "flag", flagId: "feedWater" },
        },
      ];
    }
    if (has(t, /check|do|fix|help|litter|drinker|should|clean|now/)) {
      return [
        {
          think: "Ranking the cheapest checks first…",
          ms: 1000,
          reply: { kind: "flag", flagId: "feedWater" },
        },
      ];
    }
    return [
      {
        think: "",
        ms: 700,
        reply: {
          kind: "text",
          text: "I can show you the Riverside clip, or go through what's pulling their feed and water down. Ask me either way.",
        },
      },
    ];
  },
  nextSuggestions: (reply) => {
    if (reply.kind === "clip") return ["Why are they eating less?", "What should I check?"];
    if (reply.kind === "flag") return ["Show me the flagged clip", "Could it be serious?"];
    return riverside.suggestions;
  },
};

// ---- Home coop — healthy read + heat watch ------------------------------

const home: CoopScenario = {
  coopId: "home",
  flagged: 0,
  clip: { caption: "Flock active and well spread", timestamp: "today · 11:40 am", tone: "good" },
  opening: [
    {
      id: 1,
      role: "finch",
      kind: "text",
      text: "Good news from Home coop — the flock is active, well spread and drinking normally. I still ran a full check. Want to see it?",
    },
  ],
  suggestions: ["Show me the flock", "How does it look?", "Anything to watch?"],
  respond: (input) => {
    const t = input.toLowerCase().trim();
    if (has(t, /clip|show|flock|see|video|camera|view/)) {
      return [
        { think: "Pulling the current view of Home coop…", ms: 1000, reply: { kind: "clip" } },
        {
          think: "",
          ms: 600,
          reply: {
            kind: "text",
            text: "Flock's active and evenly spread, good numbers at the drinker. Nothing standing out.",
          },
        },
      ];
    }
    if (has(t, /watch|anything|heat|hot|worry|risk|later|careful/)) {
      return [
        {
          think: "",
          ms: 500,
          reply: { kind: "text", text: "Only one thing worth a glance as the day warms." },
        },
        {
          think: "Checking the temperature trend…",
          ms: 1000,
          reply: { kind: "flag", flagId: "heatWatch" },
        },
      ];
    }
    if (has(t, /how|look|read|check|status|doing|well|healthy|good/)) {
      return [
        { think: "Running the full read…", ms: 1100, reply: { kind: "flag", flagId: "heatWatch" } },
      ];
    }
    return [
      {
        think: "",
        ms: 700,
        reply: {
          kind: "text",
          text: "Home coop looks healthy. I can show you the current view or run a full read — just ask.",
        },
      },
    ];
  },
  nextSuggestions: (reply) => {
    if (reply.kind === "clip") return ["How does it look?", "Anything to watch?"];
    if (reply.kind === "flag") return ["Show me the flock", "Anything to watch?"];
    return home.suggestions;
  },
};

const scenarios: Record<string, CoopScenario> = {
  new: newCoop,
  riverside,
  home,
};

export function scenarioFor(coopId: string): CoopScenario {
  return scenarios[coopId] ?? newCoop;
}
