// @vitest-environment jsdom
// Spec 02, AK1, AK2, AK3, AK4, AK5 (component level, K-rows). jsdom renders the lobby. The QR renderer and the
// lobby update feed are fakes. The mount signature with its dependencies is an assumption (see the test protocol):
//   mountLobbyScreen(container, room, options, { origin, renderQr, lobbyUpdates })
//   lobbyUpdates(listener) subscribes to lobby.updated and returns an unsubscribe function.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountLobbyScreen } from "../src/ui/lobby-screen";

type Listener = (players: readonly LobbyPlayer[]) => void;

interface LobbyPlayer {
  readonly slot: number;
  readonly name: string;
  readonly color: { readonly id: string; readonly name: string; readonly hex: string };
  readonly connected: boolean;
}

const RED = { id: "red", name: "Rot", hex: "#E53935" };
const BLUE = { id: "blue", name: "Blau", hex: "#1E88E5" };
const GREEN = { id: "green", name: "Grün", hex: "#43A047" };

// Test options: other ids and bounds than the backend test catalog, so nothing is hard-coded.
const OPTIONS = {
  levels: [
    { id: "lvl-c", name: "Level C" },
    { id: "lvl-d", name: "Level D" },
  ],
  itemTypes: [
    { id: "item-y", name: "Item Y" },
    { id: "item-z", name: "Item Z" },
    { id: "item-w", name: "Item W" },
  ],
  itemCount: { min: 2, max: 8, default: 4 },
  defaultItemTypeIds: ["item-w"],
};

const ROOM = {
  roomCode: "4711",
  settings: { levelId: "lvl-c", itemCount: 7, itemTypeIds: ["item-y", "item-z"] },
};

const ORIGIN = "https://spiel.example";
const JOIN_URL = "https://spiel.example/controller/#4711";
const QR_DATA_URL = "data:image/svg+xml,%3Csvg%3E%3C/svg%3E";

function fakeLobbyUpdates(): { subscribe: (listener: Listener) => () => void; emit: (players: LobbyPlayer[]) => void } {
  const listeners = new Set<Listener>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(players) {
      for (const listener of listeners) {
        listener(players);
      }
    },
  };
}

function player(slot: number, name: string, color: LobbyPlayer["color"], connected = true): LobbyPlayer {
  return { slot, name, color, connected };
}

function hasColorMarker(container: HTMLElement, hex: string): boolean {
  // The marker may carry the hex value as inline style (browser serializes it as rgb) or as the literal hex.
  const html = container.innerHTML;
  const rgb = hex === RED.hex ? "rgb(229, 57, 53)" : hex === BLUE.hex ? "rgb(30, 136, 229)" : "rgb(67, 160, 71)";
  return html.includes(hex) || html.includes(rgb);
}

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  container.remove();
  vi.restoreAllMocks();
});

describe("AK1: Lobby mit QR-Code und Raumcode", () => {
  it("K1.1: zeigt den Raumcode und ein Bild mit der gelieferten Daten-URL und einem alt-Text", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    const renderQr = vi.fn(async () => QR_DATA_URL);

    mountLobbyScreen(container, ROOM, OPTIONS, { origin: ORIGIN, renderQr, lobbyUpdates: lobbyUpdates.subscribe });

    expect(container.textContent).toContain("4711");
    await vi.waitFor(() => {
      const image = container.querySelector("img");
      expect(image).not.toBeNull();
      expect(image?.getAttribute("src")).toBe(QR_DATA_URL);
      expect(image?.getAttribute("alt")?.trim().length ?? 0).toBeGreaterThan(0);
    });
  });

  it("K1.2: bleibt bei fehlgeschlagener QR-Erzeugung beim Raumcode und zeigt eine Meldung", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    const renderQr = vi.fn(async () => {
      throw new Error("Renderer kaputt");
    });

    mountLobbyScreen(container, ROOM, OPTIONS, { origin: ORIGIN, renderQr, lobbyUpdates: lobbyUpdates.subscribe });

    await vi.waitFor(() => {
      expect(container.textContent).toContain("QR-Code konnte nicht erzeugt werden");
    });
    expect(container.textContent).toContain("4711");
  });
});

describe("AK2: QR-Code führt auf die Controller-Seite mit Raumcode im Hash", () => {
  it("K2.1: ruft den Renderer genau einmal mit <origin>/controller/#<Raumcode> auf", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    const renderQr = vi.fn(async () => QR_DATA_URL);

    mountLobbyScreen(container, ROOM, OPTIONS, { origin: ORIGIN, renderQr, lobbyUpdates: lobbyUpdates.subscribe });

    await vi.waitFor(() => expect(renderQr).toHaveBeenCalledTimes(1));
    expect(renderQr).toHaveBeenCalledWith(JOIN_URL);
  });
});

