import webpush from 'web-push'

const json = (res, status, body) => res.status(status).json(body)

const getBaseUrl = (req) => {
  const configured = process.env.PUSH_BASE_URL
  if (configured) return configured.replace(/\/$/, '')

  const proto = req.headers['x-forwarded-proto'] || 'https'
  const host = req.headers['x-forwarded-host'] || req.headers.host
  return `${proto}://${host}`
}

const isSameOrigin = (req) => {
  const origin = req.headers.origin
  if (!origin) return true

  try {
    return new URL(origin).host === new URL(getBaseUrl(req)).host
  } catch {
    return false
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return json(res, 405, { error: 'method_not_allowed' })
  }

  if (!isSameOrigin(req)) {
    return json(res, 403, { error: 'forbidden_origin' })
  }

  const { subscription } = req.body || {}

  if (!subscription?.endpoint) {
    return json(res, 400, { error: 'invalid_subscription' })
  }

  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    return json(res, 500, { error: 'push_not_configured' })
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:calendar@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  )

  try {
    await webpush.sendNotification(subscription, JSON.stringify({
      title: 'Kalender Test',
      body: 'Push funktioniert.',
      icon: '/icon-black.png',
      badge: '/icon-black.png',
      tag: `push-test-${Date.now()}`,
      timestamp: Date.now(),
      data: { url: '/' },
    }), { TTL: 120 })

    return json(res, 200, { ok: true })
  } catch (error) {
    const statusCode = error?.statusCode || 500
    console.error('push_test_failed', {
      statusCode,
      body: error?.body,
      message: error?.message,
    })

    return json(res, statusCode >= 400 && statusCode < 600 ? statusCode : 500, {
      error: 'push_test_failed',
      statusCode,
    })
  }
}
