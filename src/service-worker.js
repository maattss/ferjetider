/* global PRECACHE, VERSION -- filled in by the build, see vite.config.ts */

/**
 * Lets the page open without coverage, as in the tunnels and on the fjord.
 * Departures are not cached here: the app keeps its own copy, and knows how to
 * say how old it is.
 */
const CACHE_PREFIX = "ferjetider-";
const CACHE = CACHE_PREFIX + VERSION;
/** On a weak signal, open the stored page rather than wait for a fresh one. */
const NAVIGATION_TIMEOUT_MS = 3_000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function storedPage(url) {
  const cache = await caches.open(CACHE);
  return (await cache.match(url.pathname)) ?? (await cache.match("/"));
}

/** Network first, so a new deploy shows at once; the stored page is the backup. */
async function openPage(request, url) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, NAVIGATION_TIMEOUT_MS);
  });
  const network = fetch(request);
  // When the timeout wins, a later failure has nobody left to handle it.
  network.catch(() => {});

  try {
    const response = await Promise.race([network, timeout]);
    if (response && response.status < 500) {
      return response;
    }
    return (await storedPage(url)) ?? (await network);
  } catch {
    return (await storedPage(url)) ?? Response.error();
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(openPage(request, url));
  } else if (PRECACHE.includes(url.pathname)) {
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match(url.pathname))
        .then((stored) => stored ?? fetch(request)),
    );
  }
});
