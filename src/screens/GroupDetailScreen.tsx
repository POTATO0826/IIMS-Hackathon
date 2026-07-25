import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { statusColor, type HealthStatus } from "../data";
import { ChevronLeftIcon, WhatsAppIcon } from "../components/icons";
import { platformOf } from "./MessagesScreen";

interface GroupDetailScreenProps {
  /** The group's JID — "tg:-5507090710" or "…@g.us". */
  groupId: string;
  onBack: () => void;
  onLoadIncident: (incidentId: string, coopId: string) => void;
}

type QARow = {
  _id: string;
  askerName: string;
  askerInitials: string;
  askerColor: string;
  question: string;
  reply: string;
  topic: string;
  ts: number;
};

type MessageRow = {
  _id: string;
  sender: string;
  senderIsBot: boolean;
  text: string;
  ts: number;
  kind?: "chat" | "answer" | "alert" | "digest";
};

/** Device-local clock. The backend's own labels are in farm time (Nepal), which
 *  reads as wrong next to a phone showing local time. */
const clock = (ts: number) =>
  new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function GroupDetailScreen({ groupId, onBack }: GroupDetailScreenProps) {
  const [view, setView] = useState<"qa" | "transcript">("qa");

  const groups = useQuery(api.groups.list);
  const qa = useQuery(api.qa.listByGroup, { groupJid: groupId }) as QARow[] | undefined;
  const messages = useQuery(api.messages.listByGroup, { groupJid: groupId }) as
    | MessageRow[]
    | undefined;

  const group = groups?.find((g) => g.jid === groupId);
  const platform = platformOf(groupId);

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
            background: group?.color ?? "var(--muted-2)",
            color: "var(--card)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 14,
            fontWeight: 700,
            flex: "none",
          }}
        >
          {group?.initials ?? "…"}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{group?.name ?? "Loading…"}</div>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>
            {platform}
            {group?.members.length ? ` · ${group.members.join(", ")}` : ""}
          </div>
        </div>
        {group && (
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: statusColor[group.status as HealthStatus],
              flex: "none",
            }}
          />
        )}
      </div>

      {/* View switch */}
      <div style={{ display: "flex", gap: 6, padding: "4px 20px 0" }}>
        {(["qa", "transcript"] as const).map((key) => (
          <button
            key={key}
            onClick={() => setView(key)}
            style={{
              flex: 1,
              border: "1px solid var(--border)",
              borderRadius: 999,
              padding: "7px 0",
              fontSize: 13,
              fontWeight: 600,
              background: view === key ? "var(--ink)" : "var(--card)",
              color: view === key ? "var(--card)" : "var(--muted)",
            }}
          >
            {key === "qa"
              ? `Q&A${qa ? ` · ${qa.length}` : ""}`
              : `Transcript${messages ? ` · ${messages.length}` : ""}`}
          </button>
        ))}
      </div>

      {view === "qa" ? (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              margin: "12px 20px 0",
              padding: "10px 12px",
              background: "var(--green-soft)",
              borderRadius: 12,
              fontSize: 12.5,
              color: "var(--green-ink)",
            }}
          >
            <WhatsAppIcon size={14} color="var(--green-ink)" />
            <span style={{ flex: 1 }}>
              {qa === undefined
                ? "Loading questions…"
                : `Finch detected ${qa.length} question${qa.length === 1 ? "" : "s"} in this group and answered ${qa.length === 1 ? "it" : "them"}.`}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "14px 20px 24px" }}>
            {qa?.length === 0 && (
              <Empty text="No questions yet. Ask Finch something in the chat." />
            )}
            {qa?.map((item) => <QACard key={item._id} qa={item} />)}
          </div>
        </>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 20px 24px" }}>
          {messages?.length === 0 && <Empty text="No messages recorded yet." />}
          {messages?.map((m) => <Bubble key={m._id} message={m} />)}
        </div>
      )}
    </>
  );
}

function Empty({ text }: { text: string }) {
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

/** One line of the raw chat. Digests and alerts are the bot talking unprompted,
 *  so they are labelled rather than left to look like an ordinary reply. */
function Bubble({ message }: { message: MessageRow }) {
  const pushed = message.kind === "digest" || message.kind === "alert";

  return (
    <div
      style={{
        alignSelf: message.senderIsBot ? "flex-end" : "flex-start",
        maxWidth: "85%",
        background: pushed
          ? "var(--green-soft)"
          : message.senderIsBot
            ? "var(--card-soft)"
            : "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 14,
        padding: "9px 12px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 11.5,
          fontWeight: 700,
          color: message.senderIsBot ? "var(--green-ink)" : "var(--ink-soft)",
          marginBottom: 3,
        }}
      >
        <span>{message.sender}</span>
        {pushed && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              background: "var(--card)",
              borderRadius: 999,
              padding: "1px 6px",
            }}
          >
            {message.kind === "digest" ? "Check-up" : "Alert"}
          </span>
        )}
        <span style={{ marginLeft: "auto", fontWeight: 400, color: "var(--muted-2)" }}>
          {clock(message.ts)}
        </span>
      </div>
      <div style={{ fontSize: 13.5, lineHeight: 1.45, whiteSpace: "pre-wrap", color: "var(--ink)" }}>
        {message.text}
      </div>
    </div>
  );
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const [environment, setEnvironment] = useState<EnvironmentReading | null>(null);
  const [environmentState, setEnvironmentState] = useState<"loading" | "ready" | "error">("loading");
  const endRef = useRef<HTMLDivElement | null>(null);

function QACard({ qa }: { qa: QARow }) {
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
          <div style={{ fontSize: 11.5, color: "var(--muted-2)" }}>asked · {clock(qa.ts)}</div>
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
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "var(--muted-2)",
            marginBottom: 6,
          }}
        >
          Question
        </div>
        <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4, color: "var(--ink)" }}>
          "{qa.question}"
        </div>
        <i style={{ background: statusColor[group.status] }} />
      </header>

      {groupId === "chitwan" && (
        <section className="fp-weather-context" aria-live="polite">
          <span className="fp-live-dot" />
          <div>
            <strong>Real-time environment</strong>
            <p>{weatherMessage}</p>
          </div>
        </section>
      )}

      <div className="fp-chat-thread" aria-live="polite">
        {messages.map((message) => (
          <article key={message.id} className={`fp-chat-message is-${message.role}`}>
            {message.role === "assistant" && <span className="fp-finch-avatar">F</span>}
            {message.role === "farm" && <span className="fp-whatsapp-avatar"><WhatsAppIcon size={16} color="white" /></span>}
            <div>
              {message.label && <small>{message.label}</small>}
              <p>{message.text}</p>
              {message.id === "alert" && (
                <span className="fp-incident-tag"><VideoIcon size={14} /> 186 frames · UI 0–185</span>
              )}
            </div>
            <div style={{ fontSize: 13.5, lineHeight: 1.45, whiteSpace: "pre-wrap", color: "var(--ink-soft)" }}>
              {qa.reply}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="fp-chat-hint">Try: “Show me the flagged part”</div>
      <form className="fp-chat-composer" onSubmit={submit}>
        <label htmlFor="finch-message" className="sr-only">Message Finch</label>
        <input
          id="finch-message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Message Finch…"
          autoComplete="off"
        />
        <button type="submit" disabled={!draft.trim() || sending} aria-label="Send message">
          <ArrowUpIcon color="var(--card)" />
        </button>
      </form>
    </div>
  );
}
