import { useRef, useEffect, useLayoutEffect, forwardRef, useImperativeHandle, useState, useMemo, useCallback, memo } from 'react'
import { flushSync } from 'react-dom'
import { startOfWeek } from 'date-fns'
import {
  getCalendarWeeks, formatDate, isToday, isSameDay, getKW, formatMonthYear, addMonths, startOfMonth,
  DEFAULT_EVENT_COLOR, GOOGLE_EVENT_COLOR,
} from '../utils/dateHelpers'

const DAY_HEADER_HEIGHT = 56
const EVENT_ROW_HEIGHT = 17
const EVENT_ROW_GAP = 2
const EVENT_COLUMN_INSET = 1.5
const MAX_EVENT_LANES = 3
const INITIAL_PAST_MONTHS = 36
const INITIAL_FUTURE_MONTHS = 36
const MONTH_PAGE_SIZE = 12
const EXPANDED_WEEK_TOP_PADDING = 4
const EXPANDED_BOX_VERTICAL_MARGIN = 24
const EXPANDED_MOTION_MS = 320
const EXPANDED_CLOSE_TRANSITION_MS = EXPANDED_MOTION_MS
const EXPANDED_CLEANUP_DELAY_MS = EXPANDED_CLOSE_TRANSITION_MS + 90

function EventChip({ event, className = '', style }) {
  const dot = event.source === 'google' ? GOOGLE_EVENT_COLOR : event._dot || DEFAULT_EVENT_COLOR
  const isCompleted = event.completed
  return (
    <div
      className={`h-[17px] text-white text-[11px] leading-[17px] px-1 overflow-hidden whitespace-nowrap ${className}`}
      style={{ backgroundColor: dot, opacity: isCompleted ? 0.36 : 0.92, textOverflow: 'clip', ...style }}
    >
      {event.title || '–'}
    </div>
  )
}

function isMultiDayEvent(event) {
  return Boolean(event.endDate && event.date && event.endDate > event.date)
}

function WeekEventBar({ event, startIndex, endIndex, lane }) {
  const radius = '6px'
  const span = endIndex - startIndex + 1
  const left = `calc(${startIndex * 100 / 7}% + ${EVENT_COLUMN_INSET}px)`
  const width = `calc(${span * 100 / 7}% - ${EVENT_COLUMN_INSET * 2}px)`

  return (
    <EventChip
      event={event}
      className="absolute pointer-events-none"
      style={{
        top: lane * (EVENT_ROW_HEIGHT + EVENT_ROW_GAP),
        left,
        width,
        borderRadius: radius,
      }}
    />
  )
}

function readSavedDayOrder(dateStr) {
  if (!dateStr || typeof localStorage === 'undefined') return []
  try {
    const saved = localStorage.getItem(`kalender_order_${dateStr}`)
    return saved ? JSON.parse(saved) : []
  } catch {
    return []
  }
}

export function sortDayEvents(events, dateStr) {
  const baseSort = [...events].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime)
    if (a.startTime) return -1
    if (b.startTime) return 1
    return 0
  })

  const savedOrder = readSavedDayOrder(dateStr)
  if (savedOrder.length === 0) return baseSort

  const orderMap = {}
  savedOrder.forEach((id, idx) => { orderMap[id] = idx })
  const incomplete = baseSort.filter(event => !event.completed)
  const completed = baseSort.filter(event => event.completed)

  return [
    ...incomplete.sort((a, b) => {
      const ai = orderMap[a.id] ?? 999999
      const bi = orderMap[b.id] ?? 999999
      return ai - bi
    }),
    ...completed,
  ]
}

