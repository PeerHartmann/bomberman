// Architecture checks for the backend package (spec 01, section 6, A2).
// The backend package depends on no other workspace package.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const BACKEND_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;

interface PackageManifest {
  [field: string]: unknown;
}

describe("A2: Backend-Paket hat keine Abhängigkeit auf ein anderes Workspace-Paket", () => {
  it("nennt in keinem Abhängigkeitsfeld ein @bomberman-Paket oder einen Workspace-, File- oder Relativ-Pfad", () => {
    const manifest = JSON.parse(
      readFileSync(join(BACKEND_ROOT, "package.json"), "utf8"),
    ) as PackageManifest;

    const offending: string[] = [];
    for (const field of DEPENDENCY_FIELDS) {
      const dependencies = manifest[field];
      if (dependencies === undefined) {
        continue;
      }
      for (const [name, range] of Object.entries(dependencies as Record<string, string>)) {
        const pointsToWorkspace =
          /^(workspace|file|link):/.test(range) || range.includes("../");
        if (name.startsWith("@bomberman/") || pointsToWorkspace) {
          offending.push(`${field}: ${name}@${range}`);
        }
      }
    }
    expect(offending).toEqual([]);
  });
});
