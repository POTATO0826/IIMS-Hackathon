import { statusColor, type Alert, type AlertState, type HealthStatus } from "../data";
import { useData } from "../DataContext";

const dotColor = (status: Alert["status"]): string =>
  status === "neutral" ? "oklch(0.78 0 0)" : statusColor[status as HealthStatus];

interface StatePill {
  label: string;
  bg: string;
  color: string;
}

const stateStyles: Record<AlertState, StatePill> = {
  watching: { label: "Watching", bg: "var(--amber-soft)", color: "var(--amber-ink)" },
  escalated: { label: "Escalated to vet", bg: "var(--red-soft)", color: "var(--red-ink)" },
  resolved: { label: "Resolved", bg: "var(--green-soft)", color: "var(--green-ink)" },
  dismissed: { label: "Dismissed", bg: "oklch(0.95 0 0)", color: "oklch(0.5 0 0)" },
};

export function HistoryScreen() {
  const { alerts } = useData().state;
  // Preserve the first appearance order of each group header.
  const groups: string[] = [];
  for (const a of alerts) if (!groups.includes(a.group)) groups.push(a.group);

  return (
    <>
      <div style={{ padding: "16px 24px 8px" }}>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em" }}>Alert history</div>
        <div style={{ fontSize: 14, color: "var(--muted)", marginTop: 2 }}>
          Everything sent to your WhatsApp
        </div>
      </div>

      <div style={{ padding: "8px 20px 20px", display: "flex", flexDirection: "column", gap: 6 }}>
        {groups.map((group) => (
          <div key={group}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "var(--muted-2)",
                padding: "8px 4px 4px",
              }}
            >
              {group}
            </div>
            {alerts
              .filter((a) => a.group === group)
              .map((alert) => (
                <AlertRow key={alert.id} alert={alert} />
              ))}
          </div>
        ))}
      </div>
    </>
  );
}

function AlertRow({ alert }: { alert: Alert }) {
  const pill = stateStyles[alert.state];
  return (
    <div style={{ display: "flex", gap: 14 }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          flex: "none",
          paddingTop: 18,
        }}
      >
        <span
          style={{ width: 13, height: 13, borderRadius: "50%", background: dotColor(alert.status) }}
        />
        {alert.showConnector && (
          <span style={{ width: 2, flex: 1, background: "oklch(0.93 0 0)", marginTop: 6 }} />
        )}
      </div>
      <div
        style={{
          flex: 1,
          background: "var(--card-soft)",
          border: "1px solid var(--border)",
          borderRadius: 16,
          padding: "14px 16px",
          marginBottom: 10,
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{alert.title}</div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
          Sent {alert.sentAt}{" "}
          <span style={{ color: "var(--green)", fontWeight: 700 }}>✓✓</span>
        </div>
        <div
          style={{
            marginTop: 10,
            display: "inline-block",
            background: "oklch(0.95 0 0)",
            borderRadius: 12,
            padding: "7px 12px",
            fontSize: 14,
            color: "var(--ink-soft)",
          }}
        >
          "{alert.reply}"
        </div>
        <div style={{ marginTop: 10 }}>
          <span
            style={{
              display: "inline-block",
              background: pill.bg,
              color: pill.color,
              fontSize: 13,
              fontWeight: 600,
              padding: "6px 12px",
              borderRadius: 999,
            }}
          >
            {pill.label}
          </span>
        </div>
      </div>
    </div>
  );
}
