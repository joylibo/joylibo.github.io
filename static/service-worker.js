// Replaces the old Workbox 6.0.2 image-only worker on existing installations.
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Workbox's default runtime cache name includes the registration scope.
    // Delete only the cache created by this site's previous worker.
    await caches.delete("workbox-runtime-" + self.registration.scope);
    await self.registration.unregister();
  })());
});
// Deliberately no fetch handler. Normal HTTP caching controls all requests.
