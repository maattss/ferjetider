import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildServiceWorker } from "../src/lib/serviceWorker";

const source = readFileSync(path.resolve(process.cwd(), "src/service-worker.js"), "utf8");
const files = [
  { url: "/", content: "home" },
  { url: "/mot-stavanger", content: "south" },
  { url: "/assets/app.js", content: "js" },
];

type Handler = (event: Record<string, unknown>) => void;

/** Runs the built worker against a fake cache and returns a way to fetch through it. */
function startWorker(fetchMock: (request: unknown) => Promise<unknown>) {
  const handlers = new Map<string, Handler>();
  const stored = new Map(files.map((file) => [file.url, `stored ${file.url}`]));
  const self = {
    location: { origin: "https://ferjetider.fyi" },
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
  };
  const caches = { open: async () => ({ match: async (url: string) => stored.get(url) }) };
  new Function("self", "caches", "fetch", buildServiceWorker(source, files))(self, caches, fetchMock);

  return (url: string, mode = "navigate"): Promise<unknown> | null => {
    let answer: Promise<unknown> | null = null;
    handlers.get("fetch")?.({
      request: { url: `https://ferjetider.fyi${url}`, method: "GET", mode },
      respondWith: (response: Promise<unknown>) => {
        answer = response;
      },
    });
    return answer;
  };
}

describe("service worker", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("changes version when a file changes, and only then", () => {
    const changed = [{ url: "/", content: "new" }, ...files.slice(1)];
    expect(buildServiceWorker(source, files)).toBe(buildServiceWorker(source, [...files].reverse()));
    expect(buildServiceWorker(source, files)).not.toBe(buildServiceWorker(source, changed));
  });

  it("prefers the live page", async () => {
    const live = { status: 200 };
    const request = startWorker(async () => live);
    expect(await request("/")).toBe(live);
  });

  it("opens the stored page without coverage", async () => {
    const request = startWorker(async () => {
      throw new TypeError("offline");
    });
    expect(await request("/mot-stavanger")).toBe("stored /mot-stavanger");
    expect(await request("/ukjent")).toBe("stored /");
  });

  it("does not wait on a hanging network", async () => {
    vi.useFakeTimers();
    const request = startWorker(() => new Promise(() => {}));
    const answer = request("/");
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await answer).toBe("stored /");
  });

  it("serves built files from the cache and leaves the API alone", async () => {
    const request = startWorker(async () => "network");
    expect(await request("/assets/app.js", "cors")).toBe("stored /assets/app.js");
    expect(request("/api/departures", "cors")).toBeNull();
  });
});
