// Spec 05, AK1 to AK10 (end-to-end, E-rows): real engine, real scripts, real container.
// Runs only with BOMBERMAN_E2E=1. The engine is BOMBERMAN_ENGINE, default docker.
// The image bomberman:local is not removed by hand; only E3.1 removes it, as the spec says.
import { spawnSync } from "node:child_process";
import { mkdirSync, realpathSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createSandbox, runScript, scriptEnv } from "./support/sandbox.mjs";

const E2E = process.env.BOMBERMAN_E2E === "1";
const SKIP = E2E ? false : "BOMBERMAN_E2E=1 nicht gesetzt";
const ENGINE = process.env.BOMBERMAN_ENGINE ?? "docker";
const IMAGE = "bomberman:local";
const BUILD_TIMEOUT_MS = 15 * 60 * 1000;
const APP = "http://localhost:8080";
const WS_URL = "ws://localhost:8080/ws";

// Runs the engine with the given arguments. Returns the result of spawnSync.
function engine(args, env = process.env) {
  return spawnSync(ENGINE, args, { encoding: "utf8", env });
}

// Real script run with the engine pinned, so the test does not depend on the auto-detection.
function realScript(name, extraEnv = {}) {
  const env = { ...process.env, BOMBERMAN_ENGINE: ENGINE, ...extraEnv };
  return runScript(name, env, 10 * 60 * 1000);
}

// Stops the game, ignoring the result. Used for cleanup in after() hooks.
function cleanupStop() {
  return realScript("container/stop.sh");
}

async function getApp(path) {
  return fetch(`${APP}${path}`, { signal: AbortSignal.timeout(5000) });
}

// Opens the WebSocket and resolves with a small object that sends one message and returns the next reply.
function openWs(url) {
  return new Promise((resolveOpen, rejectOpen) => {
    const socket = new WebSocket(url);
    const replies = [];
    let wake;
    socket.addEventListener("message", (event) => {
      replies.push(JSON.parse(String(event.data)));
      wake?.();
    });
    socket.addEventListener("open", () => {
      resolveOpen({
        send: (message) => socket.send(JSON.stringify(message)),
        async next(timeoutMs = 5000) {
          const deadline = Date.now() + timeoutMs;
          while (replies.length === 0) {
            if (Date.now() > deadline) {
              throw new Error(`keine Antwort von ${url}`);
            }
            await new Promise((resolveWait) => {
              wake = resolveWait;
              setTimeout(resolveWait, 50);
            });
          }
          return replies.shift();
        },
        close: () => socket.close(),
      });
    });
    socket.addEventListener("error", () => rejectOpen(new Error(`Verbindung zu ${url} fehlgeschlagen`)));
  });
}

// Tries to connect and reports whether the connection succeeded.
function canConnect(url) {
  return new Promise((resolveTry) => {
    const socket = new WebSocket(url);
    socket.addEventListener("open", () => {
      socket.close();
      resolveTry(true);
    });
    socket.addEventListener("error", () => resolveTry(false));
  });
}

// Fetch that resolves with true if the request got an HTTP answer, false on a connection error.
async function answers(path) {
  try {
    await getApp(path);
    return true;
  } catch {
    return false;
  }
}

// Directory that contains the engine binary and nothing else that matters.
function engineDir() {
  const result = spawnSync("/bin/sh", ["-c", `command -v ${ENGINE}`], { encoding: "utf8" });
  const path = result.stdout.trim();
  assert.ok(path.length > 0, `${ENGINE} ist nicht installiert`);
  return dirname(realpathSync(path));
}

// True if node is found on the given PATH value.
function nodeOnPath(pathValue) {
  const result = spawnSync("/bin/sh", ["-c", "command -v node"], { encoding: "utf8", env: { PATH: pathValue } });
  return result.status === 0 && result.stdout.trim().length > 0;
}

