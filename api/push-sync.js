const DEFAULT_QSTASH_URL = 'https://qstash.upstash.io'
const MAX_SCHEDULES = 160
const MAX_CANCELS = 240
const MAX_WINDOW_MS = 8 * 24 * 60 * 60 * 1000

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

const qstashFetch = (path, options = {}) => {
  const baseUrl = (process.env.QSTASH_URL || DEFAULT_QSTASH_URL).replace(/\/$/, '')
  return fetch(`${baseUrl}/v2${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${process.env.QSTASH_TOKEN}`,
      ...(options.headers || {}),
    },
  })
}

const cancelMessages = async (messageIds) => {
  const uniqueIds = [...new Set((messageIds || []).filter(Boolean))].slice(0, MAX_CANCELS)

  await Promise.allSettled(uniqueIds.map(async (messageId) => {
    const response = await qstashFetch(`/messages/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
    })

    if (!response.ok && response.status !== 404) {
      const text = await response.text()
      throw new Error(`cancel_failed:${response.status}:${text}`)
    }
  }))
}

const publishSchedule = async (req, schedule) => {
  const targetMs = Date.parse(schedule.targetAt)
  const now = Date.now()

  if (!Number.isFinite(targetMs) || targetMs <= now + 1000 || targetMs > now + MAX_WINDOW_MS) {
    return null
  }

  const baseUrl = getBaseUrl(req)
  const destination = `${baseUrl}/api/push-send`

  const body = {
    subscription: schedule.subscription,
    notification: {
      title: schedule.title || 'Kalender',
      body: schedule.body || '',
      tag: schedule.tag || schedule.key,
      timestamp: targetMs,
      scheduledFor: schedule.targetAt,
      eventId: schedule.eventId,
      occurrenceDate: schedule.occurrenceDate,
    },
  }

  const response = await qstashFetch(`/publish/${destination}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Upstash-Method': 'POST',
      'Upstash-Not-Before': String(Math.floor(targetMs / 1000)),
      'Upstash-Retries': '2',
      'Upstash-Label': 'kalender-push',
    },
    body: JSON.stringify(body),
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(`publish_failed:${response.status}:${JSON.stringify(data)}`)
  }

  return {
    key: schedule.key,
    messageId: data.messageId,
    targetAt: schedule.targetAt,
    signature: schedule.signature,
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return json(res, 405, { error: 'method_not_allowed' })
  }

  if (!process.env.QSTASH_TOKEN || !process.env.PUSH_SEND_TOKEN) {
    return json(res, 500, { error: 'qstash_not_configured' })
  }

  if (!isSameOrigin(req)) {
    return json(res, 403, { error: 'forbidden_origin' })
  }

  const { schedules = [], cancelMessageIds = [] } = req.body || {}

  if (!Array.isArray(schedules) || !Array.isArray(cancelMessageIds)) {
    return json(res, 400, { error: 'invalid_payload' })
  }

  try {
    await cancelMessages(cancelMessageIds)

    const limitedSchedules = schedules
      .filter(schedule => schedule?.subscription?.endpoint && schedule?.key && schedule?.targetAt)
      .slice(0, MAX_SCHEDULES)

    const results = await Promise.all(limitedSchedules.map(schedule => publishSchedule(req, schedule)))
    const scheduled = results.filter(Boolean)

    return json(res, 200, { ok: true, scheduled })
  } catch (error) {
    console.error('push_sync_failed', error)
    return json(res, 500, {
      error: 'push_sync_failed',
      detail: error.message || 'unknown_error',
    })
  }
}
