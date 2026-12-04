// Input buffer per slot (spec 04, section 5). Pure functions. The tick consumes the buffer from milestone 2 on.

export type Direction = "up" | "down" | "left" | "right";

export const DIRECTIONS: readonly Direction[] = ["up", "down", "left", "right"];
export const MAX_PENDING_BOMBS = 3;

export interface PlayerInput {
  readonly dir: Direction | null;
  readonly pendingBombs: number;
}

export function emptyInput(): PlayerInput {
  return { dir: null, pendingBombs: 0 };
}

export function isDirection(value: unknown): value is Direction {
  return typeof value === "string" && (DIRECTIONS as readonly string[]).includes(value);
}

export function setDirection(input: PlayerInput, dir: Direction | null): PlayerInput {
  return { ...input, dir };
}

// Further bombs beyond the limit are dropped.
export function addBomb(input: PlayerInput): PlayerInput {
  return { ...input, pendingBombs: Math.min(input.pendingBombs + 1, MAX_PENDING_BOMBS) };
}

export function resetDirection(input: PlayerInput): PlayerInput {
  return { ...input, dir: null };
}
