// Setup screen (story 01): the first view of the display. Renders the catalog it receives, holds only view state.
import type { SetupApi, CreateRoomOutcome } from "../api/socket-api";
import type { RoomSettings, SetupOptions, SettingsReason, SettingsReasonCode } from "../api/types";
import {
  canContinue,
  createDraft,
  selectLevel,
  setItemCount,
  toggleItemType,
  toRoomCreateRequest,
  type SetupDraft,
} from "../logic/draft";

export interface CreatedRoom {
  readonly roomCode: string;
  readonly settings: RoomSettings;
}

export type RoomCreatedHandler = (room: CreatedRoom, options: SetupOptions) => void;

const REASON_TEXT: Record<SettingsReasonCode, string> = {
  "level-missing": "Bitte zuerst ein Level wählen.",
  "level-unknown": "Das gewählte Level ist nicht verfügbar.",
  "itemcount-invalid": "Die Anzahl der Items ist ungültig.",
  "itemtype-unknown": "Die gewählten Item-Arten sind ungültig.",
  "itemtype-duplicate": "Die gewählten Item-Arten sind ungültig.",
};
const MESSAGE_INVALID_TEXT = "Die Einstellungen konnten nicht übertragen werden.";
const CREATE_FAILED_TEXT = "Der Raum konnte nicht angelegt werden. Bitte erneut versuchen.";
const LOAD_FAILED_TEXT = "Die Einstellungen konnten nicht geladen werden. Weiter ist gesperrt.";
const LOADING_TEXT = "Einstellungen werden geladen …";

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function errorTextFor(outcome: Extract<CreateRoomOutcome, { ok: false }>): string {
  if (outcome.kind === "message-invalid") {
    return MESSAGE_INVALID_TEXT;
  }
  const texts = new Set(outcome.reasons.map((reason: SettingsReason) => REASON_TEXT[reason.code]));
  return [...texts].join(" ");
}

// Mounts the setup screen into the container. The container holds only this screen while it is shown.
// The DOM is built once after the catalog arrives and then updated, so keyboard focus is kept.
export function mountSetupScreen(container: HTMLElement, api: SetupApi, onRoomCreated: RoomCreatedHandler): void {
  let options: SetupOptions | null = null;
  let draft: SetupDraft | null = null;
  let busy = false;
  let statusText = LOADING_TEXT;
  let errorText = "";

  const section = createElement("section", { class: "setup", "aria-labelledby": "setup-title" });
  const title = createElement("h1", { id: "setup-title" }, "Spiel einrichten");
  const status = createElement("p", { class: "status", role: "status" });

  const levelGroup = createElement("fieldset", { class: "levels" });
  const levelList = createElement("div", { class: "level-list" });
  levelGroup.append(createElement("legend", {}, "Level"), levelList);

  const countLabel = createElement("label", { class: "item-count" });
  const countInput = createElement("input", { type: "number", step: "1", name: "itemCount" });
  countLabel.append("Anzahl der Items ", countInput);

  const itemGroup = createElement("fieldset", { class: "item-types" });
  const itemTypeList = createElement("div", { class: "item-type-list" });
  itemGroup.append(createElement("legend", {}, "Item-Arten"), itemTypeList);

  const error = createElement("p", { class: "error", role: "alert" });
  const continueButton = createElement("button", { type: "button", class: "continue" }, "Weiter");

  section.append(title, status, levelGroup, countLabel, itemGroup, error, continueButton);
  container.replaceChildren(section);

  const levelInputs = new Map<string, HTMLInputElement>();
  const itemTypeInputs = new Map<string, HTMLInputElement>();

  function sync(): void {
    const ready = draft !== null && options !== null;
    status.textContent = statusText;
    error.textContent = errorText;

    for (const [levelId, input] of levelInputs) {
      input.checked = draft?.levelId === levelId;
      input.disabled = !ready || busy;
    }
    for (const [itemTypeId, input] of itemTypeInputs) {
      input.checked = draft?.itemTypeIds.includes(itemTypeId) ?? false;
      input.disabled = !ready || busy;
    }
    countInput.disabled = !ready || busy;
    if (draft !== null && options !== null) {
      countInput.min = String(options.itemCount.min);
      countInput.max = String(options.itemCount.max);
      countInput.value = String(draft.itemCount);
    }
    continueButton.disabled = busy || !canContinue(draft);
  }

  function buildChoices(loaded: SetupOptions): void {
    levelList.replaceChildren();
    levelInputs.clear();
    for (const level of loaded.levels) {
      const input = createElement("input", { type: "radio", name: "level", value: level.id });
      input.addEventListener("change", () => {
        if (draft !== null) {
          draft = selectLevel(draft, level.id);
          sync();
        }
      });
      levelInputs.set(level.id, input);
      levelList.append(labelWith(input, level.name));
    }

    itemTypeList.replaceChildren();
    itemTypeInputs.clear();
    for (const itemType of loaded.itemTypes) {
      const input = createElement("input", { type: "checkbox", value: itemType.id });
      input.addEventListener("change", () => {
        if (draft !== null) {
          draft = toggleItemType(draft, itemType.id);
          sync();
        }
      });
      itemTypeInputs.set(itemType.id, input);
      itemTypeList.append(labelWith(input, itemType.name));
    }
  }

  function labelWith(input: HTMLInputElement, text: string): HTMLLabelElement {
    const label = createElement("label");
    label.append(input, text);
    return label;
  }

  countInput.addEventListener("change", () => {
    if (draft === null || options === null || countInput.value === "") {
      sync();
      return;
    }
    draft = setItemCount(draft, Number(countInput.value), options.itemCount);
    sync();
  });

  continueButton.addEventListener("click", () => {
    if (busy || draft === null || options === null || !canContinue(draft)) {
      return;
    }
    void submit(draft, options);
  });

  async function submit(current: SetupDraft, loaded: SetupOptions): Promise<void> {
    busy = true;
    errorText = "";
    sync();
    try {
      const outcome = await api.createRoom(toRoomCreateRequest(current));
      if (outcome.ok) {
        busy = false;
        onRoomCreated({ roomCode: outcome.roomCode, settings: outcome.settings }, loaded);
        return;
      }
      errorText = errorTextFor(outcome);
    } catch {
      errorText = CREATE_FAILED_TEXT;
    }
    busy = false;
    sync();
  }

  async function load(): Promise<void> {
    try {
      const loaded = await api.getOptions();
      options = loaded;
      draft = createDraft(loaded);
      buildChoices(loaded);
      statusText = "";
      errorText = "";
    } catch {
      statusText = "";
      errorText = LOAD_FAILED_TEXT;
    }
    sync();
  }

  sync();
  void load();
}
