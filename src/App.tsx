import { useEffect, useState } from "react";
import type { TabKey } from "./data";
import { PhoneFrame } from "./components/PhoneFrame";
import { BottomNav } from "./components/BottomNav";
import { DemoNotification } from "./components/DemoNotification";
import { FarmScreen } from "./screens/FarmScreen";
import { CoopView } from "./screens/CoopView";
import { HistoryScreen } from "./screens/HistoryScreen";
import { InsightsScreen } from "./screens/InsightsScreen";
import { MessagesScreen } from "./screens/MessagesScreen";
import { GroupDetailScreen } from "./screens/GroupDetailScreen";
import { AddCoopScreen } from "./screens/AddCoopScreen";

type SubView =
  | { type: "coop"; id: string; incidentId?: string }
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
  const [notificationVisible, setNotificationVisible] = useState(false);
  const demoMode = new URLSearchParams(window.location.search).get("demo") === "1";

  useEffect(() => {
    if (!demoMode) return;
    const timer = window.setTimeout(() => setNotificationVisible(true), 1800);
    return () => window.clearTimeout(timer);
  }, [demoMode]);

  const replayAlert = () => {
    setNotificationVisible(false);
    window.setTimeout(() => setNotificationVisible(true), 250);
  };

  const openAlert = () => {
    setNotificationVisible(false);
    setTab("messages");
    setSub({ type: "group", id: "chitwan" });
  };

  const handleTabChange = (next: TabKey) => {
    setSub(null);
    setTab(next);
  };

  let phone: React.ReactNode;
  if (sub?.type === "coop") {
    phone = (
      <PhoneFrame statusTime="10:25">
        <CoopView coopId={sub.id} incidentId={sub.incidentId} onBack={() => setSub(null)} />
      </PhoneFrame>
    );
  } else if (sub?.type === "addCoop") {
    phone = (
      <PhoneFrame statusTime="10:24">
        <AddCoopScreen onBack={() => setSub(null)} />
      </PhoneFrame>
    );
  } else if (sub?.type === "group") {
    phone = (
      <PhoneFrame statusTime="10:26">
        <GroupDetailScreen
          groupId={sub.id}
          onBack={() => setSub(null)}
          onLoadIncident={(incidentId, coopId) => setSub({ type: "coop", id: coopId, incidentId })}
        />
      </PhoneFrame>
    );
  } else {
    phone = (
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
    );
  }

  return (
    <Stage>
      {phone}
      {notificationVisible && (
        <DemoNotification onOpen={openAlert} onDismiss={() => setNotificationVisible(false)} />
      )}
      <button type="button" className="fp-demo-replay" onClick={replayAlert}>
        Replay demo alert
      </button>
    </Stage>
  );
}

function Stage({ children }: { children: React.ReactNode }) {
  return <main className="fp-stage">{children}</main>;
}
