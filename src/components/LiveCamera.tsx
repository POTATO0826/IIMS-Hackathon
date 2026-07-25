import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LiveFrame } from "../liveFrames";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ExpandIcon,
  PauseIcon,
  PlayIcon,
} from "./icons";

const RED = "var(--red)";

/** Every detected bird carries its own verdict, so the boxes are coloured per
 *  chicken rather than "the first N are flagged". Same three states the coop
 *  cards and the Insights tab use. */
const HEALTH_STYLE = {
  healthy: { color: "#12A150", fill: "transparent", label: "healthy" },
  watch: { color: "#D48806", fill: "oklch(0.75 0.14 75 / 0.16)", label: "watch" },
  care: { color: RED, fill: "oklch(0.6 0.14 30 / 0.20)", label: "needs care" },
} as const;

/** Above this many detections the per-box labels turn into unreadable clutter. */
const LABEL_LIMIT_INLINE = 12;
const LABEL_LIMIT_EXPANDED = 30;

interface LiveCameraProps {
  frames: LiveFrame[];
  /** Accepted for compatibility with older callers. Each bird now carries its
   *  own verdict in the frame data, so nothing reads this. */
  flagged?: number;
  /** ms between frames. */
  interval?: number;
  height?: number;
}

// Plays a sequence of real annotated poultry frames like a live camera feed,
// overlaying the chicken detection boxes from the dataset on top of each frame.
// Every box is coloured by that bird's condition — green healthy, amber worth
// watching, red needs care — so the feed shows which chickens are the problem,
// not just that chickens are present. Tapping the expand icon opens the feed
// fullscreen, where the boxes are big enough to read and the playback can be
// stepped frame by frame.
export function LiveCamera({ frames, interval = 700, height = 190 }: LiveCameraProps) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (frames.length <= 1 || !playing) return;
    const id = setInterval(() => setI((p) => (p + 1) % frames.length), interval);
    return () => clearInterval(id);
  }, [frames.length, interval, playing]);

  const stepFrame = (dir: number) =>
    setI((p) => ((p + dir) % frames.length + frames.length) % frames.length);

  // While the fullscreen view is open: Esc closes it, arrows step frames, and
  // the page behind it stops scrolling.
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
      else if (e.key === "ArrowRight") stepFrame(1);
      else if (e.key === "ArrowLeft") stepFrame(-1);
      else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [expanded, frames.length]);

  const frame = frames[i];
  if (!frame) return null;

  const flaggedHere = frame.care;

  return (
    <>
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
        <CameraStage frame={frame} expanded={false} />

        {/* LIVE badge */}
        <span style={badgeStyle("left")}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: RED }} />
          LIVE
        </span>

        {/* Expand */}
        <button
          onClick={() => setExpanded(true)}
          aria-label="Expand camera to fullscreen"
          title="Expand"
          style={{
            position: "absolute",
            right: 10,
            top: 8,
            width: 30,
            height: 30,
            borderRadius: 9,
            border: "none",
            background: "oklch(0.2 0 0 / 0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 0,
          }}
        >
          <ExpandIcon size={16} color="oklch(0.99 0 0)" />
        </button>

        {/* Detection count */}
        <span
          style={{
            position: "absolute",
            right: 10,
            bottom: 9,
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

      <Legend care={frame.care} watch={frame.watch} style={{ marginTop: 10 }} />

      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Coop camera, fullscreen"
          onClick={() => setExpanded(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "oklch(0.13 0 0 / 0.95)",
            backdropFilter: "blur(8px)",
            display: "flex",
            flexDirection: "column",
            gap: 14,
            padding: "18px clamp(16px, 4vw, 40px) 22px",
          }}
        >
          {/* Header */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ display: "flex", alignItems: "center", gap: 12, flex: "none" }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "oklch(0.99 0 0)", fontSize: 17, fontWeight: 700 }}>
                Inside the coop · live camera
              </div>
              <div style={{ color: "oklch(0.75 0 0)", fontSize: 13, marginTop: 2 }}>
                {frame.boxes.length} chickens detected
                {flaggedHere > 0 && ` · ${flaggedHere} need care`}
              </div>
            </div>
            <button
              onClick={() => setExpanded(false)}
              aria-label="Close fullscreen camera"
              style={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                border: "none",
                background: "oklch(1 0 0 / 0.12)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "none",
                padding: 0,
              }}
            >
              <CloseIcon size={20} color="oklch(0.99 0 0)" />
            </button>
          </div>

          {/* Stage */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              flex: 1,
              minHeight: 0,
              position: "relative",
              borderRadius: 16,
              overflow: "hidden",
              background: "oklch(0.18 0 0)",
            }}
          >
            <CameraStage frame={frame} expanded />
          </div>

          {/* Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              flex: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexWrap: "wrap",
              gap: 16,
            }}
          >
            <Legend care={frame.care} watch={frame.watch} dark />
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <ControlButton label="Previous frame" onClick={() => stepFrame(-1)}>
                <ChevronLeftIcon size={18} color="oklch(0.99 0 0)" />
              </ControlButton>
              <ControlButton
                label={playing ? "Pause" : "Play"}
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? (
                  <PauseIcon size={16} color="oklch(0.99 0 0)" />
                ) : (
                  <PlayIcon size={16} color="oklch(0.99 0 0)" />
                )}
              </ControlButton>
              <ControlButton label="Next frame" onClick={() => stepFrame(1)}>
                <ChevronRightIcon size={18} color="oklch(0.99 0 0)" />
              </ControlButton>
              <span
                style={{
                  color: "oklch(0.75 0 0)",
                  fontSize: 13,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  marginLeft: 4,
                }}
              >
                Frame {i + 1} / {frames.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The frame plus its detection boxes.
 *
 * The dataset's box coordinates are fractions of the *source* image, and the
 * frames come in two shapes (16:9 and 4:3), so the image is letterboxed with
 * `contain` and the boxes are laid out against the measured picture rect. Using
 * `cover` here would crop the frame and slide every box off its chicken.
 */
function CameraStage({
  frame,
  expanded,
}: {
  frame: LiveFrame;
  expanded: boolean;
}) {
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

  // Frames swap faster than `onLoad` fires for cached images, so read the
  // natural size directly whenever the source changes and it is already there.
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

  const labelLimit = expanded ? LABEL_LIMIT_EXPANDED : LABEL_LIMIT_INLINE;
  const labelled = frame.boxes.length <= labelLimit;
  const labelSize = expanded ? 12 : 9;
  const strokeWidth = expanded ? 2.5 : 2;

  return (
    <div ref={hostRef} style={{ position: "absolute", inset: 0 }}>
      <img
        ref={imgRef}
        src={frame.src}
        alt="Coop camera"
        onLoad={(e) =>
          setNatural({
            w: e.currentTarget.naturalWidth,
            h: e.currentTarget.naturalHeight,
          })
        }
        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
      />

      {/* Detection overlays, one per bird, coloured by that bird's condition. */}
      {scale > 0 &&
        frame.boxes.map((b, idx) => {
          const health = HEALTH_STYLE[b.s] ?? HEALTH_STYLE.healthy;
          const isFlagged = b.s !== "healthy";
          const color = health.color;
          // Flagged birds are always named; the rest only when the frame is
          // sparse enough for the labels to stay legible.
          const showLabel = isFlagged || labelled;
          return (
            <span
              key={idx}
              style={{
                position: "absolute",
                left: offsetX + b.x * picW,
                top: offsetY + b.y * picH,
                width: b.w * picW,
                height: b.h * picH,
                border: `${strokeWidth}px solid ${color}`,
                background: health.fill,
                borderRadius: 4,
                boxSizing: "border-box",
                pointerEvents: "none",
              }}
            >
              {showLabel && (
                <span
                  style={{
                    position: "absolute",
                    left: -strokeWidth,
                    bottom: "100%",
                    marginBottom: 2,
                    background: color,
                    color: "oklch(0.99 0 0)",
                    fontSize: labelSize,
                    fontWeight: 700,
                    lineHeight: 1.25,
                    padding: expanded ? "2px 6px" : "1px 4px",
                    borderRadius: 3,
                    whiteSpace: "nowrap",
                  }}
                >
                  {health.label}
                </span>
              )}
            </span>
          );
        })}
    </div>
  );
}

/** Explains what the three box colours mean, with this frame's counts. */
function Legend({
  care,
  watch,
  dark = false,
  style,
}: {
  care: number;
  watch: number;
  dark?: boolean;
  style?: React.CSSProperties;
}) {
  const textColor = dark ? "oklch(0.85 0 0)" : "var(--ink-soft)";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: dark ? 16 : 14,
        fontSize: 12,
        fontWeight: 600,
        color: textColor,
        ...style,
      }}
    >
      <LegendKey color={HEALTH_STYLE.healthy.color} label="Healthy" textColor={textColor} />
      <LegendKey
        color={HEALTH_STYLE.watch.color}
        label={watch > 0 ? `Watch (${watch})` : "Watch"}
        textColor={textColor}
      />
      <LegendKey
        color={HEALTH_STYLE.care.color}
        label={care > 0 ? `Needs care (${care})` : "Needs care"}
        textColor={textColor}
      />
    </div>
  );
}

function LegendKey({
  color,
  label,
  textColor,
}: {
  color: string;
  label: string;
  textColor: string;
}) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span
        style={{
          width: 13,
          height: 10,
          borderRadius: 3,
          border: `2px solid ${color}`,
          boxSizing: "border-box",
          flex: "none",
        }}
      />
      <span style={{ color: textColor }}>{label}</span>
    </span>
  );
}

function ControlButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      style={{
        width: 36,
        height: 36,
        borderRadius: "50%",
        border: "none",
        background: "oklch(1 0 0 / 0.12)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 0,
      }}
    >
      {children}
    </button>
  );
}

const badgeStyle = (side: "left" | "right"): React.CSSProperties => ({
  position: "absolute",
  [side]: 12,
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
});
