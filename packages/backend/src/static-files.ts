// Static delivery of the game page from one directory (spec 05, section 4.3).
// Only files below the directory are served. Traversal attempts, also percent-encoded, get no file.
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const INDEX_FILE = "index.html";

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

export interface StaticFile {
  readonly body: Buffer;
  readonly contentType: string;
}

// Path of the request without query string, as sent (not normalized, so ".." stays visible).
export function requestPathOf(url: string | undefined): string {
  const path = (url ?? "/").split("?")[0] ?? "/";
  return path === "" ? "/" : path;
}

// Returns the file path below root for a request path, or undefined if it is outside root or not a file.
async function resolveInside(root: string, requestPath: string): Promise<string | undefined> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return undefined;
  }
  const relative = decoded.endsWith("/") ? `${decoded}${INDEX_FILE}` : decoded;
  const target = resolve(root, `.${relative}`);
  if (!target.startsWith(root + sep)) {
    return undefined;
  }
  try {
    const info = await stat(target);
    return info.isFile() ? target : undefined;
  } catch {
    return undefined;
  }
}

export interface StaticFiles {
  // Returns the file for a request path, or undefined if the path names no file below the directory.
  find(requestPath: string): Promise<StaticFile | undefined>;
}

export function createStaticFiles(gameDistDir: string): StaticFiles {
  const root = resolve(gameDistDir);
  return {
    async find(requestPath) {
      const target = await resolveInside(root, requestPath);
      if (target === undefined) {
        return undefined;
      }
      const extension = extname(target).toLowerCase();
      return {
        body: await readFile(target),
        contentType: CONTENT_TYPES[extension] ?? "application/octet-stream",
      };
    },
  };
}
