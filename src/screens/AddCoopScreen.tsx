import { useState } from "react";
import { useData } from "../DataContext";
import { ChevronLeftIcon, CheckSmallIcon } from "../components/icons";

interface AddCoopScreenProps {
  onBack: () => void;
}

const labelStyle = {
  fontSize: 13,
  fontWeight: 700,
  color: "var(--ink-soft)",
  letterSpacing: "0.01em",
} as const;

const fieldStyle = {
  width: "100%",
  fontSize: 15,
  color: "var(--ink)",
  background: "var(--card-soft)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: "12px 14px",
  fontFamily: "inherit",
  outline: "none",
} as const;

export function AddCoopScreen({ onBack }: AddCoopScreenProps) {
  const { breeds } = useData().state;
  const [name, setName] = useState("");
  const [breed, setBreed] = useState(breeds[0]!);
  const [chickens, setChickens] = useState("");
  const [carer, setCarer] = useState("");
  const [camera, setCamera] = useState(true);
  const [saved, setSaved] = useState(false);

  const canSave = name.trim() !== "" && chickens.trim() !== "";

  const handleSave = () => {
    setSaved(true);
    setTimeout(onBack, 900);
  };

  return (
    <>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 20px 4px" }}>
        <button
          onClick={onBack}
          aria-label="Back"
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
        <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>Register a coop</div>
      </div>

      <div style={{ fontSize: 14, color: "var(--muted)", padding: "4px 24px 8px" }}>
        Add a new coop to Chitwan farm.
      </div>

      {/* Form */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18, padding: "12px 20px 20px" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={labelStyle}>Coop name</span>
          <input
            style={fieldStyle}
            placeholder="e.g. Riverside coop"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={labelStyle}>Breed</span>
          <select style={fieldStyle} value={breed} onChange={(e) => setBreed(e.target.value)}>
            {breeds.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={labelStyle}>Number of chickens</span>
          <input
            style={fieldStyle}
            type="number"
            inputMode="numeric"
            placeholder="e.g. 18"
            value={chickens}
            onChange={(e) => setChickens(e.target.value)}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={labelStyle}>Cared for by</span>
          <input
            style={fieldStyle}
            placeholder="e.g. Ramesh"
            value={carer}
            onChange={(e) => setCarer(e.target.value)}
          />
        </label>

        {/* Camera toggle */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "var(--card-soft)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: "14px 16px",
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Live camera</div>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>Monitor this coop with Finch</div>
          </div>
          <button
            onClick={() => setCamera((c) => !c)}
            aria-label="Toggle camera"
            style={{
              width: 48,
              height: 28,
              borderRadius: 999,
              border: "none",
              background: camera ? "var(--green)" : "oklch(0.85 0 0)",
              position: "relative",
              transition: "background 0.15s",
              flex: "none",
            }}
          >
            <span
              style={{
                position: "absolute",
                top: 3,
                left: camera ? 23 : 3,
                width: 22,
                height: 22,
                borderRadius: "50%",
                background: "var(--card)",
                transition: "left 0.15s",
                boxShadow: "0 1px 3px oklch(0.2 0 0 / 0.3)",
              }}
            />
          </button>
        </div>

        <div style={{ flex: 1 }} />

        {/* Save */}
        <button
          onClick={handleSave}
          disabled={!canSave || saved}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "100%",
            padding: "15px 0",
            borderRadius: 999,
            border: "none",
            fontSize: 16,
            fontWeight: 700,
            color: "var(--card)",
            background: canSave ? "var(--ink)" : "oklch(0.8 0 0)",
            opacity: saved ? 0.9 : 1,
          }}
        >
          {saved ? (
            <>
              <CheckSmallIcon color="var(--card)" /> Coop registered
            </>
          ) : (
            "Register coop"
          )}
        </button>
      </div>
    </>
  );
}
