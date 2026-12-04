// Spec 04, architecture checks A1 to A5 for the controller package (static checks over the sources).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? listFiles(full) : /\.(ts|tsx|js|mjs)$/.test(full) ? [full] : [];
  });
}

function read(file: string): string {
  return readFileSync(file, "utf8");
}

function specifiers(code: string): string[] {
  return Array.from(code.matchAll(/\b(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g), (match) => match[1] as string);
}

const files = listFiles(SRC);
const layer = (name: string): string[] => files.filter((file) => file.startsWith(join(SRC, name) + "/"));

describe("Architektur des Controllers", () => {
  it("A1: vite.config.ts setzt base auf /controller/", () => {
    const config = join(ROOT, "vite.config.ts");
    expect(existsSync(config), "vite.config.ts fehlt").toBe(true);
    expect(read(config)).toMatch(/base:\s*["']\/controller\/["']/);
  });

  it("A2: die Schichten api, logic und ui existieren", () => {
    expect(layer("api").length).toBeGreaterThan(0);
    expect(layer("logic").length).toBeGreaterThan(0);
    expect(layer("ui").length).toBeGreaterThan(0);
  });

  it("A2: kein Import aus backend, game oder workflow und keine Pfade in andere Pakete", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      for (const specifier of specifiers(read(file))) {
        expect(specifier, file).not.toMatch(/@bomberman\/(backend|game|workflow)|packages\/(backend|game|workflow)/);
        expect(specifier, file).not.toMatch(/\.\.\/\.\.\/(backend|game|workflow)/);
      }
    }
  });

  it("A3: api importiert weder logic noch ui, logic importiert nicht ui", () => {
    expect(layer("api").length).toBeGreaterThan(0);
    for (const file of layer("api")) {
      expect(specifiers(read(file)).filter((s) => /\/(logic|ui)(\/|$)/.test(s)), file).toEqual([]);
    }
    for (const file of layer("logic")) {
      expect(specifiers(read(file)).filter((s) => /\/ui(\/|$)/.test(s)), file).toEqual([]);
    }
  });

  it("A3: ui verwendet weder WebSocket noch fetch, localStorage kommt nur im Sitzungsmodul vor", () => {
    expect(layer("ui").length).toBeGreaterThan(0);
    for (const file of layer("ui")) {
      expect(read(file), file).not.toMatch(/\bWebSocket\b|\bfetch\s*\(/);
    }
    for (const file of files) {
      const code = read(file);
      if (!file.startsWith(join(SRC, "api") + "/")) {
        expect(code, file).not.toMatch(/\bnew\s+WebSocket\b/);
      }
      if (!/logic\/session\.[a-z]+$/.test(file)) {
        expect(code, file).not.toContain("localStorage");
      }
    }
  });

  it("A4: keine Spielerfarben, keine Farbliste und keine Spielerobergrenze im Quelltext", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const code = read(file);
      expect(code, file).not.toMatch(/#[0-9a-fA-F]{6}\b/);
      expect(code, file).not.toMatch(/MAX_PLAYERS/);
      expect(code, file).not.toMatch(/\b(red|blue|green|yellow)\b.*\b(red|blue|green|yellow)\b/i);
      // The name limit 20 may only appear as maxlength of the input.
      for (const line of code.split("\n")) {
        if (/\b20\b/.test(line) && !/^\s*(\/\/|\*)/.test(line) && !/maxlength/i.test(line) && !/["'`].*\b20\b.*["'`]/.test(line)) {
          expect.fail(`${file}: Namenslimit 20 außerhalb von maxlength: ${line.trim()}`);
        }
      }
    }
  });

  it("A5: gesendet werden nur room.join, input.dir und input.bomb", () => {
    expect(layer("api").length + layer("logic").length).toBeGreaterThan(0);
    const allowed = new Set(["room.join", "input.dir", "input.bomb"]);
    for (const file of [...layer("api"), ...layer("logic")]) {
      for (const match of read(file).matchAll(/type:\s*["']([a-z]+\.[a-z]+)["']/g)) {
        expect(allowed.has(match[1] as string), `${file}: ${match[1]}`).toBe(true);
      }
    }
  });
});