export function getWeekSegments(week, getEventsForDate) {
  const weekStart = formatDate(week[0])
  const weekEnd = formatDate(week[6])
  const seen = new Set()
  const segments = []

  week.forEach((day, dayIndex) => {
    const dayStr = formatDate(day)
    sortDayEvents(getEventsForDate(dayStr), dayStr).forEach((event, orderIndex) => {
      if (isMultiDayEvent(event)) {
        if (seen.has(event.id) || event.date > weekEnd || event.endDate < weekStart) return
        seen.add(event.id)
        const startIndex = Math.max(0, week.findIndex(weekDay => formatDate(weekDay) >= event.date))
        const reverseEndIndex = [...week].reverse().findIndex(weekDay => formatDate(weekDay) <= event.endDate)
        const endIndex = reverseEndIndex === -1 ? 6 : 6 - reverseEndIndex
        segments.push({
          event,
          startIndex,
          endIndex,
          type: 'multi',
          span: endIndex - startIndex + 1,
          orderIndex,
        })
        return
      }

      segments.push({
        event,
        startIndex: dayIndex,
        endIndex: dayIndex,
        type: 'single',
        span: 1,
        orderIndex,
      })
    })
  })

  return segments.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'multi' ? -1 : 1
    if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex
    if (a.span !== b.span) return b.span - a.span
    if (a.type === 'single' && a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex
    if (a.event.completed !== b.event.completed) return a.event.completed ? 1 : -1
    if (a.event.startTime && b.event.startTime) return a.event.startTime.localeCompare(b.event.startTime)
    if (a.event.startTime) return -1
    if (b.event.startTime) return 1
    return (a.event.title || '').localeCompare(b.event.title || '')
  })
}

export function assignWeekLanes(segments) {
  const lanes = []
  const visible = []
  const hiddenByDay = Array(7).fill(0)

  segments.forEach(segment => {
    let laneIndex = lanes.findIndex(lane => {
      for (let i = segment.startIndex; i <= segment.endIndex; i += 1) {
        if (lane[i]) return false
      }
      return true
    })

    if (laneIndex === -1) {
      laneIndex = lanes.length
      lanes.push(Array(7).fill(false))
    }

    for (let i = segment.startIndex; i <= segment.endIndex; i += 1) {
      lanes[laneIndex][i] = true
    }

    if (laneIndex < MAX_EVENT_LANES) {
      visible.push({ ...segment, lane: laneIndex })
    } else {
      for (let i = segment.startIndex; i <= segment.endIndex; i += 1) {
        hiddenByDay[i] += 1
      }
    }
  })

  const visibleLaneCount = Math.min(lanes.length, MAX_EVENT_LANES)
  return { visible, hiddenByDay, visibleLaneCount }
}

function DayCell({ day, weekNum, highlightedDate, hiddenCount }) {
  const today = isToday(day)
  const selected = highlightedDate && isSameDay(day, highlightedDate)
  const todayIsActive = today && !highlightedDate
  const marked = today || selected
  const showWeekNum = weekNum !== undefined && !marked
  const badgeSize = 'w-10 h-10'
  const badgeStyle = selected || todayIsActive
    ? 'bg-orange-500 text-white'
    : today
      ? 'bg-gray-100 dark:bg-white text-orange-500 shadow-[0_0_0_1px_rgba(255,255,255,0.1)]'
      : 'text-gray-700 dark:text-gray-300'

  return (
    <div
      data-today={today ? 'true' : undefined}
      className="relative flex flex-col py-1 px-0.5 cursor-pointer select-none"
      style={{ height: DAY_HEADER_HEIGHT }}
    >
      <div className="flex flex-col items-center mb-0.5">
        <div className="h-10 flex items-center justify-center">
          <span className={`${badgeSize} flex items-center justify-center rounded-full text-base font-medium ${badgeStyle}`}>
            {day.getDate()}
          </span>
        </div>
        {/* Always render for consistent cell height */}
        <span className="h-3 -mt-0.5 text-[10px] leading-3 text-gray-400 dark:text-gray-600" style={{ opacity: showWeekNum ? 1 : 0 }}>
          W{weekNum ?? '00'}
        </span>
      </div>
      {hiddenCount > 0 && (
        <div className="absolute text-[10px] leading-none text-gray-400 pl-0.5" style={{ top: DAY_HEADER_HEIGHT + MAX_EVENT_LANES * (EVENT_ROW_HEIGHT + EVENT_ROW_GAP) }}>
          +{hiddenCount}
        </div>
      )}
    </div>
  )
}

function monthForWeek(week) {
  return week.find(day => day.getDate() === 1) || week[0]
}

