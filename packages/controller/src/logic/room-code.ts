// Room code from the URL hash: exactly four digits, e.g. "#4711". Anything else gives null.
const PATTERN = /^#(\d{4})$/;

export function parseRoomCode(hash: string): string | null {
  return PATTERN.exec(hash)?.[1] ?? null;
}
