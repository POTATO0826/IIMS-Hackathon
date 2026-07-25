import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // FastAPI backend — run from the repo root: uvicorn backend.main:app --port 8000
      "/api": "http://127.0.0.1:8000",
    },
  },
});
