// Architecture checks for the lobby in the backend package (spec 02, section 6, A2).
// The backend package has no QR library. The QR code is rendered by the game package.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const BACKEND_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"] as const;
const QR_LIBRARIES = ["qrcode", "qr-code", "qr-image", "node-qrcode"];

interface PackageManifest {
  [field: string]: unknown;
}

describe("A2 (Story 02): Backend-Paket hat keine QR-Bibliothek", () => {
  it("nennt in keinem Abhängigkeitsfeld eine QR-Bibliothek", () => {
    const manifest = JSON.parse(readFileSync(join(BACKEND_ROOT, "package.json"), "utf8")) as PackageManifest;

    const offending: string[] = [];
    for (const field of DEPENDENCY_FIELDS) {
      const dependencies = (manifest[field] ?? {}) as Record<string, string>;
      for (const name of Object.keys(dependencies)) {
        if (QR_LIBRARIES.some((library) => name.toLowerCase().includes(library))) {
          offending.push(`${field}: ${name}`);
        }
      }
    }
    expect(offending).toEqual([]);
  });
});
