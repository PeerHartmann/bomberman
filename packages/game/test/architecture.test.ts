// Architecture checks for the game package (spec 01, section 6, A1).
// The game package must not import from backend, controller or workflow.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const GAME_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = join(GAME_ROOT, "src");
const FORBIDDEN_PACKAGES = ["backend", "controller", "workflow"];
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".mts", ".cts"];

// Recursively lists source files below a directory. Returns [] if the directory does not exist.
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

// Collects module specifiers from import, export-from, dynamic import() and require().
function extractSpecifiers(code: string): string[] {
  const pattern = /\b(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g;
  const specifiers: string[] = [];
  for (const match of code.matchAll(pattern)) {
    specifiers.push(match[1]);
  }
  return specifiers;
}

// A specifier is forbidden if it names another package or escapes the game package root.
function isForbidden(file: string, specifier: string): boolean {
  const namesForbiddenPackage = FORBIDDEN_PACKAGES.some(
    (name) => specifier === `@bomberman/${name}` || specifier.startsWith(`@bomberman/${name}/`),
  );
  if (namesForbiddenPackage) {
    return true;
  }
  if (FORBIDDEN_PACKAGES.some((name) => specifier.includes(`packages/${name}`))) {
    return true;
  }
  if (specifier.startsWith(".")) {
    const target = resolve(dirname(file), specifier);
    return target !== GAME_ROOT && !target.startsWith(GAME_ROOT + sep);
  }
  return false;
}

describe("A1: Game-Paket importiert nichts aus anderen Paketen", () => {
  it("enthält Quellcode unter packages/game/src (sonst wäre die Importprüfung leer)", () => {
    const files = listSourceFiles(SRC_DIR);
    expect(
      files.length,
      "packages/game/src enthält keinen Quellcode. Der Einrichtungs-Screen fehlt noch.",
    ).toBeGreaterThan(0);
  });

  it("importiert nichts aus backend, controller oder workflow, auch nicht über relative Pfade", () => {
    const files = listSourceFiles(SRC_DIR);
    expect(
      files.length,
      "packages/game/src enthält keinen Quellcode, Importprüfung ohne Gegenstand.",
    ).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const code = readFileSync(file, "utf8");
      for (const specifier of extractSpecifiers(code)) {
        if (isForbidden(file, specifier)) {
          violations.push(`${file.slice(GAME_ROOT.length + 1)} -> ${specifier}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
