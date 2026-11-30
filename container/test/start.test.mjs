// Spec 05, AK3, AK4, AK8 and AK10 for start.sh (script level, S-rows). Runs against the stub engine.
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { callsOf, createSandbox, runScript, scriptEnv } from "./support/sandbox.mjs";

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

// Index of the first call that matches the predicate, or -1.
function indexOfCall(calls, predicate) {
  return calls.findIndex(predicate);
}

const isBuild = (line) => line.startsWith("docker build");
const isRun = (line) => line.startsWith("docker run");
const isRemove = (line) => line.startsWith("docker rm");

describe("AK3: Startbefehl baut selbst und braucht nur die Engine", () => {
  test("S3.1: ohne vorhandenes Image baut start.sh vor dem run-Aufruf und endet mit 0", async () => {
    const sandbox = sandboxFor({ docker: { STUB_IMAGE_EXISTS: "0" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    const calls = sandbox.calls();
    const buildIndex = indexOfCall(calls, isBuild);
    const runIndex = indexOfCall(calls, isRun);
    assert.ok(buildIndex >= 0, `kein build-Aufruf: ${JSON.stringify(calls)}`);
    assert.ok(runIndex > buildIndex, `build muss vor run stehen: ${JSON.stringify(calls)}`);
  });

  test("S3.2: mit vorhandenem Image baut start.sh trotzdem, damit kein älterer Quellstand startet", async () => {
    const sandbox = sandboxFor({ docker: { STUB_IMAGE_EXISTS: "1" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    const calls = sandbox.calls();
    assert.ok(indexOfCall(calls, isBuild) >= 0, `kein build-Aufruf: ${JSON.stringify(calls)}`);
  });
});

describe("AK4: Startbefehl endet mit Adresse und Exit 0, sonst mit Fehlermeldung", () => {
  test("S4.1: bei Erfolg nennt start.sh die Adresse der Spieloberfläche und endet mit 0", async () => {
    const sandbox = sandboxFor({ docker: {} });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    assert.ok(result.output.includes("http://localhost:8080/"), result.output);
  });

  test("S4.2: lehnt die Engine run ab, endet start.sh ungleich 0 mit dem Schritt und dem Hinweis auf Port 8080", async () => {
    const sandbox = sandboxFor({ docker: { STUB_RUN_EXIT: "125" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Fehler im Schritt „Container starten“"), result.output);
    assert.ok(result.output.includes("Port 8080"), result.output);
    assert.ok(!result.output.includes("Das Spiel läuft."), "Erfolgsmeldung trotz Fehler");
  });

  test("S4.3: bleibt der Status starting, endet start.sh nach dem Timeout ungleich 0 und entfernt den Container", async () => {
    const sandbox = sandboxFor({ docker: { STUB_HEALTH: "starting" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox, { BOMBERMAN_START_TIMEOUT: "2" }));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Fehler im Schritt „Bereitschaft prüfen“"), result.output);
    const calls = sandbox.calls();
    const runIndex = indexOfCall(calls, isRun);
    assert.ok(runIndex >= 0, `kein run-Aufruf: ${JSON.stringify(calls)}`);
    assert.ok(calls.slice(runIndex + 1).some(isRemove), `nach run fehlt rm: ${JSON.stringify(calls)}`);
  });

  test("S4.4: wird der Status unhealthy, endet start.sh vor dem Timeout mit Hinweis auf die Logs", async () => {
    const sandbox = sandboxFor({ docker: { STUB_HEALTH: "unhealthy" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox, { BOMBERMAN_START_TIMEOUT: "60" }), 45000);

    assert.equal(result.timedOut, false, "start.sh wartet bis zum Timeout statt bei unhealthy abzubrechen");
    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Fehler im Schritt „Bereitschaft prüfen“"), result.output);
    assert.ok(result.output.includes("logs bomberman"), result.output);
  });

  test("S4.5: schlägt der Build fehl, endet start.sh ungleich 0 mit „Image bauen“ und startet keinen Container", async () => {
    const sandbox = sandboxFor({ docker: { STUB_BUILD_EXIT: "1" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Image bauen"), result.output);
    assert.equal(callsOf(sandbox, "docker", "run").length, 0);
  });
});

describe("AK8: Neustart nach Stopp", () => {
  test("S8.1: ein gestoppter Container „bomberman“ wird vor dem run-Aufruf entfernt, start.sh endet mit 0", async () => {
    const sandbox = sandboxFor({ docker: { STUB_PS_IDS: "", STUB_PS_ALL_IDS: "old-container-id" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    const calls = sandbox.calls();
    const removeIndex = indexOfCall(calls, isRemove);
    const runIndex = indexOfCall(calls, isRun);
    assert.ok(removeIndex >= 0 && removeIndex < runIndex, `rm vor run erwartet: ${JSON.stringify(calls)}`);
  });

  test("S8.2: läuft der Container bereits, bricht start.sh ab, ohne zu bauen oder zu starten", async () => {
    const sandbox = sandboxFor({ docker: { STUB_PS_IDS: "running-container-id" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Das Spiel läuft bereits"), result.output);
    assert.equal(callsOf(sandbox, "docker", "build").length, 0);
    assert.equal(callsOf(sandbox, "docker", "run").length, 0);
  });
});

describe("AK10: verständliche Meldungen und Engine-Auswahl (start.sh)", () => {
  test("S10.1: Docker installiert, nicht gestartet: „Docker ist nicht gestartet“, keine technische Fehlerkette", async () => {
    const sandbox = sandboxFor({ docker: { STUB_INFO: "1" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Docker ist nicht gestartet"), result.output);
    assert.doesNotMatch(result.output, /cannot connect/i);
  });

  test("S10.2: keine Engine installiert: „Weder Docker noch Podman ist installiert“", async () => {
    const sandbox = sandboxFor({});
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Weder Docker noch Podman ist installiert"), result.output);
  });

  test("S10.3: nur Podman installiert, nicht gestartet: „Podman ist nicht gestartet“", async () => {
    const sandbox = sandboxFor({ podman: { STUB_INFO: "1" } });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Podman ist nicht gestartet"), result.output);
    assert.doesNotMatch(result.output, /cannot connect/i);
  });

  test("S10.4: Docker und Podman laufen: Aufrufe gehen an Docker, Podman bekommt kein run", async () => {
    const sandbox = sandboxFor({ docker: {}, podman: {} });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    assert.ok(callsOf(sandbox, "docker", "run").length > 0, "kein run bei Docker");
    assert.equal(callsOf(sandbox, "podman", "run").length, 0);
  });

  test("S10.5: Docker installiert, nicht gestartet, Podman läuft: Aufrufe gehen an Podman", async () => {
    const sandbox = sandboxFor({ docker: { STUB_INFO: "1" }, podman: {} });
    const result = await runScript("container/start.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    assert.ok(callsOf(sandbox, "podman", "run").length > 0, "kein run bei Podman");
    assert.equal(callsOf(sandbox, "docker", "run").length, 0);
  });

  test("S10.6: BOMBERMAN_ENGINE=podman mit laufendem Docker: Aufrufe gehen an Podman", async () => {
    const sandbox = sandboxFor({ docker: {}, podman: {} });
    const result = await runScript("container/start.sh", scriptEnv(sandbox, { BOMBERMAN_ENGINE: "podman" }));

    assert.equal(result.code, 0, result.output);
    assert.ok(callsOf(sandbox, "podman", "run").length > 0, "kein run bei Podman");
    assert.equal(callsOf(sandbox, "docker", "run").length, 0);
  });

  test("S10.7: unbekannter Wert in BOMBERMAN_ENGINE bricht mit der festgelegten Meldung ab", async () => {
    const sandbox = sandboxFor({ docker: {} });
    const result = await runScript("container/start.sh", scriptEnv(sandbox, { BOMBERMAN_ENGINE: "foo" }));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("BOMBERMAN_ENGINE muss docker oder podman sein."), result.output);
  });
});
