import { useState, useRef, useCallback, useEffect, useLayoutEffect } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { getTagColor, formatDate, DEFAULT_EVENT_COLOR, GOOGLE_EVENT_COLOR } from '../utils/dateHelpers'
import DeleteRecurringDialog from './DeleteRecurringDialog'
import { format, parseISO } from 'date-fns'
import { de } from 'date-fns/locale'

function resolveTag(event, tags) {
  if (event.source === 'google') return null
  if (event.tagId && tags) {
    const tag = tags.find(t => t.id === event.tagId)
    if (tag) {
      const color = getTagColor(tag.colorId)
      return { dot: color.dot, name: tag.name }
    }
  }
  return null
}

const SWIPE_THRESHOLD = 0.62 // 62% of screen width triggers action

function formatRange(event) {
  if (!event.endDate || event.endDate === event.date) return null
  try {
    return `${format(parseISO(event.date), 'd. MMM', { locale: de })} – ${format(parseISO(event.endDate), 'd. MMM', { locale: de })}`
  } catch {
    return `${event.date} – ${event.endDate}`
  }
}

function formatSchedule(event) {
  const rangeLabel = formatRange(event)
  if (rangeLabel) {
    try {
      const startLabel = `${format(parseISO(event.date), 'd. MMM', { locale: de })}${event.startTime ? ` ${event.startTime}` : ''}`
      const endLabel = `${format(parseISO(event.endDate), 'd. MMM', { locale: de })}${event.endTime ? ` ${event.endTime}` : ''}`
      return `${startLabel} – ${endLabel}`
    } catch {
      return `${rangeLabel}${event.startTime ? `  •  ${event.startTime}` : ''}${event.endTime ? ` – ${event.endTime}` : ''}`
    }
  }
  if (event.startTime && event.endTime) return `${event.startTime} – ${event.endTime}`
  return event.startTime || null
}

