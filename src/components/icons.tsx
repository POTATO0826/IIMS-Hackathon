import type { CSSProperties } from "react";

interface IconProps {
  size?: number;
  color?: string;
  style?: CSSProperties;
}

const base = (size: number, color: string, style?: CSSProperties) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none" as const,
  stroke: color,
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  style,
});

export function HomeIcon({ size = 24, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M3 11l9-8 9 8" />
      <path d="M5 10v10h14V10" />
    </svg>
  );
}

export function ClockIcon({ size = 24, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 3" />
    </svg>
  );
}

export function PlusCircleIcon({ size = 24, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </svg>
  );
}

export function PlusIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.5}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

export function CheckIcon({ size = 20, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.5}>
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 20, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.5}>
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

export function ChevronLeftIcon({ size = 20, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.5}>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

export function VideoIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M23 7l-7 4 7 4V7z" />
      <rect x="1" y="5" width="15" height="14" rx="3" />
    </svg>
  );
}

export function WaterIcon({ size = 12, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.5}>
      <path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z" />
    </svg>
  );
}

export function ArrowUpIcon({ size = 18, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.5}>
      <path d="M12 19V5" />
      <path d="M5 12l7-7 7 7" />
    </svg>
  );
}

/** Thin diagonal arrow (↗) — the send button in the chat composer. */
export function ArrowUpRightIcon({ size = 20, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2}>
      <path d="M7 17L17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

export function MicIcon({ size = 22, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0" />
      <path d="M12 17v4" />
      <path d="M8 21h8" />
    </svg>
  );
}

export function PlayIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={style}>
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

export function PauseIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={style}>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

/** Four corner arrows — opens the fullscreen camera view. */
export function ExpandIcon({ size = 18, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.2}>
      <path d="M9 4H4v5" />
      <path d="M15 4h5v5" />
      <path d="M9 20H4v-5" />
      <path d="M15 20h5v-5" />
    </svg>
  );
}

/** Four inward arrows — leaves the fullscreen camera view. */
export function MinimizeIcon({ size = 18, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.2}>
      <path d="M4 9h5V4" />
      <path d="M20 9h-5V4" />
      <path d="M4 15h5v5" />
      <path d="M20 15h-5v5" />
    </svg>
  );
}

export function CloseIcon({ size = 20, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.2}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

export function TrashIcon({ size = 20, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M6 6l1 14h10l1-14" />
    </svg>
  );
}

export function CheckSmallIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)} strokeWidth={2.5}>
      <path d="M4 12l5 5L20 6" />
    </svg>
  );
}

export function ChatIcon({ size = 24, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export function InsightsIcon({ size = 24, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M3 3v18h18" />
      <path d="M7 15l3-4 3 3 4-6" />
    </svg>
  );
}

/** WhatsApp glyph (filled). */
export function WhatsAppIcon({ size = 20, color = "currentColor", style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={style}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.8 14.08c-.24.68-1.42 1.31-1.95 1.36-.5.05-1.13.07-1.83-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.97-4.4-.14-.2-1.19-1.58-1.19-3.01s.75-2.13 1.02-2.42c.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.59.83 2.03.9 2.18.07.14.12.31.02.51-.09.2-.14.31-.28.48-.14.17-.29.37-.42.5-.14.14-.28.29-.12.57.16.28.72 1.18 1.54 1.91 1.06.94 1.95 1.24 2.23 1.38.28.14.44.12.6-.07.16-.19.69-.81.88-1.09.19-.28.37-.23.62-.14.25.09 1.61.76 1.89.9.28.14.46.21.53.33.07.12.07.68-.17 1.36z" />
    </svg>
  );
}

export function ThermometerIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M14 14.76V5a2 2 0 0 0-4 0v9.76a4 4 0 1 0 4 0z" />
    </svg>
  );
}

export function AreaIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M7 3v4M3 7h4M17 21v-4M21 17h-4" />
    </svg>
  );
}

export function CalendarIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 9h18M8 2v4M16 2v4" />
    </svg>
  );
}

export function BirdIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M16 7h.01" />
      <path d="M20 7c0 4-3 6-6 6H8c-2.8 0-5 2.2-5 5 0-4 2-6 5-6" />
      <path d="M14 13a5 5 0 0 1-5-5 5 5 0 0 1 10 0c0 1-.5 2-1 2.5" />
      <path d="M9 20l2-3" />
    </svg>
  );
}

/** Sparkles — Finch is thinking / working. */
export function SparklesIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z" />
      <path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" />
    </svg>
  );
}

/** Open book — Finch's poultry knowledge. */
export function BookIcon({ size = 16, color = "currentColor", style }: IconProps) {
  return (
    <svg {...base(size, color, style)}>
      <path d="M12 6.5C10.5 5.5 8.5 5 6 5H3v13h3c2.5 0 4.5.5 6 1.5" />
      <path d="M12 6.5C13.5 5.5 15.5 5 18 5h3v13h-3c-2.5 0-4.5.5-6 1.5" />
      <path d="M12 6.5v13" />
    </svg>
  );
}

/** Little chick mascot used on the empty state. */
export function ChickIcon({ size = 38, color = "oklch(0.6 0 0)", style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={{ color, ...style }}>
      <g fill="currentColor">
        <circle cx="19.5" cy="7.2" r="1.6" />
        <circle cx="22" cy="6.2" r="1.6" />
        <circle cx="24.4" cy="7.4" r="1.4" />
        <circle cx="21.5" cy="12" r="4.5" />
        <path d="M25.6 11 L29.5 12.3 L25.6 13.6 Z" />
        <path d="M7 14 L1.5 7 L11 10.8 Z" />
        <ellipse cx="14" cy="19" rx="9.2" ry="7" />
        <path
          d="M11 25.5 L11 30 M9 30 L13 30 M17.5 25.5 L17.5 30 M15.5 30 L19.5 30"
          stroke="currentColor"
          strokeWidth="1.8"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <circle cx="22.4" cy="11.4" r="0.95" fill="oklch(0.995 0 0)" />
    </svg>
  );
}
