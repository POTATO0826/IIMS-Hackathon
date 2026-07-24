import { useEffect, useState } from "react";
import type { LiveFrame } from "../liveFrames";

const BLUE = "#3478F6";

interface LiveCameraProps {
  frames: LiveFrame[];
  /**
   * How many detected chickens to flag red as "moving less than usual".
   * The remaining chickens are drawn as plain blue detection boxes.
   */
  flagged: number;
  /** ms between frames. */
  interval?: number;
  height?: number;
}

// Plays a sequence of real annotated poultry frames like a live camera feed,
// overlaying the chicken detection boxes from the dataset on top of each frame.
// A subset of chickens is flagged red ("moving less than usual"); the rest are
// plain blue detections.
export function LiveCamera({ frames, flagged, interval = 700, height = 190 }: LiveCameraProps) {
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
        position: "relative",
        height,
        background: "oklch(0.2 0 0)",
        borderRadius: 14,
        marginTop: 12,
        overflow: "hidden",
      }}
    >
      <img
        src={frame.src}
        alt="Coop camera"
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />

      {/* Detection overlays — positioned as % so they scale with the frame.
          The first `flagged` boxes are red ("moving less"), the rest blue. */}
      {frame.boxes.map((b, idx) => {
        const isFlagged = idx < flagged;
        const color = isFlagged ? "var(--red)" : BLUE;
        return (
          <span
            key={idx}
            style={{
              position: "absolute",
              left: `${b.x * 100}%`,
              top: `${b.y * 100}%`,
              width: `${b.w * 100}%`,
              height: `${b.h * 100}%`,
              border: `2px solid ${color}`,
              background: "transparent",
              borderRadius: 4,
              boxSizing: "border-box",
            }}
          >
            {isFlagged && (
              <span
                style={{
                  position: "absolute",
                  left: -2,
                  bottom: "100%",
                  marginBottom: 2,
                  background: "var(--red)",
                  color: "oklch(0.99 0 0)",
                  fontSize: 9,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  padding: "1px 4px",
                  borderRadius: 3,
                  whiteSpace: "nowrap",
                }}
              >
                moving less
              </span>
            )}
          </span>
        );
      })}

      {/* LIVE badge */}
      <span
        style={{
          position: "absolute",
          left: 12,
          top: 10,
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          background: "oklch(0.2 0 0 / 0.6)",
          color: "oklch(0.99 0 0)",
          borderRadius: 999,
          padding: "4px 10px",
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: "0.06em",
        }}
      >
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--red)" }} />
        LIVE
      </span>

      {/* Detection count */}
      <span
        style={{
          position: "absolute",
          right: 12,
          bottom: 10,
          background: "oklch(0.2 0 0 / 0.6)",
          color: "oklch(0.99 0 0)",
          borderRadius: 999,
          padding: "5px 10px",
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        {frame.boxes.length} chickens detected
      </span>
    </div>
  );
}
