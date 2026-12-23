import { createHash } from "node:crypto";

/**
 * Prepends the file list to the worker's source. The version covers both the
 * files' contents and the worker itself, so any change installs a fresh cache.
 */
export function buildServiceWorker(
  source: string,
  files: ReadonlyArray<{ url: string; content: string | Uint8Array }>,
): string {
  const sorted = [...files].sort((a, b) => a.url.localeCompare(b.url));
  const hash = createHash("sha256").update(source);
  for (const file of sorted) {
    hash.update(`\0${file.url}\0`).update(file.content);
  }
  const urls = JSON.stringify(sorted.map((file) => file.url));
  return `const VERSION = "${hash.digest("hex").slice(0, 12)}";\nconst PRECACHE = ${urls};\n${source}`;
}
