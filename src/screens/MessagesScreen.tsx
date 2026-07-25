import { statusColor, type Group } from "../data";
import { useData } from "../DataContext";
import { WhatsAppIcon, ChevronRightIcon } from "../components/icons";

interface MessagesScreenProps {
  onOpenGroup: (groupId: string) => void;
}

export function MessagesScreen({ onOpenGroup }: MessagesScreenProps) {
  const { groups } = useData().state;
  const unread = groups.reduce((n, g) => n + g.unread, 0);

  return (
    <>
      {/* Header */}
      <div style={{ padding: "16px 24px 8px" }}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--muted-2)",
          }}
        >
          WhatsApp groups
        </div>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em", marginTop: 4 }}>
          Messages
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 14,
            color: "var(--muted)",
            marginTop: 2,
          }}
        >
          <WhatsAppIcon size={14} color="var(--green-ink)" />
          {groups.length} group chats · {unread} unread
        </div>
      </div>

      {/* Group cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "12px 20px 24px" }}>
        {groups.map((g) => (
          <GroupCard key={g.id} group={g} onClick={() => onOpenGroup(g.id)} />
        ))}
      </div>
    </>
  );
}

function GroupCard({ group, onClick }: { group: Group; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "var(--card-soft)",
        border: "1px solid var(--border)",
        borderRadius: 16,
        padding: "14px 16px",
        textAlign: "left",
      }}
    >
      {/* Group avatar with status ring */}
      <span style={{ position: "relative", flex: "none" }}>
        <span
          style={{
            width: 46,
            height: 46,
            borderRadius: 14,
            background: group.color,
            color: "var(--card)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 15,
            fontWeight: 700,
          }}
        >
          {group.initials}
        </span>
        <span
          style={{
            position: "absolute",
            right: -3,
            bottom: -3,
            width: 14,
            height: 14,
            borderRadius: "50%",
            background: statusColor[group.status],
            border: "2.5px solid var(--card)",
          }}
        />
      </span>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>{group.name}</span>
          <span style={{ fontSize: 12, color: "var(--muted-2)" }}>{group.lastActive}</span>
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 1 }}>
          {group.members.join(", ")} · {group.members.length} members
        </div>
        <div
          style={{
            fontSize: 13.5,
            color: group.unread ? "var(--ink)" : "var(--muted)",
            fontWeight: group.unread ? 600 : 400,
            marginTop: 5,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {group.preview}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, flex: "none" }}>
        {group.unread > 0 ? (
          <span
            style={{
              minWidth: 20,
              height: 20,
              padding: "0 6px",
              borderRadius: 999,
              background: "var(--green)",
              color: "var(--card)",
              fontSize: 12,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {group.unread}
          </span>
        ) : (
          <span style={{ height: 20 }} />
        )}
        <ChevronRightIcon size={18} color="var(--muted-2)" />
      </div>
    </button>
  );
}
