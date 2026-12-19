import { useState, useCallback } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'

const STORAGE_KEY = 'kalender_events'

const load = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') }
  catch { return [] }
}
const save = (events) => localStorage.setItem(STORAGE_KEY, JSON.stringify(events))

const normalizeEvent = (event) => ({
  ...event,
  endDate: event?.date && event?.endDate && event.endDate > event.date ? event.endDate : null,
})

const isWithinEventRange = (event, dateStr) => {
  if (!event.date || !event.endDate) return false
  return dateStr >= event.date && dateStr <= event.endDate
}

const repeatStartsOn = (event, dateStr) => {
  if (event.date === dateStr) return true
  if (!event.repeat || event.repeat === 'never') return false
  const eventDate = parseISO(event.date)
  const checkDate = parseISO(dateStr)
  if (checkDate < eventDate) return false
  switch (event.repeat) {
    case 'daily': return true
    case 'weekly': return eventDate.getDay() === checkDate.getDay()
    case 'biweekly': {
      const daysDiff = Math.round(Math.abs(checkDate - eventDate) / (1000 * 60 * 60 * 24))
      return eventDate.getDay() === checkDate.getDay() && daysDiff % 14 === 0
    }
    case 'monthly': return eventDate.getDate() === checkDate.getDate()
    case 'yearly':
      return eventDate.getMonth() === checkDate.getMonth() &&
             eventDate.getDate() === checkDate.getDate()
    default: return false
  }
}

const eventOccursOn = (event, dateStr) => {
  if (!event.date) return false
  if (isWithinEventRange(event, dateStr)) return true
  if (repeatStartsOn(event, dateStr)) return true

  if (event.repeat && event.repeat !== 'never' && event.endDate) {
    const durationDays = differenceInCalendarDays(parseISO(event.endDate), parseISO(event.date))
    for (let offset = 1; offset <= durationDays; offset += 1) {
      const possibleStart = addDays(parseISO(dateStr), -offset)
      const possibleStartStr = format(possibleStart, 'yyyy-MM-dd')
      if (repeatStartsOn(event, possibleStartStr)) return true
    }
  }

  return false
}

export function useEvents() {
  const [events, setEvents] = useState(load)

  const updateAndSave = useCallback((updater) => {
    setEvents(prev => { const next = updater(prev); save(next); return next })
  }, [])

  const addEvent = useCallback((event) => {
    const newEvent = normalizeEvent({ id: uuidv4(), completed: false, content: '', ...event })
    updateAndSave(prev => [...prev, newEvent])
    return newEvent
  }, [updateAndSave])

  const updateEvent = useCallback((id, changes) => {
    updateAndSave(prev => prev.map(e => e.id === id ? normalizeEvent({ ...e, ...changes }) : e))
  }, [updateAndSave])

  const deleteEvent = useCallback((id) => {
    updateAndSave(prev => prev.filter(e => e.id !== id))
  }, [updateAndSave])

  const getEventsForDate = useCallback((dateStr) => {
    return events
      .filter(e => eventOccursOn(e, dateStr))
      .filter(e => !(e.deletedDates || []).includes(dateStr))
      .map(e => {
        if (!e.repeat || e.repeat === 'never') return e
        const completed = (e.completedDates || []).includes(dateStr)
        return { ...e, completed, _occurrenceDate: dateStr }
      })
  }, [events])

  const toggleOccurrenceComplete = useCallback((id, dateStr) => {
    updateAndSave(prev => prev.map(e => {
      if (e.id !== id) return e
      if (!e.repeat || e.repeat === 'never') {
        return { ...e, completed: !e.completed }
      }
      const completedDates = e.completedDates || []
      const next = completedDates.includes(dateStr)
        ? completedDates.filter(d => d !== dateStr)
        : [...completedDates, dateStr]
      return { ...e, completedDates: next }
    }))
  }, [updateAndSave])

  const deleteOccurrence = useCallback((id, dateStr) => {
    updateAndSave(prev => prev.map(e => {
      if (e.id !== id) return e
      return { ...e, deletedDates: [...(e.deletedDates || []), dateStr] }
    }))
  }, [updateAndSave])

  const replaceEvents = useCallback((nextEvents) => {
    const safeEvents = Array.isArray(nextEvents) ? nextEvents.map(normalizeEvent) : []
    setEvents(safeEvents)
    save(safeEvents)
  }, [])

  return { events, addEvent, updateEvent, deleteEvent, getEventsForDate, toggleOccurrenceComplete, deleteOccurrence, replaceEvents }
}
