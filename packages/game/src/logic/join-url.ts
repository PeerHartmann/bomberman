// QR target of the lobby: the controller page with the room code in the hash (story 02, AK2).
// Pure function, no DOM. The origin is the address under which the display was opened, so phones
// reach the same host (LAN address or tunnel).
export function buildJoinUrl(origin: string, roomCode: string): string {
  return `${origin.replace(/\/+$/, "")}/controller/#${roomCode}`;
}
