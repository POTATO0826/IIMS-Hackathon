import { ChickIcon } from "./icons";

interface LogoProps {
  /** Wordmark font size; the mark scales with it. */
  size?: number;
  /** Hide the wordmark, show just the badge. */
  markOnly?: boolean;
}

/** FinchPoint logo: a chick mark in a rounded badge + wordmark. */
export function Logo({ size = 18, markOnly = false }: LogoProps) {
  const badge = Math.round(size * 1.55);
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: Math.round(size * 0.5) }}>
      <span
        style={{
          width: badge,
          height: badge,
          borderRadius: Math.round(badge * 0.32),
          background: "var(--ink)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flex: "none",
        }}
      >
        <ChickIcon size={Math.round(badge * 0.66)} color="oklch(0.85 0.14 85)" />
      </span>
      {!markOnly && (
        <span style={{ fontSize: size, fontWeight: 700, letterSpacing: "-0.02em", color: "var(--ink)" }}>
          Finch<span style={{ color: "var(--green-ink)" }}>Point</span>
        </span>
      )}
    </div>
  );
}
