const BACKUP_VERSION = 1
const MAX_BACKUPS = 30
const KEY_PREFIX = process.env.BACKUP_KEY_PREFIX || 'kalender_app'
const LATEST_KEY = `${KEY_PREFIX}:backup:latest`
const LIST_KEY = `${KEY_PREFIX}:backup:snapshots`

const json = (res, status, body) => res.status(status).json(body)

const configured = () => Boolean(
  process.env.UPSTASH_REDIS_REST_URL &&
  process.env.UPSTASH_REDIS_REST_TOKEN
)

const getBaseUrl = (req) => {
  const configuredBase = process.env.PUSH_BASE_URL
  if (configuredBase) return configuredBase.replace(/\/$/, '')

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

const redisPipeline = async (commands) => {
  const response = await fetch(`${process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(`redis_failed:${response.status}:${JSON.stringify(data)}`)
  }

  return data
}

const parseSnapshot = (value) => {
  if (!value) return null
  try {
    return typeof value === 'string' ? JSON.parse(value) : value
  } catch {
    return null
  }
}

const toMeta = (snapshot) => {
  if (!snapshot) return null
  return {
    id: snapshot.id,
    savedAt: snapshot.savedAt,
    reason: snapshot.reason,
    eventCount: snapshot.eventCount,
    todoCount: snapshot.todoCount,
    tagCount: snapshot.tagCount,
  }
}

const countTodos = (events) =>
  events.filter(event => !event.date).length

const readBackup = async () => {
  const result = await redisPipeline([
    ['GET', LATEST_KEY],
    ['LRANGE', LIST_KEY, 0, 9],
  ])

  const latest = parseSnapshot(result?.[0]?.result)
  const backups = (result?.[1]?.result || [])
    .map(parseSnapshot)
    .filter(Boolean)
    .map(toMeta)

  return { latest, backups }
}

const writeBackup = async ({ events, tags, reason }) => {
  const safeEvents = Array.isArray(events) ? events : []
  const safeTags = Array.isArray(tags) ? tags : []
  const savedAt = new Date().toISOString()
  const snapshot = {
    version: BACKUP_VERSION,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt,
    reason: reason || 'manual',
    eventCount: safeEvents.length,
    todoCount: countTodos(safeEvents),
    tagCount: safeTags.length,
    data: {
      events: safeEvents,
      tags: safeTags,
    },
  }
  const serialized = JSON.stringify(snapshot)

  await redisPipeline([
    ['SET', LATEST_KEY, serialized],
    ['LPUSH', LIST_KEY, serialized],
    ['LTRIM', LIST_KEY, 0, MAX_BACKUPS - 1],
  ])

  return snapshot
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return json(res, 405, { error: 'method_not_allowed' })
  }

  if (!isSameOrigin(req)) {
    return json(res, 403, { error: 'forbidden_origin' })
  }

  if (!configured()) {
    return json(res, 200, {
      configured: false,
      error: 'backup_not_configured',
      missing: [
        !process.env.UPSTASH_REDIS_REST_URL && 'UPSTASH_REDIS_REST_URL',
        !process.env.UPSTASH_REDIS_REST_TOKEN && 'UPSTASH_REDIS_REST_TOKEN',
      ].filter(Boolean),
    })
  }

  try {
    if (req.method === 'GET') {
      const { latest, backups } = await readBackup()
      return json(res, 200, {
        configured: true,
        latest,
        latestMeta: toMeta(latest),
        backups,
      })
    }

    const snapshot = await writeBackup(req.body || {})
    return json(res, 200, {
      ok: true,
      configured: true,
      latestMeta: toMeta(snapshot),
    })
  } catch (error) {
    console.error('backup_failed', error)
    return json(res, 500, {
      configured: true,
      error: 'backup_failed',
      detail: error.message || 'unknown_error',
    })
  }
}
