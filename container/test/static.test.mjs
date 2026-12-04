// Spec 05, AK3 (A3.1), AK5 (A5), AK1 and AK9 (S9.2, D9.1): static checks of the scripts, the image
// definition and the documentation. No engine and no node needed.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { REPO_ROOT } from "./support/sandbox.mjs";

// Shell lines without comments.
function codeLinesOf(text) {
  return text.split("\n").filter((line) => !line.trimStart().startsWith("#"));
}

function shellFiles() {
  const dirs = [join(REPO_ROOT, "container")];
  const libDir = join(REPO_ROOT, "container", "lib");
  if (existsSync(libDir)) {
    dirs.push(libDir);
  }
  return dirs.flatMap((dir) =>
    readdirSync(dir)
      .filter((name) => name.endsWith(".sh"))
      .map((name) => join(dir, name)),
  );
}

describe("AK3: Startbefehl braucht außer der Engine nichts auf dem Host", () => {
  test("A3.1: die Skripte in container/ und container/lib/ rufen kein node, npm, npx, yarn oder pnpm auf", () => {
    const files = shellFiles();
    assert.ok(files.length > 0, "keine Skripte in container/ gefunden");

    const pattern = /(^|[\s;&|(`$])(node|npm|npx|yarn|pnpm)(?=\s|$)/;
    const offending = [];
    for (const file of files) {
      for (const line of codeLinesOf(readFileSync(file, "utf8"))) {
        if (pattern.test(line)) {
          offending.push(`${file.slice(REPO_ROOT.length + 1)}: ${line.trim()}`);
        }
      }
    }
    assert.deepEqual(offending, []);
  });
});

describe("AK5: Image-Definition trennt Produktcode von Infrastruktur", () => {
  test("A5: .dockerignore schließt packages/workflow aus, nicht packages/controller", () => {
    const path = join(REPO_ROOT, ".dockerignore");
    assert.ok(existsSync(path), ".dockerignore fehlt im Repo-Wurzelverzeichnis");

    const entries = readFileSync(path, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#"))
      .map((line) => line.replace(/^\/+/, "").replace(/\/+$/, ""));
    assert.ok(entries.includes("packages/workflow"), `packages/workflow fehlt in .dockerignore: ${entries}`);
    assert.ok(
      !entries.includes("packages/controller"),
      "packages/controller darf nicht in .dockerignore stehen, der Controller wird im Image gebaut",
    );
  });

  test("A5: container/Dockerfile baut den Controller und kopiert in die Laufzeitstufe nur dessen Ausgabe", () => {
    const text = readFileSync(join(REPO_ROOT, "container", "Dockerfile"), "utf8");
    const runtimeStage = text.slice(text.lastIndexOf("FROM "));

    assert.match(text, /npm ci [^\n]*--workspace @bomberman\/controller/, "npm ci ohne Controller-Workspace");
    assert.match(text, /npm run build --workspace @bomberman\/controller/, "kein Build des Controllers");
    assert.match(runtimeStage, /ENV[^\n]*CONTROLLER_DIST_DIR=\/app\/controller/, "CONTROLLER_DIST_DIR fehlt in der Laufzeitstufe");

    const controllerCopies = runtimeStage
      .split("\n")
      .filter((line) => /^\s*(COPY|ADD)\b/i.test(line) && /controller/.test(line));
    assert.ok(controllerCopies.length > 0, "die Laufzeitstufe kopiert nichts vom Controller");
    for (const line of controllerCopies) {
      assert.match(line, /--from=build/, `Controller-Quellcode in der Laufzeitstufe: ${line}`);
    }
    assert.ok(
      controllerCopies.some((line) => /packages\/controller\/dist\s+controller\s*$/.test(line)),
      "die gebaute Ausgabe packages/controller/dist fehlt in der Laufzeitstufe",
    );
  });

  test("A5: container/Dockerfile kopiert nichts aus workflow", () => {
    const path = join(REPO_ROOT, "container", "Dockerfile");
    assert.ok(existsSync(path), "container/Dockerfile fehlt");

    const copyLines = readFileSync(path, "utf8")
      .split("\n")
      .filter((line) => /^\s*(COPY|ADD)\b/i.test(line));
    const workflowCopies = copyLines.filter((line) => /workflow/.test(line));
    assert.deepEqual(workflowCopies, []);
  });
});

describe("AK9: Skripte sind ausführbar", () => {
  test("S9.2: build.sh, start.sh und stop.sh existieren und haben das Ausführungsbit", () => {
    for (const name of ["build.sh", "start.sh", "stop.sh"]) {
      const path = join(REPO_ROOT, "container", name);
      assert.ok(existsSync(path), `container/${name} fehlt`);
      assert.notEqual(statSync(path).mode & 0o111, 0, `container/${name} ist nicht ausführbar`);
    }
  });
});

describe("AK9: Dokumentation nennt Befehle, Adressen und Versionen", () => {
  test("D9.1: ARCHITECTURE.md nennt Befehle, Adressen und Mindestversionen von Docker und Podman", () => {
    const text = readFileSync(join(REPO_ROOT, "ARCHITECTURE.md"), "utf8");

    for (const command of ["./container/build.sh", "./container/start.sh", "./container/stop.sh"]) {
      assert.ok(text.includes(command), `Befehl fehlt in ARCHITECTURE.md: ${command}`);
    }
    for (const address of ["http://localhost:8080/", "http://localhost:8080/health", "ws://localhost:8080/ws"]) {
      assert.ok(text.includes(address), `Adresse fehlt in ARCHITECTURE.md: ${address}`);
    }
    assert.match(text, /Docker[^\n]*\d+\.\d+/, "keine Versionsangabe zu Docker in ARCHITECTURE.md");
    assert.match(text, /Podman[^\n]*\d+\.\d+/, "keine Versionsangabe zu Podman in ARCHITECTURE.md");
  });
});
