/* Mundo Medic's — Service Worker de notificaciones push.
 *
 * Recibe los avisos enviados desde el panel de administración y muestra la
 * notificación con su título, texto, imagen y enlace de destino. Al pulsarla
 * abre (o enfoca) la página indicada dentro del catálogo.
 *
 * No almacena nada en caché: es un service worker mínimo, solo de push.
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function urlFor(payload) {
  try {
    const raw = payload.url || '/';
    return new URL(raw, self.location.origin).href;
  } catch {
    return self.location.origin + '/';
  }
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const title = payload.title || "Mundo Medic's";
  const options = {
    body: payload.body || 'Tienes una novedad en el catálogo.',
    icon: payload.icon || '/icon.png',
    badge: payload.badge || '/icon.png',
    image: payload.image || undefined,
    data: { url: payload.url || '/', campaignId: payload.campaignId || null },
    tag: payload.tag || (payload.campaignId ? `campaign-${payload.campaignId}` : 'mundo-medics'),
    renotify: true,
    requireInteraction: false,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = urlFor(data);

  event.waitUntil(
    (async () => {
      /* Registrar el clic de forma best-effort (si falla, la notificación ya
         abrió la página igualmente). */
      if (data.campaignId) {
        try {
          await fetch('/api/push/click', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ campaignId: data.campaignId }),
            keepalive: true,
          });
        } catch {
          /* sin red: no es crítico */
        }
      }

      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of allClients) {
        if (client.url === target && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return undefined;
    })()
  );
});
