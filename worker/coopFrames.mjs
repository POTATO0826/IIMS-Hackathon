// Which annotated camera frame belongs to which coop.
//
// The frames in ../public/frames are the real Nepal poultry dataset, and
// ../src/liveFrames.ts is the generated index the app's live camera plays back
// (scripts/build-live-frames.mjs writes it: annotation frames 198–212 are the
// at-risk set shown for New coop, the rest are the healthy set shared by the
// other coops). The workers read that same index rather than keeping a second
// copy, so the picture posted to the chat is the one the app would show.
//
// It is parsed rather than imported because it is TypeScript and these workers
// run as plain Node — the file is generated, so its shape is stable.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const framesDir = join(repoRoot, "public");

function parseExport(source, name) {
  const match = source.match(
    new RegExp(`export const ${name}: LiveFrame\\[\\] = (\\[[\\s\\S]*?\\]);`),
  );
  if (!match) return [];
  try {
    return JSON.parse(match[1]);
  } catch {
    return [];
  }
}

let sets = null;

function load() {
  if (sets) return sets;
  const path = join(repoRoot, "src", "liveFrames.ts");
  if (!existsSync(path)) {
    sets = { new: [], rest: [] };
    return sets;
  }
  const source = readFileSync(path, "utf8");
  sets = {
    new: parseExport(source, "newCoopFrames"),
    rest: parseExport(source, "restFrames"),
  };
  return sets;
}

/** A frame for one coop, or null when the dataset has not been built.
 *
 *  `index` rotates through the set so a demo run on two different days does not
 *  post a byte-identical picture; omit it for the most recent frame. */
export function frameForCoop(coopSlug, index) {
  const { new: newFrames, rest } = load();
  const all = coopSlug === "new" ? newFrames : rest;
  if (all.length === 0) return null;

  // Some frames in the set annotate no birds — the camera caught an empty
  // corner. Posting one of those reads as a broken detector, so prefer frames
  // with something in them and only fall back if the whole set is empty.
  const withBirds = all.filter((f) => f.boxes.length > 0);
  const frames = withBirds.length > 0 ? withBirds : all;

  const frame =
    index === undefined
      ? frames[frames.length - 1]
      : frames[((index % frames.length) + frames.length) % frames.length];

  const path = join(framesDir, frame.src);
  if (!existsSync(path)) return null;

  return { path, birds: frame.boxes.length, id: frame.id };
}

/** Rotates daily, so the morning check-up does not repeat one still image. */
export const frameOfTheDay = (coopSlug) =>
  frameForCoop(coopSlug, Math.floor(Date.now() / 86_400_000));

/** A different frame each time it is asked for — the camera is meant to be
 *  live, so asking twice and getting the same still undercuts that. */
export const randomFrame = (coopSlug) =>
  frameForCoop(coopSlug, Math.floor(Math.random() * 1e6));
