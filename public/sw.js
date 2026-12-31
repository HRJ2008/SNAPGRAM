const cacheName = "snapgram-shell-v4";
self.addEventListener("push", (event) => {
  const call = event.data?.json()?.kind === "call";
  event.waitUntil(
    self.registration.showNotification("Snapgram", {
      body: call ? "Incoming call" : "New message",
      icon: "/icons/icon-192.webp",
      tag: call ? "snapgram-call" : "snapgram-message",
      data: { call },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const tab = tabs.find((client) => new URL(client.url).pathname === "/");
      if (tab) return tab.focus();
      return self.clients.openWindow(
        event.notification.data?.call ? "/?ring=1" : "/",
      );
    })(),
  );
});
const coreFiles = [
  "/",
  "/download",
  "/downloads",
  "/manifest.webmanifest",
  "/snapgram.png",
  "/apple-touch-icon.png",
  "/icons/icon-192.webp",
  "/icons/icon-512.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(coreFiles))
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
            .filter((key) => key.startsWith("snapgram-") && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  )
    return;

  if (request.mode === "navigate") {
    if (url.search || !["/", "/download", "/downloads"].includes(url.pathname))
      return;
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(cacheName);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || caches.match("/")),
    );
    return;
  }

  if (
    url.search ||
    !["script", "style", "image", "font"].includes(request.destination)
  )
    return;
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(cacheName);
            await cache.put(request, response.clone());
          }
          return response;
        }),
    ),
  );
});
