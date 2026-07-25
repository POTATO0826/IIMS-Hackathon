import { useEffect, useRef, useState, type PointerEvent } from "react";
import { coops } from "../data";
import { FeederOverlay } from "../components/FeederOverlay";
import {
  ChevronLeftIcon,
  VideoIcon,
  ArrowUpRightIcon,
  ChickIcon,
  BookIcon,
  CheckSmallIcon,
} from "../components/icons";
import { LiveCamera } from "../components/LiveCamera";
import { FinchClip } from "../components/FinchClip";
import { StatusPill } from "../components/StatusPill";
import { framesByCoop, homeCoopFrames, type LiveFrame } from "../liveFrames";
import { flags, type CauseTag } from "../finchKnowledge";
import { scenarioFor, type ChatMessage, type FinchReply, type CoopScenario } from "../finchScript";

interface CoopViewProps {
  coopId: string;
  onBack: () => void;
  /** Accepted so App.tsx can deep-link from a chat message. The camera plays
   *  the coop's own annotated frames rather than a single stored incident, so
   *  nothing reads it yet. */
  incidentId?: string;
}

/** Two cameras per coop: the wide inside view, which plays the annotated Data2
 *  frames with a box on every chicken, and the Tier 2 feeder close-up. */
type CameraView = "inside" | "feeder";

const FEEDER_VIDEO_URL = "/media/feeder-pov.mp4";
const SWIPE_THRESHOLD_PX = 48;

/** Activity read shown under the camera, derived from the coop's status. */
const activityByStatus = {
  care: { filled: 2, level: "Low", color: "var(--red)", ink: "var(--red-ink)" },
  watch: { filled: 3, level: "Fair", color: "var(--amber)", ink: "var(--amber-ink)" },
  healthy: { filled: 5, level: "High", color: "var(--green)", ink: "var(--green-ink)" },
} as const;

