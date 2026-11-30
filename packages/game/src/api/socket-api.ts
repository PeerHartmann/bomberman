// WebSocket client for the setup API. Implements the SetupApi the UI depends on.
// Requests have no ids on the wire, so one request may be pending at a time.
import { parseServerMessage } from "./parse";
import type { Player, RoomCreateRequest, RoomSettings, ServerMessage, SettingsReason, SetupOptions } from "./types";

export type CreateRoomOutcome =
  | { readonly ok: true; readonly roomCode: string; readonly settings: RoomSettings }
  | { readonly ok: false; readonly kind: "settings-invalid"; readonly reasons: readonly SettingsReason[] }
  | { readonly ok: false; readonly kind: "message-invalid" };

// Rejections of getOptions and createRoom: connection lost, timeout or an unexpected reply.
export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiError";
  }
}

export interface SetupApi {
  getOptions(): Promise<SetupOptions>;
  createRoom(request: RoomCreateRequest): Promise<CreateRoomOutcome>;
}

interface PendingRequest {
  readonly accepts: (message: ServerMessage) => boolean;
  readonly settle: (message: ServerMessage) => void;
  readonly fail: (error: ApiError) => void;
}

const OPEN_READY_STATE = 1;
const DEFAULT_TIMEOUT_MS = 5000;

export type LobbyUpdateListener = (players: readonly Player[]) => void;

export class SocketSetupApi implements SetupApi {
  private pending: PendingRequest | null = null;
  private readonly opened: Promise<void>;
  private readonly lobbyListeners = new Set<LobbyUpdateListener>();

  constructor(
    private readonly socket: WebSocket,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ) {
    this.opened = new Promise<void>((resolve, reject) => {
      if (socket.readyState === OPEN_READY_STATE) {
        resolve();
        return;
      }
      socket.addEventListener("open", () => resolve(), { once: true });
      socket.addEventListener("close", () => reject(new ApiError("Verbindung nicht aufgebaut")), { once: true });
    });
    // Avoid an unhandled rejection if nobody awaits the connection yet.
    this.opened.catch(() => undefined);

    socket.addEventListener("message", (event: MessageEvent) => {
      const message = parseServerMessage(String(event.data));
      if (message === null) {
        return;
      }
      if (message.type === "lobby.updated") {
        for (const listener of this.lobbyListeners) {
          listener(message.players);
        }
        return;
      }
      if (this.pending !== null && this.pending.accepts(message)) {
        this.pending.settle(message);
      }
    });
    socket.addEventListener("close", () => {
      this.pending?.fail(new ApiError("Verbindung verloren"));
    });
  }

  async getOptions(): Promise<SetupOptions> {
    const reply = await this.request(
      { type: "setup.options.get" },
      (message) => message.type === "setup.options" || message.type === "error",
    );
    if (reply.type !== "setup.options") {
      throw new ApiError("Unerwartete Antwort auf setup.options.get");
    }
    return {
      levels: reply.levels,
      itemTypes: reply.itemTypes,
      itemCount: reply.itemCount,
      defaultItemTypeIds: reply.defaultItemTypeIds,
    };
  }

  async createRoom(request: RoomCreateRequest): Promise<CreateRoomOutcome> {
    const settings = {
      levelId: request.levelId,
      itemCount: request.itemCount,
      itemTypeIds: [...request.itemTypeIds],
    };
    const reply = await this.request(
      { type: "room.create", settings },
      (message) => message.type === "room.created" || message.type === "error",
    );
    if (reply.type === "room.created") {
      return { ok: true, roomCode: reply.roomCode, settings: reply.settings };
    }
    if (reply.type === "error" && reply.code === "settings.invalid") {
      return { ok: false, kind: "settings-invalid", reasons: reply.reasons };
    }
    if (reply.type === "error" && reply.code === "message.invalid") {
      return { ok: false, kind: "message-invalid" };
    }
    throw new ApiError("Unerwartete Antwort auf room.create");
  }

  // Subscribes to lobby.updated. Returns the unsubscribe function.
  onLobbyUpdated(listener: LobbyUpdateListener): () => void {
    this.lobbyListeners.add(listener);
    return () => {
      this.lobbyListeners.delete(listener);
    };
  }

  private async request(
    payload: object,
    accepts: (message: ServerMessage) => boolean,
  ): Promise<ServerMessage> {
    await this.opened;
    if (this.pending !== null) {
      throw new ApiError("Eine Anfrage läuft bereits");
    }

    return new Promise<ServerMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.finish();
        reject(new ApiError("Zeitüberschreitung"));
      }, this.timeoutMs);

      this.pending = {
        accepts,
        settle: (message) => {
          clearTimeout(timer);
          this.finish();
          resolve(message);
        },
        fail: (error) => {
          clearTimeout(timer);
          this.finish();
          reject(error);
        },
      };

      try {
        this.socket.send(JSON.stringify(payload));
      } catch {
        this.pending.fail(new ApiError("Senden fehlgeschlagen"));
      }
    });
  }

  private finish(): void {
    this.pending = null;
  }
}
