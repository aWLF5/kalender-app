import { useState, useEffect, useCallback, useRef } from 'react'
import { subMonths, addMonths } from 'date-fns'

const TOKEN_KEY = 'kalender_google_token'
const CLIENT_ID_KEY = 'kalender_google_client_id'
const EVENTS_KEY = 'kalender_google_events'
const COMPLETED_KEY = 'kalender_google_completed'
const SCOPES = 'https://www.googleapis.com/auth/calendar.readonly'
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3'
const WEEK_NUMBER_EVENT_RE = /^Kalenderwoche\s+\d{1,2}\s+\d{4}$/i

const shouldHideGoogleEvent = (item) => {
  const title = (item.summary || '').trim()
  return WEEK_NUMBER_EVENT_RE.test(title)
}

const addDaysToDateString = (dateStr, days) => {
  const date = new Date(`${dateStr}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

const getGoogleEventDates = (item) => {
  const startDate = (item.start?.date || item.start?.dateTime || '').slice(0, 10)
  const rawEndDate = (item.end?.date || item.end?.dateTime || '').slice(0, 10)
  if (!startDate || !rawEndDate || rawEndDate === startDate) {
    return { date: startDate, endDate: null }
  }

  const endDate = item.end?.date
    ? addDaysToDateString(rawEndDate, -1)
    : rawEndDate

  return { date: startDate, endDate: endDate && endDate !== startDate ? endDate : null }
}

function loadGIS() {
  return new Promise((resolve) => {
    if (window.google?.accounts?.oauth2) { resolve(); return }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]')
    if (existing) { existing.addEventListener('load', resolve); return }
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.defer = true
    s.onload = resolve
    document.head.appendChild(s)
  })
}

function loadToken() {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY))
    if (t && Date.now() < t.expires_at) return t
  } catch { /* ignore */ }
  return null
}

function loadCachedEvents() {
  try {
    const completedIds = loadCompletedIds()
    return JSON.parse(localStorage.getItem(EVENTS_KEY) || '[]')
      .map(event => ({ ...event, completed: completedIds.includes(event.id) }))
  } catch {
    return []
  }
}

function loadCompletedIds() {
  try {
    return JSON.parse(localStorage.getItem(COMPLETED_KEY) || '[]')
  } catch {
    return []
  }
}

function saveCompletedIds(ids) {
  localStorage.setItem(COMPLETED_KEY, JSON.stringify(ids))
}

export function useGoogleCalendar() {
  const [token, setToken] = useState(loadToken)
  const [clientId, setClientIdState] = useState(() => localStorage.getItem(CLIENT_ID_KEY) || '')
  const [googleEvents, setGoogleEvents] = useState(loadCachedEvents)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)
  const [lastSync, setLastSync] = useState(null)
  const [debugInfo, setDebugInfo] = useState('')
  const [completedIds, setCompletedIds] = useState(loadCompletedIds)
  const tokenClientRef = useRef(null)
  const fetchedRef = useRef(false)

  const isConnected = !!token

  const initTokenClient = useCallback((cid) => {
    loadGIS().then(() => {
      tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
        client_id: cid,
        scope: SCOPES,
        callback: (resp) => {
          if (resp.error) { setError('Verbindung fehlgeschlagen: ' + resp.error); return }
          const t = {
            access_token: resp.access_token,
            expires_at: Date.now() + resp.expires_in * 1000,
          }
          localStorage.setItem(TOKEN_KEY, JSON.stringify(t))
          setToken(t)
          setError(null)
          fetchedRef.current = false
          setDebugInfo('Google-Token erhalten. Lade Termine...')
        },
      })
    })
  }, [])

  useEffect(() => {
    if (clientId) initTokenClient(clientId)
  }, [clientId, initTokenClient])

  const connect = useCallback(() => {
    if (!clientId) { setError('Bitte zuerst die Client-ID eingeben.'); return }
    if (!tokenClientRef.current) { initTokenClient(clientId); setTimeout(() => tokenClientRef.current?.requestAccessToken(), 500); return }
    tokenClientRef.current.requestAccessToken()
  }, [clientId, initTokenClient])

  const disconnect = useCallback(() => {
    const t = token
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(EVENTS_KEY)
    setToken(null)
    setGoogleEvents([])
    setLastSync(null)
    setDebugInfo('')
    fetchedRef.current = false
    if (t?.access_token) {
      loadGIS().then(() => window.google?.accounts?.oauth2?.revoke(t.access_token))
    }
  }, [token])

  const saveClientId = useCallback((id) => {
    const trimmed = id.trim()
    localStorage.setItem(CLIENT_ID_KEY, trimmed)
    setClientIdState(trimmed)
    if (trimmed) initTokenClient(trimmed)
  }, [initTokenClient])

  const fetchEvents = useCallback(async () => {
    if (!token?.access_token) {
      setError('Kein gültiges Google-Token vorhanden. Bitte erneut verbinden.')
      return
    }

    setIsLoading(true)
    setError(null)

    const timeMin = subMonths(new Date(), 3).toISOString()
    const timeMax = addMonths(new Date(), 13).toISOString()
    try {
      setDebugInfo(`Rufe Kalenderliste ab: ${timeMin.slice(0, 10)} bis ${timeMax.slice(0, 10)}`)
      const authHeaders = { Authorization: `Bearer ${token.access_token}` }
      const calendarResponse = await fetch(`${CALENDAR_API}/users/me/calendarList`, { headers: authHeaders })
      const calendarData = await calendarResponse.json()

      if (calendarData.error) {
        if (calendarData.error.code === 401) {
          setDebugInfo('Token abgelaufen oder nicht akzeptiert. Bitte erneut verbinden.')
          disconnect()
          return
        }
        setError(calendarData.error.message)
        setDebugInfo(`Google API Fehler ${calendarData.error.code || calendarResponse.status}: ${calendarData.error.message}`)
        return
      }

      const calendars = (calendarData.items || []).filter(calendar => !calendar.hidden)
      const eventResponses = await Promise.all(calendars.map(async calendar => {
        const params = new URLSearchParams({
          timeMin,
          timeMax,
          singleEvents: 'true',
          maxResults: '2500',
          orderBy: 'startTime',
        })
        const response = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(calendar.id)}/events?${params}`, { headers: authHeaders })
        const data = await response.json()
        return { calendar, data, status: response.status }
      }))

      const failed = eventResponses.find(result => result.data.error)
      if (failed) {
        setError(failed.data.error.message)
        setDebugInfo(`Kalender "${failed.calendar.summary}" Fehler ${failed.data.error.code || failed.status}: ${failed.data.error.message}`)
        return
      }

      let hiddenCount = 0
      const events = eventResponses.flatMap(({ calendar, data }) => (data.items || [])
        .filter(item => item.status !== 'cancelled')
        .filter(item => {
          const hidden = shouldHideGoogleEvent(item)
          if (hidden) hiddenCount += 1
          return !hidden
        })
        .map(item => {
          const id = `gcal_${calendar.id}_${item.id}`
          const dates = getGoogleEventDates(item)
          return {
            id,
            source: 'google',
            title: item.summary || '(kein Titel)',
            date: dates.date,
            endDate: dates.endDate,
            startTime: item.start?.dateTime ? item.start.dateTime.slice(11, 16) : null,
            endTime: item.end?.dateTime ? item.end.dateTime.slice(11, 16) : null,
            content: item.description || '',
            location: item.location || '',
            calendarName: calendar.summary,
            completed: completedIds.includes(id),
          }
        }))

      localStorage.setItem(EVENTS_KEY, JSON.stringify(events))
      setGoogleEvents(events)
      setLastSync(new Date().toISOString())
      setDebugInfo(`${events.length} Google-Termine aus ${calendars.length} Kalendern geladen.${hiddenCount ? ` ${hiddenCount} Kalenderwochen ausgeblendet.` : ''}`)
    } catch (e) {
      setError(e.message)
      setDebugInfo(`Fetch fehlgeschlagen: ${e.message}`)
      fetchedRef.current = false
    } finally {
      setIsLoading(false)
    }
  }, [token, disconnect, completedIds])

  const toggleComplete = useCallback((id) => {
    setCompletedIds(prev => {
      const next = prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
      saveCompletedIds(next)
      setGoogleEvents(events => {
        const updated = events.map(event => event.id === id ? { ...event, completed: next.includes(id) } : event)
        localStorage.setItem(EVENTS_KEY, JSON.stringify(updated))
        return updated
      })
      return next
    })
  }, [])

  const refresh = useCallback(() => {
    if (token?.access_token && Date.now() < token.expires_at) {
      fetchEvents()
      return
    }

    if (!clientId) {
      setError('Bitte zuerst die Client-ID eingeben.')
      return
    }

    if (!tokenClientRef.current) {
      initTokenClient(clientId)
      setTimeout(() => tokenClientRef.current?.requestAccessToken({ prompt: '' }), 500)
      return
    }

    tokenClientRef.current.requestAccessToken({ prompt: '' })
  }, [clientId, fetchEvents, initTokenClient, token])

  // Fetch events whenever token becomes valid
  useEffect(() => {
    if (!isConnected || fetchedRef.current) return
    fetchedRef.current = true
    fetchEvents()
  }, [isConnected, fetchEvents])

  return {
    googleEvents,
    isConnected,
    connect,
    disconnect,
    refresh,
    toggleComplete,
    isLoading,
    error,
    clientId,
    saveClientId,
    lastSync,
    debugInfo,
  }
}
