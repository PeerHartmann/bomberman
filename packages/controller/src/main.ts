// Controller entry point: reads the room code from the hash, wires the browser to the logic and mounts the view.
import { buildSocketUrl, createConnector } from "./api/socket";
import { createController } from "./logic/controller";
import { parseRoomCode } from "./logic/room-code";
import { browserStorage } from "./logic/session";
import { mountController } from "./ui/controller-view";

const root = document.getElementById("app");
if (root === null) {
  throw new Error("Missing #app element");
}

const wakeLockApi = (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<unknown> } }).wakeLock;
const storage = browserStorage();

const controller = createController({
  roomCode: parseRoomCode(window.location.hash),
  ...(storage !== undefined ? { storage } : {}),
  connect: createConnector(buildSocketUrl(window.location.href)),
  visibility: {
    subscribe(listener) {
      const handler = (): void => listener(document.visibilityState === "visible" ? "visible" : "hidden");
      document.addEventListener("visibilitychange", handler);
      return () => document.removeEventListener("visibilitychange", handler);
    },
  },
  ...(wakeLockApi !== undefined ? { wakeLock: { request: () => wakeLockApi.request("screen") } } : {}),
});

mountController(root, controller);
controller.start();