function EventCard({ event, onOpen, onToggle, onDelete, onDeleteOccurrence, tags, dragActive, onLongPressStart, onDragTouchMove, onDragTouchEnd, dragEndedRef }) {
  const [dragX, setDragX] = useState(0)
  const startX = useRef(0)
  const startY = useRef(0)
  const longPressTimer = useRef(null)
  const longPressStarted = useRef(false)
  const dragging = useRef(false)
  const direction = useRef(null)
  const tag = resolveTag(event, tags)
  const isRecurring = event.repeat && event.repeat !== 'never'
  const isGoogle = event.source === 'google'
  const scheduleLabel = formatSchedule(event)
  const eventColor = isGoogle ? GOOGLE_EVENT_COLOR : tag?.dot || DEFAULT_EVENT_COLOR

  const pct = dragX !== 0 ? Math.abs(dragX) / window.innerWidth : 0
  const fillOpacity = Math.min(pct / SWIPE_THRESHOLD, 1)

  const bgStyle = dragX < -8
    ? isGoogle
      ? event.completed
        ? { backgroundColor: `rgba(156,163,175,${fillOpacity})` }
        : { backgroundColor: `rgba(34,197,94,${fillOpacity})` }
      : { backgroundColor: `rgba(239,68,68,${fillOpacity})` }
    : dragX > 8
      ? event.completed
        ? { backgroundColor: `rgba(156,163,175,${fillOpacity})` }
        : { backgroundColor: `rgba(34,197,94,${fillOpacity})` }
      : {}

  const onTouchStart = (e) => {
    // Don't start swipe if drag mode is active
    if (dragActive) return
    const touch = e.touches[0]
    startX.current = touch.clientX
    startY.current = touch.clientY
    longPressStarted.current = false
    window.clearTimeout(longPressTimer.current)
    if (onLongPressStart) {
      longPressTimer.current = window.setTimeout(() => {
        longPressStarted.current = true
        onLongPressStart({ clientX: touch.clientX, clientY: touch.clientY })
      }, 360)
    }
    dragging.current = true
    direction.current = null
  }

  const onTouchMove = (e) => {
    if (dragActive) {
      onDragTouchMove?.(e)
      return
    }
    if (!dragging.current) return
    const dx = e.touches[0].clientX - startX.current
    const dy = e.touches[0].clientY - startY.current

    if (Math.hypot(dx, dy) > 8) {
      window.clearTimeout(longPressTimer.current)
    }

    if (!direction.current) {
      if (Math.abs(dx) > Math.abs(dy) + 4) direction.current = dx > 0 ? 'right' : 'left'
      else if (Math.abs(dy) > Math.abs(dx) + 4) { dragging.current = false; return }
      else return
    }
    if (direction.current === 'left') {
      e.preventDefault()
      setDragX(Math.max(dx, -window.innerWidth * 0.9))
    } else if (direction.current === 'right') {
      e.preventDefault()
      setDragX(Math.min(dx, window.innerWidth * 0.9))
    }
  }

  const onTouchEnd = (e) => {
    window.clearTimeout(longPressTimer.current)
    if (dragActive) {
      onDragTouchEnd?.(e)
      return
    }
    dragging.current = false
    if (longPressStarted.current) {
      longPressStarted.current = false
      setDragX(0)
      direction.current = null
      return
    }
    const threshold = window.innerWidth * SWIPE_THRESHOLD
    if (direction.current === 'left' && dragX < -threshold) {
      if (isGoogle) {
        onToggle(event.id)
      } else if (isRecurring && onDeleteOccurrence) {
        onDeleteOccurrence(event)
      } else {
        onDelete(event.id)
      }
    } else if (direction.current === 'right' && dragX > threshold) {
      onToggle(event.id)
    }
    setDragX(0)
    direction.current = null
  }

  return (
    <div
      data-event-card
      className="relative overflow-hidden select-none"
      style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none', userSelect: 'none' }}
    >
      {/* Full-row background */}
      <div className="absolute inset-0 flex items-center" style={bgStyle}>
        {dragX < -8 && (
          <div className="absolute right-5 flex items-center">
            {isGoogle
              ? <Check size={22} className="text-white" style={{ opacity: fillOpacity }} />
              : <Trash2 size={22} className="text-white" style={{ opacity: fillOpacity }} />
            }
          </div>
        )}
        {dragX > 8 && (
          <div className="absolute left-5 flex items-center">
            <Check size={22} className="text-white" style={{ opacity: fillOpacity }} />
          </div>
        )}
      </div>

      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClick={() => { if (Math.abs(dragX) < 4 && !dragActive && Date.now() - (dragEndedRef?.current ?? 0) > 300) onOpen(event) }}
        className="relative bg-white dark:bg-black flex items-stretch gap-3 px-4 py-4 cursor-pointer transition-colors active:bg-gray-50 dark:active:bg-zinc-950 select-none"
        style={{ transform: `translateX(${dragX}px)`, transition: dragging.current ? 'none' : 'transform 0.25s ease', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', userSelect: 'none' }}
      >
        <div
          className="w-0.5 self-stretch rounded-full flex-shrink-0"
          style={{ backgroundColor: eventColor || 'transparent', opacity: event.completed ? 0.35 : 0.9 }}
        />

        {isGoogle ? (
          <button
            onClick={e => { e.stopPropagation(); onToggle(event.id) }}
            className={`self-center w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
              event.completed ? 'bg-gray-500/70 border-gray-500/70 opacity-50' : 'border-gray-500/90'
            }`}
            style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none', userSelect: 'none' }}
          >
            <span className={`text-[10px] font-bold ${event.completed ? 'text-white' : 'text-gray-400'}`}>G</span>
          </button>
        ) : (
          <button
            onClick={e => { e.stopPropagation(); onToggle(event.id) }}
            className={`self-center w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
              event.completed ? 'bg-orange-500 border-orange-500 opacity-85' : 'border-gray-300 dark:border-zinc-700'
            }`}
            style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none', userSelect: 'none' }}
          >
            {event.completed && <Check size={11} strokeWidth={3} className="text-white" />}
          </button>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-[17px] font-medium leading-snug ${event.completed ? 'text-gray-400 dark:text-zinc-600 opacity-75' : 'text-gray-800 dark:text-gray-100'}`}>
              {event.title || 'Kein Titel'}
            </span>
            {tag?.name && (
              <span className="text-[12px] px-1.5 py-0.5 rounded-full text-white" style={{ backgroundColor: tag.dot }}>
                {tag.name}
              </span>
            )}
          </div>
          {scheduleLabel && (
            <div className={`text-sm mt-0.5 ${event.completed ? 'text-gray-400' : 'text-gray-400'}`}>
              {scheduleLabel}
              {isRecurring && <span className="ml-1">↻</span>}
            </div>
          )}
          {event.content && (
            <div className={`text-sm mt-0.5 truncate ${event.completed ? 'text-gray-400' : 'text-gray-500'}`}>
              {event.content.replace(/\n/g, ' ').slice(0, 60)}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function sortEvents(events) {
  return [...events].sort((a, b) => {
    // Completed last
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    // Within same completed group: by time (nulls last)
    if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime)
    if (a.startTime) return -1
    if (b.startTime) return 1
    return 0
  })
}

export default function EventList({ selectedDate, events, tags = [], onOpenEvent, onToggleComplete, onDeleteEvent, onDeleteOccurrence, onBack, contentClassName = '' }) {
  const [pendingDeleteEvent, setPendingDeleteEvent] = useState(null)
  const [itemOrder, setItemOrder] = useState([])
  const [dragActiveId, setDragActiveId] = useState(null)
  const [dragTop, setDragTop] = useState(0)
  const [dragOverIndex, setDragOverIndex] = useState(null)

  const dragInfo = useRef({ active: false, id: null, startY: 0, currentY: 0, startTop: 0, startLeft: 0, startWidth: 0, originalIndex: 0, currentIndex: 0 })
  const dragEndedAtRef = useRef(0)
  const cardRefs = useRef({}) // id -> DOM element
  const cardPositions = useRef({}) // id -> { top, height }
  const touchStartPos = useRef({ x: 0, y: 0 })

  const dateStr = selectedDate ? formatDate(selectedDate) : null

  // Load saved order before paint so items don't briefly jump on day open.
  useLayoutEffect(() => {
    if (!dateStr) return
    const saved = localStorage.getItem(`kalender_order_${dateStr}`)
    if (saved) {
      try {
        setItemOrder(JSON.parse(saved))
      } catch {
        setItemOrder([])
      }
    } else {
      setItemOrder([])
    }
  }, [dateStr])

  const handleDeleteOccurrence = useCallback((event) => {
    if (event.repeat && event.repeat !== 'never') {
      setPendingDeleteEvent(event)
    } else {
      onDeleteEvent(event.id)
    }
  }, [onDeleteEvent])

  // Build sorted list
  const baseSort = sortEvents(events)

  const incompleteEvents = baseSort.filter(e => !e.completed)
  const completedEvents = baseSort.filter(e => e.completed)

  // Apply custom order to incomplete events
  let orderedIncomplete
  if (itemOrder.length > 0) {
    const orderMap = {}
    itemOrder.forEach((id, idx) => { orderMap[id] = idx })
    orderedIncomplete = [...incompleteEvents].sort((a, b) => {
      const ai = orderMap[a.id] ?? 999999
      const bi = orderMap[b.id] ?? 999999
      return ai - bi
    })
  } else {
    orderedIncomplete = incompleteEvents
  }

  const sorted = [...orderedIncomplete, ...completedEvents]
  const activeDragHeight = dragActiveId ? (cardPositions.current[dragActiveId]?.height || 76) : 0

  const getDragShift = (event) => {
    if (!dragActiveId || dragOverIndex === null || event.completed || event.id === dragActiveId) return 0
    const originalIndex = dragInfo.current.originalIndex
    const eventIndex = orderedIncomplete.findIndex(ev => ev.id === event.id)
    if (eventIndex === -1 || originalIndex === -1) return 0
    if (dragOverIndex > originalIndex && eventIndex > originalIndex && eventIndex <= dragOverIndex) {
      return -activeDragHeight
    }
    if (dragOverIndex < originalIndex && eventIndex >= dragOverIndex && eventIndex < originalIndex) {
      return activeDragHeight
    }
    return 0
  }

  const getPlaceholderShift = () => {
    if (!dragActiveId || dragOverIndex === null) return 0
    const originalIndex = dragInfo.current.originalIndex
    if (originalIndex === -1) return 0
    return (dragOverIndex - originalIndex) * activeDragHeight
  }

  // Always-current ref to avoid stale closures in document listeners
  const orderedIncompleteRef = useRef(orderedIncomplete)
  useEffect(() => { orderedIncompleteRef.current = orderedIncomplete }, [orderedIncomplete])

  const updateCardPositions = useCallback(() => {
    const positions = {}
    Object.entries(cardRefs.current).forEach(([id, el]) => {
      if (el) {
        const rect = el.getBoundingClientRect()
        positions[id] = { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
      }
    })
    cardPositions.current = positions
  }, [])

  const handleLongPressStart = useCallback((event) => (touch) => {
    updateCardPositions()
    const currentIdx = orderedIncompleteRef.current.findIndex(ev => ev.id === event.id)
    const pos = cardPositions.current[event.id]
    const startTop = pos?.top ?? touch.clientY
    dragInfo.current = {
      active: true,
      id: event.id,
      startY: touch.clientY,
      currentY: touch.clientY,
      startTop,
      startLeft: pos?.left ?? 0,
      startWidth: pos?.width ?? window.innerWidth,
      originalIndex: currentIdx,
      currentIndex: currentIdx,
    }
    setDragActiveId(event.id)
    setDragOverIndex(currentIdx)
    setDragTop(startTop)
  }, [updateCardPositions])

  const handleDragTouchMove = useCallback((e) => {
    if (!dragInfo.current.active) return
    e.preventDefault()
    e.stopPropagation()
    const touch = e.touches[0]
    dragInfo.current.currentY = touch.clientY
    setDragTop(dragInfo.current.startTop + (touch.clientY - dragInfo.current.startY))

    const touchY = touch.clientY
    const ids = orderedIncompleteRef.current.map(ev => ev.id)
    let newIndex = dragInfo.current.currentIndex
    for (let i = 0; i < ids.length; i++) {
      const pos = cardPositions.current[ids[i]]
      if (!pos) continue
      if (i === 0 && touchY < pos.top) { newIndex = 0; break }
      if (i === ids.length - 1 && touchY > pos.top + pos.height) { newIndex = ids.length - 1; break }
      const nextPos = cardPositions.current[ids[i + 1]]
      if (nextPos) {
        if (touchY >= pos.top && touchY < nextPos.top + nextPos.height / 2) { newIndex = i; break }
      } else { newIndex = i }
    }
    if (newIndex !== dragInfo.current.currentIndex) {
      dragInfo.current.currentIndex = newIndex
      setDragOverIndex(newIndex)
    }
  }, [])

  const handleDragTouchEnd = useCallback((e) => {
    if (!dragInfo.current.active) return
    e.stopPropagation()
    const finalOrder = orderedIncompleteRef.current.map(ev => ev.id)
    const fromIdx = finalOrder.indexOf(dragInfo.current.id)
    if (fromIdx !== -1 && dragInfo.current.currentIndex !== fromIdx) {
      finalOrder.splice(fromIdx, 1)
      finalOrder.splice(dragInfo.current.currentIndex, 0, dragInfo.current.id)
      setItemOrder([...finalOrder])
    }
    if (dateStr) localStorage.setItem(`kalender_order_${dateStr}`, JSON.stringify(finalOrder))
    dragInfo.current = { active: false, id: null, startY: 0, currentY: 0, startTop: 0, startLeft: 0, startWidth: 0, originalIndex: 0, currentIndex: 0 }
    dragEndedAtRef.current = Date.now()
    setDragActiveId(null)
    setDragOverIndex(null)
    setDragTop(0)
  }, [dateStr])

  const handleListTouchStart = useCallback((e) => {
    const touch = e.touches[0]
    touchStartPos.current = { x: touch.clientX, y: touch.clientY }
  }, [])

  const handleListTouchEnd = useCallback((e) => {
    if (dragInfo.current.active) return
    const touch = e.changedTouches[0]
    const dx = touch.clientX - touchStartPos.current.x
    const dy = touch.clientY - touchStartPos.current.y
    const onCard = e.target.closest?.('[data-event-card]')
    if (!onCard && dx > 80 && Math.abs(dx) > Math.abs(dy) * 1.5 && onBack) {
      onBack()
    }
  }, [onBack])

  if (sorted.length === 0) {
    return (
      <div
        className="flex-1 flex items-center justify-center"
        onTouchStart={handleListTouchStart}
        onTouchEnd={handleListTouchEnd}
      >
        <p className="text-gray-400 dark:text-gray-600 text-lg">Nix zu tun 🧘‍♂️</p>
      </div>
    )
  }

  const draggedEvent = dragActiveId ? sorted.find(event => event.id === dragActiveId) : null
  const placeholderShift = getPlaceholderShift()

  return (
    <>
      <div
        className="flex-1 overflow-y-auto scrollbar-hide"
        onTouchStart={handleListTouchStart}
        onTouchEnd={handleListTouchEnd}
      >
        <div className={contentClassName}>
          {sorted.map((event) => {
            const isDragged = dragActiveId === event.id
            const isIncomplete = !event.completed
            const itemH = cardPositions.current[event.id]?.height || 76
            const dragShift = getDragShift(event)

            return (
              <div
                key={event.id}
                ref={el => { if (isIncomplete) cardRefs.current[event.id] = el }}
                style={{
                  ...(isDragged ? { height: itemH, background: 'rgba(128,128,128,0.08)', borderRadius: 8 } : {}),
                  transform: isDragged ? `translate3d(0, ${placeholderShift}px, 0)` : `translate3d(0, ${dragShift}px, 0)`,
                  transition: isDragged || dragActiveId ? 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
                }}
                onTouchMove={isDragged ? handleDragTouchMove : undefined}
                onTouchEnd={isDragged ? handleDragTouchEnd : undefined}
              >
                <div style={{ transition: 'transform 150ms', opacity: isDragged ? 0 : 1 }}>
                  <EventCard
                    event={event}
                    tags={tags}
                    onOpen={onOpenEvent}
                    onToggle={onToggleComplete}
                    onDelete={onDeleteEvent}
                    onDeleteOccurrence={handleDeleteOccurrence}
                    dragActive={!!dragActiveId}
                    onLongPressStart={isIncomplete ? handleLongPressStart(event) : undefined}
                    onDragTouchMove={isIncomplete ? handleDragTouchMove : undefined}
                    onDragTouchEnd={isIncomplete ? handleDragTouchEnd : undefined}
                    dragEndedRef={dragEndedAtRef}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {draggedEvent && (
        <div
          style={{
            position: 'fixed',
            top: dragTop,
            left: dragInfo.current.startLeft,
            width: dragInfo.current.startWidth,
            zIndex: 100,
            boxShadow: '0 10px 28px rgba(0,0,0,0.28)',
            pointerEvents: 'none',
          }}
        >
          <EventCard
            event={draggedEvent}
            tags={tags}
            onOpen={() => {}}
            onToggle={() => {}}
            onDelete={() => {}}
            onDeleteOccurrence={() => {}}
            dragActive
            dragEndedRef={dragEndedAtRef}
          />
        </div>
      )}

      {pendingDeleteEvent && (
        <DeleteRecurringDialog
          onDeleteOne={() => {
            if (onDeleteOccurrence && pendingDeleteEvent._occurrenceDate) {
              onDeleteOccurrence(pendingDeleteEvent.id, pendingDeleteEvent._occurrenceDate)
            } else {
              onDeleteEvent(pendingDeleteEvent.id)
            }
            setPendingDeleteEvent(null)
          }}
          onDeleteAll={() => {
            onDeleteEvent(pendingDeleteEvent.id)
            setPendingDeleteEvent(null)
          }}
          onCancel={() => setPendingDeleteEvent(null)}
        />
      )}
    </>
  )
}
