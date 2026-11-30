// Spec 05, AK7 and AK10 for stop.sh (script level, S-rows). Runs against the stub engine.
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

describe("AK7: Stopbefehl", () => {
  test("S7.1: mit zwei gefundenen Containern entfernt stop.sh beide mit rm -f und meldet „Das Spiel ist gestoppt.“", async () => {
    const sandbox = sandboxFor({ docker: { STUB_PS_IDS: "id-one\nid-two" } });
    const result = await runScript("container/stop.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    assert.ok(result.output.includes("Das Spiel ist gestoppt."), result.output);
    const removals = callsOf(sandbox, "docker", "rm").join("\n");
    assert.match(removals, /rm -f/);
    assert.ok(removals.includes("id-one"), `id-one fehlt: ${removals}`);
    assert.ok(removals.includes("id-two"), `id-two fehlt: ${removals}`);
  });

  test("S7.2: ohne gefundene Container endet stop.sh mit 0, meldet „Das Spiel läuft nicht.“ und ruft nicht rm auf", async () => {
    const sandbox = sandboxFor({ docker: {} });
    const result = await runScript("container/stop.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    assert.ok(result.output.includes("Das Spiel läuft nicht."), result.output);
    assert.equal(callsOf(sandbox, "docker", "rm").length, 0);
  });

  test("S7.3: ohne installierte Engine endet stop.sh mit 0 und ohne Engine-Fehlermeldung", async () => {
    const sandbox = sandboxFor({});
    const result = await runScript("container/stop.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    assert.ok(result.output.includes("Das Spiel läuft nicht."), result.output);
    assert.doesNotMatch(result.output, /Weder Docker noch Podman|nicht gestartet|cannot connect/i);
  });

  test("S7.4: schlägt rm fehl, endet stop.sh ungleich 0 mit dem Schritt „Container entfernen“", async () => {
    const sandbox = sandboxFor({ docker: { STUB_PS_IDS: "id-one", STUB_RM_EXIT: "1" } });
    const result = await runScript("container/stop.sh", scriptEnv(sandbox));

    assert.notEqual(result.code, 0);
    assert.ok(result.output.includes("Fehler im Schritt „Container entfernen“"), result.output);
  });
});

describe("AK10: stop.sh ist auch ohne laufende Engine idempotent", () => {
  test("S10.8: Docker installiert, nicht gestartet, kein Podman: Exit 0 mit „Das Spiel läuft nicht.“", async () => {
    const sandbox = sandboxFor({ docker: { STUB_INFO: "1" } });
    const result = await runScript("container/stop.sh", scriptEnv(sandbox));

    assert.equal(result.code, 0, result.output);
    assert.ok(result.output.includes("Das Spiel läuft nicht."), result.output);
    assert.doesNotMatch(result.output, /cannot connect|nicht gestartet/i);
  });
});
