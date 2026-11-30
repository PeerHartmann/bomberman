// Vite config for the display (game package). Dev server on port 5173.
// /ws is proxied to the backend. Set BACKEND_URL (default ws://localhost:8080) if the backend runs elsewhere.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const backendUrl = process.env["BACKEND_URL"] ?? "ws://localhost:8080";

export default defineConfig({
  root: fileURLToPath(new URL("./src", import.meta.url)),
  build: {
    outDir: fileURLToPath(new URL("./dist", import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/ws": { target: backendUrl, ws: true },
    },
  },
});
