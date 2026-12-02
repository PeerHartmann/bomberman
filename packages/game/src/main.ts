// Display entry point. Opens the WebSocket to the backend and shows the setup screen first.
import { SocketSetupApi } from "./api/socket-api";
import { buildSocketUrl } from "./logic/socket-url";
import { mountLobbyScreen } from "./ui/lobby-screen";
import { renderQrDataUrl } from "./ui/qr";
import { mountSetupScreen } from "./ui/setup-screen";

function startDisplay(root: HTMLElement): void {
  const api = new SocketSetupApi(new WebSocket(buildSocketUrl(window.location.href)));
  mountSetupScreen(root, api, (room, options) => {
    // The lobby gets the address of this display for the QR code and the lobby updates of the socket.
    mountLobbyScreen(root, room, options, {
      origin: window.location.origin,
      renderQr: renderQrDataUrl,
      lobbyUpdates: (listener) => api.onLobbyUpdated(listener),
    });
  });
}

const root = document.getElementById("app");
if (root === null) {
  throw new Error("Missing #app element");
}
startDisplay(root);
