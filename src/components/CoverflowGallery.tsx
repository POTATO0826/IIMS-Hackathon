import { useState, useEffect, useCallback, useRef } from "react";

export interface Slide {
  src: string;
  title?: string;
  subtitle?: string;
  /** Status dot colour shown beside the title on the active card. */
  accent?: string;
}

interface CoverflowGalleryProps {
  slides?: Slide[];
  cardWidth?: number;
  cardHeight?: number;
  radius?: number;
  /** Degrees the neighbouring cards rotate away from the viewer. */
  tilt?: number;
  /** Horizontal offset of each neighbour, as a fraction of the card width. */
  spread?: number;
  /** Inactive card visibility, 0–100. 100 = fully visible. */
  opacity?: number;
  autoplay?: boolean;
  autoplayDirection?: "leftToRight" | "rightToLeft";
  /** Seconds each card holds during autoplay. */
  delay?: number;
  /** Transition duration in seconds. */
  duration?: number;
  showTitle?: boolean;
  /** Called when the centred card is tapped. */
  onSelect?: (index: number) => void;
}

// The farm's coop photos.
const DEFAULT_SLIDES: Slide[] = [
  { src: "newcoop.png", title: "New coop" },
  { src: "Riversidecoop.png", title: "Riverside coop" },
  { src: "Homecoop.png", title: "Home coop" },
];

// Fixed internals.
const PERSPECTIVE = 1100;
const SCALE_STEP = 0.13;
const MAX_VISIBLE = 2;
const DEPTH = 130;
const SWIPE_THRESHOLD = 36;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * A 3D coverflow slideshow: the active card sits upright in the spotlight while
 * neighbours tilt back in perspective. Swipe, click a card, use ← / → keys, or
 * the dots to bring a card to centre. Captions only appear on the centred card
 * so the cards either side stay clean photos.
 */
