import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const META_KEY = 'kalender_backup_meta'
const AUTO_DELAY_MS = 2200

const loadMeta = () => {
  try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') }
  catch { return {} }
}

const saveMeta = (meta) => {
  localStorage.setItem(META_KEY, JSON.stringify(meta))
}

const formatDateKey = (date) => date.toISOString().slice(0, 10)

const getSnapshotSignature = (events, tags) =>
  JSON.stringify({ events, tags })

const summarizeError = (data, fallback) => {
  if (data?.missing?.length) return `Fehlt: ${data.missing.join(', ')}`
  if (data?.detail) return data.detail
  if (data?.error) return data.error
  return fallback
}

export function useBackup({ events, tags, replaceEvents, replaceTags }) {
  const [debug, setDebug] = useState({
    configured: null,
    lastBackupAt: loadMeta().lastBackupAt || null,
    latestRemoteAt: null,
    eventCount: null,
    todoCount: null,
    tagCount: null,
    backupCount: null,
    lastStatus: 'Noch nicht geprüft',
    lastError: null,
    isSaving: false,
    isRestoring: false,
  })
  const initializedRef = useRef(false)
  const timeoutRef = useRef(null)

  const signature = useMemo(() => getSnapshotSignature(events, tags), [events, tags])

  const refreshStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/backup')
      const data = await response.json().catch(() => ({}))

      if (!response.ok || !data.configured) {
        setDebug(prev => ({
          ...prev,
          configured: Boolean(data.configured),
          lastStatus: data.configured === false ? 'Server fehlt' : 'Prüfung fehlgeschlagen',
          lastError: summarizeError(data, `${response.status}: backup_status_failed`),
        }))
        return data
      }

      setDebug(prev => ({
        ...prev,
        configured: true,
        latestRemoteAt: data.latestMeta?.savedAt || null,
        eventCount: data.latestMeta?.eventCount ?? null,
        todoCount: data.latestMeta?.todoCount ?? null,
        tagCount: data.latestMeta?.tagCount ?? null,
        backupCount: data.backups?.length ?? null,
        lastStatus: data.latestMeta ? 'Bereit' : 'Noch kein Backup',
        lastError: null,
      }))
      return data
    } catch (error) {
      setDebug(prev => ({
        ...prev,
        lastStatus: 'Prüfung fehlgeschlagen',
        lastError: error.message || 'backup_status_failed',
      }))
      return null
    }
  }, [])

  const saveBackup = useCallback(async (reason = 'manual') => {
    setDebug(prev => ({ ...prev, isSaving: true, lastError: null, lastStatus: 'Sichere...' }))

    try {
      const response = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events, tags, reason }),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok || !data.configured || !data.ok) {
        throw new Error(summarizeError(data, `${response.status}: backup_failed`))
      }

      const meta = {
        lastBackupAt: data.latestMeta?.savedAt || new Date().toISOString(),
        lastSignature: signature,
      }
      saveMeta(meta)

      setDebug(prev => ({
        ...prev,
        configured: true,
        isSaving: false,
        lastBackupAt: meta.lastBackupAt,
        latestRemoteAt: meta.lastBackupAt,
        eventCount: data.latestMeta?.eventCount ?? events.length,
        todoCount: data.latestMeta?.todoCount ?? events.filter(event => !event.date).length,
        tagCount: data.latestMeta?.tagCount ?? tags.length,
        lastStatus: reason === 'manual' ? 'Manuell gesichert' : 'Synchronisiert',
        lastError: null,
      }))
      return true
    } catch (error) {
      setDebug(prev => ({
        ...prev,
        isSaving: false,
        lastStatus: 'Backup fehlgeschlagen',
        lastError: error.message || 'backup_failed',
      }))
      return false
    }
  }, [events, signature, tags])

  const restoreLatest = useCallback(async () => {
    setDebug(prev => ({ ...prev, isRestoring: true, lastError: null, lastStatus: 'Lade Backup...' }))

    try {
      const response = await fetch('/api/backup')
      const data = await response.json().catch(() => ({}))

      if (!response.ok || !data.configured) {
        throw new Error(summarizeError(data, `${response.status}: backup_restore_failed`))
      }

      const snapshot = data.latest
      if (!snapshot?.data) throw new Error('Kein Backup gefunden')

      replaceEvents(snapshot.data.events || [])
      replaceTags(snapshot.data.tags || [])

      const restoredSignature = getSnapshotSignature(snapshot.data.events || [], snapshot.data.tags || [])
      saveMeta({
        lastBackupAt: snapshot.savedAt,
        lastSignature: restoredSignature,
      })

      setDebug(prev => ({
        ...prev,
        configured: true,
        isRestoring: false,
        lastBackupAt: snapshot.savedAt,
        latestRemoteAt: snapshot.savedAt,
        eventCount: snapshot.eventCount ?? null,
        todoCount: snapshot.todoCount ?? null,
        tagCount: snapshot.tagCount ?? null,
        lastStatus: 'Wiederhergestellt',
        lastError: null,
      }))
      return true
    } catch (error) {
      setDebug(prev => ({
        ...prev,
        isRestoring: false,
        lastStatus: 'Restore fehlgeschlagen',
        lastError: error.message || 'backup_restore_failed',
      }))
      return false
    }
  }, [replaceEvents, replaceTags])

  useEffect(() => {
    refreshStatus()
  }, [refreshStatus])

  useEffect(() => {
    if (debug.configured !== true) return

    const meta = loadMeta()
    const today = formatDateKey(new Date())
    const lastBackupDay = meta.lastBackupAt ? formatDateKey(new Date(meta.lastBackupAt)) : null
    const isInitialRun = !initializedRef.current
    initializedRef.current = true

    const shouldBackup = isInitialRun
      ? lastBackupDay !== today || meta.lastSignature !== signature
      : meta.lastSignature !== signature

    if (!shouldBackup) return

    window.clearTimeout(timeoutRef.current)
    timeoutRef.current = window.setTimeout(() => {
      saveBackup(isInitialRun ? 'daily_open' : 'change')
    }, isInitialRun ? 800 : AUTO_DELAY_MS)

    return () => window.clearTimeout(timeoutRef.current)
  }, [debug.configured, saveBackup, signature])

  return {
    debug,
    refreshStatus,
    saveBackup,
    restoreLatest,
  }
}
