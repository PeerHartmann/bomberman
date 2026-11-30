// Lobby view (story 02): QR code with the room code, the settings of the room and the joined players.
// It renders what the backend sends. It holds no player rules and no color list.
import type { RoomSettings, SetupOptions } from "../api/types";
import { buildJoinUrl } from "../logic/join-url";
import { createElement } from "./dom";
import type { CreatedRoom } from "./setup-screen";

// The view needs only these fields of a player. The color id is not used for display.
export interface LobbyPlayerView {
  readonly slot: number;
  readonly name: string;
  readonly color: { readonly name: string; readonly hex: string };
  readonly connected: boolean;
}

export type LobbyListener = (players: readonly LobbyPlayerView[]) => void;

export interface LobbyDependencies {
  // Address of the display. The controller page is reached under the same address.
  readonly origin: string;
  // Turns the join URL into an image source. Injected, so the view does not depend on the QR library.
  readonly renderQr: (joinUrl: string) => Promise<string>;
  // Subscribes to lobby updates. Returns the unsubscribe function.
  readonly lobbyUpdates: (listener: LobbyListener) => () => void;
}

const QR_PENDING_TEXT = "QR-Code wird erzeugt …";
const QR_FAILED_TEXT = "QR-Code konnte nicht erzeugt werden. Der Raumcode reicht zum Beitritt.";
const NO_PLAYERS_TEXT = "Noch keine Spieler beigetreten.";
const DISCONNECTED_TEXT = "getrennt";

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

function buildSettingsList(options: SetupOptions, settings: RoomSettings): HTMLElement {
  const list = createElement("dl", { class: "settings" });
  const entries: [string, string][] = [
    ["Level", nameOf(options, settings.levelId)],
    ["Anzahl der Items", String(settings.itemCount)],
    ["Item-Arten", itemTypeNames(options, settings.itemTypeIds)],
  ];
  for (const [term, value] of entries) {
    list.append(createElement("dt", {}, term), createElement("dd", {}, value));
  }
  return list;
}

function playerItem(player: LobbyPlayerView): HTMLLIElement {
  const item = createElement("li", { class: "player" });
  const marker = createElement("span", { class: "color-marker", "aria-hidden": "true" });
  marker.style.backgroundColor = player.color.hex;
  item.append(marker, createElement("span", { class: "player-name" }, player.name), " ");
  item.append(createElement("span", { class: "player-color" }, player.color.name));
  if (!player.connected) {
    item.append(" ", createElement("span", { class: "player-status" }, DISCONNECTED_TEXT));
  }
  return item;
}

function renderPlayers(list: HTMLUListElement, empty: HTMLElement, players: readonly LobbyPlayerView[]): void {
  list.replaceChildren(...players.map(playerItem));
  empty.hidden = players.length > 0;
}

// Mounts the lobby into the container. The section is built once; later updates only change the player list,
// so the element stays the same. Returns the function that stops listening to lobby updates.
export function mountLobbyScreen(
  container: HTMLElement,
  room: CreatedRoom,
  options: SetupOptions,
  dependencies: LobbyDependencies,
): () => void {
  const section = createElement("section", { class: "lobby", "aria-labelledby": "lobby-title" });
  const title = createElement("h1", { id: "lobby-title" }, "Lobby");

  const qrImage = createElement("img", { class: "qr", alt: "QR-Code zum Beitritt per Handy" });
  qrImage.hidden = true;
  const qrStatus = createElement("p", { class: "qr-status", role: "status" }, QR_PENDING_TEXT);
  const code = createElement("p", { class: "room-code" }, "Raumcode ");
  code.append(createElement("strong", {}, room.roomCode));
  const join = createElement("figure", { class: "join" });
  join.append(qrImage, qrStatus, code);

  const playersTitle = createElement("h2", {}, "Spieler");
  const playerList = createElement("ul", { class: "players" });
  const noPlayers = createElement("p", { class: "players-empty" }, NO_PLAYERS_TEXT);

  section.append(title, join, buildSettingsList(options, room.settings), playersTitle, playerList, noPlayers);
  container.replaceChildren(section);

  renderPlayers(playerList, noPlayers, []);
  const unsubscribe = dependencies.lobbyUpdates((players) => renderPlayers(playerList, noPlayers, players));

  const joinUrl = buildJoinUrl(dependencies.origin, room.roomCode);
  Promise.resolve()
    .then(() => dependencies.renderQr(joinUrl))
    .then(
      (dataUrl) => {
        qrImage.src = dataUrl;
        qrImage.hidden = false;
        qrStatus.textContent = "";
      },
      () => {
        qrImage.hidden = true;
        qrStatus.textContent = QR_FAILED_TEXT;
      },
    );

  return unsubscribe;
}
