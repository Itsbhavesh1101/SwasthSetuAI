const CACHE_PREFIX = "swasthyasetu-patient-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v2`;
const APPROVED_SHELL_PATHS = Object.freeze([
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
]);
const PRIVATE_ROUTE_PREFIXES = Object.freeze([
  "/api/",
  "/dashboard",
  "/profile",
  "/fitness",
  "/history",
  "/timeline",
  "/documents",
  "/encounter",
  "/intake",
  "/guidance",
]);

function safeShellRequest(path) {
  return new Request(path, { cache: "reload", credentials: "omit" });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          APPROVED_SHELL_PATHS.map(async (path) => {
            const response = await fetch(safeShellRequest(path));
            if (!response.ok) throw new Error("Approved shell resource unavailable");
            await cache.put(path, response);
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (!url.protocol.startsWith("http") || url.origin !== self.location.origin) return;
  if (PRIVATE_ROUTE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/offline")));
    return;
  }

  if (APPROVED_SHELL_PATHS.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then((cached) => cached || fetch(request)));
  }
});
