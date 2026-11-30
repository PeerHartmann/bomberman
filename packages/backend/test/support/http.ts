// HTTP helpers for the backend integration tests of story 05 (spec 05, section 6, I5.x and I6.x).
// The raw request does not normalize the path, so traversal attempts such as "/../x" reach the server unchanged.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface RawResponse {
  readonly status: number;
  readonly headers: Record<string, string | string[] | undefined>;
  readonly body: string;
}

export const INDEX_HTML = '<!doctype html>\n<html lang="de"><body><div id="app"></div></body></html>\n';
export const APP_JS = 'console.log("bomberman");\n';

// Sends a GET request with the path exactly as given.
export function rawGet(port: number, path: string): Promise<RawResponse> {
  return new Promise<RawResponse>((resolveResponse, rejectResponse) => {
    const req = request({ host: "127.0.0.1", port, path, method: "GET" }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => {
        resolveResponse({
          status: response.statusCode ?? 0,
          headers: response.headers,
          body: Buffer.concat(chunks).toString("utf8"),
        });
      });
    });
    req.on("error", rejectResponse);
    req.end();
  });
}

// Port of a ws:// or http:// address returned by the server.
export function portOf(address: string): number {
  return Number(new URL(address).port);
}

// Creates a game directory with index.html and assets/app.js, plus a file outside it that must never be served.
export function createGameDist(): { readonly dir: string; readonly root: string; readonly secret: string } {
  const root = mkdtempSync(join(tmpdir(), "bomberman-game-"));
  const dir = join(root, "game-dist");
  mkdirSync(join(dir, "assets"), { recursive: true });
  writeFileSync(join(dir, "index.html"), INDEX_HTML);
  writeFileSync(join(dir, "assets", "app.js"), APP_JS);
  const secret = "SECRET-OUTSIDE-GAME-DIST";
  writeFileSync(join(root, "secret.txt"), secret);
  return { dir, root, secret };
}
