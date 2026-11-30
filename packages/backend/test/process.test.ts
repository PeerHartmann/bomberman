// Spec 05, AK6, AK7 and AK8 (integration, I6.2, I7.1, I8.1): the built backend as a separate process.
// Needs the build output dist/main.js. Without it the tests fail with a message that names the missing build.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PRODUCT_CATALOG } from "../src/product-catalog.js";
import {
  freePort,
  isPortFree,
  killIfRunning,
  startBackend,
  waitForHealth,
  withTimeout,
  type BackendProcess,
} from "./support/process.js";
import { connectWs } from "./support/ws-client.js";

const PROCESS_TIMEOUT_MS = 20000;
const started: BackendProcess[] = [];

// Starts a backend process and remembers it, so afterEach can stop it even if the test fails.
function startTracked(env: Record<string, string>): BackendProcess {
  const backend = startBackend(env);
  started.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of started.splice(0)) {
    await killIfRunning(backend);
  }
});

describe("AK6, AK7, AK8: Backend als eigener Prozess", () => {
  it(
    "I6.2: fehlendes index.html in GAME_DIST_DIR bricht den Start mit Fehlermeldung und Exit ungleich 0 ab",
    async () => {
      const emptyDir = mkdtempSync(join(tmpdir(), "bomberman-empty-"));
      try {
        const port = await freePort();
        const backend = startTracked({ PORT: String(port), HOST: "127.0.0.1", GAME_DIST_DIR: emptyDir });
        const result = await withTimeout(backend.exit, 10000, "Backend beendet sich nach dem Start nicht");
        expect(result.code).not.toBe(0);
        expect(backend.output().trim()).not.toBe("");
      } finally {
        rmSync(emptyDir, { recursive: true, force: true });
      }
    },
    PROCESS_TIMEOUT_MS,
  );

  it(
    "I7.1: SIGTERM beendet das Backend innerhalb von 2 s mit Exit 0, danach ist der Port frei",
    async () => {
      const port = await freePort();
      const backend = startTracked({ PORT: String(port), HOST: "127.0.0.1" });
      await waitForHealth(port);

      backend.child.kill("SIGTERM");
      const result = await withTimeout(backend.exit, 2000, "Backend endet nicht innerhalb von 2 Sekunden nach SIGTERM");
      expect(result.code).toBe(0);
      expect(await isPortFree(port)).toBe(true);
    },
    PROCESS_TIMEOUT_MS,
  );

  it(
    "I8.1: nach einem Neustart des Prozesses ist der Raum des ersten Prozesses unbekannt",
    async () => {
      const settings = {
        levelId: PRODUCT_CATALOG.levels[0]?.id,
        itemCount: PRODUCT_CATALOG.itemCount.default,
        itemTypeIds: [...PRODUCT_CATALOG.defaultItemTypeIds],
      };

      const portA = await freePort();
      const first = startTracked({ PORT: String(portA), HOST: "127.0.0.1" });
      await waitForHealth(portA);
      const display = await connectWs(`ws://127.0.0.1:${portA}/ws`);
      display.send({ type: "room.create", settings });
      const created = await display.next();
      expect(created.type).toBe("room.created");
      const roomCode = String(created["roomCode"]);
      await display.close();

      first.child.kill("SIGTERM");
      await withTimeout(first.exit, 10000, "Erster Prozess endet nicht nach SIGTERM");

      const portB = await freePort();
      startTracked({ PORT: String(portB), HOST: "127.0.0.1" });
      await waitForHealth(portB);
      const controller = await connectWs(`ws://127.0.0.1:${portB}/ws`);
      controller.send({ type: "room.join", roomCode, name: "Ada" });
      expect(await controller.next()).toEqual({ type: "error", code: "room.unknown" });
      await controller.close();
    },
    PROCESS_TIMEOUT_MS,
  );
});
