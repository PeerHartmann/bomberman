// WebSocket server of the backend. Wires one socket per connection to the transport-independent backend.
// Replies go back on the same socket. Lobby updates go to the display socket of the room.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import { createBackend, type Connection, type LobbyUpdate, type RoomStoreOptions, type ServerMessage, type SetupCatalog } from "./index.js";
import { createStaticFiles, requestPathOf, type StaticFiles } from "./static-files.js";

export interface ServerOptions {
  readonly catalog: SetupCatalog;
  readonly rooms?: RoomStoreOptions;
  // Port 0 picks a free port. The real port is reported in the returned url.
  readonly port: number;
  // Interface to listen on. Default: all interfaces, so phones on the same network can reach the server.
  readonly host?: string;
  // Directory with the game page. Unset: no page is served (development with Vite).
  readonly gameDistDir?: string;
  // Directory with the controller page, served under /controller/. Unset: /controller/ gives 404.
  readonly controllerDistDir?: string;
}

export interface RunningServer {
  readonly url: string;
  close(): Promise<void>;
}

const WS_PATH = "/ws";
const HEALTH_PATH = "/health";
const HEALTH_BODY = JSON.stringify({ service: "bomberman", status: "ok" });
const JSON_CONTENT_TYPE = "application/json; charset=utf-8";
const CONTROLLER_PREFIX = "/controller/";
const READ_ONLY_METHODS = ["GET", "HEAD"];

// Writes a complete response. HEAD gets the headers only.
function send(
  request: IncomingMessage,
  response: ServerResponse,
  status: number,
  contentType?: string,
  body?: Buffer | string,
): void {
  const headers: Record<string, string | number> = {};
  if (contentType !== undefined) {
    headers["Content-Type"] = contentType;
  }
  if (body !== undefined) {
    headers["Content-Length"] = Buffer.byteLength(body);
  }
  response.writeHead(status, headers);
  response.end(request.method === "HEAD" || body === undefined ? undefined : body);
}

// /health and the game page: GET and HEAD only. Other methods on these paths get 405, everything else 404.
async function handleHttp(
  request: IncomingMessage,
  response: ServerResponse,
  files: StaticFiles | undefined,
  controllerFiles: StaticFiles | undefined,
): Promise<void> {
  const method = request.method ?? "";
  const path = requestPathOf(request.url);
  try {
    if (path === HEALTH_PATH) {
      if (!READ_ONLY_METHODS.includes(method)) {
        response.setHeader("Allow", READ_ONLY_METHODS.join(", "));
        send(request, response, 405);
        return;
      }
      send(request, response, 200, JSON_CONTENT_TYPE, HEALTH_BODY);
      return;
    }
    const isController = path.startsWith(CONTROLLER_PREFIX);
    const source = isController ? controllerFiles : files;
    // Under /controller/ only the controller directory is used, with the prefix removed.
    // An encoded slash never names a file below the controller directory.
    const forbidden = isController && /%2f/i.test(path);
    const file =
      source === undefined || forbidden
        ? undefined
        : await source.find(isController ? `/${path.slice(CONTROLLER_PREFIX.length)}` : path);
    if (file === undefined) {
      send(request, response, 404);
      return;
    }
    if (!READ_ONLY_METHODS.includes(method)) {
      response.setHeader("Allow", READ_ONLY_METHODS.join(", "));
      send(request, response, 405);
      return;
    }
    send(request, response, 200, file.contentType, file.body);
  } catch {
    send(request, response, 500);
  }
}

function rawToText(data: RawData): string {
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString("utf8");
  }
  return data.toString("utf8");
}

// Starts the HTTP server: /health, the game page (only with gameDistDir) and the WebSocket endpoint at /ws.
export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const backend = createBackend({ catalog: options.catalog, rooms: options.rooms });
  const files = options.gameDistDir === undefined ? undefined : createStaticFiles(options.gameDistDir);
  const controllerFiles =
    options.controllerDistDir === undefined ? undefined : createStaticFiles(options.controllerDistDir);
  // Socket per connection, to reach a replaced connection.
  const sockets = new Map<Connection, WebSocket>();
  // Display socket per room. Set when the display creates the room, removed when it closes.
  const displays = new Map<string, WebSocket>();

  const http = createServer((request, response) => {
    void handleHttp(request, response, files, controllerFiles);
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
    sockets.set(connection, socket);

    socket.on("message", (data: RawData) => {
      const result = backend.handle(rawToText(data), connection);
      if (result.reply !== undefined) {
        sendTo(socket, result.reply);
      }
      if (result.replaced !== undefined) {
        sendTo(sockets.get(result.replaced), { type: "error", code: "session.replaced" });
      }
      if (connection.role?.kind === "display") {
        displays.set(connection.role.roomCode, socket);
      }
      notifyDisplay(result.lobbyUpdate);
    });

    socket.on("close", () => {
      sockets.delete(connection);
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
