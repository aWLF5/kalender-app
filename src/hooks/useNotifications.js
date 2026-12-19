import { useCallback, useEffect, useRef, useState } from 'react'

const SCHEDULED_KEY = 'kalender_push_scheduled'
const PUSH_WINDOW_DAYS = 7

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }

  return outputArray
}

const getApplicationServerKey = (publicKey) => {
  const keyBytes = urlBase64ToUint8Array(publicKey)
  return keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength)
}

const loadScheduled = () => {
  try { return JSON.parse(localStorage.getItem(SCHEDULED_KEY) || '{}') }
  catch { return {} }
}

const saveScheduled = (scheduled) => {
  localStorage.setItem(SCHEDULED_KEY, JSON.stringify(scheduled))
}

const formatDateKey = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const addDays = (date, days) => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

const occursOn = (event, dateStr) => {
  if (!event.date) return false
  if (event.date === dateStr) return true
  if (!event.repeat || event.repeat === 'never') return false

  const eventDate = new Date(`${event.date}T12:00:00`)
  const checkDate = new Date(`${dateStr}T12:00:00`)
  if (checkDate < eventDate) return false

  const daysDiff = Math.round((checkDate - eventDate) / (1000 * 60 * 60 * 24))

  switch (event.repeat) {
    case 'daily':
      return true
    case 'weekly':
      return eventDate.getDay() === checkDate.getDay()
    case 'biweekly':
      return eventDate.getDay() === checkDate.getDay() && daysDiff % 14 === 0
    case 'monthly':
      return eventDate.getDate() === checkDate.getDate()
    case 'yearly':
      return eventDate.getMonth() === checkDate.getMonth() && eventDate.getDate() === checkDate.getDate()
    default:
      return false
  }
}

const isCompletedOn = (event, dateStr) => {
  if (!event.repeat || event.repeat === 'never') return Boolean(event.completed)
  return (event.completedDates || []).includes(dateStr)
}

const buildSchedules = (events, subscription) => {
  const now = new Date()
  const until = addDays(now, PUSH_WINDOW_DAYS)
  const schedules = []

  for (const event of events) {
    if (!event?.date || !event?.startTime || (event.deletedDates || []).length > 200) continue

    for (let i = 0; i <= PUSH_WINDOW_DAYS; i += 1) {
      const day = addDays(now, i)
      const dateStr = formatDateKey(day)

      if (!occursOn(event, dateStr)) continue
      if ((event.deletedDates || []).includes(dateStr)) continue
      if (isCompletedOn(event, dateStr)) continue

      const target = new Date(`${dateStr}T${event.startTime}:00`)
      if (target <= now || target > until) continue

      const title = event.title?.trim() || 'Termin'
      const key = `${event.id}:${dateStr}:${event.startTime}`

      schedules.push({
        key,
        subscription,
        title,
        body: `${event.startTime} Uhr`,
        targetAt: target.toISOString(),
        signature: `${target.toISOString()}|${title}|${event.startTime} Uhr`,
        tag: key,
        eventId: event.id,
        occurrenceDate: dateStr,
      })
    }
  }

  schedules.sort((a, b) => Date.parse(a.targetAt) - Date.parse(b.targetAt))
  return schedules
}

