import { coops } from "../data";
import { ChevronLeftIcon, VideoIcon, WaterIcon, ArrowUpIcon } from "../components/icons";

interface CoopViewProps {
  coopId: string;
  onBack: () => void;
}

// Fixed positions for the little "chickens" on the live-camera map.
const redDots = [
  { left: 30, top: 32 },
  { left: 72, top: 60 },
  { left: 28, top: 102 },
  { left: 74, top: 136 },
  { left: 124, top: 40 },
  { left: 122, top: 110 },
];
const greenDots = [
  { right: 106, top: 36 },
  { right: 52, top: 62 },
  { right: 110, top: 98 },
  { right: 44, top: 122 },
  { right: 80, top: 150 },
  { right: 140, top: 140 },
];

export function CoopView({ coopId, onBack }: CoopViewProps) {
  const coop = coops.find((c) => c.id === coopId) ?? coops[0]!;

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
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>{coop.name}</div>
          <div style={{ fontSize: 14, color: "var(--muted)", whiteSpace: "nowrap" }}>
            {coop.chickens} chickens
          </div>
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            background: "var(--red-soft)",
            color: "var(--red-ink)",
            fontSize: 14,
            fontWeight: 600,
            padding: "8px 14px",
            borderRadius: 999,
            flex: "none",
          }}
        >
          <span style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--red)" }} />
          Needs care
        </span>
      </div>

      {/* Live camera card */}
      <div
        style={{
          margin: "12px 20px 0",
          background: "var(--card-soft)",
          border: "1px solid var(--border)",
          borderRadius: 20,
          padding: 16,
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
          Inside the coop · live camera
        </div>

        <div
          style={{
            position: "relative",
            height: 190,
            background: "oklch(0.96 0.008 95)",
            borderRadius: 14,
            marginTop: 12,
          }}
        >
          {redDots.map((d, i) => (
            <span
              key={`r${i}`}
              style={{
                position: "absolute",
                left: d.left,
                top: d.top,
                width: 14,
                height: 14,
                borderRadius: "50%",
                background: "var(--red)",
                boxShadow: "0 0 0 4px var(--red-soft)",
              }}
            />
          ))}
          {greenDots.map((d, i) => (
            <span
              key={`g${i}`}
              style={{
                position: "absolute",
                right: d.right,
                top: d.top,
                width: 12,
                height: 12,
                borderRadius: "50%",
                background: "var(--green)",
              }}
            />
          ))}
          <span
            style={{
              position: "absolute",
              right: 12,
              bottom: 10,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: "var(--card)",
              borderRadius: 999,
              padding: "5px 10px",
              fontSize: 12,
              fontWeight: 600,
              color: "oklch(0.45 0 0)",
            }}
          >
            <WaterIcon color="oklch(0.45 0 0)" />
            water
          </span>
        </div>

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
            6 chickens marked in red are moving less than usual
          </div>
        </div>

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
                  background: i < 2 ? "var(--red)" : "oklch(0.93 0 0)",
                }}
              />
            ))}
          </span>
          <span style={{ fontSize: 14, fontWeight: 700, color: "var(--red-ink)", flex: "none" }}>
            Low
          </span>
        </div>
      </div>

      {/* Ask Finch header */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "18px 20px 4px" }}>
        <FinchAvatar size={32} />
        <div style={{ fontSize: 16, fontWeight: 700 }}>Ask Finch about this coop</div>
      </div>

      {/* Chat thread */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "12px 20px 4px" }}>
        <FinchMessage>
          The camera sees 6 chickens sitting still near the corner with puffed feathers. This can mean
          they feel cold or unwell.
        </FinchMessage>
        <UserMessage>Is it serious?</UserMessage>
        <FinchMessage>
          It may be. These 6 have also eaten less for two days. A vet visit is arranged for tomorrow —
          reply on WhatsApp if it gets worse tonight.
        </FinchMessage>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingLeft: 38 }}>
          <Suggestion>What are puffed feathers?</Suggestion>
          <Suggestion>What can I do now?</Suggestion>
        </div>
      </div>

      {/* Composer */}
      <div style={{ padding: "12px 20px 8px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "oklch(0.97 0 0)",
            border: "1px solid var(--border)",
            borderRadius: 999,
            padding: "8px 8px 8px 18px",
          }}
        >
          <span style={{ flex: 1, fontSize: 15, color: "var(--muted-2)" }}>Ask about this coop…</span>
          <span
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "var(--ink)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flex: "none",
            }}
          >
            <ArrowUpIcon color="var(--card)" />
          </span>
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--muted-2)",
            textAlign: "center",
            padding: "8px 12px 12px",
          }}
        >
          Finch can make mistakes. For a sick chicken, call your vet.
        </div>
      </div>
    </>
  );
}

function FinchAvatar({ size }: { size: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: "var(--ink)",
        color: "oklch(0.985 0 0)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size < 30 ? 13 : 15,
        fontWeight: 700,
        flex: "none",
      }}
    >
      F
    </span>
  );
}

function FinchMessage({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
      <FinchAvatar size={28} />
      <div
        style={{
          background: "oklch(0.97 0 0)",
          borderRadius: "16px 16px 16px 4px",
          padding: "12px 16px",
          fontSize: 15,
          lineHeight: 1.5,
          color: "oklch(0.25 0 0)",
          maxWidth: 280,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function UserMessage({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "flex-end" }}>
      <div
        style={{
          background: "var(--ink)",
          borderRadius: "16px 16px 4px 16px",
          padding: "12px 16px",
          fontSize: 15,
          lineHeight: 1.5,
          color: "oklch(0.985 0 0)",
          maxWidth: 260,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function Suggestion({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        border: "1px solid oklch(0.87 0 0)",
        color: "oklch(0.3 0 0)",
        fontSize: 14,
        fontWeight: 500,
        padding: "9px 14px",
        borderRadius: 999,
      }}
    >
      {children}
    </span>
  );
}