export function CoopView({ coopId, onBack }: CoopViewProps) {
  const coop = coops.find((c) => c.id === coopId) ?? coops[0]!;
  const scenario = scenarioFor(coop.id);

  // Each coop plays its own slice of the Data2 annotations: New coop 192–218,
  // Riverside 0–190, Home the rest. Every frame carries the dataset's chicken
  // boxes, which is what LiveCamera draws over the image.
  const frames: LiveFrame[] = framesByCoop[coop.id] ?? homeCoopFrames;
  const flagged = scenario.flagged;
  const activity = activityByStatus[coop.status];

  const [cameraView, setCameraView] = useState<CameraView>("inside");
  const [feederLoadFailed, setFeederLoadFailed] = useState(false);
  const [feederRetryKey, setFeederRetryKey] = useState(0);
  const swipeOrigin = useRef<{ x: number; y: number } | null>(null);
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const chooseCamera = (view: CameraView) => {
    setCameraView(view);
    if (view === "feeder") setFeederLoadFailed(false);
  };

  // Remounting the overlay is what actually retries the <video>; changing the
  // key is enough because the element is recreated with a fresh src.
  const retryFeederVideo = () => {
    setFeederLoadFailed(false);
    setFeederRetryKey((n) => n + 1);
  };

  const handleSwipeStart = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    swipeOrigin.current = { x: event.clientX, y: event.clientY };
  };

  const handleSwipeEnd = (event: PointerEvent<HTMLDivElement>) => {
    const origin = swipeOrigin.current;
    swipeOrigin.current = null;
    if (!origin) return;

    const deltaX = event.clientX - origin.x;
    const deltaY = event.clientY - origin.y;
    // Requires a clearly horizontal drag, so scrolling the page past the camera
    // does not flip the view out from under you.
    const horizontal =
      Math.abs(deltaX) >= SWIPE_THRESHOLD_PX &&
      Math.abs(deltaX) > Math.abs(deltaY) * 1.15;
    if (!horizontal) return;

    chooseCamera(deltaX > 0 ? "inside" : "feeder");
  };

  return (
    <>
      {/* Header with back button + status pill */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 20px 4px" }}>
        <button
          onClick={onBack}
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            background: "var(--warm-2)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flex: "none",
            border: "1px solid var(--warm-border)",
          }}
        >
          <ChevronLeftIcon color="var(--ink)" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>{coop.name}</div>
          <div style={{ fontSize: 14, color: "var(--muted)", whiteSpace: "nowrap" }}>
            {coop.chickens} chickens · {coop.breed}
          </div>
        </div>
        <StatusPill status={coop.status} />
      </div>

      {/* Live camera card */}
      <div
        style={{
          margin: "12px 20px 0",
          background: "var(--warm-1)",
          border: "1px solid var(--warm-border)",
          borderRadius: 20,
          padding: 16,
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "oklch(0.5 0 0)",
          }}
        >
          <VideoIcon color="var(--ink)" />
          {cameraView === "inside"
            ? "Inside the coop · live camera"
            : "At the feeder · live camera"}
        </div>

        <div
          onPointerDown={handleSwipeStart}
          onPointerUp={handleSwipeEnd}
          onPointerCancel={() => {
            swipeOrigin.current = null;
          }}
        >
          {cameraView === "inside" ? (
            <LiveCamera frames={frames} flagged={flagged} />
          ) : feederLoadFailed ? (
            <div className="fp-camera-error fp-camera-media" role="alert">
              <strong>The feeder camera could not load.</strong>
              <span>The inside camera is still available.</span>
              <button type="button" onClick={retryFeederVideo}>
                Retry feeder video
              </button>
            </div>
          ) : (
            <FeederOverlay
              key={feederRetryKey}
              src={FEEDER_VIDEO_URL}
              autoPlay={!reducedMotion}
              ariaLabel={`Feeder close-up camera from ${coop.name}`}
              onError={() => setFeederLoadFailed(true)}
            />
          )}
        </div>

        <div className="fp-camera-pager" aria-label="Camera views">
          <button
            type="button"
            className="fp-camera-arrow"
            aria-label="Previous camera view"
            disabled={cameraView === "inside"}
            onClick={() => chooseCamera("inside")}
          >
            ‹
          </button>
          <div className="fp-camera-tabs" role="group" aria-label="Select a camera">
            <button
              type="button"
              aria-pressed={cameraView === "inside"}
              className={cameraView === "inside" ? "is-active" : ""}
              onClick={() => chooseCamera("inside")}
            >
              Inside
            </button>
            <button
              type="button"
              aria-pressed={cameraView === "feeder"}
              className={cameraView === "feeder" ? "is-active" : ""}
              onClick={() => chooseCamera("feeder")}
            >
              Feeder
            </button>
          </div>
          <button
            type="button"
            className="fp-camera-arrow"
            aria-label="Next camera view"
            disabled={cameraView === "feeder"}
            onClick={() => chooseCamera("feeder")}
          >
            ›
          </button>
        </div>

        {cameraView === "inside" && flagged > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 12,
              background: "var(--red-soft)",
              borderRadius: 12,
              padding: "12px 14px",
            }}
          >
            <span
              style={{ width: 11, height: 11, borderRadius: "50%", background: "var(--red)", flex: "none" }}
            />
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--red-ink)", lineHeight: 1.4 }}>
              {flagged} birds marked in red need a closer look
            </div>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink-soft)", flex: "none" }}>
            Activity today
          </span>
          <span style={{ flex: 1, display: "flex", gap: 4 }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                style={{
                  flex: 1,
                  height: 10,
                  borderRadius: 999,
                  background: i < activity.filled ? activity.color : "oklch(0.93 0 0)",
                }}
              />
            ))}
          </span>
          <span style={{ fontSize: 14, fontWeight: 700, color: activity.ink, flex: "none" }}>
            {activity.level}
          </span>
        </div>
      </div>

      <FinchChat scenario={scenario} frames={frames} />
    </>
  );
}

// ---- The chat -----------------------------------------------------------

