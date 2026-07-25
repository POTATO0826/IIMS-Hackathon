import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LiveFrame } from "../liveFrames";

// A compact, auto-looping clip card that Finch drops into the chat when asked to
// "pull up the flagged clip". It replays a short run of real annotated frames
// and draws the red boxes over the birds that were moving less than usual — the
// same overlay idea as LiveCamera, trimmed down to sit inside a chat bubble.

const RED = "var(--red)";

interface FinchClipProps {
  frames: LiveFrame[];
  /** How many detected birds to mark red. */
  flagged: number;
  caption: string;
  timestamp: string;
  /** "flag" = red flagged clip; "good" = an all-clear read. */
  tone?: "flag" | "good";
  /** ms between frames. */
  interval?: number;
  height?: number;
}

export function FinchClip({
  frames,
  flagged,
  caption,
  timestamp,
  tone = "flag",
  interval = 650,
  height = 150,
}: FinchClipProps) {
  const good = tone === "good";
  const accent = good ? "var(--green)" : RED;
  const captionBg = good ? "var(--green-soft)" : "var(--red-soft)";
  const captionInk = good ? "var(--green-ink)" : "var(--red-ink)";
  const [i, setI] = useState(0);

  useEffect(() => {
    if (frames.length <= 1) return;
    const id = setInterval(() => setI((p) => (p + 1) % frames.length), interval);
    return () => clearInterval(id);
  }, [frames.length, interval]);

  const frame = frames[i];
  if (!frame) return null;

  return (
    <div
      style={{
        borderRadius: 14,
        overflow: "hidden",
        background: "oklch(0.2 0 0)",
        border: "1px solid var(--warm-border)",
        maxWidth: 250,
      }}
    >
      <div style={{ position: "relative", height, background: "oklch(0.2 0 0)" }}>
        <ClipStage frame={frame} flagged={flagged} />

        {/* Badge — FLAGGED (red) or LIVE (green, all-clear) */}
        <span
          style={{
            position: "absolute",
            left: 10,
            top: 9,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            background: accent,
            color: "oklch(0.99 0 0)",
            borderRadius: 999,
            padding: "3px 9px",
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: "0.06em",
          }}
        >
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "oklch(0.99 0 0)" }} />
          {good ? "LIVE" : "FLAGGED"}
        </span>

        {/* Timestamp */}
        <span
          style={{
            position: "absolute",
            right: 10,
            bottom: 9,
            background: "oklch(0.2 0 0 / 0.6)",
            color: "oklch(0.95 0 0)",
            borderRadius: 999,
            padding: "3px 9px",
            fontSize: 10.5,
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {timestamp}
        </span>
      </div>

      {/* Caption strip */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "9px 12px",
          background: captionBg,
        }}
      >
        <span style={{ width: 9, height: 9, borderRadius: 3, background: accent, flex: "none" }} />
        <span style={{ fontSize: 12.5, fontWeight: 600, color: captionInk, lineHeight: 1.35 }}>
          {caption}
        </span>
      </div>
    </div>
  );
}

/** The frame plus its red detection boxes, letterboxed with `contain` so the box
 *  coordinates (fractions of the source image) line up on either frame shape. */
function ClipStage({ frame, flagged }: { frame: LiveFrame; flagged: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [host, setHost] = useState({ w: 0, h: 0 });
  const [natural, setNatural] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setHost({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth) {
      setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    }
  }, [frame.src]);

  const scale =
    natural.w > 0 && natural.h > 0 && host.w > 0
      ? Math.min(host.w / natural.w, host.h / natural.h)
      : 0;
  const picW = natural.w * scale;
  const picH = natural.h * scale;
  const offsetX = (host.w - picW) / 2;
  const offsetY = (host.h - picH) / 2;

  return (
    <div ref={hostRef} style={{ position: "absolute", inset: 0 }}>
      <img
        ref={imgRef}
        src={frame.src}
        alt="Flagged coop clip"
        onLoad={(e) =>
          setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
        }
        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
      />
      {scale > 0 &&
        frame.boxes.slice(0, flagged).map((b, idx) => (
          <span
            key={idx}
            style={{
              position: "absolute",
              left: offsetX + b.x * picW,
              top: offsetY + b.y * picH,
              width: b.w * picW,
              height: b.h * picH,
              border: `2px solid ${RED}`,
              background: "oklch(0.6 0.14 30 / 0.16)",
              borderRadius: 4,
              boxSizing: "border-box",
              pointerEvents: "none",
            }}
          />
        ))}
    </div>
  );
}
