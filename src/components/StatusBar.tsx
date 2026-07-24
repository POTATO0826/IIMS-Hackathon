interface StatusBarProps {
  time: string;
}

/** iOS-style status bar strip at the top of each phone screen. */
export function StatusBar({ time }: StatusBarProps) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "12px 24px 4px",
        fontSize: 13,
        fontWeight: 600,
        color: "var(--ink)",
      }}
    >
      <span>{time}</span>
      <span style={{ display: "flex", gap: 5, alignItems: "center" }}>
        <span style={{ width: 14, height: 9, borderRadius: 2, background: "oklch(0.7 0 0)" }} />
        <span style={{ width: 9, height: 9, borderRadius: "50%", background: "oklch(0.7 0 0)" }} />
        <span style={{ width: 18, height: 9, borderRadius: 3, background: "var(--ink)" }} />
      </span>
    </div>
  );
}
