// Finch's poultry "memory" — a small, curated knowledge base of husbandry
// guidance the assistant draws on to explain what a sign means and what a
// farmer can do about it.
//
// House rules (mirrored from the real agent in convex/agent.ts):
//   - Describe what a sign generally means; never diagnose or name a disease.
//   - Never suggest medication or dosage.
//   - Keep it to plain husbandry actions a carer can take today.
//   - The vet makes the call — every card defers to them.

export interface KnowledgeEntry {
  id: string;
  title: string;
  /** What this sign tends to mean, in general terms. */
  why: string;
  /** Practical, non-medical things a carer can do now. */
  whatToDo: string[];
  source: string;
}

export const knowledge: Record<string, KnowledgeEntry> = {
  coldStress: {
    id: "coldStress",
    title: "Puffed feathers & sitting still",
    why: "Birds fluff up to trap warmth and sit tight to save energy. Together, in a few birds at once, it usually points to cold — especially on a cold night or in a draughty corner.",
    whatToDo: [
      "Block draughts and add dry bedding so they can nestle in.",
      "Give a warm, sheltered corner away from the wind.",
      "Keep fresh water within easy reach so they don't have to move far.",
      "Watch the huddled birds through the evening for any change.",
    ],
    source: "Finch poultry knowledge · warmth & shelter",
  },
  reducedFeeding: {
    id: "reducedFeeding",
    title: "Eating less than usual",
    why: "A drop in feeding across a couple of days often follows cold, stress, or crowding at the feeder. It matters most when the same birds stay off their feed.",
    whatToDo: [
      "Refresh feed and water — stale or fouled feed puts birds off.",
      "Add a second feeder so shy birds aren't crowded out.",
      "Keep the coop warm and calm so they feel settled enough to eat.",
      "Note which birds stay off their feed to tell the vet.",
    ],
    source: "Finch poultry knowledge · feeding & water",
  },
  crowding: {
    id: "crowding",
    title: "Not enough floor space",
    why: "When a coop runs tight on space, birds compete at the feeder, get less rest, and warm the air unevenly. It can quietly drag activity and feeding down.",
    whatToDo: [
      "Give the flock more floor space or split it across two coops.",
      "Spread feeders and drinkers so every bird can reach one.",
      "Keep bedding dry — crowded coops get damp faster.",
    ],
    source: "Finch poultry knowledge · housing & space",
  },
  lowActivity: {
    id: "lowActivity",
    title: "Low activity on the camera",
    why: "A quiet flock isn't always unwell — birds slow down when it's cold, dim, or early. It's worth a closer look when only some birds are still while the rest move normally.",
    whatToDo: [
      "Compare with the flagged clip to see which birds are slow.",
      "Check warmth, light, and that water is easy to reach.",
      "Look again after the next feed to see if they pick up.",
    ],
    source: "Finch poultry knowledge · behaviour",
  },
};

/** The default entry when Finch is asked a general "why / what do I do" question. */
export const DEFAULT_KNOWLEDGE_ID = "coldStress";
