export {};
const sw = self as unknown as ServiceWorkerGlobalScope;

interface PushPayload {
  title?: string;
  body?: string;
  icon?: string;
  data?: { url?: string };
}

sw.addEventListener("push", (event) => {
  if (!event.data) return;

  let data: PushPayload = {};
  try {
    data = event.data.json() as PushPayload;
  } catch {
    data = { title: "Kiv", body: event.data.text() };
  }

  const options: NotificationOptions & { vibrate?: number[] } = {
    body: data.body || "Time for your daily check-in.",
    icon: data.icon || "/icons/icon-192x192.png",
    badge: "/icons/icon-192x192.png",
    data: data.data || { url: "/app" },
    vibrate: [100, 50, 100],
  };

  event.waitUntil(sw.registration.showNotification(data.title || "Kiv", options));
});

sw.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const urlToOpen = (event.notification.data as { url?: string } | undefined)?.url || "/app";

  event.waitUntil(
    sw.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url === urlToOpen && "focus" in client) {
          return client.focus();
        }
      }
      if (sw.clients.openWindow) {
        return sw.clients.openWindow(urlToOpen);
      }
    })
  );
});
