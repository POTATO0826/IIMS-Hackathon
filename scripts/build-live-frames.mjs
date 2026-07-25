// Parses Data2/annotations.xml and produces:
//   1) public/frames/<file>.jpg  — the real camera JPGs used by the live-camera UI
//   2) src/liveFrames.ts         — frame list + deduped chicken boxes per frame
//
// Coop mapping (per user request):
//   New coop        -> annotation frames 192..212
//   Riverside coop  -> annotation frames 0..190
//   Home coop       -> everything else (191, and 213 onwards)
//
// One set per coop, rather than "New coop and the rest": two coops drawing from
// a shared pool showed the same picture side by side, in the app and in the
// Telegram photos the worker posts.
//
// Boxes are normalized to 0..1 against the 640x360 source so the UI can scale
// them into any container.
//
// Per-bird health (`s`) is MOCK. The dataset labels every box activity_state
// "unknown", so there is no real per-chicken condition to read. Each box is
// assigned healthy/watch/care from a hash of the frame id and box index, using
// a per-coop mix that matches the coop's status in data.ts — New coop reads as
// the sick one, Home as the healthy one. It is deterministic, so a bird does
// not change colour between frames of the same shot, and the same assignment
// drives the app's live camera and the photos posted to Telegram.

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { dirname, basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const xml = readFileSync(join(root, "Data2", "annotations.xml"), "utf8");

const NEW_COOP = { lo: 192, hi: 212 };
const RIVERSIDE = { lo: 0, hi: 190 };
// Home coop takes whatever the other two do not claim.

const imageRe = /<image\s+id="(\d+)"\s+name="([^"]+)"\s+width="(\d+)"\s+height="(\d+)">([\s\S]*?)<\/image>/g;
const boxRe = /<box\s+label="chicken"[^>]*\bxtl="([\d.]+)"[^>]*\bytl="([\d.]+)"[^>]*\bxbr="([\d.]+)"[^>]*\bybr="([\d.]+)"/g;

// Share of birds in each state, per coop. Chosen to match how data.ts describes
// each coop, so the camera agrees with the status pill above it.
const HEALTH_MIX = {
  new: { care: 0.22, watch: 0.24 }, // "Needs attention"
  riverside: { care: 0.06, watch: 0.19 }, // "Worth a look"
  home: { care: 0.0, watch: 0.05 }, // "Doing well"
};

/** Stable pseudo-random in 0..1 from two integers — same bird, same verdict,
 *  every rebuild. */
function hash01(a, b) {
  let h = (a * 73_856_093) ^ (b * 19_349_663);
  h = Math.imul(h ^ (h >>> 15), 2_246_822_507);
  h = Math.imul(h ^ (h >>> 13), 3_266_489_909);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}

function healthFor(coopSlug, frameId, index) {
  const mix = HEALTH_MIX[coopSlug] ?? HEALTH_MIX.home;
  const r = hash01(frameId, index);
  if (r < mix.care) return "care";
  if (r < mix.care + mix.watch) return "watch";
  return "healthy";
}

function boxesFor(body, w, h) {
  const seen = new Set();
  const boxes = [];
  let m;
  while ((m = boxRe.exec(body))) {
    const xtl = +m[1], ytl = +m[2], xbr = +m[3], ybr = +m[4];
    const key = [xtl, ytl, xbr, ybr].map((n) => Math.round(n)).join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    boxes.push({
      x: +(xtl / w).toFixed(4),
      y: +(ytl / h).toFixed(4),
      w: +((xbr - xtl) / w).toFixed(4),
      h: +((ybr - ytl) / h).toFixed(4),
    });
  }
  return boxes;
}

const newCoop = [];
const riverside = [];
const home = [];
const toCopy = new Set();

let m;
while ((m = imageRe.exec(xml))) {
  const id = +m[1];
  const name = m[2];
  const w = +m[3];
  const h = +m[4];
  const boxes = boxesFor(m[5], w, h);
  boxRe.lastIndex = 0;

  // A frame with no annotated chicken is a shot of an empty corner. Keeping
  // them would play as a live camera that periodically sees nothing and post a
  // "0 birds detected" picture to the group chat.
  if (boxes.length === 0) continue;

  const slug =
    id >= NEW_COOP.lo && id <= NEW_COOP.hi
      ? "new"
      : id >= RIVERSIDE.lo && id <= RIVERSIDE.hi
        ? "riverside"
        : "home";

  const graded = boxes.map((box, i) => ({ ...box, s: healthFor(slug, id, i) }));
  const counts = {
    care: graded.filter((b) => b.s === "care").length,
    watch: graded.filter((b) => b.s === "watch").length,
  };

  ({ new: newCoop, riverside, home })[slug].push({
    id,
    src: `frames/${basename(name)}`,
    boxes: graded,
    // Precomputed so the UI and the chat caption do not each recount.
    care: counts.care,
    watch: counts.watch,
  });
  toCopy.add(name);
}

for (const set of [newCoop, riverside, home]) set.sort((a, b) => a.id - b.id);

// Copy the referenced JPGs into public/frames so Vite serves them at /frames/*.
const outDir = join(root, "public", "frames");
mkdirSync(outDir, { recursive: true });
let copied = 0;
for (const name of toCopy) {
  const from = join(root, "Data2", "images", name);
  const to = join(outDir, basename(name));
  if (existsSync(from)) {
    copyFileSync(from, to);
    copied++;
  } else {
    console.warn("missing:", from);
  }
}

const header = `// AUTO-GENERATED by scripts/build-live-frames.mjs — do not edit by hand.
// Real annotated poultry frames from Data2, served from /public/frames.
//
// Box coordinates are the dataset's own chicken annotations. \`s\` — the
// per-bird health verdict — is mock: the dataset has no per-chicken condition,
// so it is derived deterministically per coop. See the builder for why.
export type BirdHealth = "healthy" | "watch" | "care";
export interface DetBox { x: number; y: number; w: number; h: number; s: BirdHealth }
export interface LiveFrame {
  id: number;
  src: string;
  boxes: DetBox[];
  /** How many birds in this frame are flagged, precomputed. */
  care: number;
  watch: number;
}
`;

const body =
  header +
  `\nexport const newCoopFrames: LiveFrame[] = ${JSON.stringify(newCoop)};\n` +
  `\nexport const riversideCoopFrames: LiveFrame[] = ${JSON.stringify(riverside)};\n` +
  `\nexport const homeCoopFrames: LiveFrame[] = ${JSON.stringify(home)};\n` +
  `\n/** Frames by coop slug — what the live camera and the chat photos both read. */\n` +
  `export const framesByCoop: Record<string, LiveFrame[]> = {\n` +
  `  new: newCoopFrames,\n` +
  `  riverside: riversideCoopFrames,\n` +
  `  home: homeCoopFrames,\n` +
  `};\n` +
  `\n/** Kept so older imports still resolve. */\n` +
  `export const restFrames: LiveFrame[] = riversideCoopFrames;\n`;

writeFileSync(join(root, "src", "liveFrames.ts"), body);

console.log(
  `New coop: ${newCoop.length}, Riverside: ${riverside.length}, ` +
    `Home: ${home.length}, images copied: ${copied}`,
);
