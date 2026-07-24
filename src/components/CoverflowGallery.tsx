import { useState, useEffect, useCallback, useRef } from "react";

interface Slide {
  src: string;
  title?: string;
}

interface CoverflowGalleryProps {
  slides?: Slide[];
  cardWidth?: number;
  cardHeight?: number;
  radius?: number;
  tilt?: number;
  sideTilt?: number;
  gap?: number;
  /** Inactive card visibility, 0–100. 100 = fully visible. */
  opacity?: number;
  autoplay?: boolean;
  autoplayDirection?: "leftToRight" | "rightToLeft";
  /** Seconds each card holds during autoplay. */
  delay?: number;
  /** Transition duration in seconds. */
  duration?: number;
  showTitle?: boolean;
  titleColor?: string;
}

// The farm's coop photos.
const DEFAULT_SLIDES: Slide[] = [
  { src: "newcoop.png", title: "New coop" },
  { src: "Riversidecoop.png", title: "Riverside coop" },
  { src: "Homecoop.png", title: "Home coop" },
];

// Fixed internals.
const PERSPECTIVE = 1600;
const SCALE_STEP = 0.16;
const MAX_VISIBLE = 2;
const DEPTH = 200;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * A 3D coverflow slideshow: the active card sits upright in the spotlight while
 * neighbours tilt back in perspective. Click a card, use ← / → keys, or the dots
 * to bring a card to centre. Adapted from Tanya Prokofieva's Framer original.
 */
export function CoverflowGallery({
  slides = DEFAULT_SLIDES,
  cardWidth = 340,
  cardHeight = 248,
  radius = 18,
  tilt = 11,
  sideTilt = 5,
  gap = 3.6,
  opacity = 55,
  autoplay = true,
  autoplayDirection = "rightToLeft",
  delay = 3,
  duration = 0.6,
  showTitle = true,
  titleColor = "#ffffff",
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
      if (lockRef.current) return;
      lock();
      setActive((a) => (i === a ? (a + 1) % n : i));
    },
    [n, lock]
  );

  // Autoplay.
  useEffect(() => {
    if (!autoplay || n < 2) return;
    const ms = Math.max(0.3, delay) * 1000;
    const dir = autoplayDirection === "leftToRight" ? -1 : 1;
    const id = window.setInterval(() => step(dir), ms);
    return () => window.clearInterval(id);
  }, [autoplay, autoplayDirection, delay, n, step]);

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

  const transitionCss = `transform ${duration}s ${EASE}, opacity ${duration}s ${EASE}`;
  const effectiveRadius = Math.max(0, radius);
  const dim = 1 - Math.max(0, Math.min(100, opacity)) / 100;

  return (
    <div
      tabIndex={0}
      role="group"
      aria-roledescription="carousel"
      onKeyDown={onKeyDown}
      style={{
        position: "relative",
        width: "100%",
        height: cardHeight + 44,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        perspective: `${PERSPECTIVE}px`,
        overflow: "hidden",
        outline: "none",
      }}
    >
      <div
        style={{
          position: "relative",
          width: cardWidth,
          height: cardHeight,
          transformStyle: "preserve-3d",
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
          const tx = rel * (gap * 30);
          const tz = -ax * DEPTH;
          const ry = -rel * tilt;
          const rz = rel * sideTilt;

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
                transformStyle: "preserve-3d",
                transformOrigin: "center center",
                transform: `translate(-50%, -50%) translateX(${tx}px) translateZ(${tz}px) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${sc})`,
                transition: transitionCss,
                opacity: visible ? 1 : 0,
                cursor: isActive ? "default" : "pointer",
                pointerEvents: visible ? "auto" : "none",
                backgroundColor: "#1a1a1a",
                boxShadow: isActive
                  ? "0 22px 48px rgba(0,0,0,0.30), 0 0 0 1px rgba(255,255,255,0.10) inset"
                  : "0 8px 20px rgba(0,0,0,0.18)",
              }}
            >
              {/* Blurred fill so the whole photo shows without black bars */}
              <img
                src={slide.src}
                alt=""
                aria-hidden
                draggable={false}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  filter: "blur(24px) brightness(0.85)",
                  transform: "scale(1.25)",
                  display: "block",
                  userSelect: "none",
                }}
              />
              {/* Full photo, contained */}
              <img
                src={slide.src}
                alt={slide.title || ""}
                draggable={false}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  display: "block",
                  userSelect: "none",
                }}
              />

              {showTitle && (
                <>
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background:
                        "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,0.72) 100%)",
                      pointerEvents: "none",
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: 18,
                      right: 18,
                      bottom: 16,
                      pointerEvents: "none",
                    }}
                  >
                    <span
                      style={{
                        color: titleColor,
                        fontSize: 20,
                        fontWeight: 700,
                        lineHeight: "1.1em",
                        letterSpacing: "-0.02em",
                        textShadow: "0 2px 10px rgba(0,0,0,0.4)",
                      }}
                    >
                      {slide.title}
                    </span>
                  </div>
                </>
              )}

              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "#000000",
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
      <div style={{ display: "flex", gap: 7, marginTop: 14 }}>
        {list.map((_, i) => (
          <button
            key={i}
            aria-label={`Go to slide ${i + 1}`}
            onClick={() => {
              if (lockRef.current) return;
              lock();
              setActive(i);
            }}
            style={{
              width: i === active ? 20 : 7,
              height: 7,
              borderRadius: 999,
              border: "none",
              padding: 0,
              cursor: "pointer",
              background: i === active ? "var(--ink, #1a1a1a)" : "oklch(0.82 0 0)",
              transition: "width 0.3s ease, background 0.3s ease",
            }}
          />
        ))}
      </div>
    </div>
  );
}
