// @vitest-environment jsdom
// Spec 05, AK6 (component, K6.1 and K6.2): the setup screen shows the catalog the backend sent,
// or the load error. The API is a fake. The screen itself is the one from spec 01 and is not changed here.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SetupApi } from "../src/api/socket-api";
import type { SetupOptions } from "../src/api/types";
import { mountSetupScreen } from "../src/ui/setup-screen";

const LOAD_FAILED_TEXT = "Die Einstellungen konnten nicht geladen werden. Weiter ist gesperrt.";

// Test catalog with other ids and names than the backend test catalog, so nothing is hard-coded.
const OPTIONS: SetupOptions = {
  levels: [
    { id: "lvl-c", name: "Level C" },
    { id: "lvl-d", name: "Level D" },
  ],
  itemTypes: [
    { id: "item-y", name: "Item Y" },
    { id: "item-z", name: "Item Z" },
  ],
  itemCount: { min: 2, max: 8, default: 4 },
  defaultItemTypeIds: ["item-y"],
};

function fakeApi(getOptions: () => Promise<SetupOptions>): SetupApi {
  return {
    getOptions,
    createRoom: () => Promise.reject(new Error("createRoom wird in K6 nicht aufgerufen")),
  };
}

function alertText(container: HTMLElement): string {
  return container.querySelector('[role="alert"]')?.textContent ?? "";
}

// Polls until the condition holds. Fails after the timeout with the given message.
async function waitFor(condition: () => boolean, message: string, timeoutMs = 1000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) {
      throw new Error(message);
    }
    await new Promise((resolveSleep) => setTimeout(resolveSleep, 5));
  }
}

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  container.remove();
});

describe("AK6: Einrichtung zeigt das Backend als verbunden an", () => {
  it("K6.1: mit Katalog werden die Level gezeigt, der Fehlerbereich ist leer, kein Ladefehlertext", async () => {
    mountSetupScreen(container, fakeApi(() => Promise.resolve(OPTIONS)), () => undefined);
    await waitFor(
      () => container.querySelectorAll('input[name="level"]').length > 0,
      "Die Level des Katalogs werden nicht angezeigt",
    );

    const levelNames = Array.from(container.querySelectorAll<HTMLInputElement>('input[name="level"]')).map(
      (input) => input.closest("label")?.textContent?.trim(),
    );
    expect(levelNames).toEqual(["Level C", "Level D"]);
    expect(alertText(container)).toBe("");
    expect(container.textContent ?? "").not.toContain(LOAD_FAILED_TEXT);
  });

  it("K6.2: schlägt das Laden fehl, ist der Ladefehlertext sichtbar und es gibt keine Level", async () => {
    mountSetupScreen(
      container,
      fakeApi(() => Promise.reject(new Error("Verbindung verloren"))),
      () => undefined,
    );
    await waitFor(() => alertText(container) !== "", "Kein Fehlertext nach fehlgeschlagenem Laden");

    expect(alertText(container)).toBe(LOAD_FAILED_TEXT);
    expect(container.querySelectorAll('input[name="level"]').length).toBe(0);
  });
});
