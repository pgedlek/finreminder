// Shows reminders sent by the server, also when the app is closed.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // iOS requires every push to show something, so fall through to a default.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "Finreminder", {
      body: message.body || "You have a payment coming up.",
      icon: "/icon-192.png",
      tag: message.tag,
      data: { url: message.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url } = event.notification.data;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (!open) return self.clients.openWindow(url);
      open.postMessage({ url });
      return open.focus();
    })(),
  );
});
