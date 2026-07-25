// Draws the detection boxes onto a camera frame, and stitches frames into a
// short clip.
//
// The app overlays boxes in the DOM, which Telegram cannot do — a chat only
// gets a flat picture. So the same boxes are burned into the JPEG here, using
// the same three colours the live camera uses, and the reader sees which birds
// are the problem rather than a caption asserting it.
//
// Box coordinates are fractions of the source image, so they scale to whatever
// the frame's real pixel size turns out to be (the dataset mixes 16:9 and 4:3).

import sharp from "sharp";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Matches HEALTH_STYLE in src/components/LiveCamera.tsx. */
const STROKE = {
  healthy: "#12A150",
  watch: "#D48806",
  care: "#E5484D",
};
const FILL = {
  healthy: "none",
  watch: "#D4880629",
  care: "#E5484D33",
};

const escapeXml = (s) =>
  String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);

/** SVG overlay sized to the frame, so sharp can composite it in one pass. */
function overlaySvg(boxes, width, height, caption) {
  // Thin lines vanish on a phone screenshot; thick ones bury the bird.
  const stroke = Math.max(2, Math.round(width / 400));
  const rects = boxes
    .map((b) => {
      const x = (b.x * width).toFixed(1);
      const y = (b.y * height).toFixed(1);
      const w = (b.w * width).toFixed(1);
      const h = (b.h * height).toFixed(1);
      const state = b.s ?? "healthy";
      return (
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" ` +
        `fill="${FILL[state] ?? "none"}" stroke="${STROKE[state] ?? STROKE.healthy}" ` +
        `stroke-width="${stroke}"/>`
      );
    })
    .join("");

  // A caption bar along the bottom, so the picture still reads on its own if
  // Telegram collapses the message caption.
  const barH = Math.round(height * 0.09);
  const fontSize = Math.max(11, Math.round(barH * 0.52));
  const bar = caption
    ? `<rect x="0" y="${height - barH}" width="${width}" height="${barH}" fill="#000000B0"/>` +
      `<text x="${Math.round(width * 0.02)}" y="${height - barH / 2 + fontSize / 3}" ` +
      `font-family="Segoe UI, Arial, sans-serif" font-size="${fontSize}" fill="#FFFFFF">` +
      `${escapeXml(caption)}</text>`
    : "";

  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${rects}${bar}</svg>`,
  );
}

/** One annotated frame as a JPEG buffer. */
export async function annotateFrame(framePath, boxes, caption) {
  const image = sharp(framePath);
  const { width, height } = await image.metadata();
  if (!width || !height) throw new Error(`Unreadable frame: ${framePath}`);

  return await image
    .composite([{ input: overlaySvg(boxes, width, height, caption), top: 0, left: 0 }])
    .jpeg({ quality: 86 })
    .toBuffer();
}

/** Counts for a caption: "12 chickens · 3 need care · 2 to watch". */
export function describeFrame(boxes) {
  const care = boxes.filter((b) => b.s === "care").length;
  const watch = boxes.filter((b) => b.s === "watch").length;
  const parts = [`${boxes.length} chickens detected`];
  if (care) parts.push(`${care} need care`);
  if (watch) parts.push(`${watch} to watch`);
  if (!care && !watch) parts.push("all healthy");
  return parts.join(" · ");
}

/**
 * Stitch annotated frames into an MP4, returned as a buffer.
 *
 * yuv420p and the even-dimension scale filter are what make the result playable
 * in Telegram's inline player — without them some clients show a black frame or
 * refuse the file outright. Frames go to a temp dir because ffmpeg's image2
 * demuxer wants a numbered sequence on disk; the buffer is read back before the
 * directory is removed, so nothing leaks.
 */
export async function buildClipBuffer(frames, options) {
  const dir = await mkdtemp(join(tmpdir(), "finch-clip-"));
  try {
    let i = 0;
    for (const frame of frames) {
      const jpeg = await annotateFrame(
        frame.path,
        frame.boxes,
        options?.caption ?? describeFrame(frame.boxes),
      );
      await writeFile(join(dir, `f${String(i++).padStart(4, "0")}.jpg`), jpeg);
    }

    const out = join(dir, "clip.mp4");
    await run("ffmpeg", [
      "-y",
      "-framerate", String(options?.fps ?? 2),
      "-i", join(dir, "f%04d.jpg"),
      "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      "-movflags", "+faststart",
      out,
    ]);

    const { readFile } = await import("node:fs/promises");
    return await readFile(out);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
