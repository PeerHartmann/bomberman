// In-memory room map. A room exists only after a valid room.create. There is no persistence.
import { randomInt } from "node:crypto";
import type { Connection } from "./handler.js";
import type { PlayerInput } from "./input.js";
import type { Player, Slot } from "./lobby.js";
import type { RoomSettings } from "./settings.js";

export interface Room {
  readonly roomCode: string;
  readonly settings: RoomSettings;
  // Players in slot order, at most MAX_PLAYERS. Disconnected players stay in the list.
  readonly players: Player[];
  // Session token to slot. Never part of the API.
  readonly sessions: Map<string, Slot>;
  // Input buffer per slot.
  readonly inputs: Map<Slot, PlayerInput>;
  // Runtime only: the current controller connection per slot.
  readonly connections: Map<Slot, Connection>;
}

export interface RoomStoreOptions {
  // Produces candidate room codes. Defaults to four random digits. Injected in tests.
  readonly generateCode?: () => string;
  readonly maxAttempts?: number;
}

const MAX_CODE_ATTEMPTS = 100;

function randomRoomCode(): string {
  return String(randomInt(1000, 10000));
}

export class RoomStore {
  private readonly rooms = new Map<string, Room>();
  private readonly generateCode: () => string;
  private readonly maxAttempts: number;

  constructor(options: RoomStoreOptions = {}) {
    this.generateCode = options.generateCode ?? randomRoomCode;
    this.maxAttempts = options.maxAttempts ?? MAX_CODE_ATTEMPTS;
  }

  get size(): number {
    return this.rooms.size;
  }

  get(roomCode: string): Room | undefined {
    return this.rooms.get(roomCode);
  }

  create(settings: RoomSettings): Room {
    for (let attempt = 0; attempt < this.maxAttempts; attempt += 1) {
      const roomCode = this.generateCode();
      if (!this.rooms.has(roomCode)) {
        const room: Room = {
          roomCode,
          settings,
          players: [],
          sessions: new Map(),
          inputs: new Map(),
          connections: new Map(),
        };
        this.rooms.set(roomCode, room);
        return room;
      }
    }
    throw new Error("No free room code available");
  }
}
