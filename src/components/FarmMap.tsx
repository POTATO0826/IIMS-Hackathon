import { statusColor, type Coop } from "../data";

interface FarmMapProps {
  coops: Coop[];
  onSelect: (coopId: string) => void;
}

/**
 * A simple 2D top-down map of the farm. Coops are placed by their `map` x/y
 * percentage and coloured by health status. Mock data for now.
 */
export function FarmMap({ coops, onSelect }: FarmMapProps) {
  return (
    <div
      style={{
        background: "var(--card-soft)",
        border: "1px solid var(--border)",
        borderRadius: 20,
        padding: 14,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 12,
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "oklch(0.5 0 0)",
          }}
        >
          Chitwan farm · map
        </span>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted-2)" }}>
          {coops.length} coops
        </span>
      </div>

      {/* Plot */}
      <div
        style={{
          position: "relative",
          height: 200,
          borderRadius: 16,
          overflow: "hidden",
          background:
            "linear-gradient(160deg, oklch(0.96 0.03 140) 0%, oklch(0.95 0.02 120) 100%)",
          border: "1px solid oklch(0.9 0.02 140)",
        }}
      >
        {/* Field grid lines */}
        <svg
          width="100%"
          height="100%"
          style={{ position: "absolute", inset: 0 }}
          aria-hidden="true"
        >
          {[20, 40, 60, 80].map((p) => (
            <line
              key={`h${p}`}
              x1="0"
              y1={`${p}%`}
              x2="100%"
              y2={`${p}%`}
              stroke="oklch(0.88 0.02 140)"
              strokeWidth="1"
            />
          ))}
          {[20, 40, 60, 80].map((p) => (
            <line
              key={`v${p}`}
              x1={`${p}%`}
              y1="0"
              x2={`${p}%`}
              y2="100%"
              stroke="oklch(0.88 0.02 140)"
              strokeWidth="1"
            />
          ))}
          {/* A little "pond" */}
          <ellipse cx="82%" cy="82%" rx="26" ry="16" fill="oklch(0.86 0.05 220)" />
        </svg>

        {/* Coop markers */}
        {coops.map((coop) => (
          <button
            key={coop.id}
            onClick={() => onSelect(coop.id)}
            title={coop.name}
            style={{
              position: "absolute",
              left: `${coop.map.x}%`,
              top: `${coop.map.y}%`,
              transform: "translate(-50%, -50%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
              background: "none",
              border: "none",
              padding: 0,
            }}
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: "50%",
                background: statusColor[coop.status],
                border: "3px solid var(--card)",
                boxShadow: "0 2px 6px oklch(0.2 0 0 / 0.2)",
              }}
            />
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--ink)",
                background: "var(--card)",
                borderRadius: 999,
                padding: "2px 7px",
                whiteSpace: "nowrap",
                boxShadow: "0 1px 3px oklch(0.2 0 0 / 0.12)",
              }}
            >
              {coop.name.replace(" coop", "")}
            </span>
          </button>
        ))}
      </div>

      {/* Legend */}
      <div style={{ display: "flex", gap: 14, marginTop: 12, flexWrap: "wrap" }}>
        {(
          [
            ["healthy", "Healthy"],
            ["watch", "Eating less"],
            ["care", "Needs care"],
          ] as const
        ).map(([status, label]) => (
          <span
            key={status}
            style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--muted)" }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: statusColor[status],
              }}
            />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
