// Spec 04, AK5 (L5.4 to L5.11): reconnect schedule, visibility, session errors, wake lock.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JOINED, RED, ROOM_CODE, SESSION_KEY, TOKEN, joinedSetup } from "./support/fixture";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const REJOIN = { type: "room.join", roomCode: ROOM_CODE, token: TOKEN };

describe("AK5: Verbindungsabbruch und Wiederbeitritt", () => {
  it("L5.4: Wiederholung nach 1000, 2000, 4000, 5000, 5000 und dann weiter alle 5000 ms", async () => {
    const s = await joinedSetup();
    s.last().drop();
    expect(s.controller.getState().status).toBe("reconnecting");

    let expected = s.sockets.length;
    for (const delay of [1000, 2000, 4000, 5000, 5000, 5000]) {
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(s.sockets, `vor ${delay} ms`).toHaveLength(expected);
      await vi.advanceTimersByTimeAsync(1);
      expected += 1;
      expect(s.sockets, `nach ${delay} ms`).toHaveLength(expected);
      s.last().fail();
    }
    expect(s.controller.getState().status).toBe("reconnecting");
  });

  it("L5.5: gelingt der zweite Versuch, ist der Controller wieder im selben Slot und der Zeitplan beginnt neu", async () => {
    const s = await joinedSetup();
    s.last().drop();
    await vi.advanceTimersByTimeAsync(1000);
    s.last().fail();
    await vi.advanceTimersByTimeAsync(2000);
    s.last().open();
    expect(s.last().sent).toEqual([REJOIN]);
    s.last().receive(JOINED);
    expect(s.controller.getState()).toMatchObject({ status: "joined", slot: 0, color: RED });

    const count = s.sockets.length;
    s.last().drop();
    await vi.advanceTimersByTimeAsync(999);
    expect(s.sockets).toHaveLength(count);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.sockets).toHaveLength(count + 1);
    s.last().open();
    expect(s.last().sent).toEqual([REJOIN]);
  });

  it("L5.6: visible baut sofort eine neue Verbindung auf und ignoriert Nachrichten der alten, hidden tut nichts", async () => {
    const s = await joinedSetup();
    const old = s.last();
    s.setVisibility("hidden");
    expect(s.sockets).toHaveLength(1);

    s.setVisibility("visible");
    expect(old.closed).toBe(true);
    expect(s.sockets).toHaveLength(2);
    const fresh = s.last();
    fresh.open();
    expect(fresh.sent).toEqual([REJOIN]);

    old.receive({ type: "error", code: "session.replaced" });
    old.drop();
    expect(s.controller.getState().status).not.toBe("replaced");
    fresh.receive(JOINED);
    expect(s.controller.getState().status).toBe("joined");
  });

  it("L5.7: visible während eines Wiederholungs-Timers bricht den Timer ab, es läuft nie mehr als ein Versuch", async () => {
    const s = await joinedSetup();
    s.last().drop();
    const before = s.sockets.length;
    await vi.advanceTimersByTimeAsync(500);
    s.setVisibility("visible");
    expect(s.sockets).toHaveLength(before + 1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.sockets).toHaveLength(before + 1);
  });

  it("L5.8: session.invalid beim Wiederbeitritt löscht die Sitzung, zeigt das Formular und wiederholt nicht", async () => {
    const s = await joinedSetup();
    s.last().drop();
    await vi.advanceTimersByTimeAsync(1000);
    s.last().open();
    s.last().receive({ type: "error", code: "session.invalid" });
    s.last().drop();
    const state = s.controller.getState();
    expect(state.status).toBe("needs-name");
    expect(state.notice?.code).toBe("session.invalid");
    expect(s.storage.getItem(SESSION_KEY)).toBeNull();
    const count = s.sockets.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.sockets).toHaveLength(count);
  });

  it("L5.9: room.unknown beim Wiederbeitritt löscht die Sitzung und wiederholt nicht", async () => {
    const s = await joinedSetup();
    s.last().drop();
    await vi.advanceTimersByTimeAsync(1000);
    s.last().open();
    s.last().receive({ type: "error", code: "room.unknown" });
    s.last().drop();
    expect(s.controller.getState().status).toBe("error");
    expect(s.controller.getState().notice?.code).toBe("room.unknown");
    expect(s.storage.getItem(SESSION_KEY)).toBeNull();
    const count = s.sockets.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.sockets).toHaveLength(count);
  });

  it("L5.10: session.replaced ergibt Zustand replaced ohne Wiederholung, Hier fortsetzen tritt mit Token bei", async () => {
    const s = await joinedSetup();
    s.last().receive({ type: "error", code: "session.replaced" });
    s.last().drop();
    expect(s.controller.getState().status).toBe("replaced");
    const count = s.sockets.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.sockets).toHaveLength(count);
    expect(s.storage.getItem(SESSION_KEY)).not.toBeNull();

    s.controller.resume();
    expect(s.sockets).toHaveLength(count + 1);
    s.last().open();
    expect(s.last().sent).toEqual([REJOIN]);
    s.last().receive(JOINED);
    expect(s.controller.getState().status).toBe("joined");
  });
});

describe("AK5: Wake Lock", () => {
  it("L5.11: nach joined und nach visible wird der Wake Lock angefordert", async () => {
    const s = await joinedSetup();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.wakeLock.request).toHaveBeenCalledTimes(1);
    s.setVisibility("visible");
    s.last().open();
    s.last().receive(JOINED);
    await vi.advanceTimersByTimeAsync(0);
    expect(s.wakeLock.request.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("L5.11: fehlende API ändert den Zustand nicht und wirft nicht", async () => {
    const s = await joinedSetup({ wakeLock: null });
    s.setVisibility("visible");
    expect(s.controller.getState().status).not.toBe("error");
  });

  it("L5.11: eine abgelehnte Anforderung ändert den Zustand nicht und wirft nicht", async () => {
    const request = vi.fn(async () => {
      throw new Error("abgelehnt");
    });
    const s = await joinedSetup({ wakeLock: { request } });
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalled();
    expect(s.controller.getState().status).toBe("joined");
  });
});