export function CoverflowGallery({
  slides = DEFAULT_SLIDES,
  cardWidth = 250,
  cardHeight = 168,
  radius = 20,
  tilt = 24,
  spread = 0.54,
  opacity = 62,
  autoplay = true,
  autoplayDirection = "rightToLeft",
  delay = 4,
  duration = 0.62,
  showTitle = true,
  onSelect,
}: CoverflowGalleryProps) {
  const list = slides.length ? slides : DEFAULT_SLIDES;
  const n = list.length;
  const [active, setActive] = useState(0);

  useEffect(() => {
    setActive((a) => Math.max(0, Math.min(n - 1, a)));
  }, [n]);

  const lockRef = useRef(false);
  const lock = useCallback(() => {
    lockRef.current = true;
    window.setTimeout(() => {
      lockRef.current = false;
    }, Math.max(50, duration * 1000));
  }, [duration]);

  const step = useCallback(
    (dir: number) => {
      if (lockRef.current) return;
      lock();
      setActive((a) => (((a + dir) % n) + n) % n);
    },
    [n, lock]
  );

  const handleCardClick = useCallback(
    (i: number) => {
      if (i === active) {
        onSelect?.(i);
        return;
      }
      if (lockRef.current) return;
      lock();
      setActive(i);
    },
    [active, lock, onSelect]
  );

  // Autoplay. Re-scheduled whenever the active card changes, so any manual
  // swipe or tap gives the viewer a full delay before it moves on again.
  useEffect(() => {
    if (!autoplay || n < 2) return;
    const ms = Math.max(0.3, delay) * 1000;
    const dir = autoplayDirection === "leftToRight" ? -1 : 1;
    const id = window.setTimeout(() => step(dir), ms);
    return () => window.clearTimeout(id);
  }, [autoplay, autoplayDirection, delay, n, step, active]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        step(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        step(-1);
      }
    },
    [step]
  );

  // Swipe / drag between cards.
  const dragX = useRef<number | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    dragX.current = e.clientX;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const from = dragX.current;
    dragX.current = null;
    if (from === null) return;
    const dx = e.clientX - from;
    if (Math.abs(dx) > SWIPE_THRESHOLD) step(dx < 0 ? 1 : -1);
  };

  const transitionCss = `transform ${duration}s ${EASE}, opacity ${duration}s ${EASE}`;
  const effectiveRadius = Math.max(0, radius);
  const dim = 1 - Math.max(0, Math.min(100, opacity)) / 100;
  const edgeFade =
    "linear-gradient(90deg, transparent 0, #000 12%, #000 88%, transparent 100%)";

  return (
    <div
      tabIndex={0}
      role="group"
      aria-roledescription="carousel"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      style={{
        position: "relative",
        width: "100%",
        height: cardHeight + 46,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-start",
        outline: "none",
        touchAction: "pan-y",
      }}
    >
      {/* Stage. Masked at both edges so the cards drifting off-screen fade out
          instead of being cut off by a hard border. The perspective lives here
          rather than on the wrapper: a mask flattens any inherited 3D context,
          so the cards have to be direct children of the perspective element. */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: cardHeight,
          perspective: `${PERSPECTIVE}px`,
          WebkitMaskImage: edgeFade,
          maskImage: edgeFade,
        }}
      >
        {list.map((slide, i) => {
          let rel = i - active;
          if (rel > n / 2) rel -= n;
          if (rel < -n / 2) rel += n;
          const ax = Math.abs(rel);
          const visible = ax <= MAX_VISIBLE;
          const isActive = rel === 0;
          const sc = Math.max(0.4, 1 - ax * SCALE_STEP);
          const tx = rel * cardWidth * spread;
          const tz = -ax * DEPTH;
          const ry = -rel * tilt;

          return (
            <div
              key={i}
              onClick={() => handleCardClick(i)}
              aria-label={slide.title}
              aria-hidden={!visible}
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: cardWidth,
                height: cardHeight,
                borderRadius: effectiveRadius,
                overflow: "hidden",
                transformOrigin: "center center",
                transform: `translate(-50%, -50%) translateX(${tx}px) translateZ(${tz}px) rotateY(${ry}deg) scale(${sc})`,
                transition: transitionCss,
                opacity: visible ? 1 : 0,
                zIndex: n - ax,
                cursor: "pointer",
                pointerEvents: visible ? "auto" : "none",
                backgroundColor: "oklch(0.88 0 0)",
                boxShadow: isActive
                  ? "0 16px 34px -10px rgba(0,0,0,0.34), 0 0 0 1px rgba(255,255,255,0.16) inset"
                  : "0 8px 18px -8px rgba(0,0,0,0.24)",
              }}
            >
              {/* The photos vary from 3:2 to ultrawide, so they're cropped to
                  fill the card rather than letterboxed inside it. */}
              <img
                src={slide.src}
                alt={slide.title || ""}
                draggable={false}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  objectPosition: "center",
                  display: "block",
                  userSelect: "none",
                }}
              />

              {showTitle && slide.title && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                    padding: "0 14px 12px",
                    background:
                      "linear-gradient(180deg, rgba(0,0,0,0) 52%, rgba(0,0,0,0.62) 100%)",
                    // Captions only on the centred card; the neighbours stay clean.
                    opacity: isActive ? 1 : 0,
                    transition: `opacity ${duration}s ${EASE}`,
                    pointerEvents: "none",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    {slide.accent && (
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: slide.accent,
                          boxShadow: "0 0 0 2px rgba(0,0,0,0.22)",
                          flex: "none",
                        }}
                      />
                    )}
                    <span
                      style={{
                        color: "#fff",
                        fontSize: 16,
                        fontWeight: 700,
                        letterSpacing: "-0.01em",
                        textShadow: "0 1px 6px rgba(0,0,0,0.45)",
                      }}
                    >
                      {slide.title}
                    </span>
                  </div>
                  {slide.subtitle && (
                    <span
                      style={{
                        marginTop: 2,
                        color: "rgba(255,255,255,0.85)",
                        fontSize: 12,
                        fontWeight: 500,
                        textShadow: "0 1px 6px rgba(0,0,0,0.45)",
                      }}
                    >
                      {slide.subtitle}
                    </span>
                  )}
                </div>
              )}

              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "oklch(0.18 0 0)",
                  opacity: isActive ? 0 : dim,
                  transition: `opacity ${duration}s ${EASE}`,
                  pointerEvents: "none",
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Dots */}
      <div style={{ display: "flex", gap: 6, marginTop: 16 }}>
        {list.map((_, i) => (
          <button
            key={i}
            aria-label={`Go to slide ${i + 1}`}
            aria-current={i === active}
            onClick={() => {
              if (lockRef.current) return;
              lock();
              setActive(i);
            }}
            style={{
              width: i === active ? 18 : 6,
              height: 6,
              borderRadius: 999,
              border: "none",
              padding: 0,
              cursor: "pointer",
              background: i === active ? "var(--ink-soft)" : "oklch(0.86 0 0)",
              transition: "width 0.3s ease, background 0.3s ease",
            }}
          />
        ))}
      </div>
    </div>
  );
}
