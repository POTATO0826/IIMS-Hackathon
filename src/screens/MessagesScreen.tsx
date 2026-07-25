import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { statusColor, type HealthStatus } from "../data";
import { WhatsAppIcon, ChevronRightIcon } from "../components/icons";

interface MessagesScreenProps {
  onOpenGroup: (groupJid: string) => void;
}

/** A group's JID says which chat app it came from: Telegram chats are stored
 *  with a `tg:` prefix, WhatsApp ones end in @g.us. */
export const platformOf = (jid: string) =>
  jid.startsWith("tg:") ? "Telegram" : "WhatsApp";

/** "3m", "2h", "Yesterday" — enough for a list card. */
function since(ts: number): string {
  if (!ts) return "";
  const mins = Math.floor((Date.now() - ts) / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days}d`;
}

type GroupCard = {
  id: string;
  jid: string;
  name: string;
  initials: string;
  color: string;
  status: HealthStatus;
  members: string[];
  preview: string;
  lastTs: number;
};

export function MessagesScreen({ onOpenGroup }: MessagesScreenProps) {
  // Live: the worker logging a message re-renders this list on its own.
  const groups = useQuery(api.groups.list) as GroupCard[] | undefined;

  const active = groups?.filter((g) => g.lastTs > 0) ?? [];
  const platforms = [...new Set(active.map((g) => platformOf(g.jid)))];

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
          {platforms.length ? platforms.join(" · ") : "Group chats"}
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
          {groups === undefined
            ? "Loading…"
            : `${groups.length} group chats · ${active.length} active`}
        </div>
      </div>

      {/* Group cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "12px 20px 24px" }}>
        {groups === undefined && <Placeholder text="Connecting to the backend…" />}

        {groups?.length === 0 && (
          <Placeholder text="No groups yet. Add the bot to a chat and send a message." />
        )}

        {groups?.map((g) => (
          <GroupRow key={g.id} group={g} onClick={() => onOpenGroup(g.jid)} />
        ))}
      </div>
    </>
  );
}

function Placeholder({ text }: { text: string }) {
  return (
    <div
      style={{
        background: "var(--card-soft)",
        border: "1px dashed var(--border)",
        borderRadius: 16,
        padding: "22px 16px",
        textAlign: "center",
        fontSize: 13.5,
        color: "var(--muted)",
      }}
    >
      {text}
    </div>
  );
}

function GroupRow({ group, onClick }: { group: GroupCard; onClick: () => void }) {
  const platform = platformOf(group.jid);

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
          <span style={{ fontSize: 16, fontWeight: 700, flex: 1, minWidth: 0 }}>{group.name}</span>
          <span style={{ fontSize: 12, color: "var(--muted-2)", flex: "none" }}>
            {since(group.lastTs)}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: platform === "Telegram" ? "oklch(0.5 0.13 245)" : "var(--green-ink)",
              background:
                platform === "Telegram" ? "oklch(0.95 0.03 245)" : "var(--green-soft)",
              borderRadius: 999,
              padding: "2px 7px",
              flex: "none",
            }}
          >
            {platform}
          </span>
          <span
            style={{
              fontSize: 13,
              color: "var(--muted)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {group.members.length ? group.members.join(", ") : "No carers linked"}
          </span>
        </div>

        <div
          style={{
            fontSize: 13.5,
            color: "var(--muted)",
            marginTop: 5,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {group.preview}
        </div>
      </div>

      <ChevronRightIcon size={18} color="var(--muted-2)" />
    </button>
  );
}
