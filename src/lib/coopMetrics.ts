// Small domain helpers for the Insights "environment & flock" panel.
//
// These encode ordinary poultry husbandry rules of thumb, not diagnosis:
//   - chicks are brooded hot and the target drops as they feather up;
//   - grown birds are comfortable in a mild ambient band;
//   - birds need a floor-space minimum, below which a coop is crowded.
// They turn raw numbers (age, temperature, size) into a plain verdict the UI
// can colour and label.

export interface TempRange {
  min: number;
  max: number;
}

/**
 * The comfortable temperature band (°C) for a flock of a given age. Brooding
 * starts around 34 °C at hatch and steps down ~3 °C a week toward an ~18–24 °C
 * ambient comfort zone for grown birds. Young chicks get a tighter band.
 */
export function idealTempRange(ageDays: number): TempRange {
  const weeks = ageDays / 7;
  const center = Math.max(21, 34 - weeks * 3);
  const half = weeks < 5 ? 1.5 : 3;
  return { min: Math.round(center - half), max: Math.round(center + half) };
}

export type TempState = "cold" | "ok" | "hot";

export interface TempVerdict {
  state: TempState;
  range: TempRange;
  /** A short, plain sentence for the gauge caption. */
  label: string;
}

export function tempVerdict(tempC: number, ageDays: number): TempVerdict {
  const range = idealTempRange(ageDays);
  if (tempC < range.min) {
    return { state: "cold", range, label: "Below ideal — keep them warm tonight" };
  }
  if (tempC > range.max) {
    return { state: "hot", range, label: "Above ideal — add shade and airflow" };
  }
  return { state: "ok", range, label: "In the comfortable range" };
}

/** Recommended minimum floor space per bird (ft²). A gentle, general figure. */
export const MIN_SQFT_PER_BIRD = 2;

export interface DensityRead {
  /** Floor space per bird, ft². */
  sqFtPerBird: number;
  /** Birds per ft², the inverse — handy for a compact stat. */
  birdsPerSqFt: number;
  crowded: boolean;
}

export function density(chickens: number, areaSqFt: number): DensityRead {
  const sqFtPerBird = areaSqFt / chickens;
  return {
    sqFtPerBird,
    birdsPerSqFt: chickens / areaSqFt,
    crowded: sqFtPerBird < MIN_SQFT_PER_BIRD,
  };
}

/** e.g. 45 → "6 wks", 8 → "8 days". A friendly age label. */
export function ageLabel(ageDays: number): string {
  if (ageDays < 14) return `${ageDays} days`;
  return `${Math.round(ageDays / 7)} wks`;
}
