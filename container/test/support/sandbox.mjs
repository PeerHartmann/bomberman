// Test support for the container scripts of story 05 (spec 05, section 6, S-rows).
// A sandbox is a temporary directory with a PATH that holds only the basic tools and the stub engines
// that the scenario "installs". No real engine and no node are on that PATH.
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const STUB_SCRIPT = join(REPO_ROOT, "container", "test", "stub-engine.sh");

// Basic tools that the scripts may use. Engines and node are deliberately not in this list.
const BASIC_TOOLS = [
  "bash", "sh", "env", "sleep", "date", "cat", "grep", "sed", "awk", "tr", "head", "tail",
  "mkdir", "rm", "cp", "mktemp", "dirname", "basename", "uname", "wc", "printf", "cut", "sort",
  "kill", "touch", "ls", "id", "test", "echo",
];

// Fails with a plain message when a script does not exist yet, so the test does not fail on a spawn error.
export function requireScript(relativePath) {
  const path = join(REPO_ROOT, relativePath);
  if (!existsSync(path)) {
    throw new Error(`${relativePath} fehlt`);
  }
  return path;
}

// Quotes a value for a single-quoted shell string.
function shellQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

function linkBasicTools(bin) {
  for (const tool of BASIC_TOOLS) {
    for (const dir of ["/bin", "/usr/bin"]) {
      const source = join(dir, tool);
      if (existsSync(source)) {
        symlinkSync(source, join(bin, tool));
        break;
      }
    }
  }
}

// Creates a sandbox. The scenario maps engine names to the STUB_* variables of that engine.
// An engine is installed if its key is present (an empty object means "installed, everything works").
//   createSandbox({ docker: { STUB_INFO: "1" }, podman: {} })
export function createSandbox(scenario = {}) {
  const dir = mkdtempSync(join(tmpdir(), "bomberman-container-"));
  const bin = join(dir, "bin");
  const log = join(dir, "calls.log");
  mkdirSync(bin);
  linkBasicTools(bin);
  writeFileSync(log, "");

  for (const engine of ["docker", "podman"]) {
    if (!(engine in scenario)) {
      continue;
    }
    const variables = { STUB_ENGINE_NAME: engine, STUB_LOG: log, ...scenario[engine] };
    const exports = Object.entries(variables)
      .map(([name, value]) => `export ${name}=${shellQuote(value)}`)
      .join("\n");
    const wrapper = join(bin, engine);
    writeFileSync(wrapper, `#!/usr/bin/env bash\n${exports}\nexec bash ${shellQuote(STUB_SCRIPT)} "$@"\n`);
    chmodSync(wrapper, 0o755);
  }

  return {
    dir,
    bin,
    log,
    // All recorded engine calls in call order, for example "docker build -t bomberman:local ...".
    calls() {
      return readFileSync(log, "utf8").split("\n").filter((line) => line.length > 0);
    },
    dispose() {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

// Calls of one engine with the given first subcommand, for example callsOf(sandbox, "docker", "run").
export function callsOf(sandbox, engine, subcommand) {
  return sandbox.calls().filter((line) => {
    const [name, command] = line.split(" ");
    return name === engine && command === subcommand;
  });
}

// Environment for a script run: the host environment without BOMBERMAN_* and DOCKER_HOST, with the sandbox PATH.
export function scriptEnv(sandbox, extra = {}) {
  const base = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!name.startsWith("BOMBERMAN_") && name !== "DOCKER_HOST") {
      base[name] = value;
    }
  }
  return { ...base, PATH: sandbox.bin, ...extra };
}

// Runs a script with the given environment, from the repository root. Resolves with exit code and output.
export function runScript(relativePath, env, timeoutMs = 30000) {
  const path = requireScript(relativePath);
  const startedAt = Date.now();
  return new Promise((resolveRun) => {
    const child = spawn(path, [], { cwd: REPO_ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let timedOut = false;
    child.stdout.on("data", (chunk) => {
      output += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString("utf8");
    });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolveRun({ code, output, timedOut, durationMs: Date.now() - startedAt });
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolveRun({ code: null, output: String(error), timedOut, durationMs: Date.now() - startedAt });
    });
  });
}
