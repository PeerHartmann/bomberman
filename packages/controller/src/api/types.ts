// The controller's own view of the backend API (anti-corruption layer). No import from other packages.
export type Direction = "up" | "down" | "left" | "right";

export interface PlayerColor {
  readonly id: string;
  readonly name: string;
  readonly hex: string;
}

// Type tag of the join confirmation (incoming).
export const ROOM_JOINED = "room.joined";

export type ServerMessage =
  | {
      readonly type: typeof ROOM_JOINED;
      readonly slot: number;
      readonly name: string;
      readonly color: PlayerColor;
      readonly token: string;
    }
  | { readonly type: "error"; readonly code: string };

export type ClientMessage =
  | { readonly type: "room.join"; readonly roomCode: string; readonly name: string }
  | { readonly type: "room.join"; readonly roomCode: string; readonly token: string }
  | { readonly type: "input.dir"; readonly dir: Direction | null }
  | { readonly type: "input.bomb" };

export interface ConnectionHandlers {
  onOpen(): void;
  onMessage(message: ServerMessage): void;
  onClose(): void;
  onError(): void;
}

export interface Connection {
  send(message: ClientMessage): void;
  close(): void;
}

export type Connect = (handlers: ConnectionHandlers) => Connection;
