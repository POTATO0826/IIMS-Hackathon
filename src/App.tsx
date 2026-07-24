import { useState } from "react";
import type { TabKey } from "./data";
import { PhoneFrame } from "./components/PhoneFrame";
import { BottomNav } from "./components/BottomNav";
import { FarmScreen } from "./screens/FarmScreen";
import { CoopView } from "./screens/CoopView";
import { HistoryScreen } from "./screens/HistoryScreen";
import { InsightsScreen } from "./screens/InsightsScreen";
import { MessagesScreen } from "./screens/MessagesScreen";
import { GroupDetailScreen } from "./screens/GroupDetailScreen";
import { AddCoopScreen } from "./screens/AddCoopScreen";

// Sub-pages that replace the whole tab body (and hide the nav).
type SubView =
  | { type: "coop"; id: string }
  | { type: "addCoop" }
  | { type: "group"; id: string };

const statusTime: Record<TabKey, string> = {
  farm: "10:24",
  insights: "10:25",
  messages: "10:26",
  history: "10:27",
};

export default function App() {
  const [tab, setTab] = useState<TabKey>("farm");
  const [sub, setSub] = useState<SubView | null>(null);

  const handleTabChange = (next: TabKey) => {
    setSub(null);
    setTab(next);
  };

  // Sub-pages: full-height, no bottom nav.
  if (sub?.type === "coop") {
    return (
      <Stage>
        <PhoneFrame statusTime="10:25">
          <CoopView coopId={sub.id} onBack={() => setSub(null)} />
        </PhoneFrame>
      </Stage>
    );
  }
  if (sub?.type === "addCoop") {
    return (
      <Stage>
        <PhoneFrame statusTime="10:24">
          <AddCoopScreen onBack={() => setSub(null)} />
        </PhoneFrame>
      </Stage>
    );
  }
  if (sub?.type === "group") {
    return (
      <Stage>
        <PhoneFrame statusTime="10:26">
          <GroupDetailScreen groupId={sub.id} onBack={() => setSub(null)} />
        </PhoneFrame>
      </Stage>
    );
  }

  return (
    <Stage>
      <PhoneFrame statusTime={statusTime[tab]} footer={<BottomNav active={tab} onChange={handleTabChange} />}>
        {tab === "farm" && (
          <FarmScreen
            onOpenCoop={(id) => setSub({ type: "coop", id })}
            onAddCoop={() => setSub({ type: "addCoop" })}
          />
        )}
        {tab === "insights" && <InsightsScreen />}
        {tab === "messages" && <MessagesScreen onOpenGroup={(id) => setSub({ type: "group", id })} />}
        {tab === "history" && <HistoryScreen />}
      </PhoneFrame>
    </Stage>
  );
}

function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 40,
      }}
    >
      {children}
    </div>
  );
}
