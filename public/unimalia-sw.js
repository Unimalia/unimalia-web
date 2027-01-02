/* No fetch handler or caches: private content is always managed by the site. */
self.addEventListener("push", event => {
  event.waitUntil(self.registration.showNotification("UNIMALIA", {
    body: "Hai un nuovo aggiornamento. Apri UNIMALIA per consultarlo.",
    icon: "/icon-192.png",
    tag: "unimalia-update"
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL("/app/aggiornamenti", self.location.origin).href;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = windows.find(client => client.url === target);
    if (app) return app.focus();
    return self.clients.openWindow(target);
  })());
});
