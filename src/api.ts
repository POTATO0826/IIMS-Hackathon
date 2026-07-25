// Thin client for the FastAPI backend (proxied via /api in vite.config.ts).

import type { Alert, Coop, CoopInsight, Farm, FeederAssessment, Group, GroupDigest } from "./data";

export interface AppState {
  farms: Farm[];
  coops: Coop[];
  breeds: string[];
  groups: Group[];
  coopInsights: CoopInsight[];
  groupDigests: GroupDigest[];
  alerts: Alert[];
  /** Optional so an older backend farm_data.json keeps working. */
  feederAssessments?: FeederAssessment[];
}

export interface Snapshot {
  coopId: string;
  frame: string;
  counts: Record<string, number>;
  chickens: number;
  image: string;
  detectorAvailable?: boolean;
}

export interface IncidentFrame {
  index: number;
  uiFrame: number;
  sourceName: string;
  timeLabel: string;
  imageUrl: string;
}

export interface Incident {
  id: string;
  farmId: string;
  coopId: string;
  title: string;
  summary: string;
  firstSeen: string;
  lastSeen: string;
  durationMinutes: number;
  sourceFormat: string;
  uiFrameRange: { start: number; end: number };
  frames: IncidentFrame[];
}

export interface EnvironmentReading {
  farmId: string;
  temperatureC: number;
  humidityPercent: number;
  apparentTemperatureC: number | null;
  observedAt: string;
  fetchedAt: string;
  source: string;
  stale: boolean;
}

export interface ChatAction {
  type: "load_incident";
  incidentId: string;
  coopId: string;
}

export interface ChatResponse {
  id: string;
  role: "assistant";
  message: string;
  action: ChatAction | null;
  environment: EnvironmentReading | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const response = await fetch(path, init);
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function fetchState(): Promise<AppState | null> {
  return request<AppState>("/api/state");
}

export function fetchSnapshot(coopId: string): Promise<Snapshot | null> {
  return request<Snapshot>(`/api/coops/${coopId}/snapshot`);
}

export function fetchIncident(incidentId: string): Promise<Incident | null> {
  return request<Incident>(`/api/incidents/${incidentId}`);
}

export function fetchEnvironment(farmId: string): Promise<EnvironmentReading | null> {
  return request<EnvironmentReading>(`/api/farms/${farmId}/environment`);
}

export function sendChat(message: string, groupId = "chitwan"): Promise<ChatResponse | null> {
  return request<ChatResponse>("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, groupId }),
  });
}

export function updateCoopLocation(
  coopId: string,
  latitude: number,
  longitude: number,
): Promise<{ coopId: string; location: { latitude: number; longitude: number } } | null> {
  return request(`/api/coops/${coopId}/location`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ latitude, longitude }),
  });
}
