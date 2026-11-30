// Spec 05, AK6 (architecture, A3): the backend sources import only relative modules, ws and node:*.
// No import from game, controller or workflow.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "src");

function listTypeScriptFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      files.push(...listTypeScriptFiles(path));
    } else if (path.endsWith(".ts")) {
      files.push(path);
    }
  }
  return files;
}

// Module specifiers from import, export ... from and dynamic import().
function specifiersOf(code: string): string[] {
  const pattern = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
  return [...code.matchAll(pattern)].map((match) => match[1] ?? "");
}

function isAllowed(specifier: string): boolean {
  return specifier.startsWith("./") || specifier.startsWith("../") || specifier === "ws" || specifier.startsWith("node:");
}

describe("A3: Quellen des Backends importieren nur relative Module, ws und node:*", () => {
  it("enthält Quellcode unter packages/backend/src", () => {
    expect(listTypeScriptFiles(SRC_DIR).length).toBeGreaterThan(0);
  });

  it("importiert nichts aus game, controller oder workflow und keine weiteren Pakete", () => {
    const violations: string[] = [];
    for (const file of listTypeScriptFiles(SRC_DIR)) {
      for (const specifier of specifiersOf(readFileSync(file, "utf8"))) {
        if (!isAllowed(specifier)) {
          violations.push(`${file.slice(SRC_DIR.length + 1)} -> ${specifier}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
