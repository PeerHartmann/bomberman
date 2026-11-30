// Spec 05, AK6 (architecture, A4): socket-url.ts has no DOM access and imports only the standard library.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SOCKET_URL_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "..", "src", "logic", "socket-url.ts");

// Removes block and line comments, so words in comments do not count as code.
function withoutComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

function importSpecifiers(code: string): string[] {
  const pattern = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
  return [...code.matchAll(pattern)].map((match) => match[1] ?? "");
}

describe("A4: socket-url.ts ist rein und ohne DOM", () => {
  it("findet die Datei src/logic/socket-url.ts (sonst ist die Prüfung ohne Gegenstand)", () => {
    expect(existsSync(SOCKET_URL_FILE), "src/logic/socket-url.ts fehlt").toBe(true);
  });

  it("greift nicht auf das DOM zu", () => {
    const code = withoutComments(readFileSync(SOCKET_URL_FILE, "utf8"));
    expect(code).not.toMatch(/\b(document|window|HTMLElement|localStorage|sessionStorage)\b/);
  });

  it("importiert nur Module der Standardbibliothek (node:*)", () => {
    const code = withoutComments(readFileSync(SOCKET_URL_FILE, "utf8"));
    const foreign = importSpecifiers(code).filter((specifier) => !specifier.startsWith("node:"));
    expect(foreign).toEqual([]);
  });
});
