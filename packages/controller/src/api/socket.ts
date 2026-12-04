// WebSocket connector. The address is /ws on the host the page was loaded from.
import { parseServerMessage } from "./parse";
import type { Connect } from "./types";

export function buildSocketUrl(pageAddress: string): string {
  const url = new URL("/ws", pageAddress);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

export function createConnector(url: string): Connect {
  return (handlers) => {
    const socket = new WebSocket(url);
    socket.addEventListener("open", () => handlers.onOpen());
    socket.addEventListener("message", (event: MessageEvent) => {
      const message = typeof event.data === "string" ? parseServerMessage(event.data) : null;
      if (message !== null) {
        handlers.onMessage(message);
      }
    });
    socket.addEventListener("error", () => handlers.onError());
    socket.addEventListener("close", () => handlers.onClose());
    return {
      send: (message) => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify(message));
        }
      },
      close: () => socket.close(),
    };
  };
}
