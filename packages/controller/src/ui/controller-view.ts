// Renders the controller state. Knows nothing about connections: it only calls the controller.
import type { ControllerState } from "../logic/controller";
import type { Direction } from "../api/types";
import { NO_ROOM_TEXT, RECONNECTING_TEXT, errorText } from "./messages";

export interface ControllerView {
  getState(): ControllerState;
  subscribe(listener: (state: ControllerState) => void): () => void;
  submitName(name: string): void;
  resume(): void;
  pressDirection(dir: Direction): void;
  releaseDirection(dir: Direction): void;
  pressBomb(): void;
  releaseBomb(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) {
    node.textContent = text;
  }
  if (className !== undefined) {
    node.className = className;
  }
  return node;
}

function alert(text: string): HTMLElement {
  const node = element("p", text);
  node.setAttribute("role", "alert");
  return node;
}

// Calls press once on pointerdown and release once on the first of up, cancel or leave.
function bindHold(button: HTMLButtonElement, press: () => void, release: () => void): void {
  let active = false;
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (!active) {
      active = true;
      press();
    }
  });
  for (const ending of ["pointerup", "pointercancel", "pointerleave"]) {
    button.addEventListener(ending, () => {
      if (active) {
        active = false;
        release();
      }
    });
  }
  button.addEventListener("contextmenu", (event) => event.preventDefault());
}

function renderForm(state: ControllerState, view: ControllerView): HTMLElement {
  const form = element("form");
  const input = element("input");
  input.type = "text";
  input.value = state.draftName;
  input.setAttribute("maxlength", "20");
  input.setAttribute("aria-label", "Name");
  input.autocomplete = "off";
  const button = element("button", "Beitreten");
  button.type = "submit";
  const sync = (): void => {
    button.disabled = state.status === "joining" || input.value.trim() === "";
  };
  input.addEventListener("input", sync);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!button.disabled) {
      view.submitName(input.value);
    }
  });
  sync();
  form.append(input, button);
  return form;
}

function renderControls(state: ControllerState, view: ControllerView): HTMLElement {
  const wrapper = element("div");
  const pad = element("div", undefined, "pad");
  const directions: readonly [Direction, string][] = [
    ["up", "Hoch"],
    ["down", "Runter"],
    ["left", "Links"],
    ["right", "Rechts"],
  ];
  for (const [dir, label] of directions) {
    const button = element("button", label, dir);
    button.type = "button";
    button.disabled = state.status !== "joined";
    bindHold(button, () => view.pressDirection(dir), () => view.releaseDirection(dir));
    pad.append(button);
  }
  const bomb = element("button", "Bombe", "bomb");
  bomb.type = "button";
  bomb.disabled = state.status !== "joined";
  bindHold(bomb, () => view.pressBomb(), () => view.releaseBomb());
  wrapper.append(pad, bomb);
  return wrapper;
}

function renderJoined(state: ControllerState, view: ControllerView, parent: HTMLElement): void {
  if (state.status === "reconnecting") {
    const status = element("p", RECONNECTING_TEXT);
    status.setAttribute("role", "status");
    parent.append(status);
  }
  if (state.name === undefined || state.color === undefined) {
    return;
  }
  const swatch = element("div", undefined, "swatch");
  swatch.style.backgroundColor = state.color.hex;
  parent.append(element("h1", "Du bist dabei"), element("p", state.name), element("p", state.color.name), swatch);
  parent.append(renderControls(state, view));
}

function render(container: HTMLElement, state: ControllerState, view: ControllerView): void {
  container.replaceChildren();
  switch (state.status) {
    case "no-room":
      container.append(alert(NO_ROOM_TEXT));
      return;
    case "needs-name":
    case "joining":
      container.append(element("h1", "Bomberman"), element("p", `Raum ${state.roomCode ?? ""}`));
      if (state.notice !== null) {
        container.append(alert(errorText(state.notice.code)));
      }
      container.append(renderForm(state, view));
      return;
    case "error":
      container.append(alert(errorText(state.notice?.code ?? "")));
      return;
    case "replaced": {
      container.append(alert(errorText("session.replaced")));
      const resume = element("button", "Hier fortsetzen");
      resume.type = "button";
      resume.addEventListener("click", () => view.resume());
      container.append(resume);
      return;
    }
    case "joined":
    case "reconnecting":
      renderJoined(state, view, container);
  }
}

// Parts of the state that change what is shown. The held direction is left out: re-rendering while a button is held
// would replace the pressed button and lose its pointerup.
function renderKey(state: ControllerState): string {
  return JSON.stringify([state.status, state.roomCode, state.name, state.color, state.draftName, state.notice]);
}

export function mountController(container: HTMLElement, view: ControllerView): void {
  let shown = renderKey(view.getState());
  render(container, view.getState(), view);
  view.subscribe((state) => {
    const key = renderKey(state);
    if (key !== shown) {
      shown = key;
      render(container, state, view);
    }
  });
}