function weekStartsNewMonth(week, index) {
  return index === 0 || week.some(day => day.getDate() === 1)
}

export function WeekEventLayer({ visible, visibleLaneCount }) {
  return (
    <div className="absolute left-0 right-0 z-10 overflow-hidden pointer-events-none" style={{ top: DAY_HEADER_HEIGHT, height: visibleLaneCount * (EVENT_ROW_HEIGHT + EVENT_ROW_GAP) }}>
      {visible.map(({ event, startIndex, endIndex, lane }) => (
        <WeekEventBar
          key={`${event.id}-${startIndex}-${endIndex}-${lane}`}
          event={event}
          startIndex={startIndex}
          endIndex={endIndex}
          lane={lane}
        />
      ))}
    </div>
  )
}

export const WeekRow = memo(function WeekRow({ week, getEventsForDate, onSelectDay, highlightedDate, className = '' }) {
  const { visible, hiddenByDay, visibleLaneCount } = useMemo(
    () => assignWeekLanes(getWeekSegments(week, getEventsForDate)),
    [week, getEventsForDate]
  )
  const weekHeight = DAY_HEADER_HEIGHT + visibleLaneCount * (EVENT_ROW_HEIGHT + EVENT_ROW_GAP) + (hiddenByDay.some(Boolean) ? 14 : 4)

  const handleSelectFromPointer = (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - rect.left) / rect.width
    const dayIndex = Math.max(0, Math.min(6, Math.floor(ratio * 7)))
    onSelectDay(week[dayIndex])
  }

  return (
    <div
      data-week-start={formatDate(week[0])}
      className={`relative cursor-pointer ${className}`}
      style={{ height: weekHeight }}
      onClick={handleSelectFromPointer}
    >
      <div className="relative z-10 grid grid-cols-7">
        {week.map((day, di) => (
          <DayCell
            key={di}
            day={day}
            weekNum={di === 0 ? getKW(day) : undefined}
            highlightedDate={highlightedDate}
            hiddenCount={hiddenByDay[di]}
          />
        ))}
      </div>
      {visible.length > 0 && <WeekEventLayer visible={visible} visibleLaneCount={visibleLaneCount} />}
    </div>
  )
})

