// Spec 05, AK6 (integration, I6.1): /health and the WebSocket endpoint answer on the same address.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "../src/server.js";
import { TEST_CATALOG } from "./support/session.js";
import { createGameDist, portOf, rawGet } from "./support/http.js";
import { connectWs } from "./support/ws-client.js";

let server: RunningServer;
let port: number;
let fixture: ReturnType<typeof createGameDist>;

beforeAll(async () => {
  fixture = createGameDist();
  const options = { catalog: TEST_CATALOG, port: 0, gameDistDir: fixture.dir };
  server = await startServer(options);
  port = portOf(server.url);
});

afterAll(async () => {
  await server?.close();
});

describe("AK6: Backend-Status und Setup-Schnittstelle", () => {
  it("I6.1: /health liefert service und status, der WebSocket auf /ws antwortet mit setup.options", async () => {
    const health = await rawGet(port, "/health");
    expect(health.status).toBe(200);
    expect(health.headers["content-type"]).toMatch(/^application\/json/);
    expect(JSON.parse(health.body)).toEqual({ service: "bomberman", status: "ok" });

    const client = await connectWs(server.url);
    try {
      client.send({ type: "setup.options.get" });
      const reply = await client.next();
      expect(reply.type).toBe("setup.options");
      expect(reply["levels"]).toEqual(TEST_CATALOG.levels);
    } finally {
      await client.close();
    }
  });
});
