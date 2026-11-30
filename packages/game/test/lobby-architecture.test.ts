// Architecture checks for the lobby in the game package (spec 02, section 6, A3 to A5).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const GAME_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = join(GAME_ROOT, "src");
const LOBBY_FILE = join(SRC_DIR, "ui", "lobby-screen.ts");
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".mts", ".cts"];

function listSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      files.push(...listSourceFiles(fullPath));
    } else if (SOURCE_EXTENSIONS.some((ext) => fullPath.endsWith(ext))) {
      files.push(fullPath);
    }
  }
  return files;
}

// Module specifiers of static imports and dynamic import() calls.
function importedModules(code: string): string[] {
  const pattern = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
  return [...code.matchAll(pattern)].map((match) => match[1] as string);
}

function readPackageManifest(): Record<string, unknown> {
  return JSON.parse(readFileSync(join(GAME_ROOT, "package.json"), "utf8")) as Record<string, unknown>;
}

describe("A3: Lobby-Code enthält keine Level-, Item- oder Farblisten", () => {
  it("enthält keinen festen Hex-Farbwert und keine festen Katalog-IDs", () => {
    const code = readFileSync(LOBBY_FILE, "utf8");
    expect(code).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(code).not.toMatch(/["'`](lvl-|item-)/);
  });
});

describe("A4: QR-Bibliothek liegt nur im Game-Paket und wird nur in ui/ importiert", () => {
  it("führt qrcode als Abhängigkeit des Game-Pakets", () => {
    const manifest = readPackageManifest();
    const dependencies = (manifest["dependencies"] ?? {}) as Record<string, string>;
    expect(Object.keys(dependencies)).toContain("qrcode");
  });

  it("importiert qrcode nur aus src/ui/, nicht aus src/logic/ oder src/api/", () => {
    const offending: string[] = [];
    for (const file of listSourceFiles(SRC_DIR)) {
      const isUi = file.startsWith(join(SRC_DIR, "ui") + "/");
      const importsQr = importedModules(readFileSync(file, "utf8")).some((specifier) => specifier.startsWith("qrcode"));
      if (importsQr && !isUi) {
        offending.push(file.slice(GAME_ROOT.length + 1));
      }
    }
    expect(offending).toEqual([]);
  });
});

describe("A5: Kein Beitritt und keine Kapazitätsprüfung im Game-Paket", () => {
  it("sendet nirgends room.join und prüft die Maximalzahl nicht selbst", () => {
    const offending: string[] = [];
    for (const file of listSourceFiles(SRC_DIR)) {
      const code = readFileSync(file, "utf8");
      if (code.includes("room.join") || code.includes("MAX_PLAYERS") || code.includes("room.full")) {
        offending.push(file.slice(GAME_ROOT.length + 1));
      }
    }
    expect(offending).toEqual([]);
  });
});
