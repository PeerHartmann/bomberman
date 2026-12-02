// WebSocket address of the backend, derived from the address the display page was loaded from (spec 05, section 2).
// Pure function, no DOM: the caller passes the page address, so the same address also works on another host.
export function buildSocketUrl(pageAddress: string): string {
  const url = new URL("/ws", pageAddress);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}
