import type { CSSProperties } from "react";
import type { HealthStatus } from "../data";

// A soft, tinted status pill — replaces the bare coloured dot with something that
// reads as a considered product component: a small dot + a word, on a tinted
// ground. Used across the Chat and Insights screens.

interface StatusStyle {
  label: string;
  dot: string;
  ink: string;
  bg: string;
}

const styles: Record<HealthStatus, StatusStyle> = {
  care: { label: "Needs care", dot: "var(--red)", ink: "var(--red-ink)", bg: "var(--red-soft)" },
  watch: { label: "Watch", dot: "var(--amber)", ink: "var(--amber-ink)", bg: "var(--amber-soft)" },
  healthy: { label: "Healthy", dot: "var(--green)", ink: "var(--green-ink)", bg: "var(--green-soft)" },
};

interface StatusPillProps {
  status: HealthStatus;
  /** Override the default word (e.g. "Doing well"). */
  label?: string;
  size?: "sm" | "md";
  style?: CSSProperties;
}

export function StatusPill({ status, label, size = "md", style }: StatusPillProps) {
  const s = styles[status];
  const sm = size === "sm";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: sm ? 6 : 7,
        background: s.bg,
        color: s.ink,
        fontSize: sm ? 12 : 14,
        fontWeight: 600,
        padding: sm ? "4px 10px" : "7px 13px",
        borderRadius: 999,
        lineHeight: 1,
        whiteSpace: "nowrap",
        flex: "none",
        ...style,
      }}
    >
      <span
        style={{
          width: sm ? 7 : 9,
          height: sm ? 7 : 9,
          borderRadius: "50%",
          background: s.dot,
          flex: "none",
        }}
      />
      {label ?? s.label}
    </span>
  );
}

/** The soft tint + ink for a status, for callers that style their own container. */
export function statusTone(status: HealthStatus): { ink: string; bg: string; dot: string } {
  const s = styles[status];
  return { ink: s.ink, bg: s.bg, dot: s.dot };
}
