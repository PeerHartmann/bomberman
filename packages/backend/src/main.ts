// Process entry point of the backend (spec 05, section 3). Reads the environment, starts the server
// and stops it in order on SIGTERM or SIGINT. Errors end the process with exit code 1.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseConfig } from "./config.js";
import { PRODUCT_CATALOG } from "./product-catalog.js";
import { startServer } from "./server.js";

// The game page is only served if its entry file exists. Without it the start fails.
function assertGameDist(gameDistDir: string): void {
  if (!existsSync(join(gameDistDir, "index.html"))) {
    throw new Error(`GAME_DIST_DIR enthält keine index.html: ${gameDistDir}`);
  }
}

function assertControllerDist(controllerDistDir: string): void {
  if (!existsSync(join(controllerDistDir, "index.html"))) {
    throw new Error(`CONTROLLER_DIST_DIR enthält keine index.html: ${controllerDistDir}`);
  }
}

async function main(): Promise<void> {
  const config = parseConfig(process.env);
  if (config.gameDistDir !== undefined) {
    assertGameDist(config.gameDistDir);
  }
  if (config.controllerDistDir !== undefined) {
    assertControllerDist(config.controllerDistDir);
  }

  const server = await startServer({
    catalog: PRODUCT_CATALOG,
    port: config.port,
    host: config.host,
    ...(config.gameDistDir !== undefined ? { gameDistDir: config.gameDistDir } : {}),
    ...(config.controllerDistDir !== undefined ? { controllerDistDir: config.controllerDistDir } : {}),
  });
  console.log(`Backend läuft auf Port ${config.port}.`);

  let stopping = false;
  const stop = (): void => {
    if (stopping) {
      return;
    }
    stopping = true;
    server.close().then(
      () => process.exit(0),
      (error: unknown) => {
        console.error(`Fehler beim Beenden: ${String(error)}`);
        process.exit(1);
      },
    );
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Start des Backends fehlgeschlagen: ${message}`);
  process.exitCode = 1;
});
