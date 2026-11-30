// Spec 05, AK1, AK2 and AK10 for build.sh (script level, S-rows). Runs against the stub engine.
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { REPO_ROOT, callsOf, createSandbox, runScript, scriptEnv } from "./support/sandbox.mjs";

const sandboxes = [];
function sandboxFor(scenario) {
  const sandbox = createSandbox(scenario);
  sandboxes.push(sandbox);
  return sandbox;
}

after(() => {
  for (const sandbox of sandboxes) {
    sandbox.dispose();
  }
});

describe("AK1, AK2: Build-Befehl", () => {
  test("S1.1: build.sh ruft die Engine genau einmal mit Tag, Dockerfile und Repo-Wurzel auf und endet mit 0", async () => {
    const sandbox = sandboxFor({ docker: {} });
    const result = await runScript("container/build.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    const builds = callsOf(sandbox, "docker", "build");
    assert.equal(builds.length, 1, `erwartet ein build-Aufruf, erhalten: ${JSON.stringify(sandbox.calls())}`);
    assert.match(builds[0], /-t bomberman:local/);
    assert.match(builds[0], /-f \S*container\/Dockerfile/);
    const context = builds[0].split(" ").at(-1);
    assert.ok(context === "." || context === REPO_ROOT, `Kontext ist nicht die Repo-Wurzel: ${context}`);
  });

  test("S2.1: schlägt der Engine-Build fehl, endet build.sh ungleich 0 und nennt den Schritt und die Engine-Ausgabe", async () => {
    const sandbox = sandboxFor({ docker: { STUB_BUILD_EXIT: "1" } });
    const result = await runScript("container/build.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Fehler im Schritt „Image bauen“"), result.output);
    assert.ok(result.output.includes("boom"), result.output);
  });

  test("S2.2: bei Erfolg endet build.sh mit 0 und der letzten Zeile „Image bomberman:local gebaut.“", async () => {
    const sandbox = sandboxFor({ docker: {} });
    const result = await runScript("container/build.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    const lines = result.output.split("\n").map((line) => line.trim()).filter((line) => line.length > 0);
    assert.match(lines.at(-1) ?? "", /gebaut/, result.output);
  });
});

describe("AK10: verständliche Meldung ohne laufende Engine (build.sh)", () => {
  test("S10.1: Docker installiert, nicht gestartet, kein Podman: Meldung „Docker ist nicht gestartet“, keine technische Fehlerkette", async () => {
    const sandbox = sandboxFor({ docker: { STUB_INFO: "1" } });
    const result = await runScript("container/build.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Docker ist nicht gestartet"), result.output);
    assert.doesNotMatch(result.output, /cannot connect/i);
    assert.equal(callsOf(sandbox, "docker", "build").length, 0);
  });

  test("S10.2: keine Engine installiert: Meldung „Weder Docker noch Podman ist installiert“", async () => {
    const sandbox = sandboxFor({});
    const result = await runScript("container/build.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Weder Docker noch Podman ist installiert"), result.output);
  });
});
