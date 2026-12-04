// Lobby rules (story 02): slots, colors, name check and capacity. Pure functions over the room data.
// The backend is the only place where these rules are enforced.
import type { Room } from "./rooms.js";

export const MAX_PLAYERS = 4;
export const NAME_MAX_LENGTH = 20;

export type Slot = 0 | 1 | 2 | 3;

export interface PlayerColor {
  readonly id: "red" | "blue" | "green" | "yellow";
  readonly name: string;
  readonly hex: string;
}

export interface Player {
  readonly slot: Slot;
  readonly name: string;
  readonly color: PlayerColor;
  readonly connected: boolean;
}

const SLOTS: readonly Slot[] = [0, 1, 2, 3];

// Fixed color catalog in slot order. The values are product values; change them only here.
const PLAYER_COLORS: readonly [PlayerColor, PlayerColor, PlayerColor, PlayerColor] = [
  { id: "red", name: "Rot", hex: "#E53935" },
  { id: "blue", name: "Blau", hex: "#1E88E5" },
  { id: "green", name: "Grün", hex: "#43A047" },
  { id: "yellow", name: "Gelb", hex: "#FDD835" },
];

// Trims the name and checks its length (1 to 20 characters). Returns null if the name is not allowed.
export function normalizePlayerName(raw: string): string | null {
  const name = raw.trim();
  const length = Array.from(name).length;
  return length >= 1 && length <= NAME_MAX_LENGTH ? name : null;
}

// Adds a player on the lowest free slot. Returns null if all slots are taken. Disconnected players keep their slot.
export function addPlayer(room: Room, name: string): Player | null {
  if (room.players.length >= MAX_PLAYERS) {
    return null;
  }
  const taken = new Set(room.players.map((player) => player.slot));
  const slot = SLOTS.find((candidate) => !taken.has(candidate));
  if (slot === undefined) {
    return null;
  }
  const player: Player = { slot, name, color: PLAYER_COLORS[slot], connected: true };
  room.players.push(player);
  room.players.sort((a, b) => a.slot - b.slot);
  return player;
}

// Marks the player on this slot as disconnected. The entry stays in the list and keeps its slot.
export function markDisconnected(room: Room, slot: Slot): void {
  const index = room.players.findIndex((player) => player.slot === slot);
  if (index >= 0) {
    const player = room.players[index] as Player;
    room.players[index] = { ...player, connected: false };
  }
}

// Snapshot for the display: all players sorted by slot.
export function lobbySnapshot(room: Room): Player[] {
  return [...room.players].sort((a, b) => a.slot - b.slot);
}

// Marks the player on this slot as connected again.
export function markConnected(room: Room, slot: Slot): Player | undefined {
  const index = room.players.findIndex((player) => player.slot === slot);
  if (index < 0) {
    return undefined;
  }
  const player: Player = { ...(room.players[index] as Player), connected: true };
  room.players[index] = player;
  return player;
}
