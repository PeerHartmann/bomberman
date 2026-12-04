// Spec 04, AK5 (L5.1): session storage in localStorage under "bomberman.session".
// Assumed contract: logic/session.ts exports loadSession(storage), saveSession(storage, session), clearSession(storage).
import { describe, expect, it } from "vitest";
import { loadSrc } from "./support/load";
import { SESSION_KEY, fakeStorage, throwingStorage, type FakeStorage } from "./support/fixture";

interface Session {
  roomCode: string;
  token: string;
}
interface SessionModule {
  loadSession(storage: FakeStorage): Session | null;
  saveSession(storage: FakeStorage, session: Session): void;
  clearSession(storage: FakeStorage): void;
}

describe("AK5: Sitzungsspeicher", () => {
  it("L5.1: speichern, laden und löschen", async () => {
    const mod = await loadSrc<SessionModule>("logic/session");
    const storage = fakeStorage();
    expect(mod.loadSession(storage)).toBeNull();
    mod.saveSession(storage, { roomCode: "4711", token: "T-ada" });
    expect(JSON.parse(storage.getItem(SESSION_KEY) as string)).toEqual({ roomCode: "4711", token: "T-ada" });
    expect(mod.loadSession(storage)).toEqual({ roomCode: "4711", token: "T-ada" });
    mod.clearSession(storage);
    expect(storage.getItem(SESSION_KEY)).toBeNull();
    expect(mod.loadSession(storage)).toBeNull();
  });

  it("L5.1: ungültiger Inhalt (kein JSON, ohne token) liefert null und wirft nicht", async () => {
    const mod = await loadSrc<SessionModule>("logic/session");
    for (const raw of ["kein json", JSON.stringify({ roomCode: "4711" }), JSON.stringify({ token: "T" }), "null"]) {
      expect(mod.loadSession(fakeStorage({ [SESSION_KEY]: raw })), raw).toBeNull();
    }
  });

  it("L5.1: ein Speicher, der beim Zugriff wirft, liefert null und wirft nicht", async () => {
    const mod = await loadSrc<SessionModule>("logic/session");
    const storage = throwingStorage();
    expect(mod.loadSession(storage)).toBeNull();
    expect(() => mod.saveSession(storage, { roomCode: "4711", token: "T" })).not.toThrow();
    expect(() => mod.clearSession(storage)).not.toThrow();
  });
});