export function useNotifications() {
  const configRef = useRef(null)
  const subscriptionRef = useRef(null)
  const syncFingerprintRef = useRef('')
  const [debug, setDebug] = useState(() => ({
    supported: typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window,
    configured: null,
    permission: typeof Notification !== 'undefined' ? Notification.permission : 'not-supported',
    serviceWorkerReady: false,
    subscribed: false,
    endpoint: null,
    lastSyncStatus: 'Noch nicht synchronisiert',
    lastSyncAt: null,
    scheduledCount: null,
    nextAt: null,
    lastError: null,
    lastTestAt: null,
  }))

  const updateDebug = useCallback((changes) => {
    setDebug(prev => ({ ...prev, ...changes }))
  }, [])

  const getConfig = useCallback(async () => {
    if (configRef.current) return configRef.current

    const response = await fetch('/api/push-config')
    const config = await response.json()
    configRef.current = config
    updateDebug({ configured: Boolean(config?.configured), lastError: null })
    return config
  }, [updateDebug])

  const getSubscription = useCallback(async () => {
    if (subscriptionRef.current) return subscriptionRef.current

    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      updateDebug({ supported: false, lastError: 'Push wird auf diesem Gerät/Browser nicht unterstützt.' })
      throw new Error('push_not_supported')
    }

    const config = await getConfig()
    if (!config?.publicKey || !config?.configured) {
      updateDebug({ configured: false, lastError: 'Server ist noch nicht vollständig konfiguriert.' })
      throw new Error('push_not_configured')
    }

    const registration = await navigator.serviceWorker.ready
    updateDebug({ serviceWorkerReady: true })
    let subscription = await registration.pushManager.getSubscription()

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: getApplicationServerKey(config.publicKey),
      })
    }

    subscriptionRef.current = subscription.toJSON()
    updateDebug({
      subscribed: true,
      endpoint: subscriptionRef.current.endpoint,
      permission: typeof Notification !== 'undefined' ? Notification.permission : 'not-supported',
      lastError: null,
    })
    return subscriptionRef.current
  }, [getConfig, updateDebug])

  const refreshDebug = useCallback(async () => {
    updateDebug({
      supported: 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window,
      permission: typeof Notification !== 'undefined' ? Notification.permission : 'not-supported',
    })

    try {
      await getConfig()
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.ready
        const subscription = await registration.pushManager.getSubscription()
        updateDebug({
          serviceWorkerReady: true,
          subscribed: Boolean(subscription),
          endpoint: subscription?.endpoint || null,
          lastError: null,
        })
      }
    } catch (error) {
      updateDebug({ lastError: error.message || 'Debug-Check fehlgeschlagen.' })
    }
  }, [getConfig, updateDebug])

  useEffect(() => {
    refreshDebug()
  }, [refreshDebug])

  const requestPermission = useCallback(async () => {
    if (!('Notification' in window)) return 'not-supported'

    const permission = await Notification.requestPermission()
    updateDebug({ permission })
    if (permission !== 'granted') return permission

    try {
      await getSubscription()
      return 'granted'
    } catch (error) {
      console.warn('push_permission_setup_failed', error)
      updateDebug({ lastError: error.message || 'Subscription fehlgeschlagen.' })
      return error.message === 'push_not_configured' ? 'not-configured' : 'not-supported'
    }
  }, [getSubscription, updateDebug])

  const scheduleAll = useCallback(async (events) => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      updateDebug({
        permission: typeof Notification !== 'undefined' ? Notification.permission : 'not-supported',
        lastSyncStatus: 'Nicht synchronisiert: keine Berechtigung',
      })
      return
    }

    let subscription
    try {
      subscription = await getSubscription()
    } catch (error) {
      updateDebug({
        lastSyncStatus: 'Nicht synchronisiert',
        lastError: error.message || 'Keine Push-Subscription.',
      })
      return
    }

    const schedules = buildSchedules(events, subscription)
    const nextAt = schedules[0]?.targetAt || null
    const fingerprint = JSON.stringify(schedules.map(({ key, signature }) => ({ key, signature })))
    if (fingerprint === syncFingerprintRef.current) {
      updateDebug({
        lastSyncStatus: 'Unverändert',
        scheduledCount: schedules.length,
        nextAt,
        lastError: null,
      })
      return
    }
    syncFingerprintRef.current = fingerprint

    const previous = loadScheduled()
    const previousByKey = previous || {}
    const currentByKey = Object.fromEntries(schedules.map(schedule => [schedule.key, schedule]))
    const schedulesToPublish = schedules.filter(schedule => previousByKey[schedule.key]?.signature !== schedule.signature)
    const cancelMessageIds = Object.entries(previousByKey)
      .filter(([key, item]) => !currentByKey[key] || item.signature !== currentByKey[key].signature)
      .map(([, item]) => item.messageId)
      .filter(Boolean)

    updateDebug({
      lastSyncStatus: 'Synchronisiere...',
      scheduledCount: schedules.length,
      nextAt,
      lastError: null,
    })

    let response
    try {
      response = await fetch('/api/push-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schedules: schedulesToPublish, cancelMessageIds }),
      })
    } catch (error) {
      syncFingerprintRef.current = ''
      updateDebug({
        lastSyncStatus: 'Sync fehlgeschlagen',
        lastError: error.message || 'Netzwerkfehler beim Sync.',
      })
      return
    }

    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      syncFingerprintRef.current = ''
      updateDebug({
        lastSyncStatus: 'Sync fehlgeschlagen',
        lastError: `${response.status}: ${data.error || 'push_sync_failed'}`,
      })
      return
    }

    const nextScheduled = {}

    for (const schedule of schedules) {
      const existing = previousByKey[schedule.key]
      const published = (data.scheduled || []).find(item => item.key === schedule.key)

      if (published?.messageId) {
        nextScheduled[schedule.key] = {
          key: schedule.key,
          messageId: published.messageId,
          targetAt: published.targetAt || schedule.targetAt,
          signature: schedule.signature,
        }
      } else if (existing?.messageId && existing.signature === schedule.signature) {
        nextScheduled[schedule.key] = existing
      }
    }

    saveScheduled(nextScheduled)
    updateDebug({
      lastSyncStatus: 'Synchronisiert',
      lastSyncAt: new Date().toISOString(),
      scheduledCount: Object.keys(nextScheduled).length,
      nextAt,
      lastError: null,
    })
  }, [getSubscription, updateDebug])

  const sendTestNotification = useCallback(async () => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      updateDebug({ lastError: 'Erst Benachrichtigungen erlauben.' })
      return false
    }

    let subscription
    try {
      subscription = await getSubscription()
    } catch (error) {
      updateDebug({ lastError: error.message || 'Keine Push-Subscription.' })
      return false
    }

    updateDebug({ lastError: null })

    const response = await fetch('/api/push-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription }),
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      updateDebug({ lastError: `Test fehlgeschlagen: ${response.status} ${data.error || ''}`.trim() })
      return false
    }

    updateDebug({ lastTestAt: new Date().toISOString(), lastError: null })
    return true
  }, [getSubscription, updateDebug])

  const scheduleForEvent = useCallback((event) => {
    return scheduleAll([event])
  }, [scheduleAll])

  const cancelForEvent = useCallback(async (id) => {
    const previous = loadScheduled()
    const matching = Object.entries(previous)
      .filter(([key]) => key.startsWith(`${id}:`))

    if (!matching.length) return

    await fetch('/api/push-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schedules: [],
        cancelMessageIds: matching.map(([, item]) => item.messageId).filter(Boolean),
      }),
    })

    for (const [key] of matching) delete previous[key]
    saveScheduled(previous)
  }, [])

  return { requestPermission, scheduleForEvent, scheduleAll, cancelForEvent, debug, refreshDebug, sendTestNotification }
}
