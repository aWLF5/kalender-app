import webpush from 'web-push'
import { Receiver } from '@upstash/qstash'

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
  if (!origin) return false

  try {
    return new URL(origin).host === new URL(getBaseUrl(req)).host
  } catch {
    return false
  }
}

const getSignature = (req) => {
  return req.headers['upstash-signature'] || req.headers['Upstash-Signature']
}

const verifyQStash = async (req) => {
  const signature = getSignature(req)
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY

  if (!signature || !currentSigningKey || !nextSigningKey) return false

  const receiver = new Receiver({ currentSigningKey, nextSigningKey })
  const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {})

  try {
    return await receiver.verify({
      signature,
      body,
      url: `${getBaseUrl(req)}${req.url}`,
    })
  } catch (error) {
    console.error('qstash_signature_failed', error)
    return false
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return json(res, 405, { error: 'method_not_allowed' })
  }

  const providedToken = req.query.token
  const isAuthorizedTest = process.env.PUSH_SEND_TOKEN && providedToken === process.env.PUSH_SEND_TOKEN && isSameOrigin(req)
  const isAuthorizedQStash = await verifyQStash(req)

  if (!isAuthorizedTest && !isAuthorizedQStash) {
    return json(res, 401, { error: 'unauthorized' })
  }

  const { subscription, notification } = req.body || {}

  if (!subscription?.endpoint || !notification?.title) {
    return json(res, 400, { error: 'invalid_payload' })
  }

  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    return json(res, 500, { error: 'push_not_configured' })
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:calendar@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  )

  const payload = JSON.stringify({
    title: notification.title,
    body: notification.body || '',
    icon: '/icon-black.png',
    badge: '/icon-black.png',
    tag: notification.tag,
    timestamp: notification.timestamp || Date.now(),
    data: {
      url: '/',
      scheduledFor: notification.scheduledFor,
      eventId: notification.eventId,
      occurrenceDate: notification.occurrenceDate,
    },
  })

  try {
    await webpush.sendNotification(subscription, payload, { TTL: 120 })
    console.log('push_send_ok', {
      title: notification.title,
      scheduledFor: notification.scheduledFor,
      endpointHost: new URL(subscription.endpoint).hostname,
    })
    return json(res, 200, { ok: true })
  } catch (error) {
    const statusCode = error?.statusCode || 500
    console.error('push_send_failed', {
      statusCode,
      body: error?.body,
      message: error?.message,
    })

    return json(res, statusCode >= 400 && statusCode < 600 ? statusCode : 500, {
      error: 'push_send_failed',
      statusCode,
    })
  }
}
