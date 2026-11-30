// Spec 05, AK5 (integration, I5.1 to I5.4): the backend serves the game page from GAME_DIST_DIR.
// Without GAME_DIST_DIR nothing is served and the behaviour stays as before (404).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "../src/server.js";
import { TEST_CATALOG } from "./support/session.js";
import { APP_JS, INDEX_HTML, createGameDist, portOf, rawGet } from "./support/http.js";

let server: RunningServer;
let port: number;
let fixture: ReturnType<typeof createGameDist>;

beforeAll(async () => {
  fixture = createGameDist();
  // Passed through a variable, so the option is not checked as an object literal.
  const options = { catalog: TEST_CATALOG, port: 0, gameDistDir: fixture.dir };
  server = await startServer(options);
  port = portOf(server.url);
});

afterAll(async () => {
  await server?.close();
});

describe("AK5: Spieloberfläche wird unter der festen Adresse ausgeliefert", () => {
  it("I5.1: GET / liefert index.html als text/html", async () => {
    const response = await rawGet(port, "/");
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^text\/html/);
    expect(response.body).toBe(INDEX_HTML);
  });

  it("I5.2: GET /assets/app.js liefert die Datei mit dem JavaScript-Typ", async () => {
    const response = await rawGet(port, "/assets/app.js");
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^application\/javascript/);
    expect(response.body).toBe(APP_JS);
  });

  it("I5.3: Pfade außerhalb von GAME_DIST_DIR liefern 404 und nie den Dateiinhalt", async () => {
    const paths = ["/nicht-da", "/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/assets/../../secret.txt"];
    for (const path of paths) {
      const response = await rawGet(port, path);
      expect(response.status, path).toBe(404);
      expect(response.body, path).not.toContain(fixture.secret);
    }
  });

  it("I5.4: ohne GAME_DIST_DIR liefert GET / 404", async () => {
    const options = { catalog: TEST_CATALOG, port: 0 };
    const bare = await startServer(options);
    try {
      const response = await rawGet(portOf(bare.url), "/");
      expect(response.status).toBe(404);
    } finally {
      await bare.close();
    }
  });
});
