// The scripted brain behind the Finch chat on the coop page.
//
// It is deliberately not a language model: it keyword-matches what the farmer
// typed and returns a short sequence of "beats" — a thinking status, a pause,
// then a reply — so the conversation feels like Finch is looking things up and
// answering, while staying entirely offline and predictable for a demo.
//
// Finch's voice matches the real agent (convex/agent.ts): a sentence or two,
// plain words, names the coop and the birds, describes signs but never
// diagnoses or prescribes.

export type ChatMessage =
  | { id: number; role: "user"; kind: "text"; text: string }
  | { id: number; role: "finch"; kind: "text"; text: string }
  | { id: number; role: "finch"; kind: "clip"; caption?: string }
  | { id: number; role: "finch"; kind: "knowledge"; entryId: string };

export type FinchReply =
  | { kind: "text"; text: string }
  | { kind: "clip"; caption?: string }
  | { kind: "knowledge"; entryId: string };

export interface Beat {
  /** Status shown in the thinking bubble before this reply. Empty = plain dots. */
  think: string;
  /** How long Finch "thinks" before the reply lands (ms). */
  ms: number;
  reply: FinchReply;
}

export interface ScriptContext {
  coopName: string;
  flagged: number;
}

const has = (text: string, re: RegExp) => re.test(text);

export function respondTo(input: string, ctx: ScriptContext): Beat[] {
  const text = input.toLowerCase().trim();
  const { coopName, flagged } = ctx;

  // 1. "Pull up the flagged clip you alerted me about."
  if (has(text, /clip|flag|footage|video|show|see |pull up|alert|recording|camera/)) {
    return [
      {
        think: `Finding the clip I flagged in ${coopName}…`,
        ms: 1100,
        reply: {
          kind: "clip",
          caption: `${flagged} birds moving less than usual`,
        },
      },
      {
        think: "",
        ms: 650,
        reply: {
          kind: "text",
          text: `That's the moment I flagged — ${flagged} birds bunched in the corner, moving less than the rest. Want to know why?`,
        },
      },
    ];
  }

  // 2. "Is it serious / why is this happening?"
  if (has(text, /serious|why|puffed|cold|unwell|sick|wrong|what.*mean|happen/)) {
    return [
      {
        think: "",
        ms: 550,
        reply: {
          kind: "text",
          text: "It may be — let me pull what I know about that sign.",
        },
      },
      {
        think: "Checking my poultry knowledge…",
        ms: 1200,
        reply: { kind: "knowledge", entryId: "coldStress" },
      },
    ];
  }

  // 3. Feeding questions.
  if (has(text, /eat|feed|food|hungry|appetite|feeder/)) {
    return [
      {
        think: "Looking at the feeding notes…",
        ms: 1100,
        reply: { kind: "knowledge", entryId: "reducedFeeding" },
      },
    ];
  }

  // 4. Space / crowding.
  if (has(text, /space|crowd|room|size|small|tight|dens|square|sq ?ft/)) {
    return [
      {
        think: "Checking the coop's floor space…",
        ms: 1000,
        reply: { kind: "knowledge", entryId: "crowding" },
      },
    ];
  }

  // 5. "What can I do now?"
  if (has(text, /do|solve|help|fix|now|action|should i|handle|warm/)) {
    return [
      {
        think: "Looking up what helps…",
        ms: 1000,
        reply: { kind: "knowledge", entryId: "coldStress" },
      },
    ];
  }

  // Fallback — stay in voice, offer what Finch can actually show.
  return [
    {
      think: "",
      ms: 700,
      reply: {
        kind: "text",
        text: `I can show you the clip I flagged in ${coopName}, or explain what the birds' signs usually mean. Ask me either way.`,
      },
    },
  ];
}

/** The thread Finch opens the coop page with. */
export const openingMessages: ChatMessage[] = [
  {
    id: 1,
    role: "finch",
    kind: "text",
    text: "The camera sees 6 birds sitting still near the corner with puffed feathers. I flagged a short clip — want to see it?",
  },
];

/** Starter chips shown under the opening message. */
export const openingSuggestions = [
  "Show me the flagged clip",
  "Is it serious?",
  "What can I do now?",
];
