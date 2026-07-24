import { useRef, useState } from "react";
import { PlusIcon } from "./icons";

interface Photo {
  id: string;
  url: string;
  description: string;
}

// A few real coop photos to start the gallery with.
const seedPhotos: Photo[] = [
  {
    id: "seed-1",
    url: "newcoop.png",
    description: "New coop — 6 chickens resting in the corner",
  },
  {
    id: "seed-2",
    url: "Riversidecoop.png",
    description: "Riverside coop — flock gathered near the feeder",
  },
  {
    id: "seed-3",
    url: "Homecoop.png",
    description: "Home coop — active and moving well this morning",
  },
];

/**
 * A photo gallery for the farm. Comes seeded with a few coop photos and lets
 * the user upload their own images, each with an editable description.
 */
export function PhotoGallery() {
  const [photos, setPhotos] = useState<Photo[]>(seedPhotos);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    const added: Photo[] = Array.from(files).map((file) => ({
      id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url: URL.createObjectURL(file),
      description: "",
    }));
    setPhotos((prev) => [...added, ...prev]);
  };

  const setDescription = (id: string, description: string) =>
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, description } : p)));

  const removePhoto = (id: string) =>
    setPhotos((prev) => prev.filter((p) => p.id !== id));

  return (
    <div
      style={{
        background: "var(--card-soft)",
        border: "1px solid var(--border)",
        borderRadius: 20,
        padding: 14,
      }}
    >
      {/* Header */}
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
          Farm photos
        </span>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted-2)" }}>
          {photos.length} photos
        </span>
      </div>

      {/* Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {/* Upload tile */}
        <button
          onClick={() => fileRef.current?.click()}
          style={{
            border: "1.5px dashed oklch(0.8 0 0)",
            borderRadius: 14,
            background: "var(--card)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            minHeight: 150,
            cursor: "pointer",
          }}
        >
          <span
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "oklch(0.95 0 0)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <PlusIcon color="oklch(0.4 0 0)" />
          </span>
          <span style={{ fontSize: 13, fontWeight: 600, color: "oklch(0.4 0 0)" }}>
            Upload photo
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            onFiles(e.target.files);
            e.target.value = "";
          }}
          style={{ display: "none" }}
        />

        {/* Photo cards */}
        {photos.map((photo) => (
          <div
            key={photo.id}
            style={{
              borderRadius: 14,
              overflow: "hidden",
              background: "var(--card)",
              border: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div style={{ position: "relative", aspectRatio: "4 / 3", background: "oklch(0.2 0 0)" }}>
              <img
                src={photo.url}
                alt={photo.description || "Farm photo"}
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
              <button
                onClick={() => removePhoto(photo.id)}
                title="Remove photo"
                style={{
                  position: "absolute",
                  top: 6,
                  right: 6,
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  border: "none",
                  background: "oklch(0.2 0 0 / 0.55)",
                  color: "oklch(0.99 0 0)",
                  fontSize: 15,
                  lineHeight: 1,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>
            <input
              value={photo.description}
              onChange={(e) => setDescription(photo.id, e.target.value)}
              placeholder="Add a description…"
              style={{
                border: "none",
                background: "transparent",
                padding: "8px 10px",
                fontSize: 12,
                color: "var(--ink-soft)",
                fontFamily: "inherit",
                width: "100%",
                boxSizing: "border-box",
                outline: "none",
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
