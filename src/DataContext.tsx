import { createContext, useContext, useEffect, useState } from "react";
import { fetchState, type AppState } from "./api";
import { alerts, breeds, coopInsights, coops, farms, feederAssessments, groupDigests, groups } from "./data";

// Bundled mock data doubles as the offline fallback: the app renders instantly
// and upgrades to live backend data when /api/state responds.
const mockState: AppState = { farms, coops, breeds, groups, coopInsights, groupDigests, alerts, feederAssessments };

interface DataContextValue {
  state: AppState;
  /** True once data has been loaded from the backend. */
  live: boolean;
}

const DataContext = createContext<DataContextValue>({ state: mockState, live: false });

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [value, setValue] = useState<DataContextValue>({ state: mockState, live: false });

  useEffect(() => {
    let cancelled = false;
    fetchState().then((state) => {
      if (state && !cancelled) setValue({ state, live: true });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  return useContext(DataContext);
}
