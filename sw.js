/* Croncho service worker: keeps the site readable and the log usable offline.
   Network-first for pages so a new deploy is picked up, cache fallback when
   the phone has no connection. */
const CACHE = "croncho-0cd22ad558";

const CORE = [
  "./",
  "index.html",
  "log.html",
  "meds.html",
  "cards.html",
  "glossary.html",
  "ask.html",
  "community.html",
  "about.html",
  "404.html",
  "diabetes.html",
  "hypertension.html",
  "asthma.html",
  "sepsis.html",
  "ards.html",
  "heart-failure.html",
  "aki.html",
  "card-diabetes.html",
  "card-hypertension.html",
  "card-asthma.html",
  "card-sepsis.html",
  "card-ards.html",
  "card-heart-failure.html",
  "card-aki.html",
  "assets/style.css",
  "assets/app.js",
  "assets/favicon.svg",
  "assets/fonts/plex-arabic-400.woff2",
  "assets/fonts/plex-arabic-600.woff2",
  "assets/fonts/plex-arabic-700.woff2",
  "search-index.json",
  "assets/search-index.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE).catch(() => undefined)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
        return res;
      });
    })
  );
});
