// Vite config for the controller page. Built with base /controller/ and served by the backend under that path.
// Dev server on port 5174. /ws is proxied to the backend (BACKEND_URL, default ws://localhost:8080).
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const backendUrl = process.env["BACKEND_URL"] ?? "ws://localhost:8080";

export default defineConfig({
  base: "/controller/",
  root: fileURLToPath(new URL("./src", import.meta.url)),
  build: {
    outDir: fileURLToPath(new URL("./dist", import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    port: 5174,
    proxy: {
      "/ws": { target: backendUrl, ws: true },
    },
  },
});