function FinchChat({ scenario, frames }: { scenario: CoopScenario; frames: LiveFrame[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>(scenario.opening);
  // null = not thinking; "" = plain dots; string = a status line + dots.
  const [thinking, setThinking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>(scenario.suggestions);
  const [input, setInput] = useState("");

  const idRef = useRef(100);
  const timers = useRef<number[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const interacted = useRef(false);

  // Clear any pending "thinking" timers if the coop page closes mid-answer.
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach(clearTimeout);
  }, []);

  // Keep the newest message in view — but not on first paint, so opening the
  // page doesn't scroll straight past the camera.
  useEffect(() => {
    if (!interacted.current) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    interacted.current = true;
    setInput("");
    setSuggestions([]);
    setMessages((m) => [...m, { id: ++idRef.current, role: "user", kind: "text", text }]);
    setBusy(true);

    const beats = scenario.respond(text);
    let delay = 0;
    beats.forEach((beat, idx) => {
      const last = idx === beats.length - 1;
      timers.current.push(window.setTimeout(() => setThinking(beat.think), delay));
      delay += beat.ms;
      timers.current.push(
        window.setTimeout(() => {
          setThinking(null);
          setMessages((m) => [...m, toMessage(beat.reply, ++idRef.current)]);
          if (last) {
            setBusy(false);
            setSuggestions(scenario.nextSuggestions(beat.reply));
          }
        }, delay),
      );
      if (!last) delay += 250;
    });
  };

  return (
    <>
      {/* Quiet disclaimer, in the reference's centered style */}
      <div style={{ padding: "22px 28px 6px" }}>
        <p
          style={{
            margin: 0,
            fontSize: 14,
            lineHeight: 1.7,
            color: "var(--muted-2)",
            textAlign: "center",
          }}
        >
          Ask Finch answers with AI, from what the cameras see and general poultry care. It checks the
          cheapest, free fixes first. Replies can be wrong and aren't a diagnosis — for a sick bird,
          contact your vet or the district livestock office.
        </p>
      </div>

      {/* Chat thread */}
      <div style={{ display: "flex", flexDirection: "column", gap: 20, padding: "16px 20px 4px" }}>
        {messages.map((m) => (
          <MessageView key={m.id} message={m} scenario={scenario} frames={frames} />
        ))}

        {thinking !== null && <ThinkingBubble status={thinking} />}

        {!busy && suggestions.length > 0 && (
          <div className="fp-rise" style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingLeft: 42 }}>
            {suggestions.map((s) => (
              <button key={s} onClick={() => send(s)} style={suggestionStyle}>
                {s}
              </button>
            ))}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer — big rounded pill, like the reference */}
      <div style={{ padding: "18px 20px 20px" }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "var(--card)",
            border: "1px solid var(--warm-border)",
            borderRadius: 999,
            padding: "8px 8px 8px 22px",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about this coop…"
            aria-label="Ask Finch about this coop"
            style={{
              flex: 1,
              fontSize: 16,
              fontFamily: "inherit",
              color: "var(--ink)",
              background: "none",
              border: "none",
              outline: "none",
              minWidth: 0,
            }}
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!input.trim() || busy}
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: input.trim() && !busy ? "var(--brand)" : "var(--warm-2)",
              border: input.trim() && !busy ? "none" : "1px solid var(--warm-border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flex: "none",
              transition: "background 0.15s, border-color 0.15s",
            }}
          >
            <ArrowUpRightIcon
              size={20}
              color={input.trim() && !busy ? "var(--card)" : "var(--muted-2)"}
            />
          </button>
        </form>
      </div>
    </>
  );
}

function toMessage(reply: FinchReply, id: number): ChatMessage {
  if (reply.kind === "clip") return { id, role: "finch", kind: "clip" };
  if (reply.kind === "flag") return { id, role: "finch", kind: "flag", flagId: reply.flagId };
  return { id, role: "finch", kind: "text", text: reply.text };
}

// ---- Message renderers --------------------------------------------------

function MessageView({
  message,
  scenario,
  frames,
}: {
  message: ChatMessage;
  scenario: CoopScenario;
  frames: LiveFrame[];
}) {
  if (message.role === "user") {
    return (
      <div className="fp-rise" style={{ display: "flex", justifyContent: "flex-end" }}>
        <div
          style={{
            background: "var(--ink)",
            borderRadius: "20px 20px 6px 20px",
            padding: "11px 17px",
            fontSize: 16,
            lineHeight: 1.5,
            color: "oklch(0.985 0 0)",
            maxWidth: 260,
          }}
        >
          {message.text}
        </div>
      </div>
    );
  }

  // Finch messages: a small avatar beside the content, top-aligned. Plain text
  // messages carry no bubble — just dark, roomy text, like the reference.
  return (
    <div className="fp-rise" style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
      <FinchAvatar size={30} />
      {message.kind === "text" && (
        <div
          style={{
            fontSize: 17,
            lineHeight: 1.6,
            color: "oklch(0.18 0 0)",
            maxWidth: 272,
            paddingTop: 3,
          }}
        >
          {message.text}
        </div>
      )}
      {message.kind === "clip" && (
        <FinchClip
          frames={frames}
          flagged={scenario.flagged}
          caption={scenario.clip.caption}
          timestamp={scenario.clip.timestamp}
          tone={scenario.clip.tone}
        />
      )}
      {message.kind === "flag" && <FinchFlagCard flagId={message.flagId} />}
    </div>
  );
}

const tagTone: Record<CauseTag, { bg: string; ink: string }> = {
  FREE: { bg: "var(--green-soft)", ink: "var(--green-ink)" },
  CHEAP: { bg: "var(--amber-soft)", ink: "var(--amber-ink)" },
  "NEEDS VET": { bg: "var(--red-soft)", ink: "var(--red-ink)" },
};

function TagPill({ tag }: { tag: CauseTag }) {
  const tone = tagTone[tag];
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 9.5,
        fontWeight: 800,
        letterSpacing: "0.04em",
        color: tone.ink,
        background: tone.bg,
        borderRadius: 999,
        padding: "1px 6px",
        verticalAlign: "middle",
        whiteSpace: "nowrap",
      }}
    >
      {tag}
    </span>
  );
}

