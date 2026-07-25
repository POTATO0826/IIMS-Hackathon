// Finch Point's flag library — the structured "read" the assistant returns for
// each coop, in the house output format:
//
//   What I see  ·  Most likely (check first)  ·  Could also be  ·  Do now  ·  vet
//
// House rules (from the Finch Point system prompt):
//   - Cheap-first triage: environment & management before equipment before disease.
//   - Every cause carries a cost tag: FREE, CHEAP, or NEEDS VET.
//   - Never name a disease as a diagnosis. "Could also be" is a possibility only.
//   - Every health read ends by pointing to a vet or the district livestock office.

export type CauseTag = "FREE" | "CHEAP" | "NEEDS VET";

export interface FlagCause {
  /** The cause + a one-line check action, plain language. */
  text: string;
  tag: CauseTag;
}

export interface FinchFlag {
  id: string;
  /** "flag" = something to fix; "clear" = an all-looks-good read. */
  tone: "flag" | "clear";
  whatISee: string;
  /** Ranked cheapest-first. */
  mostLikely: FlagCause[];
  /** Disease/other possibility — phrased as a possibility, never a diagnosis. */
  couldAlsoBe?: string;
  doNow: string;
}

export const flags: Record<string, FinchFlag> = {
  // New coop — cold / temperature.
  cold: {
    id: "cold",
    tone: "flag",
    whatISee:
      "6 birds are bunched into one corner with their feathers puffed up, sitting still while the rest of the flock moves around. Activity there is low.",
    mostLikely: [
      {
        text: "Cold pulling them together — a cold night or a draught. Add a cloth layer over the frame and close the windward side.",
        tag: "FREE",
      },
      { text: "Heat source off — check the brooder is on and working.", tag: "FREE" },
      { text: "Draught from one open side — cover that side with cloth.", tag: "FREE" },
    ],
    couldAlsoBe:
      "If those birds also go drowsy and off their feed and it carries on, signs like this are also seen in early illness.",
    doNow: "Add a cloth layer on the windward side and check the heat source tonight.",
  },

  // Riverside coop — feed & water access + wet litter.
  feedWater: {
    id: "feedWater",
    tone: "flag",
    whatISee:
      "Fewer birds at the drinker line than usual, and the litter under it looks dark and damp. A few birds are hanging back from the feeder.",
    mostLikely: [
      {
        text: "Low water intake — check the drinker line for pressure, leaks or blockages.",
        tag: "FREE",
      },
      {
        text: "Wet litter from a leak — fix the leak and add dry bedding so it dries out.",
        tag: "CHEAP",
      },
      {
        text: "Feeder access — make sure feeders aren't empty or blocked, and add a point if birds crowd.",
        tag: "CHEAP",
      },
    ],
    couldAlsoBe:
      "If the droppings turn loose or off-colour and this keeps up, less feed and water can also come with early illness.",
    doNow: "Check the drinker line first, then dry out that damp patch.",
  },

  // Home coop — healthy read + a midday-heat watch item.
  heatWatch: {
    id: "heatWatch",
    tone: "clear",
    whatISee:
      "The flock is active and spread evenly, with good numbers at the drinker line and dry litter underneath. This looks like a healthy shed.",
    mostLikely: [
      {
        text: "Midday warmth is building — if birds start panting with open beaks or hold their wings away from the body, remove a cloth layer to let more air through.",
        tag: "FREE",
      },
    ],
    doNow: "Nothing urgent — keep the routine and watch for open-beak panting in the hottest part of the day.",
  },
};