describe("E1: Build-Befehl mit echter Engine", { skip: SKIP }, () => {
  before(async () => {
    const result = await realScript("container/build.sh");
    assert.equal(result.code, 0, result.output);
  }, { timeout: BUILD_TIMEOUT_MS });

  test("E1.1: nach build.sh listet die Engine bomberman:local", () => {
    const result = engine(["images", "--format", "{{.Repository}}:{{.Tag}}"]);
    assert.ok(result.stdout.split("\n").includes(IMAGE), result.stdout + result.stderr);
  });

  test("E1.2: das Image enthält das gebaute Backend, die Spieloberfläche und den Controller", () => {
    const result = engine(["run", "--rm", "--entrypoint", "sh", IMAGE, "-c",
      "test -f /app/backend/dist/main.js && test -f /app/game/index.html && test -f /app/controller/index.html"]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });

  test("E1.5: die Controller-Ausgabe im Image enthält mindestens eine nicht leere JavaScript-Datei", () => {
    const result = engine(["run", "--rm", "--entrypoint", "sh", IMAGE, "-c",
      "test -s /app/controller/index.html && find /app/controller -name '*.js' -size +0 | grep -q ."]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });

  test("E1.3: das Image enthält keine Quellen von workflow oder controller und keine Entwicklungswerkzeuge", () => {
    const result = engine(["run", "--rm", "--entrypoint", "sh", IMAGE, "-c",
      "find /app \\( -name vitest -o -name typescript \\) -print; " +
      "find /app -path '*workflow*' -name '*.ts' -print; " +
      "find /app -path '*controller*' -name '*.ts' -print"]);
    assert.equal(result.stdout.trim(), "", result.stdout + result.stderr);
  });

  test("E1.4: der Container läuft nicht als Root", () => {
    const result = engine(["run", "--rm", "--entrypoint", "id", IMAGE, "-u"]);
    assert.equal(result.status, 0, result.stderr);
    assert.notEqual(Number(result.stdout.trim()), 0);
  });
});

describe("E3.1: Start ohne node auf dem Host", { skip: SKIP }, () => {
  test("E3.1: mit einem PATH ohne node startet start.sh ohne vorherigen Build, Health antwortet", async () => {
    const restricted = `${engineDir()}:/bin:/usr/bin`;
    assert.equal(nodeOnPath(restricted), false, "Vorbedingung verletzt: node ist auf dem restriktiven PATH auffindbar");

    engine(["image", "rm", IMAGE]);
    // HOME is kept so the engine CLI finds its configuration. No node is added.
    const env = { PATH: restricted, HOME: process.env.HOME ?? "" };
    try {
      const result = await runScript("container/start.sh", env, 10 * 60 * 1000);
      assert.equal(result.code, 0, result.output);
      assert.ok(result.output.includes(`${APP}/`), result.output);
      const health = await getApp("/health");
      assert.equal(health.status, 200);
    } finally {
      await runScript("container/stop.sh", env);
    }
  }, { timeout: 12 * 60 * 1000 });
});

describe("E4 bis E6: Start, Spieloberfläche, Backend und WebSocket", { skip: SKIP }, () => {
  let started;

  before(async () => {
    started = await realScript("container/start.sh");
  }, { timeout: 12 * 60 * 1000 });

  after(async () => {
    await cleanupStop();
  });

  test("E4.1: start.sh endet mit 0 und nennt Spieloberfläche und Health-Adresse", () => {
    assert.equal(started.code, 0, started.output);
    assert.ok(started.output.includes(`${APP}/`), started.output);
    assert.ok(started.output.includes(`${APP}/health`), started.output);
  });

  test("E5.1: GET / liefert 200, text/html und das Element #app", async () => {
    const response = await getApp("/");
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/);
    assert.ok(body.includes('id="app"'), "id=\"app\" fehlt in der Startseite");
  });

  test("E5.2: GET /controller/ liefert 200 und alle im HTML referenzierten Controller-Assets sind erreichbar", async () => {
    const page = await getApp("/controller/");
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type") ?? "", /text\/html/);

    const assets = [...html.matchAll(/(?:src|href)="(\/controller\/[^"]+)"/g)].map((match) => match[1]);
    assert.ok(assets.length > 0, "keine Asset-Pfade unter /controller/ im HTML");
    for (const asset of assets) {
      const response = await getApp(asset);
      assert.equal(response.status, 200, `Asset ${asset}`);
    }
  });

  test("E6.1: GET /health liefert 200 mit service und status", async () => {
    const response = await getApp("/health");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { service: "bomberman", status: "ok" });
  });

  test("E6.2: setup.options.get über ws://localhost:8080/ws liefert mindestens ein Level", async () => {
    const socket = await openWs(WS_URL);
    try {
      socket.send({ type: "setup.options.get" });
      const reply = await socket.next();
      assert.equal(reply.type, "setup.options");
      assert.ok(reply.levels.length >= 1, JSON.stringify(reply));
    } finally {
      socket.close();
    }
  });

  test("E6.3: ein Controller tritt einem Raum auf demselben Port bei", async () => {
    const display = await openWs(WS_URL);
    try {
      display.send({
        type: "room.create",
        settings: { levelId: "level-1", itemCount: 5, itemTypeIds: ["item-1"] },
      });
      const created = await display.next();
      assert.equal(created.type, "room.created", JSON.stringify(created));

      const controller = await openWs(WS_URL);
      try {
        controller.send({ type: "room.join", roomCode: created.roomCode, name: "Ada" });
        const joined = await controller.next();
        assert.equal(joined.type, "room.joined", JSON.stringify(joined));
      } finally {
        controller.close();
      }
    } finally {
      display.close();
    }
  });
});

