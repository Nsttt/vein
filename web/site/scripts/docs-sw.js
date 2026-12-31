// offline.mjs supplies the version and the exact paths in this build.
const prefix = "vein-docs-";
const cacheName = prefix + version;

// A partial update must never replace a complete manual. Let the old worker
// keep handling open tabs until they close and the new one can activate.
self.addEventListener("install", event => {
  const requests = Array.from(paths, path => new Request(path, { cache: "reload", credentials: "omit", redirect: "error" }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !paths.has(url.pathname)) return;
  if (request.headers.has("Authorization") || request.headers.has("Range")) return;
  // Cloudflare also serves Markdown at page URLs. Only navigations may use the saved HTML.
  if (url.pathname.endsWith("/") && request.mode !== "navigate") return;
  if (request.headers.get("Accept")?.includes("text/markdown")) return;
  // Pagefind adds a timestamp to its index requests.
  if (url.search && !(url.pathname === "/pagefind/pagefind-entry.json" && /^\?ts=\d+$/.test(url.search))) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(url.pathname, { ignoreVary: true }) ?? Response.error();
  }));
});
