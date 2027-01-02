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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => {
        if (self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1") {
          return self.registration.unregister();
        }
        return self.clients.claim();
      })
  );
});

// Only intercept non-navigation static PWA assets so Safari never hits "Response served by service worker is an error"
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.mode === "navigate") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/manifest.webmanifest" || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req).then((cached) => cached || new Response("", { status: 404 })))
    );
  }
});
