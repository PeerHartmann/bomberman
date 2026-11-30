// Lobby view after a successful setup. Minimal for story 01: shows the room code and the settings it received.
// The QR code and the player list belong to story 02.
import type { SetupOptions } from "../api/types";
import type { CreatedRoom } from "./setup-screen";

function nameOf(options: SetupOptions, levelId: string): string {
  return options.levels.find((level) => level.id === levelId)?.name ?? levelId;
}

function itemTypeNames(options: SetupOptions, itemTypeIds: readonly string[]): string {
  if (itemTypeIds.length === 0) {
    return "keine";
  }
  return itemTypeIds
    .map((id) => options.itemTypes.find((itemType) => itemType.id === id)?.name ?? id)
    .join(", ");
}

// Replaces the container content with the lobby. Values are set as text, never as HTML.
export function mountLobbyScreen(container: HTMLElement, room: CreatedRoom, options: SetupOptions): void {
  const section = document.createElement("section");
  section.className = "lobby";
  section.setAttribute("aria-labelledby", "lobby-title");

  const title = document.createElement("h1");
  title.id = "lobby-title";
  title.textContent = "Lobby";

  const code = document.createElement("p");
  code.className = "room-code";
  code.textContent = `Raumcode: ${room.roomCode}`;

  const settings = document.createElement("dl");
  settings.className = "settings";
  const entries: [string, string][] = [
    ["Level", nameOf(options, room.settings.levelId)],
    ["Items", String(room.settings.itemCount)],
    ["Item-Arten", itemTypeNames(options, room.settings.itemTypeIds)],
  ];
  for (const [term, value] of entries) {
    const dt = document.createElement("dt");
    dt.textContent = term;
    const dd = document.createElement("dd");
    dd.textContent = value;
    settings.append(dt, dd);
  }

  section.append(title, code, settings);
  container.replaceChildren(section);
}
