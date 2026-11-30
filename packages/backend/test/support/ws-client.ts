// WebSocket client for the process and integration tests of story 05 (spec 05, section 6).
// Only the wire protocol is used: JSON text frames in both directions.
import { WebSocket, type RawData } from "ws";

export type Frame = { readonly type: string; readonly [field: string]: unknown };

export interface WsClient {
  send(message: unknown): void;
  next(timeoutMs?: number): Promise<Frame>;
  close(): Promise<void>;
}

const DEFAULT_TIMEOUT_MS = 3000;

function textOf(data: RawData): string {
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString("utf8");
  }
  return data.toString("utf8");
}

// Opens a connection to the given ws:// address. Resolves once the connection is open.
export function connectWs(url: string): Promise<WsClient> {
  const socket = new WebSocket(url);
  const queue: Frame[] = [];
  let wake: (() => void) | undefined;

  socket.on("message", (data: RawData) => {
    queue.push(JSON.parse(textOf(data)) as Frame);
    wake?.();
  });
  // Errors are reported through the open promise and through next(), not as unhandled events.
  socket.on("error", () => undefined);

  const client: WsClient = {
    send(message) {
      socket.send(JSON.stringify(message));
    },
    async next(timeoutMs = DEFAULT_TIMEOUT_MS) {
      const deadline = Date.now() + timeoutMs;
      while (queue.length === 0) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          throw new Error(`keine Nachricht von ${url} innerhalb von ${timeoutMs} ms`);
        }
        await new Promise<void>((resolveWait) => {
          const timer = setTimeout(resolveWait, remaining);
          wake = () => {
            clearTimeout(timer);
            resolveWait();
          };
        });
        wake = undefined;
      }
      return queue.shift() as Frame;
    },
    close() {
      return new Promise<void>((resolveClose) => {
        if (socket.readyState === WebSocket.CLOSED) {
          resolveClose();
          return;
        }
        socket.once("close", () => resolveClose());
        socket.close();
      });
    },
  };

  return new Promise<WsClient>((resolveOpen, rejectOpen) => {
    socket.once("open", () => resolveOpen(client));
    socket.once("error", (error: Error) => rejectOpen(new Error(`Verbindung zu ${url} fehlgeschlagen: ${error.message}`)));
  });
}