/** Finch's read, in the Finch Point house format:
 *  What I see · Most likely (check first) · Could also be · Do now · vet close. */
function FinchFlagCard({ flagId }: { flagId: string }) {
  const flag = flags[flagId];
  if (!flag) return null;
  const clear = flag.tone === "clear";
  const headBg = clear ? "var(--green-soft)" : "var(--brand-soft)";
  const headInk = clear ? "var(--green-ink)" : "var(--brand-ink)";

  return (
    <div
      style={{
        maxWidth: 274,
        background: "var(--warm-1)",
        border: "1px solid var(--warm-border)",
        borderRadius: "16px 16px 16px 4px",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          padding: "9px 14px",
          background: headBg,
          borderBottom: "1px solid var(--warm-border)",
        }}
      >
        <BookIcon size={14} color={headInk} />
        <span style={{ fontSize: 11.5, fontWeight: 700, color: headInk, letterSpacing: "0.02em", flex: 1 }}>
          {clear ? "Finch's read · looks good" : "Finch's read"}
        </span>
      </div>

      <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 12 }}>
        {/* What I see */}
        <div>
          <div style={sectionEyebrow}>What I see</div>
          <div style={{ fontSize: 14, lineHeight: 1.5, color: "oklch(0.25 0 0)", marginTop: 3 }}>
            {flag.whatISee}
          </div>
        </div>

        {/* Most likely — check first */}
        <div>
          <div style={sectionEyebrow}>{clear ? "Worth a glance" : "Most likely — check first"}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 6 }}>
            {flag.mostLikely.map((c, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <span style={rankBadge}>
                  {clear ? <CheckSmallIcon size={12} color="var(--card)" /> : i + 1}
                </span>
                <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.45, color: "oklch(0.28 0 0)" }}>
                  {c.text} <TagPill tag={c.tag} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Could also be */}
        {flag.couldAlsoBe && (
          <div>
            <div style={sectionEyebrow}>Could also be</div>
            <div style={{ fontSize: 13.5, lineHeight: 1.45, color: "var(--muted)", marginTop: 3 }}>
              {flag.couldAlsoBe}
            </div>
          </div>
        )}

        {/* Do now */}
        <div
          style={{
            display: "flex",
            gap: 9,
            alignItems: "flex-start",
            background: "var(--warm-tint)",
            border: "1px solid var(--warm-border)",
            borderRadius: 10,
            padding: "9px 11px",
          }}
        >
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 800,
              color: headInk,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              flex: "none",
              paddingTop: 2,
            }}
          >
            Do now
          </span>
          <span style={{ fontSize: 13.5, lineHeight: 1.45, color: "oklch(0.2 0 0)", fontWeight: 600 }}>
            {flag.doNow}
          </span>
        </div>

        {/* Vet close */}
        <div
          style={{
            fontSize: 11.5,
            color: "var(--muted)",
            lineHeight: 1.4,
            borderTop: "1px solid var(--warm-border)",
            paddingTop: 9,
          }}
        >
          {clear
            ? "Nothing to act on now — if they go off feed or drink less, check again or call your vet."
            : "If the free checks are fine and this continues, contact your vet or the district livestock office."}
        </div>
      </div>
    </div>
  );
}

function ThinkingBubble({ status }: { status: string }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
      <FinchAvatar size={30} />
      <div style={{ display: "inline-flex", alignItems: "center", gap: 10, paddingTop: 6 }}>
        {status && (
          <span style={{ fontSize: 15, color: "var(--muted)", fontStyle: "italic" }}>{status}</span>
        )}
        <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "var(--brand)",
                animation: "fp-dot 1.2s ease-in-out infinite",
                animationDelay: `${i * 0.16}s`,
              }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

/** The Finch mascot in a dark round badge — matches the FinchPoint logo mark. */
function FinchAvatar({ size }: { size: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: "var(--ink)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
      }}
    >
      <ChickIcon size={Math.round(size * 0.66)} color="oklch(0.85 0.14 85)" />
    </span>
  );
}

const sectionEyebrow = {
  fontSize: 10.5,
  fontWeight: 700,
  letterSpacing: "0.07em",
  textTransform: "uppercase",
  color: "var(--brand-ink)",
} as const;

const rankBadge = {
  width: 18,
  height: 18,
  borderRadius: "50%",
  background: "var(--brand)",
  color: "var(--card)",
  fontSize: 11,
  fontWeight: 800,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "none",
  marginTop: 1,
} as const;

const suggestionStyle = {
  border: "1px solid var(--warm-border)",
  background: "var(--warm-1)",
  color: "oklch(0.3 0 0)",
  fontSize: 14,
  fontWeight: 500,
  fontFamily: "inherit",
  padding: "9px 14px",
  borderRadius: 999,
} as const;
