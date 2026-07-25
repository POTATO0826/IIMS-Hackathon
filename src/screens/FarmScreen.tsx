import { farms, coops, statusColor } from "../data";
import { CoverflowGallery } from "../components/CoverflowGallery";
import { Logo } from "../components/Logo";
import { CheckIcon, ChevronRightIcon, PlusIcon, BirdIcon } from "../components/icons";
import { StatusPill, statusTone } from "../components/StatusPill";

/** A stable colored initials avatar for a carer's name — same idea as the
 *  WhatsApp group avatars, computed on the fly so data.ts stays plain strings. */
const AVATAR_HUES = [30, 160, 250, 300, 85];
function carerAvatar(name: string): { initials: string; color: string } {
  const words = name.split(" ").filter(Boolean);
  const initials = (words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "");
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const hue = AVATAR_HUES[hash % AVATAR_HUES.length];
  return { initials: initials.toUpperCase(), color: `oklch(0.55 0.1 ${hue})` };
}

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
        {coops.map((coop) => {
          const carer = carerAvatar(coop.caredForBy);
          const tone = statusTone(coop.status);
          return (
            <button
              key={coop.id}
              onClick={() => onOpenCoop(coop.id)}
              style={{
                background: "var(--warm-1)",
                border: "1px solid var(--warm-border)",
                borderRadius: 16,
                padding: "14px 16px",
                display: "flex",
                flexDirection: "column",
                gap: 10,
                textAlign: "left",
                boxShadow: "var(--shadow-card)",
              }}
            >
              {/* Row 1: name + status + chevron */}
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 18, fontWeight: 700, flex: 1 }}>{coop.name}</span>
                <StatusPill status={coop.status} size="sm" />
                <ChevronRightIcon color="var(--muted-2)" style={{ flex: "none" }} />
              </div>

              {/* Row 2: flock + carer + camera, icon-led */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  rowGap: 6,
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <BirdIcon size={14} color="var(--muted-2)" />
                  <span style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>
                    {coop.chickens} · {coop.breed}
                  </span>
                </span>

                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: carer.color,
                      color: "oklch(0.99 0 0)",
                      fontSize: 8.5,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flex: "none",
                    }}
                  >
                    {carer.initials}
                  </span>
                  <span style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>{coop.caredForBy}</span>
                </span>

                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: "3px 8px",
                    borderRadius: 999,
                    background: coop.cameraOn ? "var(--green-soft)" : "oklch(0.93 0 0)",
                    color: coop.cameraOn ? "var(--green-ink)" : "var(--muted)",
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: coop.cameraOn ? "var(--green)" : "var(--muted-2)",
                    }}
                  />
                  {coop.cameraOn ? "Live" : "Camera off"}
                </span>
              </div>

              {/* Row 3: note, as a tinted status callout */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  background: tone.bg,
                  borderRadius: 10,
                  padding: "8px 10px",
                }}
              >
                <span
                  style={{ width: 7, height: 7, borderRadius: "50%", background: tone.dot, flex: "none" }}
                />
                <span style={{ fontSize: 13.5, fontWeight: 600, color: tone.ink }}>{coop.note}</span>
              </div>
            </button>
          );
        })}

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
