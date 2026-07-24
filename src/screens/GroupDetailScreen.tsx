import { groups, statusColor, type QAItem } from "../data";
import { ChevronLeftIcon, WhatsAppIcon } from "../components/icons";

interface GroupDetailScreenProps {
  groupId: string;
  onBack: () => void;
}

export function GroupDetailScreen({ groupId, onBack }: GroupDetailScreenProps) {
  const group = groups.find((g) => g.id === groupId) ?? groups[0]!;

  return (
    <>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px" }}>
        <button
          onClick={onBack}
          aria-label="Back"
          style={{
            width: 40,
            height: 40,
            borderRadius: "50%",
            background: "oklch(0.95 0 0)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flex: "none",
            border: "none",
          }}
        >
          <ChevronLeftIcon color="var(--ink)" />
        </button>
        <span
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: group.color,
            color: "var(--card)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 14,
            fontWeight: 700,
            flex: "none",
          }}
        >
          {group.initials}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{group.name}</div>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>{group.members.join(", ")}</div>
        </div>
        <span
          style={{ width: 12, height: 12, borderRadius: "50%", background: statusColor[group.status], flex: "none" }}
        />
      </div>

      {/* Detected Q&A note */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          margin: "0 20px",
          padding: "10px 12px",
          background: "var(--green-soft)",
          borderRadius: 12,
          fontSize: 12.5,
          color: "var(--green-ink)",
        }}
      >
        <WhatsAppIcon size={14} color="var(--green-ink)" />
        <span style={{ flex: 1 }}>
          Finch detected {group.qa.length} questions in this group and answered them.
        </span>
      </div>

      {/* Q&A cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "14px 20px 24px" }}>
        {group.qa.map((qa) => (
          <QACard key={qa.id} qa={qa} />
        ))}
      </div>
    </>
  );
}

function QACard({ qa }: { qa: QAItem }) {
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
      {/* Asker + topic */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 14px",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <span
          style={{
            width: 30,
            height: 30,
            borderRadius: "50%",
            background: qa.askerColor,
            color: "var(--card)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 12,
            fontWeight: 700,
            flex: "none",
          }}
        >
          {qa.askerInitials}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{qa.askerName}</div>
          <div style={{ fontSize: 11.5, color: "var(--muted-2)" }}>asked · {qa.time}</div>
        </div>
        <span
          style={{
            fontSize: 11.5,
            fontWeight: 600,
            color: "var(--ink-soft)",
            background: "oklch(0.95 0 0)",
            borderRadius: 999,
            padding: "4px 10px",
            flex: "none",
          }}
        >
          {qa.topic}
        </span>
      </div>

      {/* Question */}
      <div style={{ padding: "12px 14px 6px" }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--muted-2)", marginBottom: 6 }}>
          Question
        </div>
        <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4, color: "var(--ink)" }}>
          "{qa.question}"
        </div>
      </div>

      {/* Finch's reply */}
      <div style={{ padding: "8px 14px 14px" }}>
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "flex-start",
            background: "var(--card-soft)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: "10px 12px",
          }}
        >
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: "50%",
              background: "var(--ink)",
              color: "var(--card)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 12,
              fontWeight: 700,
              flex: "none",
            }}
          >
            F
          </span>
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--green-ink)", marginBottom: 3 }}>
              Finch replied
            </div>
            <div style={{ fontSize: 13.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>{qa.reply}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
