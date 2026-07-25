import { useEffect, useRef, useState, type FormEvent } from "react";
import { fetchEnvironment, sendChat, type EnvironmentReading } from "../api";
import { statusColor } from "../data";
import { useData } from "../DataContext";
import { ArrowUpIcon, ChevronLeftIcon, VideoIcon, WhatsAppIcon } from "../components/icons";

interface GroupDetailScreenProps {
  groupId: string;
  onBack: () => void;
  onLoadIncident: (incidentId: string, coopId: string) => void;
}

type ChatMessage = {
  id: string;
  role: "farm" | "assistant" | "user";
  text: string;
  label?: string;
};

const incidentMessages: ChatMessage[] = [
  {
    id: "alert",
    role: "farm",
    label: "Chitwan farm group · Finch alert",
    text: "Abnormal chicken behaviour: chickens were repeatedly detected sitting on the raised concrete edge between 06:53 and 07:50.",
  },
  {
    id: "finch-intro",
    role: "assistant",
    label: "Finch AI",
    text: "I flagged an annotated 186-frame incident from New coop. Ask me to show the flagged part and I’ll load it into the camera view.",
  },
];

export function GroupDetailScreen({ groupId, onBack, onLoadIncident }: GroupDetailScreenProps) {
  const { groups } = useData().state;
  const group = groups.find((item) => item.id === groupId) ?? groups[0]!;
  const [messages, setMessages] = useState<ChatMessage[]>(
    groupId === "chitwan" ? incidentMessages : [{ id: "hello", role: "assistant", text: "How can I help with this farm?" }],
  );
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const [environment, setEnvironment] = useState<EnvironmentReading | null>(null);
  const [environmentState, setEnvironmentState] = useState<"loading" | "ready" | "error">("loading");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (groupId !== "chitwan") return;
    fetchEnvironment("chitwan").then((reading) => {
      setEnvironment(reading);
      setEnvironmentState(reading ? "ready" : "error");
    });
  }, [groupId]);

  useEffect(() => {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    endRef.current?.scrollIntoView({ behavior, block: "nearest" });
  }, [messages, sending]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setDraft("");
    setError(false);
    setSending(true);
    setMessages((current) => [...current, { id: `user-${Date.now()}`, role: "user", text }]);

    const reply = await sendChat(text, groupId);
    if (!reply) {
      setError(true);
      setSending(false);
      return;
    }
    setMessages((current) => [
      ...current,
      { id: reply.id, role: "assistant", label: "Finch AI", text: reply.message },
    ]);
    setSending(false);
    if (reply.action?.type === "load_incident") {
      window.setTimeout(() => onLoadIncident(reply.action!.incidentId, reply.action!.coopId), 650);
    }
  };

  const weatherMessage = environment
    ? environment.temperatureC <= 18
      ? `It is ${Math.round(environment.temperatureC)}°C outside with ${Math.round(environment.humidityPercent)}% humidity. Cold stress is plausible, but the clip cannot confirm the cause.`
      : `It is ${Math.round(environment.temperatureC)}°C outside with ${Math.round(environment.humidityPercent)}% humidity. This live reading does not support cold as the main cause.`
    : environmentState === "error"
      ? "Live outdoor reading unavailable until location sharing is enabled."
      : "Checking the live outdoor temperature and humidity…";

  return (
    <div className="fp-chat-screen">
      <header className="fp-chat-header">
        <button type="button" onClick={onBack} aria-label="Back" className="fp-icon-button">
          <ChevronLeftIcon color="var(--ink)" />
        </button>
        <span className="fp-group-avatar" style={{ background: group.color }}>{group.initials}</span>
        <div>
          <strong>{group.name}</strong>
          <small>{group.members.join(", ")}</small>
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
          </article>
        ))}
        {sending && (
          <div className="fp-typing" role="status"><span /><span /><span /> Finch is checking…</div>
        )}
        {error && (
          <div className="fp-chat-error" role="alert">
            Finch could not connect. Your message is still visible—try sending it again.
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
