// @vitest-environment jsdom
// Spec 04, AK1 to AK6 (component level, K-rows). The logic is a fake (see support/ui.ts).
import { afterEach, describe, expect, it } from "vitest";
import { RED } from "./support/fixture";
import { JOINED_STATE, alertTexts, baseState, buttonByText, buttons, mount, typeInto } from "./support/ui";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("AK1: Raumcode und Hash", () => {
  it("K1.1: der Raumcode ist sichtbar, das einzige Eingabefeld ist das Namensfeld", async () => {
    const { container } = await mount(baseState());
    expect(container.textContent).toContain("4711");
    const inputs = container.querySelectorAll("input");
    expect(inputs).toHaveLength(1);
    expect(inputs[0]?.value).not.toBe("4711");
  });

  it("K1.2: ohne gültigen Raumcode erscheint die Meldung mit role=alert, ohne Formular", async () => {
    const { container } = await mount(baseState({ status: "no-room", roomCode: null }));
    expect(alertTexts(container)).toContain("Raumcode fehlt oder ist ungültig. Scanne den QR-Code am Bildschirm erneut.");
    expect(container.querySelector("input")).toBeNull();
    expect(buttonByText(container, "Beitreten")).toBeUndefined();
  });
});

describe("AK2: Namensformular", () => {
  it("K2.1: Beitreten ist bei leerem Namen und bei Leerzeichen gesperrt, maxlength ist 20", async () => {
    const { container, controller } = await mount(baseState());
    const input = container.querySelector("input") as HTMLInputElement;
    const button = buttonByText(container, "Beitreten") as HTMLButtonElement;
    expect(input.getAttribute("maxlength")).toBe("20");
    expect(button.disabled).toBe(true);
    typeInto(input, "   ");
    expect((buttonByText(container, "Beitreten") as HTMLButtonElement).disabled).toBe(true);
    (buttonByText(container, "Beitreten") as HTMLButtonElement).click();
    expect(controller.calls).not.toHaveBeenCalled();
  });

  it("K2.1: mit Namen ist Beitreten aktiv und ruft submitName mit dem Namen", async () => {
    const { container, controller } = await mount(baseState());
    typeInto(container.querySelector("input") as HTMLInputElement, "Ada");
    const button = buttonByText(container, "Beitreten") as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    button.click();
    expect(controller.calls).toHaveBeenCalledWith("submitName", "Ada");
  });

  it("K2.2: name.invalid zeigt den Text, das Formular bleibt mit dem Namen sichtbar", async () => {
    const { container } = await mount(
      baseState({ draftName: "Ada", notice: { code: "name.invalid" } }),
    );
    expect(container.textContent).toContain("Bitte gib einen Namen mit 1 bis 20 Zeichen ein.");
    expect((container.querySelector("input") as HTMLInputElement).value).toBe("Ada");
  });
});

describe("AK3: Bestätigung", () => {
  it("K3.1: joined zeigt Du bist dabei, Name, Farbname und Farbfläche, aber kein Namensformular", async () => {
    const { container } = await mount(JOINED_STATE);
    expect(container.textContent).toContain("Du bist dabei");
    expect(container.textContent).toContain("Ada");
    expect(container.textContent).toContain("Rot");
    const swatch = Array.from(container.querySelectorAll<HTMLElement>("*")).find((element) => {
      const color = element.style.backgroundColor.toLowerCase();
      return color === RED.hex.toLowerCase() || color === "rgb(229, 57, 53)";
    });
    expect(swatch).toBeDefined();
    expect(container.querySelector("input")).toBeNull();
    expect(buttonByText(container, "Beitreten")).toBeUndefined();
  });
});

describe("AK4: Bedienelemente", () => {
  it("K4.1: joined zeigt Hoch, Runter, Links, Rechts und Bombe, needs-name nicht", async () => {
    const joined = await mount(JOINED_STATE);
    for (const label of ["Hoch", "Runter", "Links", "Rechts", "Bombe"]) {
      expect(buttonByText(joined.container, label), label).toBeDefined();
    }
    document.body.innerHTML = "";
    const form = await mount(baseState());
    for (const label of ["Hoch", "Runter", "Links", "Rechts", "Bombe"]) {
      expect(buttonByText(form.container, label), label).toBeUndefined();
    }
  });

  it("K4.2: pointerdown ruft Drücken, pointerup, pointercancel und pointerleave je genau einmal Loslassen", async () => {
    for (const ending of ["pointerup", "pointercancel", "pointerleave"]) {
      document.body.innerHTML = "";
      const { container, controller } = await mount(JOINED_STATE);
      const up = buttonByText(container, "Hoch") as HTMLButtonElement;
      up.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      expect(controller.calls.mock.calls.filter(([name]) => name === "pressDirection")).toEqual([["pressDirection", "up"]]);
      up.dispatchEvent(new Event(ending, { bubbles: true }));
      expect(controller.calls.mock.calls.filter(([name]) => name === "releaseDirection"), ending).toEqual([
        ["releaseDirection", "up"],
      ]);
    }
  });

  it("K4.2: pointerup gefolgt von pointerleave löst nur einmal Loslassen aus", async () => {
    const { container, controller } = await mount(JOINED_STATE);
    const up = buttonByText(container, "Hoch") as HTMLButtonElement;
    up.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    up.dispatchEvent(new Event("pointerup", { bubbles: true }));
    up.dispatchEvent(new Event("pointerleave", { bubbles: true }));
    expect(controller.calls.mock.calls.filter(([name]) => name === "releaseDirection")).toHaveLength(1);
  });
});

describe("AK5: Verbindungsstatus", () => {
  it("K5.1: reconnecting zeigt den Hinweis und sperrt die Richtungstasten, danach ist alles wieder da", async () => {
    const { container, controller } = await mount({ ...JOINED_STATE, status: "reconnecting" });
    expect(container.textContent).toContain("Verbindung getrennt, verbinde neu …");
    const up = buttonByText(container, "Hoch") as HTMLButtonElement;
    expect(up.disabled).toBe(true);

    controller.set(JOINED_STATE);
    expect(container.textContent).not.toContain("Verbindung getrennt, verbinde neu …");
    expect(container.textContent).toContain("Du bist dabei");
    expect((buttonByText(container, "Hoch") as HTMLButtonElement).disabled).toBe(false);
  });

  it("K5.2: replaced zeigt den Text mit Hier fortsetzen, der Knopf ruft resume", async () => {
    const { container, controller } = await mount(
      baseState({ status: "replaced", notice: { code: "session.replaced" } }),
    );
    expect(container.textContent).toContain("Du bist auf einem anderen Tab oder Gerät beigetreten.");
    (buttonByText(container, "Hier fortsetzen") as HTMLButtonElement).click();
    expect(controller.calls).toHaveBeenCalledWith("resume");
    expect(buttons(container).length).toBeGreaterThan(0);
  });
});

describe("AK6: Fehlerzustand", () => {
  it("K6.1: room.unknown und room.full stehen in einem Element mit role=alert, ohne Formular", async () => {
    const unknown = await mount(baseState({ status: "error", notice: { code: "room.unknown" } }));
    expect(alertTexts(unknown.container).join(" ")).toContain("Raum nicht gefunden.");
    expect(unknown.container.querySelector("input")).toBeNull();
    document.body.innerHTML = "";
    const full = await mount(baseState({ status: "error", notice: { code: "room.full" } }));
    expect(alertTexts(full.container).join(" ")).toContain("Raum ist voll");
    expect(full.container.querySelector("input")).toBeNull();
  });
});
