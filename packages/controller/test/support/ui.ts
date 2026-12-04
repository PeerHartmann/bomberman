// Helpers for the component tests: a fake controller for the ui layer (spec 04, section 8, level K).
// Assumed contract: ui/controller-view.ts exports mountController(container, controller).
// The controller needs getState(), subscribe(listener), submitName(name), resume(), pressDirection(dir),
// releaseDirection(dir), pressBomb(), releaseBomb().
import { vi } from "vitest";
import { loadSrc } from "./load";
import { RED, type ControllerState } from "./fixture";

export function baseState(overrides: Partial<ControllerState> = {}): ControllerState {
  return { status: "needs-name", roomCode: "4711", draftName: "", notice: null, direction: null, ...overrides };
}

export const JOINED_STATE = baseState({ status: "joined", slot: 0, name: "Ada", color: RED });

export interface FakeController {
  readonly calls: ReturnType<typeof vi.fn>;
  set(state: ControllerState): void;
  getState(): ControllerState;
  subscribe(listener: (state: ControllerState) => void): () => void;
  submitName(name: string): void;
  resume(): void;
  pressDirection(dir: string): void;
  releaseDirection(dir: string): void;
  pressBomb(): void;
  releaseBomb(): void;
  start(): void;
}

export function fakeController(initial: ControllerState): FakeController {
  let state = initial;
  const listeners = new Set<(value: ControllerState) => void>();
  const calls = vi.fn();
  return {
    calls,
    set(next) {
      state = next;
      listeners.forEach((listener) => listener(next));
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    submitName: (name) => calls("submitName", name),
    resume: () => calls("resume"),
    pressDirection: (dir) => calls("pressDirection", dir),
    releaseDirection: (dir) => calls("releaseDirection", dir),
    pressBomb: () => calls("pressBomb"),
    releaseBomb: () => calls("releaseBomb"),
    start: () => undefined,
  };
}

export async function mount(initial: ControllerState): Promise<{ container: HTMLElement; controller: FakeController }> {
  const { mountController } = await loadSrc<{ mountController(container: HTMLElement, controller: unknown): void }>(
    "ui/controller-view",
  );
  const container = document.createElement("div");
  document.body.appendChild(container);
  const controller = fakeController(initial);
  mountController(container, controller);
  return { container, controller };
}

export function buttons(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll("button"));
}

export function buttonByText(container: HTMLElement, text: string): HTMLButtonElement | undefined {
  return buttons(container).find((button) => (button.textContent ?? "").trim() === text);
}

export function alertTexts(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('[role="alert"]')).map((node) => node.textContent ?? "");
}

export function typeInto(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
