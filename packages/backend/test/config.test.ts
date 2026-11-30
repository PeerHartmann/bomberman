// Spec 05, AK6 (unit, U6.1 and U6.2): the backend configuration comes from environment variables only.
// The configuration module is not named in the spec. It is assumed to be src/config.ts with parseConfig(env).
import { describe, expect, it } from "vitest";

const CONFIG_SOURCE = "../src/config.js";

type Env = Record<string, string | undefined>;

interface Config {
  readonly port: number;
  readonly host: string;
  readonly gameDistDir?: string;
}

// A missing module fails the test with a plain message instead of an import error.
async function loadParseConfig(): Promise<(env: Env) => Config> {
  try {
    const module = (await import(CONFIG_SOURCE)) as { parseConfig: (env: Env) => Config };
    return module.parseConfig;
  } catch (cause) {
    throw new Error(`src/config.ts mit der Funktion parseConfig fehlt (${String(cause)})`);
  }
}

describe("AK6: Konfiguration des Backends", () => {
  it("U6.1: ohne Variablen gelten PORT 8080, HOST 0.0.0.0 und keine GAME_DIST_DIR", async () => {
    const parseConfig = await loadParseConfig();
    const config = parseConfig({});
    expect(config.port).toBe(8080);
    expect(config.host).toBe("0.0.0.0");
    expect(config.gameDistDir).toBeUndefined();
  });

  it("U6.2: ungültiges PORT (abc, 0, 65536) bricht mit einem Hinweis auf PORT ab", async () => {
    const parseConfig = await loadParseConfig();
    for (const value of ["abc", "0", "65536"]) {
      expect(() => parseConfig({ PORT: value }), `PORT=${value}`).toThrow(/PORT/);
    }
  });
});
