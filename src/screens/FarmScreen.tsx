import { useCallback, useEffect, useState } from "react";
import { fetchEnvironment, type EnvironmentReading } from "../api";
import { statusColor, type Coop } from "../data";
import { useData } from "../DataContext";
import { FarmMap } from "../components/FarmMap";
import { Logo } from "../components/Logo";
import { CheckIcon, ChevronRightIcon, PlusIcon } from "../components/icons";

const noteColor: Record<Coop["status"], string> = {
  care: "var(--red-ink)",
  watch: "var(--amber-ink)",
  healthy: "var(--green-ink)",
};

interface FarmScreenProps {
  onOpenCoop: (coopId: string) => void;
  onAddCoop: () => void;
}

export function FarmScreen({ onOpenCoop, onAddCoop }: FarmScreenProps) {
  const { state, live } = useData();
  const { farms, coops } = state;
  const [activeFarmId, setActiveFarmId] = useState(farms.find((farm) => farm.active)?.id ?? farms[0]?.id);
  const activeFarm = farms.find((farm) => farm.id === activeFarmId) ?? farms[0]!;
  const activeCoops = coops.filter((coop) => !coop.farmId || coop.farmId === activeFarm.id);
  const totalCoops = farms.reduce((total, farm) => total + farm.coops, 0);
  const [environment, setEnvironment] = useState<EnvironmentReading | null>(null);
  const [weatherState, setWeatherState] = useState<"loading" | "ready" | "error">("loading");

  const loadWeather = useCallback(() => {
    setWeatherState("loading");
    fetchEnvironment(activeFarm.id).then((reading) => {
      setEnvironment(reading);
      setWeatherState(reading ? "ready" : "error");
    });
  }, [activeFarm.id]);

  useEffect(() => loadWeather(), [loadWeather]);

  const today = new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(),
  );

  return (
    <>
      <header style={{ padding: "16px 24px 8px" }}>
        <Logo size={17} />
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em", marginTop: 8 }}>
          Sita's farms
        </div>
        <div style={{ fontSize: 14, color: "var(--muted)", marginTop: 2 }}>
          {farms.length} farms · {totalCoops} coops · {today}
          <span className={`fp-live-label ${live ? "is-live" : ""}`}>
            <i /> {live ? "Live" : "Demo data"}
          </span>
        </div>
      </header>

      <section className="fp-environment" aria-label={`${activeFarm.name} outdoor environment`}>
        <div>
          <span className="fp-eyebrow">Outdoor conditions</span>
          <strong>{activeFarm.name}</strong>
        </div>
        {weatherState === "loading" && <span className="fp-weather-loading" role="status">Updating…</span>}
        {weatherState === "ready" && environment && (
          <div className="fp-weather-values">
            <span><b>{Math.round(environment.temperatureC)}°</b> C</span>
            <span><b>{Math.round(environment.humidityPercent)}%</b> humidity</span>
            <small>{environment.stale ? "Last reading" : "Live"} · {environment.source}</small>
          </div>
        )}
        {weatherState === "error" && (
          <button type="button" className="fp-text-button" onClick={loadWeather}>Retry live reading</button>
        )}
      </section>

      <div style={{ padding: "12px 20px 0" }}>
        <FarmMap farm={activeFarm} coops={activeCoops} onSelect={onOpenCoop} />
      </div>

      <section className="fp-farm-switcher" aria-label="Choose farm">
        {farms.map((farm, index) => {
          const selected = farm.id === activeFarm.id;
          return (
            <button
              type="button"
              key={farm.id}
              onClick={() => setActiveFarmId(farm.id)}
              aria-pressed={selected}
              style={{ borderTop: index === 0 ? "none" : "1px solid var(--border)" }}
            >
              <i style={{ background: statusColor[farm.status] }} />
              <span>
                <strong>{farm.name}</strong>
                <small>{farm.coops} coops · {farm.chickens} chickens</small>
              </span>
              {selected ? <CheckIcon color="var(--ink)" /> : <ChevronRightIcon color="var(--muted-2)" />}
            </button>
          );
        })}
      </section>

      <div className="fp-coop-list">
        {activeCoops.length === 0 && (
          <div className="fp-empty-state">No coop locations have been added for this farm yet.</div>
        )}
        {activeCoops.map((coop) => (
          <button type="button" key={coop.id} onClick={() => onOpenCoop(coop.id)} className="fp-coop-card">
            <div className="fp-coop-title">
              <i style={{ background: statusColor[coop.status] }} />
              <strong>{coop.name}</strong>
              <ChevronRightIcon color="var(--muted-2)" />
            </div>
            <span>{coop.chickens} chickens · {coop.breed}</span>
            <span>Cared for by {coop.caredForBy} · Camera {coop.cameraOn ? "on" : "off"}</span>
            <b style={{ color: noteColor[coop.status] }}>{coop.note}</b>
          </button>
        ))}

        <button type="button" onClick={onAddCoop} className="fp-add-coop">
          <PlusIcon color="oklch(0.45 0 0)" /> Add a coop
        </button>
      </div>
    </>
  );
}
