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

// Slug → the export holding that coop's frames, mirroring `framesByCoop` in the
// generated file. Each coop has its own set, so two coops never show the same
// picture.
const EXPORT_FOR = {
  new: "newCoopFrames",
  riverside: "riversideCoopFrames",
  home: "homeCoopFrames",
};

let sets = null;

function load() {
  if (sets) return sets;
  sets = {};
  const path = join(repoRoot, "src", "liveFrames.ts");
  if (!existsSync(path)) return sets;

  const source = readFileSync(path, "utf8");
  for (const [slug, name] of Object.entries(EXPORT_FOR)) {
    sets[slug] = parseExport(source, name);
  }
  return sets;
}

/** The capture a frame came from: "v10_10_2_39_193_01_2025031406531250" out of
 *  "frames/v10_..._f000300.jpg". Each capture is one camera at one sitting. */
const captureOf = (src) =>
  (src.split("/").pop() ?? "").replace(/_f\d+\.jpg$/i, "");

const cameras = new Map();

/**
 * The one capture a coop's camera shows.
 *
 * A coop's annotation range spans several captures — different cameras, angles
 * and times of day — so picking frames from the whole range made the morning
 * still and the clip look like two different places, and let a single clip cut
 * between cameras mid-playback. A real coop has one fixed camera, so each coop
 * is pinned to its longest capture and everything (still, clip, app playback)
 * draws from that. Longest wins because it gives the most footage; the name
 * breaks ties so the choice is stable across rebuilds.
 */
function cameraFor(coopSlug) {
  if (cameras.has(coopSlug)) return cameras.get(coopSlug);

  const all = (load()[coopSlug] ?? []).filter((f) => f.boxes.length > 0);
  const byCapture = new Map();
  for (const frame of all) {
    const key = captureOf(frame.src);
    if (!byCapture.has(key)) byCapture.set(key, []);
    byCapture.get(key).push(frame);
  }

  const best =
    [...byCapture.entries()].sort(
      (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]),
    )[0]?.[1] ?? [];

  const frames = [...best].sort((a, b) => a.id - b.id);
  cameras.set(coopSlug, frames);
  return frames;
}

/** Which capture each coop is pinned to — used by the startup log. */
export function cameraSummary() {
  return Object.keys(EXPORT_FOR).map((slug) => {
    const frames = cameraFor(slug);
    return {
      slug,
      capture: frames[0] ? captureOf(frames[0].src) : null,
      frames: frames.length,
    };
  });
}

/** A frame for one coop, or null when the dataset has not been built.
 *
 *  `index` rotates through the set so a demo run on two different days does not
 *  post a byte-identical picture; omit it for the most recent frame. */
export function frameForCoop(coopSlug, index) {
  const frames = cameraFor(coopSlug);
  if (frames.length === 0) return null;

  const frame =
    index === undefined
      ? frames[frames.length - 1]
      : frames[((index % frames.length) + frames.length) % frames.length];

  const path = join(framesDir, frame.src);
  if (!existsSync(path)) return null;

  return {
    path,
    id: frame.id,
    birds: frame.boxes.length,
    boxes: frame.boxes,
    care: frame.care ?? 0,
    watch: frame.watch ?? 0,
  };
}

/** A run of consecutive frames from the coop's camera. Consecutive so the birds
 *  move naturally between frames, and all from one capture so the clip never
 *  cuts to a different camera halfway through. */
export function clipFrames(coopSlug, count = 8) {
  const all = cameraFor(coopSlug);
  if (all.length === 0) return [];

  const span = Math.min(count, all.length);
  const start = Math.floor(Math.random() * (all.length - span + 1));

  return all.slice(start, start + span).flatMap((frame) => {
    const path = join(framesDir, frame.src);
    return existsSync(path) ? [{ path, boxes: frame.boxes, id: frame.id }] : [];
  });
}

/** Rotates daily, so the morning check-up does not repeat one still image. */
export const frameOfTheDay = (coopSlug) =>
  frameForCoop(coopSlug, Math.floor(Date.now() / 86_400_000));

/** A different frame each time it is asked for — the camera is meant to be
 *  live, so asking twice and getting the same still undercuts that. */
export const randomFrame = (coopSlug) =>
  frameForCoop(coopSlug, Math.floor(Math.random() * 1e6));
