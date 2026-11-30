// Process helpers for the backend process tests of story 05 (spec 05, section 6, I6.2, I7.1, I8.1).
// The tests start the built entry point dist/main.js as a child process, as the spec requires.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BACKEND_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ENTRY_POINT = join(BACKEND_ROOT, "dist", "main.js");

export interface ExitResult {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
}

export interface BackendProcess {
  readonly child: ChildProcess;
  readonly exit: Promise<ExitResult>;
  // stdout and stderr together, in the order they arrived.
  output(): string;
}

// Fails with a plain message when the build output is missing, so the test does not fail on an import error.
function entryPoint(): string {
  if (!existsSync(ENTRY_POINT)) {
    throw new Error(
      `dist/main.js fehlt (${ENTRY_POINT}). Der Build des Backends (npm run build im Paket backend) fehlt.`,
    );
  }
  return ENTRY_POINT;
}

// Starts dist/main.js with exactly the given environment. Nothing else from the host environment is passed.
export function startBackend(env: Record<string, string>): BackendProcess {
  const child = spawn(process.execPath, [entryPoint()], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let collected = "";
  child.stdout?.on("data", (chunk: Buffer) => {
    collected += chunk.toString("utf8");
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    collected += chunk.toString("utf8");
  });
  const exit = new Promise<ExitResult>((resolveExit) => {
    child.once("close", (code, signal) => resolveExit({ code, signal }));
  });
  return { child, exit, output: () => collected };
}

export function isRunning(child: ChildProcess): boolean {
  return child.exitCode === null && child.signalCode === null;
}

// Stops the process with SIGKILL if it still runs. Used in finally blocks so a failing test leaves no process behind.
export async function killIfRunning(backend: BackendProcess): Promise<void> {
  if (isRunning(backend.child)) {
    backend.child.kill("SIGKILL");
    await backend.exit;
  }
}

// Rejects with the given message if the promise does not settle within ms.
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Returns a port that was free a moment ago. The tests need the port number, so port 0 is not used here.
export function freePort(): Promise<number> {
  return new Promise<number>((resolvePort, rejectPort) => {
    const probe = createServer();
    probe.once("error", rejectPort);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolvePort(port));
    });
  });
}

// True if nothing listens on the port. Binding succeeds only on a free port.
export function isPortFree(port: number): Promise<boolean> {
  return new Promise<boolean>((resolveFree) => {
    const probe = createServer();
    probe.once("error", () => resolveFree(false));
    probe.listen(port, "127.0.0.1", () => {
      probe.close(() => resolveFree(true));
    });
  });
}

// Polls /health until it answers 200 or the timeout is reached.
export async function waitForHealth(port: number, timeoutMs = 10000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastProblem = "keine Antwort";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      await response.arrayBuffer();
      if (response.status === 200) {
        return;
      }
      lastProblem = `Status ${response.status}`;
    } catch (error) {
      lastProblem = String(error);
    }
    await new Promise((resolveSleep) => setTimeout(resolveSleep, 100));
  }
  throw new Error(`Backend auf Port ${port} ist nicht bereit: ${lastProblem}`);
}
