/*
 * Service worker for Opht Maintenance Pro.
 *
 * Security-first caching policy:
 * - Only public static assets (/_next/static/*, icons, manifest, /offline)
 *   are stored in Cache Storage.
 * - Authenticated HTML pages, RSC flight payloads, API responses, and PDF
 *   reports/invoices/certificates are NEVER cached in shared Cache Storage so
 *   shared tablets cannot leak sensitive data across user sessions.
 * - Offline mutations are queued in IndexedDB (cleared on sign-out) and
 *   replayed live to /api/sync when connectivity returns.
 */

const CACHE_NAME = "opht-static-v2";
const OFFLINE_URL = "/offline";
const PUBLIC_STATIC_PATHS = new Set([
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/favicon.ico",
]);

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

  // Never intercept API endpoints or sensitive document downloads.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.endsWith("/pdf") ||
    url.pathname.endsWith("/report") ||
    url.pathname.endsWith("/certificate")
  ) {
    return;
  }

  // Content-hashed Next.js static assets & public PWA shell assets: cache-first.
  if (
    url.pathname.startsWith("/_next/static/") ||
    PUBLIC_STATIC_PATHS.has(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const cacheControl = response.headers.get("cache-control") || "";
            if (
              response.ok &&
              !cacheControl.includes("no-store") &&
              !cacheControl.includes("private")
            ) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  // Navigations: always fetch live from network; fall back to /offline only
  // when unreachable (never cache authenticated HTML).
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL).then((r) => r || Response.error()),
      ),
    );
  }
});
