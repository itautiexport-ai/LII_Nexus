// LII Performance Nexus — Lightweight Network-First Service Worker for PWA Installability
const CACHE_NAME = "lii-nexus-pwa-v2";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"]).catch(() => undefined)
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("lii-nexus-pwa-") && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1"
        ? self.registration.unregister()
        : self.clients.claim())
  );
});

// Business data, uploads, HTML, and scripts always use the browser network path.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin ||
      !["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"].includes(url.pathname)) return;
  event.respondWith(fetch(req).catch(() => caches.match(req).then(cached => cached || Response.error())));
});
