/*
 * Service worker. It makes the app open, record and show past sessions without
 * a connection. It never touches /api: transcripts and coaching always need
 * the network, and the app queues takes itself until it is back.
 *
 * It is registered as /sw.js?v=<build id>, so every deployment gets fresh
 * caches and the old ones are removed.
 */
const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const PREFIX = "upfront-";
const STATIC = `${PREFIX}static-${VERSION}`; // hashed build files: never change
const PAGES = `${PREFIX}pages-${VERSION}`; // one HTML document per screen
const DATA = `${PREFIX}data-${VERSION}`; // what the router fetches when moving between screens

const SCREENS = ["/", "/history", "/settings", "/session"];
const MAX_DATA_ENTRIES = 80;
const NAVIGATION_PATIENCE_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const current = new Set([STATIC, PAGES, DATA]);
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith(PREFIX) && !current.has(n)).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

/** Stores every screen and the build files it loads, so the first offline start already works. */
async function precache() {
  const pages = await caches.open(PAGES);
  const assets = new Set();
  await Promise.allSettled(
    SCREENS.map(async (path) => {
      const response = await fetch(path, { cache: "no-cache" });
      if (!response.ok) return;
      const html = await response.clone().text();
      for (const match of html.matchAll(/\/_next\/static\/[^"'\\\s<>)]+/g)) assets.add(match[0]);
      await pages.put(path, response);
    }),
  );
  const statics = await caches.open(STATIC);
  await Promise.allSettled(
    [...assets].map(async (asset) => {
      if (await statics.match(asset)) return;
      const response = await fetch(asset);
      if (response.ok) await statics.put(asset, response);
    }),
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(event));
  } else if (request.mode === "navigate") {
    event.respondWith(openScreen(event, url));
  } else {
    event.respondWith(networkFirst(event));
  }
});

async function cacheFirst(event) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(event.request, { ignoreVary: true });
  if (hit) return hit;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));
  return response;
}

function isHtml(response) {
  return (response.headers.get("content-type") || "").includes("text/html");
}

/**
 * A screen is the same document whatever its query string says, so it is
 * stored by path. The network gets a few seconds, then the stored copy is
 * used: a weak signal should not leave the app on a blank page.
 */
async function openScreen(event, url) {
  const cache = await caches.open(PAGES);
  const stored = () => cache.match(url.pathname);
  const network = fetch(event.request).then((response) => {
    if (response.ok && isHtml(response)) {
      event.waitUntil(cache.put(url.pathname, response.clone()).catch(() => {}));
    }
    return response;
  });
  network.catch(() => {});

  try {
    const patience = new Promise((resolve) => setTimeout(() => resolve(null), NAVIGATION_PATIENCE_MS));
    const first = await Promise.race([network, patience]);
    if (first) return first;
    return (await stored()) || (await network);
  } catch {
    return (await stored()) || offlinePage();
  }
}

async function networkFirst(event) {
  const cache = await caches.open(DATA);
  try {
    const response = await fetch(event.request);
    if (response.ok) {
      event.waitUntil(
        cache
          .put(event.request, response.clone())
          .then(() => trim(cache))
          .catch(() => {}),
      );
    }
    return response;
  } catch (error) {
    const hit = await cache.match(event.request, { ignoreVary: true });
    if (hit) return hit;
    throw error;
  }
}

/** Keeps the newest entries. Cache keys come back oldest first. */
async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_DATA_ENTRIES; i++) await cache.delete(keys[i]);
}

function offlinePage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d12;color:#eef0f6;
font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}a{color:#a79bff}</style></head>
<body><div><h1 style="font-size:20px">You are offline</h1>
<p>This screen has not been opened on this device yet.</p><p><a href="/">Go to today</a></p></div></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
