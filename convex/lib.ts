// Plain helpers shared by the Convex functions. No queries or mutations here —
// this module is just bundled alongside them.

import type { Doc } from "./_generated/dataModel";

/** The farm runs on Nepal time (UTC+05:45); "today" means today *there*, not in
 *  whatever region the deployment happens to sit in. */
export const FARM_TZ_OFFSET_MIN = 345;

/** "2026-07-24" for a given epoch-ms instant, in farm-local time. */
export function dateKey(ts: number): string {
  const local = new Date(ts + FARM_TZ_OFFSET_MIN * 60_000);
  return local.toISOString().slice(0, 10);
}

/** "7:12 am", farm-local — the format the UI and the WhatsApp messages use. */
export function timeLabel(ts: number): string {
  const local = new Date(ts + FARM_TZ_OFFSET_MIN * 60_000);
  const h = local.getUTCHours();
  const m = local.getUTCMinutes().toString().padStart(2, "0");
  const suffix = h < 12 ? "am" : "pm";
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${suffix}`;
}

export type Health = "healthy" | "watch" | "care";

const RANK: Record<Health, number> = { healthy: 0, watch: 1, care: 2 };

/** The worst status in a set — a farm is only as healthy as its sickest coop. */
export function worstStatus(statuses: Health[]): Health {
  return statuses.reduce<Health>(
    (worst, s) => (RANK[s] > RANK[worst] ? s : worst),
    "healthy",
  );
}

export const statusEmoji: Record<Health, string> = {
  healthy: "🟢",
  watch: "🟡",
  care: "🔴",
};

/** "SI" from "Sita", "DA" from "Dr. Anita" — matches the UI's avatar style. */
export function initialsOf(name: string): string {
  const clean = name.replace(/^Dr\.?\s+/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
}

/** Clinical signs the detector can emit, ordered by how much they matter, with
 *  the plain-language phrasing Hermes should use when it mentions them. Farmers
 *  get the symptom, never a diagnosis. */
export const SIGN_MEANING: Record<string, { severity: Health; phrase: string }> = {
  eye_closed: { severity: "care", phrase: "eyes closed while others are active" },
  eye_half: { severity: "watch", phrase: "half-closed eyes" },
  comb_cyanotic: { severity: "care", phrase: "a very dark comb" },
  comb_pale: { severity: "care", phrase: "a pale comb" },
  beak_open: { severity: "watch", phrase: "open-beak breathing" },
  puffed: { severity: "watch", phrase: "puffed feathers" },
  huddled: { severity: "watch", phrase: "huddling together" },
};

/** Turn a window of readings into the numbers everything else quotes: how
 *  active the flock was, how much of it was at the feed line, and which
 *  clinical signs showed up. One place so the app and Hermes never disagree. */
export function summarise(observations: Doc<"observations">[]) {
  if (observations.length === 0) {
    return {
      samples: 0,
      activity: 0,
      avgChickens: 0,
      feedingRate: 0,
      drinkingRate: 0,
      signs: [] as {
        label: string;
        count: number;
        windows: number;
        severity: Health;
        phrase: string;
      }[],
      status: "healthy" as Health,
    };
  }

  const sum = (f: (o: Doc<"observations">) => number) =>
    observations.reduce((t, o) => t + f(o), 0);

  const avgChickens = sum((o) => o.counts.chickens) / observations.length;

  // A sign's count is the most birds seen showing it *at once*, not the total
  // across every window — the same sick bird appearing in forty frames is one
  // bird, not forty. `windows` says how persistent it was.
  const peak = new Map<string, { count: number; windows: number }>();
  for (const o of observations) {
    for (const s of o.signs) {
      if (s.count <= 0) continue;
      const seen = peak.get(s.label);
      if (!seen) peak.set(s.label, { count: s.count, windows: 1 });
      else {
        seen.count = Math.max(seen.count, s.count);
        seen.windows += 1;
      }
    }
  }

  const signs = [...peak.entries()]
    .map(([label, { count, windows }]) => {
      const meaning = SIGN_MEANING[label];
      return {
        label,
        count,
        windows,
        severity: meaning?.severity ?? ("watch" as Health),
        phrase: meaning?.phrase ?? label.replace(/_/g, " "),
      };
    })
    .sort((a, b) => b.count - a.count);

  const activity = sum((o) => o.activity) / observations.length;
  // Low movement is itself a sign — a flock that stops moving is the earliest
  // thing the cameras can see, before any clinical sign is readable.
  // A sign has to show up in more than one window before it moves the status —
  // one bad frame is a detector artefact, not a sick bird.
  const statuses: Health[] = signs
    .filter((s) => s.windows >= 2 || observations.length < 2)
    .map((s) => s.severity);
  if (activity < 0.25) statuses.push("care");
  else if (activity < 0.45) statuses.push("watch");

  return {
    samples: observations.length,
    activity,
    avgChickens,
    feedingRate: avgChickens > 0 ? sum((o) => o.counts.atFeeder) / observations.length / avgChickens : 0,
    drinkingRate: avgChickens > 0 ? sum((o) => o.counts.atDrinker) / observations.length / avgChickens : 0,
    signs,
    status: worstStatus(statuses),
  };
}

/** Six evenly spaced activity bars across a window — the sparkline shape the
 *  Insights cards draw. */
export function activityBars(observations: Doc<"observations">[], buckets = 6): number[] {
  if (observations.length === 0) return new Array(buckets).fill(0);
  const sorted = [...observations].sort((a, b) => a.ts - b.ts);
  const first = sorted[0]!.ts;
  const last = sorted[sorted.length - 1]!.ts;
  const span = Math.max(1, last - first);

  const totals = new Array(buckets).fill(0);
  const counts = new Array(buckets).fill(0);
  for (const o of sorted) {
    const i = Math.min(buckets - 1, Math.floor(((o.ts - first) / span) * buckets));
    totals[i] += o.activity;
    counts[i] += 1;
  }
  return totals.map((t, i) => (counts[i] ? Number((t / counts[i]).toFixed(2)) : 0));
}

export function activityLevel(activity: number): string {
  if (activity >= 0.7) return "High";
  if (activity >= 0.45) return "Normal";
  return "Low";
}

// ---- Coop temperature -------------------------------------------------
// Mirrors src/lib/coopMetrics.ts so the morning check-up and the app's
// environment panel never disagree about whether a coop is too cold.

export type TempState = "cold" | "ok" | "hot";

/** The comfortable band (°C) for a flock of a given age. Brooding starts near
 *  34 °C at hatch and steps down ~3 °C a week toward an ~18–24 °C ambient
 *  comfort zone for grown chickens; chicks get a tighter band. */
export function idealTempRange(ageDays: number): { min: number; max: number } {
  const weeks = ageDays / 7;
  const centre = Math.max(21, 34 - weeks * 3);
  const half = weeks < 5 ? 1.5 : 3;
  return { min: Math.round(centre - half), max: Math.round(centre + half) };
}

export function tempVerdict(
  tempC: number,
  ageDays: number,
): { state: TempState; min: number; max: number; note: string } {
  const { min, max } = idealTempRange(ageDays);
  if (tempC < min) {
    return { state: "cold", min, max, note: "below ideal — keep them warm tonight" };
  }
  if (tempC > max) {
    return { state: "hot", min, max, note: "above ideal — add shade and airflow" };
  }
  return { state: "ok", min, max, note: "in the comfortable range" };
}

export const tempEmoji: Record<TempState, string> = {
  cold: "🥶",
  ok: "🌡️",
  hot: "🥵",
};
