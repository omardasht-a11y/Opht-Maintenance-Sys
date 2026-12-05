/*
 * Service worker for Opht Maintenance Pro.
 *
 * Read side: pages and assets the technician has visited stay available
 * offline (network-first with cache fallback, so fresh wins when online).
 * Write side never goes through the service worker: form submissions are
 * queued in IndexedDB by the sync engine and replayed to /api/sync, which is
 * always fetched live (never cached, never replayed from cache).
 */

const CACHE_NAME = "opht-cache-v1";
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll([OFFLINE_URL])),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never serve the sync endpoint, auth or cron from a cache.
  if (url.pathname.startsWith("/api/")) return;

  // Static build assets: cache-first, they are content-hashed.
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  // Everything else (pages, icons): network-first, fall back to the cache,
  // and to the offline page for navigations that were never visited.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(request)
          .then(
            (cached) =>
              cached ||
              (request.mode === "navigate"
                ? caches.match(OFFLINE_URL)
                : Response.error()),
          ),
      ),
  );
});
