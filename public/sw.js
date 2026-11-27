/* DawaBol service worker: dose alerts via Web Push + local fallback */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

function showDose(reminder, title, body) {
  const id = reminder && reminder.id ? reminder.id : "x";
  return self.registration.showNotification(title || "💊 दवा का समय", {
    body: body || (reminder ? reminder.medicineLabel : ""),
    icon: "/icon",
    badge: "/icon",
    tag: "dose-" + id,
    renotify: true,
    requireInteraction: true,
    vibrate: [600, 200, 600, 200, 900],
    actions: reminder
      ? [
          { action: "taken", title: "✅ Le li" },
          { action: "snooze", title: "⏰ 10 min baad" },
        ]
      : [],
    data: { reminder: reminder },
  });
}

async function broadcast(msg) {
  const list = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  list.forEach((c) => c.postMessage(msg));
}

self.addEventListener("push", (event) => {
  let data = null;
  try {
    data = event.data ? event.data.json() : null;
  } catch (e) {
    data = null;
  }
  if (!data) data = {};
  if (!data.reminder) {
    event.waitUntil(showDose(null, data.title, data.body));
    return;
  }
  event.waitUntil(
    Promise.all([
      showDose(data.reminder, data.title, data.body),
      broadcast({ type: "dose", reminder: data.reminder }),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  const n = event.notification;
  const reminder = (n.data && n.data.reminder) || null;
  const id = reminder && reminder.id;
  n.close();
  if (event.action === "taken" || event.action === "snooze") {
    event.waitUntil(
      (async () => {
        if (id) {
          try {
            await fetch("/api/reminders/action", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: id, action: event.action }),
            });
          } catch (e) {}
          await broadcast({ type: "dose-action", id: id, action: event.action });
        }
      })(),
    );
    return;
  }
  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      if (list.length > 0) {
        const c = list[0];
        try {
          await c.focus();
        } catch (e) {}
        if (reminder) c.postMessage({ type: "dose", reminder: reminder });
        return;
      }
      await self.clients.openWindow("/?reminder=" + encodeURIComponent(id || ""));
    })(),
  );
});

self.addEventListener("message", (event) => {
  const d = event.data;
  if (d && d.type === "show-dose" && d.reminder) {
    event.waitUntil(showDose(d.reminder, d.title, d.body));
  }
});
