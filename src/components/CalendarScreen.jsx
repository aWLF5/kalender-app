import { useState, useRef, forwardRef, useImperativeHandle, useCallback } from 'react'
import { Plus } from 'lucide-react'
import MonthView from './MonthView'
import EventList from './EventList'
import EventDetailSheet from './EventDetailSheet'
import { formatDate, getTagColor, DEFAULT_EVENT_COLOR, isSameDay } from '../utils/dateHelpers'

const DAY_NAMES = ['M', 'D', 'M', 'D', 'F', 'S', 'S']

const CalendarScreen = forwardRef(function CalendarScreen(
  { events, googleEvents = [], toggleGoogleComplete, addEvent, updateEvent, deleteEvent, getEventsForDate,
    toggleOccurrenceComplete, deleteOccurrence, tags, addTag },
  ref
) {
  const [selectedDate, setSelectedDate] = useState(null)
  const [viewState, setViewState] = useState('month')
  const [highlightedDate, setHighlightedDate] = useState(null)
  const [editingEvent, setEditingEvent] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const monthViewRef = useRef()
  const edgeSwipeRef = useRef({ active: false, x: 0, y: 0 })

  const closeDayView = useCallback((clearHighlight = false) => {
    monthViewRef.current?.startCloseExpanded?.()
    if (clearHighlight) setHighlightedDate(null)
    setSelectedDate(null)
    setViewState('month')
  }, [])

  useImperativeHandle(ref, () => ({
    goHome: () => {
      if (viewState !== 'month') closeDayView(true)
      else setHighlightedDate(null)
      requestAnimationFrame(() => monthViewRef.current?.scrollToToday())
    }
  }), [closeDayView, viewState])

  const handleSelectDay = useCallback((day) => {
    if (day) {
      if (viewState === 'day' && selectedDate && isSameDay(day, selectedDate)) {
        closeDayView(false)
        return
      }
      setSelectedDate(day)
      setHighlightedDate(day)
      setViewState('day')
    } else {
      closeDayView(false)
    }
  }, [closeDayView, selectedDate, viewState])

  const handleOpenEvent = (event) => {
    if (event.source === 'google') return
    setEditingEvent(event)
    setSheetOpen(true)
  }

  const handleNewEvent = () => {
    const dateStr = viewState !== 'month' && selectedDate ? formatDate(selectedDate) : formatDate(new Date())
    setEditingEvent({ date: dateStr, title: '', content: '' })
    setSheetOpen(true)
  }

  const handleSaveEvent = (data) => {
    if (data.id) updateEvent(data.id, data)
    else addEvent(data)
  }

  const handleTouchStart = useCallback((event) => {
    if (viewState !== 'day' || sheetOpen) return
    const touch = event.touches[0]
    edgeSwipeRef.current = { active: touch.clientX <= 28, x: touch.clientX, y: touch.clientY }
  }, [sheetOpen, viewState])

  const handleTouchEnd = useCallback((event) => {
    if (!edgeSwipeRef.current.active) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - edgeSwipeRef.current.x
    const dy = touch.clientY - edgeSwipeRef.current.y
    edgeSwipeRef.current = { active: false, x: 0, y: 0 }
    if (dx > 70 && Math.abs(dx) > Math.abs(dy) * 1.4) closeDayView(false)
  }, [closeDayView])

  const handleToggleComplete = useCallback((id) => {
    const ev = events.find(e => e.id === id)
    const googleEvent = googleEvents.find(e => e.id === id)
    if (googleEvent) {
      toggleGoogleComplete(id)
      return
    }
    if (!ev) return
    if (ev.repeat && ev.repeat !== 'never' && selectedDate) {
      toggleOccurrenceComplete(id, formatDate(selectedDate))
    } else {
      updateEvent(id, { completed: !ev.completed })
    }
  }, [events, googleEvents, selectedDate, toggleGoogleComplete, toggleOccurrenceComplete, updateEvent])

  // Resolve tag dot color for chips
  const getMergedEventsForDate = useCallback((dateStr) => {
    const local = getEventsForDate(dateStr).map(e => {
      const tag = e.tagId ? tags.find(t => t.id === e.tagId) : null
      const color = tag ? getTagColor(tag.colorId) : null
      return { ...e, _dot: color?.dot || DEFAULT_EVENT_COLOR }
    })
    const goog = googleEvents.filter(e => {
      if (!e.date) return false
      return e.endDate ? dateStr >= e.date && dateStr <= e.endDate : e.date === dateStr
    })
    return [...local, ...goog]
  }, [getEventsForDate, googleEvents, tags])

  const showDayBox = Boolean(selectedDate) && viewState === 'day'

  return (
    <div
      className="calendar-no-select flex flex-col h-full bg-white dark:bg-black relative overflow-hidden pt-11"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="soft-header-edge bg-white dark:bg-black relative z-20 flex-shrink-0">
        <div className="px-4 pb-2">
          <h1 className="text-xl font-bold text-gray-800 dark:text-gray-100">Kalender</h1>
        </div>
        <div className="grid grid-cols-7 px-1 pb-2">
          {DAY_NAMES.map((d, i) => (
            <div key={`${d}-${i}`} className="text-center text-[13px] font-medium text-gray-400">{d}</div>
          ))}
        </div>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <MonthView
          ref={monthViewRef}
          getEventsForDate={getMergedEventsForDate}
          onSelectDay={handleSelectDay}
          highlightedDate={highlightedDate}
          expandedDate={showDayBox ? selectedDate : null}
          renderExpandedContent={({ height, date }) => {
            const expandedDay = date || selectedDate
            const expandedEvents = expandedDay ? getMergedEventsForDate(formatDate(expandedDay)) : []
            return (
              <div
                className="calendar-expanded-day-box mx-3 my-3 flex flex-col overflow-hidden rounded-[18px] bg-zinc-100 dark:bg-zinc-900"
                style={{ height }}
              >
                <EventList
                  selectedDate={expandedDay}
                  events={expandedEvents}
                  tags={tags}
                  onOpenEvent={handleOpenEvent}
                  onToggleComplete={handleToggleComplete}
                  onDeleteEvent={deleteEvent}
                  onDeleteOccurrence={deleteOccurrence}
                  onBack={() => handleSelectDay(null)}
                  contentClassName="pt-2"
                />
              </div>
            )
          }}
        />
      </div>

      {/* FAB — fixed so it always sits above the tab bar */}
      <button
        onClick={handleNewEvent}
        className="fixed right-4 w-14 h-14 bg-orange-500 rounded-full shadow-lg flex items-center justify-center active:scale-95 transition-transform z-40"
        style={{ bottom: 60 }}
      >
        <Plus size={28} className="text-white" strokeWidth={2.5} />
      </button>

      {sheetOpen && editingEvent && (
        <EventDetailSheet
          event={editingEvent}
          onSave={handleSaveEvent}
          onDelete={deleteEvent}
          onClose={() => { setSheetOpen(false); setEditingEvent(null) }}
          tags={tags}
          onAddTag={(colorId, name) => addTag(colorId, name)}
        />
      )}
    </div>
  )
})

export default CalendarScreen
