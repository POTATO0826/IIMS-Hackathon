import { farms, coops, statusColor, type Coop } from "../data";
import { CoverflowGallery } from "../components/CoverflowGallery";
import { Logo } from "../components/Logo";
import { CheckIcon, ChevronRightIcon, PlusIcon } from "../components/icons";

const noteColor: Record<Coop["status"], string> = {
  care: "var(--red-ink)",
  watch: "var(--amber-ink)",
  healthy: "var(--green-ink)",
};

/** Photo for each coop, used by the slideshow at the top of the screen.
 *  Files live in /public. Real farm photos chosen for the demo. */
const coopPhoto: Record<string, string> = {
  new: "new-coop.jpg",
  riverside: "riverside-coop.jpg",
  home: "home-coop.jpg",
};

interface FarmScreenProps {
  onOpenCoop: (coopId: string) => void;
  onAddCoop: () => void;
}

export function FarmScreen({ onOpenCoop, onAddCoop }: FarmScreenProps) {
  const totalCoops = farms.reduce((sum, f) => sum + f.coops, 0);
  const totalChickens = farms.reduce((sum, f) => sum + f.chickens, 0);

  const photographed = coops.flatMap((coop) => {
    const src = coopPhoto[coop.id];
    return src ? [{ coop, src }] : [];
  });
  const slides = photographed.map(({ coop, src }) => ({
    src,
    title: coop.name,
    subtitle: `${coop.chickens} chickens · ${coop.note}`,
    accent: statusColor[coop.status],
  }));

  return (
    <>
      {/* Header */}
      <div style={{ padding: "16px 24px 8px" }}>
        <Logo size={17} />
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em", marginTop: 8 }}>
          Sita's farms
        </div>
        <div style={{ fontSize: 14, color: "var(--muted)", marginTop: 2 }}>
          {farms.length} farms · {totalCoops} coops · {totalChickens} chickens · Saturday 25 July
        </div>
      </div>

      {/* Coop photo slideshow — runs edge to edge so the side cards can drift
          off and fade out rather than stopping at a padded margin. */}
      <div style={{ padding: "14px 0 0" }}>
        <CoverflowGallery
          slides={slides}
          onSelect={(i) => {
            const picked = photographed[i];
            if (picked) onOpenCoop(picked.coop.id);
          }}
        />
      </div>

      {/* Farm switcher */}
      <div
        style={{
          margin: "16px 20px 0",
          background: "var(--card-soft)",
          border: "1px solid var(--border)",
          borderRadius: 16,
          overflow: "hidden",
        }}
      >
        {farms.map((farm, i) => (
          <div
            key={farm.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "14px 16px",
              background: farm.active ? "oklch(0.97 0 0)" : "transparent",
              borderTop: i === 0 ? "none" : "1px solid var(--border)",
            }}
          >
            <span
              style={{
                width: 11,
                height: 11,
                borderRadius: "50%",
                background: statusColor[farm.status],
                flex: "none",
              }}
            />
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: farm.active ? 700 : 600,
                  color: farm.active ? "var(--ink)" : "var(--ink-soft)",
                }}
              >
                {farm.name}
              </div>
              <div style={{ fontSize: 13, color: "var(--muted)" }}>
                {farm.coops} coops · {farm.chickens} chickens
              </div>
            </div>
            {farm.active ? (
              <CheckIcon color="var(--ink)" style={{ flex: "none" }} />
            ) : (
              <ChevronRightIcon color="var(--muted-2)" style={{ flex: "none" }} />
            )}
          </div>
        ))}
      </div>

      {/* Coop cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "16px 20px 20px" }}>
        {coops.map((coop) => (
          <button
            key={coop.id}
            onClick={() => onOpenCoop(coop.id)}
            style={{
              background: "var(--card-soft)",
              border: "1px solid var(--border)",
              borderRadius: 16,
              padding: "16px 18px",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              textAlign: "left",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 13,
                  height: 13,
                  borderRadius: "50%",
                  background: statusColor[coop.status],
                  flex: "none",
                }}
              />
              <span style={{ fontSize: 18, fontWeight: 700, flex: 1 }}>{coop.name}</span>
              <ChevronRightIcon color="var(--muted-2)" />
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                fontSize: 14,
                color: "oklch(0.45 0 0)",
              }}
            >
              <span>
                {coop.chickens} chickens · {coop.breed}
              </span>
              <span>
                Cared for by {coop.caredForBy} · Camera {coop.cameraOn ? "on" : "off"}
              </span>
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: noteColor[coop.status] }}>
              {coop.note}
            </div>
          </button>
        ))}

        {/* Add a coop → registration subpage */}
        <button
          onClick={onAddCoop}
          style={{
            border: "1.5px dashed oklch(0.87 0 0)",
            borderRadius: 16,
            padding: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            background: "none",
          }}
        >
          <PlusIcon color="oklch(0.45 0 0)" />
          <span style={{ fontSize: 15, fontWeight: 600, color: "oklch(0.45 0 0)" }}>Add a coop</span>
        </button>
      </div>
    </>
  );
}
