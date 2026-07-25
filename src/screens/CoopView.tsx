import { useEffect, useRef, useState, type PointerEvent } from "react";
import { fetchEnvironment, fetchIncident, fetchSnapshot, type EnvironmentReading, type Incident, type Snapshot } from "../api";
import { useData } from "../DataContext";
import { FeederOverlay } from "../components/FeederOverlay";
import { ChevronLeftIcon, VideoIcon } from "../components/icons";
import { feederAssessments as bundledFeederAssessments } from "../data";

interface CoopViewProps {
  coopId: string;
  incidentId?: string;
  onBack: () => void;
}

type CameraView = "inside" | "feeder";

const FEEDER_VIDEO_URL = "/media/feeder-pov.mp4";
const SWIPE_THRESHOLD_PX = 48;

export function CoopView({ coopId, incidentId, onBack }: CoopViewProps) {
  const { state } = useData();
  const { coops } = state;
  const coop = coops.find((item) => item.id === coopId) ?? coops[0]!;
  const feederAssessment =
    (state.feederAssessments ?? bundledFeederAssessments).find((item) => item.id === coop.id) ?? null;
  const [activeIncidentId, setActiveIncidentId] = useState(incidentId ?? null);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [incidentFailed, setIncidentFailed] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(true);
  const [environment, setEnvironment] = useState<EnvironmentReading | null>(null);
  const [cameraView, setCameraView] = useState<CameraView>("inside");
  const [feederLoadFailed, setFeederLoadFailed] = useState(false);
  const [feederRetryKey, setFeederRetryKey] = useState(0);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const swipeOrigin = useRef<{ x: number; y: number } | null>(null);
  const streamImageRef = useRef<HTMLImageElement | null>(null);

  // The MJPEG stream never ends on its own; when the <img> unmounts (switch to
  // Feeder, incident reel, back navigation) the browser can keep the socket
  // open, and a few stale streams exhaust Chrome's per-host connection pool —
  // which starves the feeder <video> of a connection. Clearing src on detach
  // aborts the stream immediately.
  const setStreamImage = (node: HTMLImageElement | null) => {
    if (node === null && streamImageRef.current) {
      streamImageRef.current.src = "";
    }
    streamImageRef.current = node;
  };

  useEffect(() => setActiveIncidentId(incidentId ?? null), [incidentId]);

  useEffect(() => {
    setCameraView("inside");
    setFeederLoadFailed(false);
  }, [coopId]);

  useEffect(() => {
    if (activeIncidentId) setCameraView("inside");
  }, [activeIncidentId]);

  useEffect(() => {
    fetchEnvironment("chitwan").then(setEnvironment);
  }, []);

  useEffect(() => {
    if (activeIncidentId) return;
    let cancelled = false;
    setSnapshot(null);
    setSnapshotLoading(true);
    const timeout = window.setTimeout(() => {
      if (cancelled) return;
      setSnapshotLoading(false);
      setCameraView("feeder");
    }, 4000);

    fetchSnapshot(coopId).then((result) => {
      if (cancelled) return;
      window.clearTimeout(timeout);
      setSnapshot(result);
      setSnapshotLoading(false);
      if (!result) setCameraView("feeder");
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [activeIncidentId, coopId]);

  useEffect(() => {
    if (!activeIncidentId) {
      setIncident(null);
      return;
    }
    let cancelled = false;
    setIncident(null);
    setIncidentFailed(false);
    fetchIncident(activeIncidentId).then((result) => {
      if (cancelled) return;
      setIncident(result);
      setIncidentFailed(!result);
    });
    return () => {
      cancelled = true;
    };
  }, [activeIncidentId]);

  const showFeederStory = !activeIncidentId && cameraView === "feeder" && feederAssessment !== null;

  const weatherContext = environment
    ? environment.temperatureC <= 18
      ? `${Math.round(environment.temperatureC)}°C outdoors · cold stress is plausible`
      : `${Math.round(environment.temperatureC)}°C outdoors · cold is not supported by this reading`
    : "Live outdoor reading unavailable";

  const chooseCamera = (view: CameraView) => {
    setCameraView(view);
    if (view === "feeder") setFeederLoadFailed(false);
  };

  const handleSwipeStart = (event: PointerEvent<HTMLDivElement>) => {
    if (activeIncidentId || (event.pointerType === "mouse" && event.button !== 0)) return;
    swipeOrigin.current = { x: event.clientX, y: event.clientY };
  };

  const handleSwipeEnd = (event: PointerEvent<HTMLDivElement>) => {
    const origin = swipeOrigin.current;
    swipeOrigin.current = null;
    if (!origin || activeIncidentId) return;

    const deltaX = event.clientX - origin.x;
    const deltaY = event.clientY - origin.y;
    const isHorizontalSwipe =
      Math.abs(deltaX) >= SWIPE_THRESHOLD_PX &&
      Math.abs(deltaX) > Math.abs(deltaY) * 1.15;

    if (!isHorizontalSwipe) return;
    chooseCamera(deltaX > 0 ? "feeder" : "inside");
  };

  const retryFeederVideo = () => {
    setFeederLoadFailed(false);
    setFeederRetryKey((current) => current + 1);
  };

  return (
    <>
      <header className="fp-coop-header">
        <button type="button" onClick={onBack} aria-label="Back" className="fp-icon-button">
          <ChevronLeftIcon color="var(--ink)" />
        </button>
        <div>
          <strong>{coop.name}</strong>
          <small>{coop.chickens} chickens · Camera {coop.cameraOn ? "on" : "off"}</small>
        </div>
        <span className="fp-care-pill"><i /> Needs care</span>
      </header>

      <section className="fp-camera-card">
        <div className="fp-camera-title">
          <VideoIcon color="var(--ink)" />
          <span>
            {activeIncidentId
              ? "Flagged camera incident"
              : cameraView === "feeder"
                ? "Feeder close-up · Tier 2"
                : "Inside the coop · live camera"}
          </span>
          {activeIncidentId && <b>Finch</b>}
        </div>

        {activeIncidentId ? (
          incident ? (
            <IncidentReel incident={incident} onReturnLive={() => setActiveIncidentId(null)} />
          ) : incidentFailed ? (
            <div className="fp-camera-error" role="alert">
              <strong>The flagged reel could not load.</strong>
              <button type="button" onClick={() => setActiveIncidentId(null)}>Return to live camera</button>
            </div>
          ) : (
            <div className="fp-camera-loading" role="status">
              <span className="fp-spinner" /> Loading annotated frames 0–185…
            </div>
          )
        ) : (
          <>
            <div
              className="fp-camera-viewport"
              onPointerDown={handleSwipeStart}
              onPointerUp={handleSwipeEnd}
              onPointerCancel={() => {
                swipeOrigin.current = null;
              }}
            >
              {cameraView === "inside" ? (
                snapshotLoading ? (
                  <div className="fp-camera-loading fp-camera-media" role="status">
                    <span className="fp-spinner" /> Connecting to inside camera...
                  </div>
                ) : snapshot ? (
                  <img
                    ref={setStreamImage}
                    className="fp-live-image fp-camera-media"
                    src={`/api/coops/${coopId}/stream`}
                    alt={`Inside-coop live camera from ${coop.name}`}
                    onError={(event) => {
                      event.currentTarget.src = snapshot.image;
                    }}
                  />
                ) : (
                  <div className="fp-camera-error fp-camera-media" role="alert">
                    <strong>The inside camera is unavailable.</strong>
                    <span>The Tier 2 feeder camera is ready.</span>
                    <button type="button" onClick={() => chooseCamera("feeder")}>Open feeder camera</button>
                  </div>
                )
              ) : feederLoadFailed ? (
                <div className="fp-camera-error fp-camera-media" role="alert">
                  <strong>The feeder camera could not load.</strong>
                  <span>The inside camera is still available.</span>
                  <button type="button" onClick={retryFeederVideo}>Retry feeder video</button>
                </div>
              ) : (
                <FeederOverlay
                  key={feederRetryKey}
                  src={FEEDER_VIDEO_URL}
                  autoPlay={!reducedMotion}
                  ariaLabel={`Tier 2 feeder close-up camera from ${coop.name}`}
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

            <p className="fp-camera-meta">
              {cameraView === "feeder"
                ? "Tier 2 · feeder close-up · swipe left for inside camera"
                : snapshotLoading
                  ? "Connecting to inside camera · feeder view remains available"
                  : !snapshot
                    ? "Inside camera offline · select Feeder to continue"
                    : snapshot.detectorAvailable === false
                  ? "Original camera frames · swipe right for feeder close-up"
                  : `Live · ${snapshot.chickens} chickens · ${snapshot.counts.feeder ?? 0} feeders · ${snapshot.counts.drinker ?? 0} drinkers · swipe right for feeder`}
            </p>
          </>
        )}
      </section>

      {showFeederStory && feederAssessment ? (
        <section className="fp-finch-finding is-care">
          <span className="fp-finch-avatar">F</span>
          <div>
            <span className="fp-eyebrow">Finch assessment</span>
            <strong>{feederAssessment.headline}</strong>
            <ul className="fp-flag-findings">
              {feederAssessment.flagged.findings.map((finding) => (
                <li key={finding}>{finding}</li>
              ))}
            </ul>
            <p>{feederAssessment.normalText}</p>
            <small><span className="fp-live-dot" /> Tier 2 camera · tracking the flagged bird (red box)</small>
          </div>
        </section>
      ) : (
        <section className="fp-finch-finding">
          <span className="fp-finch-avatar">F</span>
          <div>
            <span className="fp-eyebrow">Finch assessment</span>
            <strong>Raised-edge behaviour needs a check</strong>
            <p>
              Chickens appeared on the raised concrete edge at several points from 06:53 to 07:50. This is a repeated detection, not proof that one bird stayed there continuously.
            </p>
            <small><span className="fp-live-dot" /> {weatherContext}</small>
          </div>
        </section>
      )}

      <section className="fp-demo-notes">
        <span className="fp-eyebrow">What to do next</span>
        {showFeederStory ? (
          <ol>
            <li>Watch the flagged bird — separate it if it still has not eaten at the next check.</li>
            <li>Check its eye for swelling, discharge, or staying half-closed.</li>
            <li>Share the Tier 2 clip with Dr. Anita if the eye looks worse.</li>
          </ol>
        ) : (
          <ol>
            <li>Check the coop floor temperature and drafts.</li>
            <li>Inspect the birds for puffed feathers, lethargy, or crowding.</li>
            <li>Contact the vet if the behaviour continues or other symptoms appear.</li>
          </ol>
        )}
      </section>
    </>
  );
}

function IncidentReel({ incident, onReturnLive }: { incident: Incident; onReturnLive: () => void }) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reducedMotion);
  const frame = incident.frames[index]!;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setIndex((current) => {
        if (current >= incident.frames.length - 1) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [incident.frames.length, playing]);

  useEffect(() => {
    const next = incident.frames[index + 1];
    if (next) new Image().src = next.imageUrl;
  }, [incident.frames, index]);

  const togglePlayback = () => {
    if (!playing && index === incident.frames.length - 1) setIndex(0);
    setPlaying((current) => !current);
  };

  return (
    <div className="fp-reel">
      <div className="fp-reel-image-wrap">
        <img src={frame.imageUrl} alt={`Flagged annotated image, visible UI frame ${frame.uiFrame}`} />
        <span className="fp-reel-badge">Flagged</span>
        <span className="fp-reel-frame">UI frame {frame.uiFrame}</span>
      </div>
      <div className="fp-reel-summary">
        <strong>{incident.title}</strong>
        <p>{incident.summary}</p>
        <small>{incident.firstSeen}–{incident.lastSeen} · {incident.frames.length} annotated images · {incident.sourceFormat}</small>
      </div>
      <label className="sr-only" htmlFor="incident-frame">Incident frame</label>
      <input
        id="incident-frame"
        className="fp-reel-slider"
        type="range"
        min={0}
        max={incident.frames.length - 1}
        value={index}
        onChange={(event) => {
          setIndex(Number(event.target.value));
          setPlaying(false);
        }}
        aria-valuetext={`UI frame ${frame.uiFrame} of ${incident.uiFrameRange.end}`}
      />
      <div className="fp-reel-controls">
        <button type="button" onClick={togglePlayback}>{playing ? "Pause" : index === incident.frames.length - 1 ? "Replay" : "Play"}</button>
        <span>{index + 1}/{incident.frames.length} · 2 fps</span>
        <button type="button" onClick={onReturnLive}>Return live</button>
      </div>
    </div>
  );
}
