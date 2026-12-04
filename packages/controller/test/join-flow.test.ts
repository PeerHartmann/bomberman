// Spec 04, AK2, AK3, AK6 (logic level): first join, confirmation, error handling.
// Controller contract: see support/fixture.ts. Notices carry the server code, the texts live in ui/ (messages.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JOINED, RED, ROOM_CODE, SESSION_KEY, TOKEN, fakeStorage, joinedSetup, setup, throwingStorage } from "./support/fixture";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AK2: Name eingeben und beitreten", () => {
  it("L2.1: Klick auf Beitreten sendet genau ein room.join mit getrimmtem Namen ohne token", async () => {
    const s = await setup();
    expect(s.controller.getState().status).toBe("needs-name");
    s.controller.submitName("  Ada ");
    expect(s.sockets).toHaveLength(1);
    s.last().open();
    expect(s.last().sent).toEqual([{ type: "room.join", roomCode: ROOM_CODE, name: "Ada" }]);
    expect(s.last().sent[0]).not.toHaveProperty("token");
    expect(s.controller.getState().status).toBe("joining");
  });

  it("L2.2: ein zweiter Klick im Zustand joining sendet nichts und öffnet keine Verbindung", async () => {
    const s = await setup();
    s.controller.submitName("Ada");
    s.last().open();
    s.controller.submitName("Ada");
    expect(s.sockets).toHaveLength(1);
    expect(s.last().sent).toHaveLength(1);
  });

  it("L2.3: scheitert der Verbindungsaufbau beim ersten Beitritt, bleibt das Formular mit Namen und es gibt keine Wiederholung", async () => {
    const s = await setup();
    s.controller.submitName("Ada");
    s.last().fail();
    const state = s.controller.getState();
    expect(state.status).toBe("needs-name");
    expect(state.notice?.code).toBe("connection.failed");
    expect(state.draftName).toBe("Ada");

    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.sockets).toHaveLength(1);

    s.controller.submitName("Ada");
    expect(s.sockets).toHaveLength(2);
    s.last().open();
    expect(s.last().sent).toEqual([{ type: "room.join", roomCode: ROOM_CODE, name: "Ada" }]);
  });

  it("K2.2 (Logik): name.invalid führt zurück zum Formular mit dem eingegebenen Namen", async () => {
    const s = await setup();
    s.controller.submitName("Ada");
    s.last().open();
    s.last().receive({ type: "error", code: "name.invalid" });
    const state = s.controller.getState();
    expect(state.status).toBe("needs-name");
    expect(state.notice?.code).toBe("name.invalid");
    expect(state.draftName).toBe("Ada");
  });
});

describe("AK3: Bestätigung nach dem Beitritt", () => {
  it("L3.1: room.joined ergibt joined mit Slot, Name, Farbe und speichert die Sitzung", async () => {
    const s = await joinedSetup();
    const state = s.controller.getState();
    expect(state).toMatchObject({ status: "joined", slot: 0, name: "Ada", color: RED });
    expect(JSON.parse(s.storage.getItem(SESSION_KEY) as string)).toEqual({ roomCode: ROOM_CODE, token: TOKEN });
  });

  it("L3.2: ungültige room.joined im Zustand joining ändern nichts (Antwort ohne Token wird nicht als Beitritt gewertet)", async () => {
    const s = await setup();
    s.controller.submitName("Ada");
    s.last().open();
    s.last().receive({ type: "lobby.updated", players: [] });
    expect(s.controller.getState().status).toBe("joining");
    expect(s.storage.getItem(SESSION_KEY)).toBeNull();
  });

  it("L5.1 (Beitritt): ein Speicher, der wirft, verhindert den Beitritt nicht", async () => {
    const s = await joinedSetup({ storage: throwingStorage() });
    expect(s.controller.getState().status).toBe("joined");
  });
});

describe("AK6: Fehlermeldungen beim ersten Beitritt", () => {
  it("L6.1: room.unknown ergibt Zustand error, kein Formular und keine Wiederholung", async () => {
    const s = await setup();
    s.controller.submitName("Ada");
    s.last().open();
    s.last().receive({ type: "error", code: "room.unknown" });
    s.last().drop();
    const state = s.controller.getState();
    expect(state.status).toBe("error");
    expect(state.notice?.code).toBe("room.unknown");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.sockets).toHaveLength(1);
  });

  it("L6.2: room.full ergibt Zustand error ohne Formular und ohne Wiederholung", async () => {
    const s = await setup();
    s.controller.submitName("Ada");
    s.last().open();
    s.last().receive({ type: "error", code: "room.full" });
    s.last().drop();
    expect(s.controller.getState().status).toBe("error");
    expect(s.controller.getState().notice?.code).toBe("room.full");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.sockets).toHaveLength(1);
  });
});

describe("AK5 (Start mit Sitzung)", () => {
  it("L5.2: gespeicherte Sitzung für denselben Raum: kein Formular, room.join mit token ohne name", async () => {
    const storage = fakeStorage({ [SESSION_KEY]: JSON.stringify({ roomCode: ROOM_CODE, token: TOKEN }) });
    const s = await setup({ storage });
    expect(s.controller.getState().status).not.toBe("needs-name");
    expect(s.sockets).toHaveLength(1);
    s.last().open();
    expect(s.last().sent).toEqual([{ type: "room.join", roomCode: ROOM_CODE, token: TOKEN }]);
    expect(s.last().sent[0]).not.toHaveProperty("name");
    s.last().receive(JOINED);
    expect(s.controller.getState().status).toBe("joined");
  });

  it("L5.3: Sitzung für einen anderen Raum wird ignoriert und erst bei erfolgreichem Beitritt ersetzt", async () => {
    const old = JSON.stringify({ roomCode: "9999", token: "T-alt" });
    const storage = fakeStorage({ [SESSION_KEY]: old });
    const s = await setup({ storage });
    expect(s.controller.getState().status).toBe("needs-name");
    expect(s.sockets).toHaveLength(0);
    expect(storage.getItem(SESSION_KEY)).toBe(old);

    s.controller.submitName("Ada");
    s.last().open();
    expect(storage.getItem(SESSION_KEY)).toBe(old);
    s.last().receive(JOINED);
    expect(JSON.parse(storage.getItem(SESSION_KEY) as string)).toEqual({ roomCode: ROOM_CODE, token: TOKEN });
  });
});
