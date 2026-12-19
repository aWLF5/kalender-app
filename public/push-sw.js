self.addEventListener('push', (event) => {
  let payload = {}

  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { title: 'Kalender', body: event.data?.text() || '' }
  }

  const title = payload.title || 'Kalender'
  const options = {
    body: payload.body || '',
    icon: payload.icon || '/icon-black.png',
    badge: payload.badge || '/icon-black.png',
    tag: payload.tag || undefined,
    data: payload.data || {},
    timestamp: payload.timestamp || Date.now(),
    requireInteraction: false,
  }

  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const targetUrl = event.notification.data?.url || '/'

  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = allClients.find(client => 'focus' in client)

    if (existing) {
      await existing.focus()
      if ('navigate' in existing) await existing.navigate(targetUrl)
      return
    }

    if (self.clients.openWindow) await self.clients.openWindow(targetUrl)
  })())
})
