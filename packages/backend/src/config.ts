// Backend configuration. Only environment variables, no file (spec 05, section 4.4).
// Pure function: the caller passes the environment, so tests need no process state.

export type Env = Readonly<Record<string, string | undefined>>;

export interface BackendConfig {
  readonly port: number;
  readonly host: string;
  // Directory with the built game page. Unset: only /health and /ws are served.
  readonly gameDistDir?: string;
  // Directory with the built controller page, served under /controller/. Unset: not served.
  readonly controllerDistDir?: string;
}

const DEFAULT_PORT = 8080;
const DEFAULT_HOST = "0.0.0.0";
const MAX_PORT = 65535;

// Throws an Error that names the variable when the value is not a whole number from 1 to 65535.
function parsePort(value: string | undefined): number {
  if (value === undefined) {
    return DEFAULT_PORT;
  }
  const port = /^\d+$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new Error(`PORT muss eine ganze Zahl von 1 bis ${MAX_PORT} sein, erhalten: "${value}"`);
  }
  return port;
}

// Empty values count as unset for HOST and GAME_DIST_DIR.
function nonEmpty(value: string | undefined): string | undefined {
  return value === undefined || value === "" ? undefined : value;
}

export function parseConfig(env: Env): BackendConfig {
  const gameDistDir = nonEmpty(env["GAME_DIST_DIR"]);
  const controllerDistDir = nonEmpty(env["CONTROLLER_DIST_DIR"]);
  return {
    port: parsePort(env["PORT"]),
    host: nonEmpty(env["HOST"]) ?? DEFAULT_HOST,
    ...(gameDistDir !== undefined ? { gameDistDir } : {}),
    ...(controllerDistDir !== undefined ? { controllerDistDir } : {}),
  };
}
