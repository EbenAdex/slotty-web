// public/sw.js - Slotty Web Push Service Worker
self.addEventListener("push", function (event) {
  if (!event.data) return;

  try {
    const data = event.data.json();
    const title = data.title || "Slotty Africa Ticket Alert";
    const options = {
      body: data.body || "New ticket activity on your account.",
      icon: "/favicon.ico",
      badge: "/favicon.ico",
      data: { url: data.url || "/tickets" },
    };

    event.waitUntil(self.registration.showNotification(title, options));
  } catch (err) {
    // Fallback for plain text push payloads
    const options = {
      body: event.data.text(),
      icon: "/favicon.ico",
    };
    event.waitUntil(self.registration.showNotification("Slotty Event Notification", options));
  }
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url === targetUrl && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});