describe("E7.1: Stopbefehl macht alle Adressen unerreichbar", { skip: SKIP }, () => {
  before(async () => {
    const result = await realScript("container/start.sh");
    assert.equal(result.code, 0, result.output);
  }, { timeout: 12 * 60 * 1000 });

  test("E7.1: nach stop.sh antwortet weder /, /health noch /ws", async () => {
    const stopped = await realScript("container/stop.sh");
    assert.equal(stopped.code, 0, stopped.output);
    assert.equal(await answers("/"), false, "/ antwortet nach dem Stopp");
    assert.equal(await answers("/health"), false, "/health antwortet nach dem Stopp");
    assert.equal(await canConnect(WS_URL), false, "/ws nimmt nach dem Stopp Verbindungen an");
  });
});

describe("E7.2: direkter Stop der Engine", { skip: SKIP }, () => {
  before(async () => {
    const result = await realScript("container/start.sh");
    assert.equal(result.code, 0, result.output);
  }, { timeout: 12 * 60 * 1000 });

  after(async () => {
    await cleanupStop();
  });

  test("E7.2: docker stop bomberman endet in unter 10 Sekunden mit ExitCode 0", () => {
    const startedAt = Date.now();
    const stop = engine(["stop", "bomberman"]);
    const durationMs = Date.now() - startedAt;
    assert.equal(stop.status, 0, stop.stderr);
    assert.ok(durationMs < 10000, `Stopp dauerte ${durationMs} ms`);

    const inspect = engine(["inspect", "--format", "{{.State.ExitCode}}", "bomberman"]);
    assert.equal(inspect.stdout.trim(), "0", inspect.stderr);
  });
});

describe("E8.1: Neustart verwirft den Spielzustand", { skip: SKIP }, () => {
  after(async () => {
    await cleanupStop();
  });

  test("E8.1: Raum vor dem Stopp ist nach dem Neustart unbekannt, der Katalog ist wieder da", async () => {
    const first = await realScript("container/start.sh");
    assert.equal(first.code, 0, first.output);

    const display = await openWs(WS_URL);
    display.send({
      type: "room.create",
      settings: { levelId: "level-1", itemCount: 5, itemTypeIds: ["item-1"] },
    });
    const created = await display.next();
    assert.equal(created.type, "room.created", JSON.stringify(created));
    display.close();

    const stopped = await realScript("container/stop.sh");
    assert.equal(stopped.code, 0, stopped.output);

    const second = await realScript("container/start.sh");
    assert.equal(second.code, 0, second.output);

    const controller = await openWs(WS_URL);
    controller.send({ type: "room.join", roomCode: created.roomCode, name: "Ada" });
    assert.deepEqual(await controller.next(), { type: "error", code: "room.unknown" });
    controller.close();

    const options = await openWs(WS_URL);
    options.send({ type: "setup.options.get" });
    assert.equal((await options.next()).type, "setup.options");
    options.close();
  }, { timeout: 25 * 60 * 1000 });
});

describe("E10.1: keine Engine erreichbar, verständliche Meldung", { skip: SKIP }, () => {
  test("E10.1: DOCKER_HOST zeigt ins Leere und Podman fehlt: build.sh und start.sh melden „Docker ist nicht gestartet“", async () => {
    const sandbox = createSandbox({});
    try {
      // Only the real docker binary is linked into the sandbox, so podman cannot be found.
      mkdirSync(sandbox.bin, { recursive: true });
      symlinkSync(join(engineDir(), ENGINE), join(sandbox.bin, "docker"));
      const env = scriptEnv(sandbox, { DOCKER_HOST: "unix:///nonexistent/bomberman-test.sock" });

      for (const script of ["container/build.sh", "container/start.sh"]) {
        const result = await runScript(script, env);
        assert.notEqual(result.code, 0, `${script} endet mit 0`);
        assert.ok(result.output.includes("Docker ist nicht gestartet"), `${script}: ${result.output}`);
      }
    } finally {
      sandbox.dispose();
    }
  });
});
