import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { statusColor, type Coop, type Farm } from "../data";

interface FarmMapProps {
  farm: Farm;
  coops: Coop[];
  onSelect: (coopId: string) => void;
}

const PRIVATE_MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#eef4e9" } },
  ],
};

export function FarmMap({ farm, coops, onSelect }: FarmMapProps) {
  const mapNode = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!mapNode.current) return;
    setReady(false);

    const map = new maplibregl.Map({
      container: mapNode.current,
      style: PRIVATE_MAP_STYLE,
      center: [farm.location.longitude, farm.location.latitude],
      zoom: farm.zoom,
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    const bounds = new maplibregl.LngLatBounds();
    const markers = coops.map((coop) => {
      bounds.extend([coop.location.longitude, coop.location.latitude]);
      const element = document.createElement("button");
      element.type = "button";
      element.className = "fp-map-marker";
      element.setAttribute("aria-label", `Open ${coop.name}`);
      element.title = coop.name;
      element.style.setProperty("--marker-color", statusColor[coop.status]);
      const dot = document.createElement("span");
      dot.setAttribute("aria-hidden", "true");
      const label = document.createElement("strong");
      label.textContent = coop.name.replace(" coop", "");
      element.append(dot, label);
      element.addEventListener("click", () => onSelect(coop.id));
      return new maplibregl.Marker({ element, anchor: "bottom" })
        .setLngLat([coop.location.longitude, coop.location.latitude])
        .addTo(map);
    });

    map.once("load", () => {
      if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 64, maxZoom: 16, duration: 0 });
      setReady(true);
    });

    return () => {
      markers.forEach((marker) => marker.remove());
      map.remove();
    };
  }, [coops, farm, onSelect]);

  return (
    <section className="fp-map-card" aria-label={`${farm.name} coordinate map`}>
      <div className="fp-map-heading">
        <div>
          <span className="fp-eyebrow">{farm.name} · live locations</span>
          <div className="fp-map-subtitle">Interactive markers from the farm API</div>
        </div>
        <span className="fp-map-count">{coops.length} coops</span>
      </div>

      <div className="fp-map-wrap fp-private-map">
        <div ref={mapNode} className="fp-map" aria-label={`Interactive coordinate map for ${farm.name}`} />
        <span className="fp-map-north" aria-hidden="true">N ↑</span>
        {!ready && (
          <div className="fp-map-state" role="status">
            <span className="fp-spinner" aria-hidden="true" /> Loading locations…
          </div>
        )}
      </div>

      <div className="fp-map-legend" aria-label="Coop status legend">
        {(["healthy", "watch", "care"] as const).map((status) => (
          <span key={status}>
            <i style={{ background: statusColor[status] }} />
            {status === "healthy" ? "Healthy" : status === "watch" ? "Watch" : "Needs care"}
          </span>
        ))}
      </div>
    </section>
  );
}
