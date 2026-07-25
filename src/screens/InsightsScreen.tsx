import { useState } from "react";
import {
  statusColor,
  type CoopInsight,
  type GroupDigest,
  type Trend,
} from "../data";
import { useData } from "../DataContext";
import { WhatsAppIcon, ChevronRightIcon } from "../components/icons";

const trendColor: Record<Trend, string> = {
  good: "var(--green)",
  watch: "var(--amber)",
  bad: "var(--red)",
};
const trendGlyph: Record<Trend, string> = { good: "↑", watch: "→", bad: "↓" };

export function InsightsScreen() {
  const { coopInsights, groupDigests } = useData().state;
  const needCare = coopInsights.filter((c) => c.status === "care").length;

  return (
    <>
      {/* Header */}
      <div style={{ padding: "16px 24px 8px" }}>
        <div style={sectionLabel}>Daily summary · Thursday 24 July</div>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em", marginTop: 4 }}>
          Coop insights
        </div>
        <div style={{ fontSize: 14, color: "var(--muted)", marginTop: 2 }}>
          {coopInsights.length} coops · {needCare} need care
        </div>
      </div>

      {/* Daily digest sent to each group */}
      <div style={{ padding: "8px 20px 4px" }}>
        <div
          style={{
            background: "var(--green-soft)",
            border: "1px solid var(--border)",
            borderRadius: 16,
            padding: "14px 16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <WhatsAppIcon size={16} color="var(--green-ink)" />
            <span style={{ fontSize: 15, fontWeight: 700, color: "var(--green-ink)", flex: 1 }}>
              Morning digest sent
            </span>
          </div>
          <div style={{ fontSize: 13, color: "var(--green-ink)", opacity: 0.9, marginBottom: 10 }}>
            Each group got a summary of its own coops after the 7am check-in.
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {groupDigests.map((d) => (
              <DigestRow key={d.id} digest={d} />
            ))}
          </div>
        </div>
      </div>

      {/* Per-coop insight cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: "14px 20px 24px" }}>
        {coopInsights.map((c) => (
          <InsightCard key={c.id} insight={c} />
        ))}
      </div>
    </>
  );
}

function DigestRow({ digest }: { digest: GroupDigest }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ background: "var(--card)", borderRadius: 12, border: "1px solid var(--border)", overflow: "hidden" }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          width: "100%",
          padding: "10px 12px",
          background: "none",
          border: "none",
          textAlign: "left",
        }}
      >
        <span style={{ width: 9, height: 9, borderRadius: "50%", background: statusColor[digest.status], flex: "none" }} />
        <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{digest.group}</span>
        <span style={{ fontSize: 12, color: "var(--muted)" }}>{digest.sentAt}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--tick, oklch(0.58 0.11 235))" }}>✓✓</span>
        <ChevronRightIcon
          size={16}
          color="var(--muted-2)"
          style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}
        />
      </button>
      {open && (
        <div style={{ padding: "0 12px 12px" }}>
          <div
            style={{
              background: "oklch(0.93 0.06 140)",
              borderRadius: "8px 8px 8px 2px",
              padding: "10px 12px",
              display: "flex",
              flexDirection: "column",
              gap: 5,
            }}
          >
            {digest.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontSize: 13,
                  lineHeight: 1.4,
                  color: "oklch(0.2 0 0)",
                  fontWeight: i === 0 ? 700 : 400,
                }}
              >
                {line}
              </span>
            ))}
            <span style={{ fontSize: 10.5, color: "oklch(0.45 0 0)", alignSelf: "flex-end", marginTop: 2 }}>
              {digest.sentAt} ✓✓
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function InsightCard({ insight }: { insight: CoopInsight }) {
  const b = insight.breakdown;
  return (
    <div
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 16,
        overflow: "hidden",
        boxShadow: "0 1px 2px oklch(0.2 0 0 / 0.04)",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 16px 10px" }}>
        <span style={{ width: 12, height: 12, borderRadius: "50%", background: statusColor[insight.status], flex: "none" }} />
        <span style={{ fontSize: 17, fontWeight: 700, flex: 1 }}>{insight.coop}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>{insight.headline}</span>
      </div>

      {/* Quick stats: flock breakdown + activity */}
      <div style={{ display: "flex", gap: 8, padding: "0 16px 12px" }}>
        <Stat label="Chickens" value={String(insight.chickens)} />
        <Stat label="Healthy" value={String(b.healthy)} tone="var(--green-ink)" />
        <Stat
          label="Watch"
          value={String(b.watch)}
          tone={b.watch ? "var(--amber-ink)" : "var(--muted)"}
        />
        <Stat label="Care" value={String(b.care)} tone={b.care ? "var(--red-ink)" : "var(--muted)"} />
      </div>

      {/* Activity bars */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 16px 12px" }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--muted-2)", width: 74, flex: "none" }}>
          Activity
        </span>
        <span style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: 4, height: 26 }}>
          {insight.activity.bars.map((h, i) => (
            <span
              key={i}
              style={{
                flex: 1,
                height: `${Math.round(h * 100)}%`,
                borderRadius: 3,
                background: statusColor[insight.status],
                opacity: 0.35 + h * 0.6,
              }}
            />
          ))}
        </span>
        <span style={{ fontSize: 13, fontWeight: 700, color: statusColor[insight.status], flex: "none" }}>
          {insight.activity.level}
        </span>
      </div>

      {/* Metric rows */}
      <div style={{ padding: "0 16px 12px", display: "flex", flexDirection: "column", borderTop: "1px solid var(--border)" }}>
        <MetricRow label="Care" text={insight.care.text} trend={insight.care.trend} />
        <MetricRow label="Behaviour" text={insight.behaviour.text} trend={insight.behaviour.trend} />
        <MetricRow label="Feeding" text={insight.feeding.text} trend={insight.feeding.trend} />
        <MetricRow label="Environment" text={insight.environment.text} trend={insight.environment.trend} />
      </div>

      {/* Summary */}
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 16px", background: "var(--card-soft)", borderTop: "1px solid var(--border)" }}>
        <span style={{ fontSize: 15, flex: "none" }}>💡</span>
        <span style={{ fontSize: 13.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>{insight.summary}</span>
      </div>

      {/* Sent-to-group footer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 16px",
          borderTop: "1px solid var(--border)",
        }}
      >
        <WhatsAppIcon size={14} color="var(--green-ink)" />
        <span style={{ fontSize: 12.5, color: "var(--muted)", flex: 1 }}>
          In <span style={{ fontWeight: 600, color: "var(--ink-soft)" }}>{insight.group}</span> digest
        </span>
        <span style={{ fontSize: 12, color: "var(--muted-2)" }}>{insight.sentAt}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: "oklch(0.58 0.11 235)" }}>✓✓</span>
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "var(--ink)" }: { label: string; value: string; tone?: string }) {
  return (
    <div
      style={{
        flex: 1,
        background: "var(--card-soft)",
        border: "1px solid var(--border)",
        borderRadius: 12,
        padding: "8px 6px",
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 700, color: tone }}>{value}</div>
      <div style={{ fontSize: 10.5, fontWeight: 600, color: "var(--muted-2)", marginTop: 1 }}>{label}</div>
    </div>
  );
}

function MetricRow({ label, text, trend }: { label: string; text: string; trend: Trend }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0" }}>
      <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--muted-2)", width: 74, flex: "none" }}>
        {label}
      </span>
      <span style={{ fontSize: 14, color: "var(--ink)", flex: 1, lineHeight: 1.35 }}>{text}</span>
      <span
        style={{
          width: 24,
          height: 24,
          borderRadius: "50%",
          background: trendColor[trend],
          color: "var(--card)",
          fontSize: 14,
          fontWeight: 800,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flex: "none",
        }}
      >
        {trendGlyph[trend]}
      </span>
    </div>
  );
}

const sectionLabel = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--muted-2)",
} as const;
