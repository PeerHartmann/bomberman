// Session storage in localStorage. Errors on access never crash the page: the controller then works without storage.
export interface Session {
  readonly roomCode: string;
  readonly token: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SESSION_KEY = "bomberman.session";

export function loadSession(storage: StorageLike): Session | null {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (raw === null) {
      return null;
    }
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) {
      return null;
    }
    const { roomCode, token } = value as Record<string, unknown>;
    return typeof roomCode === "string" && typeof token === "string" && token !== "" ? { roomCode, token } : null;
  } catch {
    return null;
  }
}

export function saveSession(storage: StorageLike, session: Session): void {
  try {
    storage.setItem(SESSION_KEY, JSON.stringify({ roomCode: session.roomCode, token: session.token }));
  } catch {
    // Without storage the join works, only the automatic rejoin after a reload is lost.
  }
}

export function clearSession(storage: StorageLike): void {
  try {
    storage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear.
  }
}

// The browser storage, or undefined if the browser denies access to it.
export function browserStorage(): StorageLike | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
