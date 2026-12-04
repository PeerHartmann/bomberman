// Spec 04, AK1 (integration, I1.1 to I1.5): the backend serves the controller from CONTROLLER_DIST_DIR under /controller/.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "../src/server.js";
import { TEST_CATALOG } from "./support/session.js";
import { INDEX_HTML, createGameDist, portOf, rawGet } from "./support/http.js";
import { CONTROLLER_APP_JS, CONTROLLER_INDEX_HTML, createControllerDist } from "./support/controller.js";

let server: RunningServer;
let port: number;
let game: ReturnType<typeof createGameDist>;
let controller: ReturnType<typeof createControllerDist>;

// Assumption: the server option is named controllerDistDir (like gameDistDir). Passed through a variable.
beforeAll(async () => {
  game = createGameDist();
  controller = createControllerDist();
  const options = { catalog: TEST_CATALOG, port: 0, gameDistDir: game.dir, controllerDistDir: controller.dir };
  server = await startServer(options);
  port = portOf(server.url);
});

afterAll(async () => {
  await server?.close();
});

describe("AK1: Controller-Seite unter /controller/", () => {
  it("I1.1: GET /controller/ liefert die index.html des Controllers als text/html", async () => {
    const response = await rawGet(port, "/controller/");
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^text\/html/);
    expect(response.body).toBe(CONTROLLER_INDEX_HTML);
  });

  it("I1.1: GET /controller/assets/app.js liefert die Datei mit dem JavaScript-Typ", async () => {
    const response = await rawGet(port, "/controller/assets/app.js");
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^application\/javascript/);
    expect(response.body).toBe(CONTROLLER_APP_JS);
  });

  it("I1.2: GET / liefert weiter die Spieloberfläche, /health bleibt unverändert", async () => {
    const root = await rawGet(port, "/");
    expect(root.status).toBe(200);
    expect(root.body).toBe(INDEX_HTML);
    const health = await rawGet(port, "/health");
    expect(health.status).toBe(200);
    expect(health.body).toBe('{"service":"bomberman","status":"ok"}');
  });

  it("I1.2: Dateien der Spieloberfläche werden unter /controller/ nie geliefert und umgekehrt", async () => {
    // Both directories contain assets/app.js with different content.
    const gameAsset = await rawGet(port, "/assets/app.js");
    expect(gameAsset.body).not.toBe(CONTROLLER_APP_JS);
    const controllerAsset = await rawGet(port, "/controller/assets/app.js");
    expect(controllerAsset.body).toBe(CONTROLLER_APP_JS);
  });

  it("I1.3: Pfade außerhalb des Verzeichnisses und unbekannte Dateien liefern 404 ohne Spieloberfläche", async () => {
    const paths = ["/controller/../index.html", "/controller/%2e%2e/index.html", "/controller/%2f", "/controller/fehlt.js"];
    for (const path of paths) {
      const response = await rawGet(port, path);
      expect(response.status, path).toBe(404);
      expect(response.body, path).not.toBe(INDEX_HTML);
    }
  });

  it("I1.4: POST /controller/ liefert 405", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/controller/`, { method: "POST", body: "x" });
    await response.arrayBuffer();
    expect(response.status).toBe(405);
  });

  it("I1.5: ohne CONTROLLER_DIST_DIR liefert GET /controller/ 404", async () => {
    const options = { catalog: TEST_CATALOG, port: 0, gameDistDir: game.dir };
    const bare = await startServer(options);
    try {
      const response = await rawGet(portOf(bare.url), "/controller/");
      expect(response.status).toBe(404);
    } finally {
      await bare.close();
    }
  });
});
