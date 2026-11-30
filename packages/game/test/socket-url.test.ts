// Spec 05, AK6 (logic, L6.1): the WebSocket address is derived from the address the page was loaded from.
// Pure function, no DOM. The module is src/logic/socket-url.ts with buildSocketUrl(location).
import { describe, expect, it } from "vitest";

const SOCKET_URL_SOURCE = "../src/logic/socket-url";

type BuildSocketUrl = (location: string) => string;

// A missing module fails the test with a plain message instead of an import error.
async function loadBuildSocketUrl(): Promise<BuildSocketUrl> {
  try {
    const module = (await import(SOCKET_URL_SOURCE)) as { buildSocketUrl: BuildSocketUrl };
    return module.buildSocketUrl;
  } catch (cause) {
    throw new Error(`src/logic/socket-url.ts mit der Funktion buildSocketUrl fehlt (${String(cause)})`);
  }
}

describe("L6.1: WebSocket-Adresse aus der Herkunft der Seite", () => {
  it("L6.1: leitet ws und wss sowie Pfad /ws aus der Seitenadresse ab", async () => {
    const buildSocketUrl = await loadBuildSocketUrl();
    expect(buildSocketUrl("http://localhost:8080/")).toBe("ws://localhost:8080/ws");
    expect(buildSocketUrl("https://spiel.example/")).toBe("wss://spiel.example/ws");
    expect(buildSocketUrl("http://192.168.0.20:8080/index.html")).toBe("ws://192.168.0.20:8080/ws");
  });
});
