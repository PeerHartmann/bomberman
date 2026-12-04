// Spec 04, AK1: configuration (U1.1) and start abort without index.html (I1.6).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";
import { freePort, killIfRunning, startBackend, withTimeout } from "./support/process.js";

describe("AK1: CONTROLLER_DIST_DIR", () => {
  it("U1.1: gesetzt liefert die Konfiguration den Pfad", () => {
    const config = parseConfig({ CONTROLLER_DIST_DIR: "/srv/controller" }) as { controllerDistDir?: string };
    expect(config.controllerDistDir).toBe("/srv/controller");
  });

  it("U1.1: ungesetzt gibt es kein Controller-Verzeichnis", () => {
    const config = parseConfig({}) as { controllerDistDir?: string };
    expect(config.controllerDistDir).toBeUndefined();
  });

  it(
    "I1.6: CONTROLLER_DIST_DIR ohne index.html bricht den Start mit Hinweis auf die Variable ab",
    async () => {
      const emptyDir = mkdtempSync(join(tmpdir(), "bomberman-empty-controller-"));
      const port = await freePort();
      const backend = startBackend({ PORT: String(port), HOST: "127.0.0.1", CONTROLLER_DIST_DIR: emptyDir });
      try {
        const result = await withTimeout(backend.exit, 10000, "Backend beendet sich nach dem Start nicht");
        expect(result.code).not.toBe(0);
        expect(backend.output()).toContain("CONTROLLER_DIST_DIR");
      } finally {
        await killIfRunning(backend);
        rmSync(emptyDir, { recursive: true, force: true });
      }
    },
    20000,
  );
});