describe("AK3: Spielerliste mit Name und Farbe", () => {
  it("K3.1: zeigt Name und Farbname je Spieler und markiert die Farbe mit dem gelieferten hex-Wert", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    mountLobbyScreen(container, ROOM, OPTIONS, {
      origin: ORIGIN,
      renderQr: async () => QR_DATA_URL,
      lobbyUpdates: lobbyUpdates.subscribe,
    });

    lobbyUpdates.emit([player(0, "Ada", RED), player(1, "Ben", BLUE)]);

    await vi.waitFor(() => {
      expect(container.textContent).toContain("Ada");
      expect(container.textContent).toContain("Ben");
    });
    expect(container.textContent).toContain("Rot");
    expect(container.textContent).toContain("Blau");
    expect(hasColorMarker(container, RED.hex)).toBe(true);
    expect(hasColorMarker(container, BLUE.hex)).toBe(true);
  });

  it("K3.2: ersetzt die Liste beim zweiten lobby.updated ohne Dubletten", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    mountLobbyScreen(container, ROOM, OPTIONS, {
      origin: ORIGIN,
      renderQr: async () => QR_DATA_URL,
      lobbyUpdates: lobbyUpdates.subscribe,
    });

    lobbyUpdates.emit([player(0, "Ada", RED), player(1, "Ben", BLUE)]);
    lobbyUpdates.emit([player(0, "Ada", RED), player(1, "Ben", BLUE), player(2, "Cem", GREEN)]);

    await vi.waitFor(() => expect(container.textContent).toContain("Cem"));
    // Rows are list items; the settings use a definition list and do not count here.
    expect(container.querySelectorAll("li, [role='listitem']")).toHaveLength(3);
    for (const name of ["Ada", "Ben", "Cem"]) {
      expect(container.textContent?.split(name).length ?? 0).toBe(2);
    }
  });
});

describe("AK4: Einstellungen aus der Einrichtung sind in der Lobby sichtbar", () => {
  it("K4.1: zeigt den Level-Namen, die Anzahl und die Namen der Item-Arten in dieser Reihenfolge", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    mountLobbyScreen(container, ROOM, OPTIONS, {
      origin: ORIGIN,
      renderQr: async () => QR_DATA_URL,
      lobbyUpdates: lobbyUpdates.subscribe,
    });

    const text = container.textContent ?? "";
    expect(text).toContain("Level C");
    expect(text).not.toContain("lvl-c");
    expect(text).toContain("7");
    expect(text.indexOf("Item Y")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("Item Z")).toBeGreaterThan(text.indexOf("Item Y"));
  });

  it("K4.2: zeigt bei leerer Item-Auswahl den Text „keine“", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    mountLobbyScreen(
      container,
      { roomCode: "4711", settings: { levelId: "lvl-c", itemCount: 7, itemTypeIds: [] } },
      OPTIONS,
      { origin: ORIGIN, renderQr: async () => QR_DATA_URL, lobbyUpdates: lobbyUpdates.subscribe },
    );

    expect(container.textContent).toContain("keine");
  });
});

describe("AK5: Beitritt und Verbindungsverlust in der Lobby sofort sichtbar", () => {
  it("K5.1: zeigt einen getrennten Spieler mit „getrennt“ und entfernt ihn nicht", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    mountLobbyScreen(container, ROOM, OPTIONS, {
      origin: ORIGIN,
      renderQr: async () => QR_DATA_URL,
      lobbyUpdates: lobbyUpdates.subscribe,
    });

    lobbyUpdates.emit([player(0, "Ada", RED), player(1, "Ben", BLUE, false)]);

    await vi.waitFor(() => expect(container.textContent).toContain("getrennt"));
    expect(container.textContent).toContain("Ben");
    expect(container.textContent?.split("Ben").length ?? 0).toBe(2);
  });

  it("K5.2: aktualisiert bei zwei aufeinanderfolgenden lobby.updated ohne Neu-Mounten", async () => {
    const lobbyUpdates = fakeLobbyUpdates();
    mountLobbyScreen(container, ROOM, OPTIONS, {
      origin: ORIGIN,
      renderQr: async () => QR_DATA_URL,
      lobbyUpdates: lobbyUpdates.subscribe,
    });

    lobbyUpdates.emit([player(0, "Ada", RED)]);
    await vi.waitFor(() => expect(container.textContent).toContain("Ada"));
    const lobbyRoot = container.firstElementChild;

    lobbyUpdates.emit([player(0, "Ada", RED), player(1, "Ben", BLUE)]);
    await vi.waitFor(() => expect(container.textContent).toContain("Ben"));

    expect(container.firstElementChild).toBe(lobbyRoot);
    expect(lobbyRoot?.isConnected).toBe(true);
  });
});
