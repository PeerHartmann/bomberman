// WebSocket server of the backend. Wires one socket per connection to the transport-independent backend.
// Replies go back on the same socket. Lobby updates go to the display socket of the room.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import { createBackend, type Connection, type LobbyUpdate, type RoomStoreOptions, type ServerMessage, type SetupCatalog } from "./index.js";

export interface ServerOptions {
  readonly catalog: SetupCatalog;
  readonly rooms?: RoomStoreOptions;
  // Port 0 picks a free port. The real port is reported in the returned url.
  readonly port: number;
  // Interface to listen on. Default: all interfaces, so phones on the same network can reach the server.
  readonly host?: string;
}

export interface RunningServer {
  readonly url: string;
  close(): Promise<void>;
}

const WS_PATH = "/ws";

function rawToText(data: RawData): string {
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString("utf8");
  }
  return data.toString("utf8");
}

// Starts the HTTP server with the WebSocket endpoint at /ws. Other HTTP requests get 404.
export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const backend = createBackend({ catalog: options.catalog, rooms: options.rooms });
  // Display socket per room. Set when the display creates the room, removed when it closes.
  const displays = new Map<string, WebSocket>();

  const http = createServer((_request, response) => {
    response.writeHead(404).end();
  });
  const wss = new WebSocketServer({ server: http, path: WS_PATH });

  const sendTo = (socket: WebSocket | undefined, message: ServerMessage): void => {
    if (socket !== undefined && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  };

  const notifyDisplay = (update: LobbyUpdate | undefined): void => {
    if (update !== undefined) {
      sendTo(displays.get(update.roomCode), update.message);
    }
  };

  wss.on("connection", (socket: WebSocket) => {
    const connection: Connection = { role: null };

    socket.on("message", (data: RawData) => {
      const result = backend.handle(rawToText(data), connection);
      sendTo(socket, result.reply);
      if (connection.role?.kind === "display") {
        displays.set(connection.role.roomCode, socket);
      }
      notifyDisplay(result.lobbyUpdate);
    });

    socket.on("close", () => {
      if (connection.role?.kind === "display" && displays.get(connection.role.roomCode) === socket) {
        displays.delete(connection.role.roomCode);
      }
      notifyDisplay(backend.disconnect(connection));
    });
  });

  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(options.port, options.host, () => {
      http.off("error", reject);
      resolve();
    });
  });
  const { port } = http.address() as AddressInfo;

  return {
    url: `ws://127.0.0.1:${port}${WS_PATH}`,
    async close() {
      for (const client of wss.clients) {
        client.terminate();
      }
      wss.close();
      const closed = new Promise<void>((resolve) => {
        http.close(() => resolve());
      });
      http.closeAllConnections();
      await closed;
    },
  };
}