const MonthView = forwardRef(function MonthView({ getEventsForDate, onSelectDay, highlightedDate, expandedDate, renderExpandedContent }, ref) {
  const scrollRef = useRef(null)
  const today = new Date()
  const [pastMonthCount, setPastMonthCount] = useState(INITIAL_PAST_MONTHS)
  const [futureMonthCount, setFutureMonthCount] = useState(INITIAL_FUTURE_MONTHS)
  const [initialScrollReady, setInitialScrollReady] = useState(false)
  const topSentinelRef = useRef(null)
  const bottomSentinelRef = useRef(null)
  const pendingPrependScrollHeight = useRef(null)
  const restoreScrollTopRef = useRef(null)
  const previousExpandedWeekRef = useRef(null)
  const closeExpandedTimerRef = useRef(null)
  const openExpandedTimerRef = useRef(null)
  const motionAnimationRef = useRef(null)
  const locallyOpenedDateRef = useRef(null)
  const locallyClosedRef = useRef(false)
  const [expandedBoxHeight, setExpandedBoxHeight] = useState(360)
  const [expandedShellHeight, setExpandedShellHeight] = useState(0)
  const [displayedExpandedDate, setDisplayedExpandedDate] = useState(null)
  const [expandedPhase, setExpandedPhase] = useState('closed')
  const expandedShellHeightRef = useRef(0)

  const setShellHeight = useCallback((height) => {
    expandedShellHeightRef.current = height
    setExpandedShellHeight(height)
  }, [])

  const monthStart = startOfMonth(today)
  const startMonth = addMonths(monthStart, -pastMonthCount)
  const endMonth = addMonths(monthStart, futureMonthCount)
  const weeks = useMemo(
    () => getCalendarWeeks(startMonth, endMonth),
    [startMonth, endMonth]
  )

  const centerToday = useCallback(({ smooth = false } = {}) => {
    const scroller = scrollRef.current
    const el = scroller?.querySelector('[data-today="true"]')
    if (!scroller || !el || scroller.clientHeight <= 0) return false

    const scrollerRect = scroller.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    const nextTop = scroller.scrollTop
      + (elRect.top - scrollerRect.top)
      - scroller.clientHeight / 2
      + elRect.height / 2

    scroller.scrollTo({ top: Math.max(0, nextTop), behavior: smooth ? 'smooth' : 'auto' })
    return true
  }, [])

  const scrollToPosition = useCallback((top, { smooth = true, duration = EXPANDED_CLOSE_TRANSITION_MS } = {}) => {
    const scroller = scrollRef.current
    if (!scroller) return false

    if (motionAnimationRef.current) {
      cancelAnimationFrame(motionAnimationRef.current)
      motionAnimationRef.current = null
    }

    const targetTop = Math.max(0, top)
    if (!smooth) {
      scroller.scrollTop = targetTop
      return true
    }

    const startTop = scroller.scrollTop
    const distance = targetTop - startTop
    if (Math.abs(distance) < 1) {
      scroller.scrollTop = targetTop
      return true
    }

    const startTime = performance.now()
    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration)
      scroller.scrollTop = startTop + distance * progress

      if (progress < 1) {
        motionAnimationRef.current = requestAnimationFrame(step)
      } else {
        scroller.scrollTop = targetTop
        motionAnimationRef.current = null
      }
    }

    motionAnimationRef.current = requestAnimationFrame(step)
    return true
  }, [])

  const getWeekTopForDate = useCallback((date) => {
    const scroller = scrollRef.current
    if (!scroller || !date) return null
    const weekStart = formatDate(startOfWeek(date, { weekStartsOn: 1 }))
    const row = scroller.querySelector(`[data-week-start="${weekStart}"]`)
    if (!row) return null

    const scrollerRect = scroller.getBoundingClientRect()
    const rowRect = row.getBoundingClientRect()
    return scroller.scrollTop + (rowRect.top - scrollerRect.top) - EXPANDED_WEEK_TOP_PADDING
  }, [])

  const scrollWeekToTop = useCallback((date, { smooth = true, duration = EXPANDED_CLOSE_TRANSITION_MS } = {}) => {
    const nextTop = getWeekTopForDate(date)
    if (nextTop === null) return false
    return scrollToPosition(nextTop, { smooth, duration })
  }, [getWeekTopForDate, scrollToPosition])

  const updateExpandedBoxHeight = useCallback((date) => {
    const scroller = scrollRef.current
    if (!scroller || !date) return null
    const weekStart = formatDate(startOfWeek(date, { weekStartsOn: 1 }))
    const row = scroller.querySelector(`[data-week-start="${weekStart}"]`)
    const rowHeight = row?.getBoundingClientRect().height ?? 96
    const nextHeight = Math.max(
      260,
      scroller.clientHeight - EXPANDED_WEEK_TOP_PADDING - rowHeight - EXPANDED_BOX_VERTICAL_MARGIN - 8
    )
    setExpandedBoxHeight(nextHeight)
    return nextHeight
  }, [])

  const animateExpandedMotion = useCallback(({ date, fromHeight, toHeight, fromScrollTop, toScrollTop, onComplete }) => {
    const scroller = scrollRef.current
    if (!scroller || !date) return false

    if (motionAnimationRef.current) {
      cancelAnimationFrame(motionAnimationRef.current)
      motionAnimationRef.current = null
    }

    const weekStart = formatDate(startOfWeek(date, { weekStartsOn: 1 }))
    const shell = scroller.querySelector(`[data-expanded-shell="${weekStart}"]`)
    if (!shell) return false

    shell.style.transition = 'none'
    shell.style.height = `${fromHeight}px`
    scroller.scrollTop = fromScrollTop

    const startTime = performance.now()
    const heightDelta = toHeight - fromHeight
    const scrollDelta = toScrollTop - fromScrollTop

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / EXPANDED_MOTION_MS)
      const nextHeight = fromHeight + heightDelta * progress
      const nextScroll = fromScrollTop + scrollDelta * progress

      shell.style.height = `${nextHeight}px`
      scroller.scrollTop = nextScroll

      if (progress < 1) {
        motionAnimationRef.current = requestAnimationFrame(step)
      } else {
        shell.style.height = `${toHeight}px`
        scroller.scrollTop = toScrollTop
        motionAnimationRef.current = null
        setShellHeight(toHeight)
        onComplete?.()
      }
    }

    motionAnimationRef.current = requestAnimationFrame(step)
    return true
  }, [setShellHeight])

  const startOpenMotion = useCallback((date, height, { fromHeight = 0 } = {}) => {
    const scroller = scrollRef.current
    if (!scroller) return false
    const fromScrollTop = scroller.scrollTop
    const toScrollTop = Math.max(0, getWeekTopForDate(date) ?? fromScrollTop)

    return animateExpandedMotion({
      date,
      fromHeight,
      toHeight: height,
      fromScrollTop,
      toScrollTop,
      onComplete: () => setExpandedPhase('open'),
    })
  }, [animateExpandedMotion, getWeekTopForDate])

  const startOpenExpanded = useCallback((date) => {
    const scroller = scrollRef.current
    if (!scroller || !date) return false

    window.clearTimeout(closeExpandedTimerRef.current)
    window.clearTimeout(openExpandedTimerRef.current)
    if (motionAnimationRef.current) {
      cancelAnimationFrame(motionAnimationRef.current)
      motionAnimationRef.current = null
    }

    const weekStart = formatDate(startOfWeek(date, { weekStartsOn: 1 }))
    const previousWeek = previousExpandedWeekRef.current

    if (!previousWeek) restoreScrollTopRef.current = scroller.scrollTop
    previousExpandedWeekRef.current = weekStart
    locallyOpenedDateRef.current = formatDate(date)
    locallyClosedRef.current = false

    const nextBoxHeight = updateExpandedBoxHeight(date) ?? expandedBoxHeight
    const nextShellHeight = nextBoxHeight + EXPANDED_BOX_VERTICAL_MARGIN

    if (previousWeek) {
      setDisplayedExpandedDate(date)
      setExpandedPhase('open')
    } else {
      flushSync(() => {
        setShellHeight(0)
        setDisplayedExpandedDate(date)
        setExpandedPhase('opening')
      })
    }
    startOpenMotion(date, nextShellHeight, { fromHeight: previousWeek ? expandedShellHeightRef.current : 0 })
    return true
  }, [expandedBoxHeight, setShellHeight, startOpenMotion, updateExpandedBoxHeight])

  const startCloseExpanded = useCallback(() => {
    const scroller = scrollRef.current
    if (!previousExpandedWeekRef.current) return false

    window.clearTimeout(closeExpandedTimerRef.current)
    window.clearTimeout(openExpandedTimerRef.current)
    if (motionAnimationRef.current) {
      cancelAnimationFrame(motionAnimationRef.current)
      motionAnimationRef.current = null
    }
    locallyClosedRef.current = true
    locallyOpenedDateRef.current = null
    setExpandedPhase('closing')
    const closingDate = displayedExpandedDate
    const finishClose = () => {
      previousExpandedWeekRef.current = null
      setDisplayedExpandedDate(null)
      setExpandedPhase('closed')
      restoreScrollTopRef.current = null
      locallyClosedRef.current = false
      setShellHeight(0)
    }

    const didAnimate = closingDate && scroller && restoreScrollTopRef.current !== null && animateExpandedMotion({
      date: closingDate,
      fromHeight: expandedShellHeightRef.current,
      toHeight: 0,
      fromScrollTop: scroller.scrollTop,
      toScrollTop: restoreScrollTopRef.current,
      onComplete: finishClose,
    })

    if (!didAnimate) {
      setShellHeight(0)
      closeExpandedTimerRef.current = window.setTimeout(finishClose, EXPANDED_CLEANUP_DELAY_MS)
    }
    return true
  }, [animateExpandedMotion, displayedExpandedDate, setShellHeight])

  useImperativeHandle(ref, () => ({
    scrollToToday: () => {
      centerToday({ smooth: true })
    },
    scrollWeekToTop,
    startCloseExpanded,
    getWeekOffset: (date) => {
      const scroller = scrollRef.current
      if (!scroller || !date) return 0
      const weekStart = formatDate(startOfWeek(date, { weekStartsOn: 1 }))
      const row = scroller.querySelector(`[data-week-start="${weekStart}"]`)
      if (!row) return 0
      const scrollerRect = scroller.getBoundingClientRect()
      const rowRect = row.getBoundingClientRect()
      return Math.max(0, rowRect.top - scrollerRect.top)
    },
  }), [centerToday, scrollWeekToTop, startCloseExpanded])

  useLayoutEffect(() => {
    let frame = 0
    let cancelled = false

    const tryCenterToday = (attempt = 0) => {
      if (cancelled) return
      if (centerToday() || attempt >= 8) {
        setInitialScrollReady(true)
        return
      }
      frame = requestAnimationFrame(() => tryCenterToday(attempt + 1))
    }

    tryCenterToday()
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [centerToday])

  useEffect(() => {
    return () => {
      window.clearTimeout(closeExpandedTimerRef.current)
      window.clearTimeout(openExpandedTimerRef.current)
      if (motionAnimationRef.current) {
        cancelAnimationFrame(motionAnimationRef.current)
        motionAnimationRef.current = null
      }
    }
  }, [])

  useLayoutEffect(() => {
    const previousHeight = pendingPrependScrollHeight.current
    const scroller = scrollRef.current
    if (previousHeight !== null && scroller) {
      scroller.scrollTop += scroller.scrollHeight - previousHeight
      pendingPrependScrollHeight.current = null
    }
  }, [pastMonthCount])

  useEffect(() => {
    const scroller = scrollRef.current
    const topSentinel = topSentinelRef.current
    const bottomSentinel = bottomSentinelRef.current
    if (!scroller || !topSentinel || !bottomSentinel) return

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      if (entry.target === topSentinel) {
        pendingPrependScrollHeight.current = scroller.scrollHeight
        setPastMonthCount(c => c + MONTH_PAGE_SIZE)
      } else if (entry.target === bottomSentinel) {
        setFutureMonthCount(c => c + MONTH_PAGE_SIZE)
      }
    }, { root: scroller, rootMargin: '800px 0px' })

    observer.observe(topSentinel)
    observer.observe(bottomSentinel)
    return () => observer.disconnect()
  }, [])

  const expandedWeekStart = displayedExpandedDate ? formatDate(startOfWeek(displayedExpandedDate, { weekStartsOn: 1 })) : null

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    const previousWeek = previousExpandedWeekRef.current

    if (expandedDate) {
      if (locallyOpenedDateRef.current === formatDate(expandedDate)) {
        locallyOpenedDateRef.current = null
        return
      }
      window.clearTimeout(closeExpandedTimerRef.current)
      window.clearTimeout(openExpandedTimerRef.current)
      if (motionAnimationRef.current) {
        cancelAnimationFrame(motionAnimationRef.current)
        motionAnimationRef.current = null
      }
      if (!previousWeek) restoreScrollTopRef.current = scroller?.scrollTop ?? 0
      const nextBoxHeight = updateExpandedBoxHeight(expandedDate) ?? expandedBoxHeight
      const nextShellHeight = nextBoxHeight + EXPANDED_BOX_VERTICAL_MARGIN
      if (previousWeek) {
        setDisplayedExpandedDate(expandedDate)
        setExpandedPhase('open')
      } else {
        flushSync(() => {
          setShellHeight(0)
          setDisplayedExpandedDate(expandedDate)
          setExpandedPhase('opening')
        })
      }
      previousExpandedWeekRef.current = formatDate(startOfWeek(expandedDate, { weekStartsOn: 1 }))
      startOpenMotion(expandedDate, nextShellHeight, { fromHeight: previousWeek ? expandedShellHeightRef.current : 0 })
    } else if (previousWeek) {
      if (locallyClosedRef.current) return
      window.clearTimeout(closeExpandedTimerRef.current)
      window.clearTimeout(openExpandedTimerRef.current)
      setExpandedPhase('closing')
      const closingDate = displayedExpandedDate
      const finishClose = () => {
        previousExpandedWeekRef.current = null
        setDisplayedExpandedDate(null)
        setExpandedPhase('closed')
        restoreScrollTopRef.current = null
        setShellHeight(0)
      }
      const didAnimate = closingDate && scroller && restoreScrollTopRef.current !== null && animateExpandedMotion({
        date: closingDate,
        fromHeight: expandedShellHeightRef.current,
        toHeight: 0,
        fromScrollTop: scroller.scrollTop,
        toScrollTop: restoreScrollTopRef.current,
        onComplete: finishClose,
      })
      if (!didAnimate) {
        setShellHeight(0)
        closeExpandedTimerRef.current = window.setTimeout(finishClose, EXPANDED_CLEANUP_DELAY_MS)
      }
    }

    return undefined
  }, [animateExpandedMotion, displayedExpandedDate, expandedBoxHeight, expandedDate, expandedWeekStart, setShellHeight, startOpenMotion, updateExpandedBoxHeight])

  useEffect(() => {
    if (!displayedExpandedDate) return
    const onResize = () => {
      const nextBoxHeight = updateExpandedBoxHeight(displayedExpandedDate)
      if (nextBoxHeight !== null && expandedPhase !== 'closing') {
        setShellHeight(nextBoxHeight + EXPANDED_BOX_VERTICAL_MARGIN)
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [displayedExpandedDate, expandedPhase, setShellHeight, updateExpandedBoxHeight])

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller || !(displayedExpandedDate && expandedPhase !== 'closed')) return

    const preventCalendarScroll = (event) => {
      if (event.target.closest?.('.calendar-expanded-day-box')) return
      event.preventDefault()
    }

    scroller.addEventListener('touchmove', preventCalendarScroll, { passive: false })
    return () => scroller.removeEventListener('touchmove', preventCalendarScroll)
  }, [displayedExpandedDate, expandedPhase])

  const handleSelectDay = useCallback((day) => {
    if (displayedExpandedDate && day && isSameDay(day, displayedExpandedDate)) {
      startCloseExpanded()
    } else if (day) {
      startOpenExpanded(day)
    }
    onSelectDay(day)
  }, [displayedExpandedDate, onSelectDay, startCloseExpanded, startOpenExpanded])

  return (
    <div
      ref={scrollRef}
      className={`flex-1 overflow-x-hidden scrollbar-hide h-full bg-white dark:bg-black ${displayedExpandedDate && expandedPhase !== 'opening' ? 'overflow-y-hidden' : 'overflow-y-auto'}`}
      style={{ opacity: initialScrollReady ? 1 : 0, visibility: initialScrollReady ? 'visible' : 'hidden', overflowAnchor: 'none' }}
    >
      <div className="px-1 pt-2 overflow-x-hidden">
        <div ref={topSentinelRef} className="h-1" />
        {weeks.map((week, i) => (
          <div key={formatDate(week[0])}>
            {weekStartsNewMonth(week, i) && (
              <div className="px-3 pt-6 pb-1" data-month-label={formatDate(startOfMonth(monthForWeek(week)))}>
                <span className="text-lg font-semibold text-gray-800 dark:text-gray-100">{formatMonthYear(monthForWeek(week))}</span>
              </div>
            )}
            <WeekRow
              week={week}
              getEventsForDate={getEventsForDate}
              onSelectDay={handleSelectDay}
              highlightedDate={highlightedDate}
            />
            {renderExpandedContent && (
              <div
                className="overflow-hidden"
                data-expanded-shell={formatDate(week[0])}
                style={{
                 '--expanded-day-box-height': `${expandedBoxHeight + EXPANDED_BOX_VERTICAL_MARGIN}px`,
                  height: expandedWeekStart === formatDate(week[0]) ? expandedShellHeight : 0,
                  transition: 'none',
                  willChange: 'height',
                  overflowAnchor: 'none',
                }}
              >
                {expandedWeekStart === formatDate(week[0]) && renderExpandedContent({ height: expandedBoxHeight, date: displayedExpandedDate, phase: expandedPhase })}
              </div>
            )}
          </div>
        ))}
      </div>
      <div ref={bottomSentinelRef} className="h-4" />
    </div>
  )
})

export default memo(MonthView)
