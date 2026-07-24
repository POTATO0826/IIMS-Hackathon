import type { ReactNode } from "react";
import type { TabKey } from "../data";
import { HomeIcon, ClockIcon, ChatIcon, InsightsIcon } from "./icons";

interface NavItem {
  key: TabKey;
  label: string;
  icon: (color: string) => ReactNode;
}

const items: NavItem[] = [
  { key: "farm", label: "Farm", icon: (c) => <HomeIcon color={c} /> },
  { key: "insights", label: "Insights", icon: (c) => <InsightsIcon color={c} /> },
  { key: "messages", label: "Messages", icon: (c) => <ChatIcon color={c} /> },
  { key: "history", label: "History", icon: (c) => <ClockIcon color={c} /> },
];

interface BottomNavProps {
  active: TabKey;
  onChange: (tab: TabKey) => void;
}

export function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <div style={{ display: "flex", borderTop: "1px solid var(--border)", padding: "10px 0 20px" }}>
      {items.map((item) => {
        const isActive = item.key === active;
        const color = isActive ? "var(--ink)" : "var(--muted-3)";
        return (
          <button
            key={item.key}
            onClick={() => onChange(item.key)}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
              padding: "6px 0",
              background: "none",
              border: "none",
            }}
          >
            {item.icon(color)}
            <span style={{ fontSize: 11.5, fontWeight: isActive ? 600 : 500, color }}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
