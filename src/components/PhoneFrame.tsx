import type { ReactNode } from "react";
import { StatusBar } from "./StatusBar";

interface PhoneFrameProps {
  children: ReactNode;
  /** Time shown in the pinned status bar. */
  statusTime: string;
  /** Optional pinned footer (e.g. the bottom nav). */
  footer?: ReactNode;
}

/**
 * The rounded 375×812 "phone" card. The status bar and footer stay pinned while
 * the body scrolls, so long screens no longer overflow the frame.
 */
export function PhoneFrame({ children, statusTime, footer }: PhoneFrameProps) {
  return (
    <div
      style={{
        width: 375,
        height: 812,
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 28,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        boxShadow: "0 24px 60px -20px oklch(0.4 0.02 260 / 0.25)",
      }}
    >
      <StatusBar time={statusTime} />
      <div className="fp-scroll" style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" }}>
        {children}
      </div>
      {footer}
    </div>
  );
}
