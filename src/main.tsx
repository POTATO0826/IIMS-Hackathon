import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import App from "./App.tsx";
import { DataProvider } from "./DataContext.tsx";
import "./index.css";

// Written into .env.local by `npx convex dev`. The Messages tab reads live
// group chat from this deployment; the other tabs still use src/data.ts.
const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;

const root = createRoot(document.getElementById("root")!);

if (!convexUrl) {
  // Failing loudly beats a blank Messages tab that looks like "no chats yet".
  root.render(
    <div style={{ font: "14px system-ui", padding: 32, lineHeight: 1.6 }}>
      <strong>VITE_CONVEX_URL is not set.</strong>
      <br />
      Run <code>npx convex dev</code> in the project root to create{" "}
      <code>.env.local</code>, then restart <code>npm run dev</code>.
    </div>,
  );
} else {
  const convex = new ConvexReactClient(convexUrl);
  root.render(
    <StrictMode>
      <ConvexProvider client={convex}>
        {/* DataProvider serves the Farm/Insights/History tabs, which read the
            mock state and upgrade to /api/state when it answers. The Messages
            tab goes straight to Convex through ConvexProvider. */}
        <DataProvider>
          <App />
        </DataProvider>
      </ConvexProvider>
    </StrictMode>,
  );
}
