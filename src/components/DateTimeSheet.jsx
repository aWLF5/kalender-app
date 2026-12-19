import { useState, useRef, useEffect, useCallback } from 'react'
import { Clock, Check, ChevronDown } from 'lucide-react'
import { getWeeksInMonth, formatDate, isSameDay, isToday, addMonths } from '../utils/dateHelpers'
import { format } from 'date-fns'
import { de } from 'date-fns/locale'

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))
const REPEAT_OPTIONS = [
  { value: 'never', label: 'Nie' },
  { value: 'daily', label: 'Täglich' },
  { value: 'weekly', label: 'Wöchentlich' },
  { value: 'biweekly', label: 'Alle 2 Wochen' },
  { value: 'monthly', label: 'Monatlich' },
  { value: 'yearly', label: 'Jährlich' },
]
const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

function splitTime(time) {
  const now = new Date()
  const fallback = [String(now.getHours()).padStart(2, '0'), String(now.getMinutes()).padStart(2, '0')]
  return time ? time.split(':') : fallback
}

function ScrollWheel({ items, value, onChange }) {
  const ref = useRef()
  const ITEM_H = 44

  useEffect(() => {
    if (ref.current) {
      const idx = items.indexOf(value)
      const nextTop = Math.max(0, idx) * ITEM_H
      if (Math.abs(ref.current.scrollTop - nextTop) > 1) {
        ref.current.scrollTop = nextTop
      }
    }
  }, [items, value])

  const onScroll = () => {
    const idx = Math.round(ref.current.scrollTop / ITEM_H)
    const clamped = Math.max(0, Math.min(items.length - 1, idx))
    if (items[clamped] !== value) onChange(items[clamped])
  }

  return (
    <div className="relative h-[220px] overflow-hidden flex-1">
      <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 h-11 bg-black/[0.06] dark:bg-white/10 rounded-xl pointer-events-none z-10" />
      <div
        ref={ref}
        onScroll={onScroll}
        className="h-full overflow-y-scroll scrollbar-hide"
        style={{ scrollSnapType: 'y mandatory', WebkitOverflowScrolling: 'touch' }}
      >
        <div style={{ height: 88 }} />
        {items.map((item, i) => (
          <div
            key={i}
            style={{ height: ITEM_H, scrollSnapAlign: 'center' }}
            className={`flex items-center justify-center text-lg font-light ${item === value ? 'text-gray-900 dark:text-white' : 'text-gray-400 dark:text-gray-600'}`}
          >
            {item}
          </div>
        ))}
        <div style={{ height: 88 }} />
      </div>
    </div>
  )
}

export default function DateTimeSheet({ date, endDate, startTime, endTime, repeat, onChange, onClose }) {
  const [mode, setMode] = useState(() => ((endDate && endDate !== date) || endTime) ? 'duration' : 'date')
  const [currentMonth, setCurrentMonth] = useState(() => {
    if (date) {
      const d = new Date(date + 'T12:00:00')
      return new Date(d.getFullYear(), d.getMonth(), 1)
    }
    return new Date()
  })
  const [selectedDate, setSelectedDate] = useState(date || formatDate(new Date()))
  const [selectedEndDate, setSelectedEndDate] = useState(endDate || date || formatDate(new Date()))
  const [rangeTarget, setRangeTarget] = useState('start')
  const [timeEnabled, setTimeEnabled] = useState(!!startTime || !!endTime)
  const [timeCollapsed, setTimeCollapsed] = useState(!!startTime || !!endTime)
  const [timeTarget, setTimeTarget] = useState('start')
  const [hour, setHour] = useState(() => splitTime(startTime)[0])
  const [minute, setMinute] = useState(() => splitTime(startTime)[1])
  const [endHour, setEndHour] = useState(() => splitTime(endTime || startTime)[0])
  const [endMinute, setEndMinute] = useState(() => splitTime(endTime || startTime)[1])
  const [selectedRepeat, setSelectedRepeat] = useState(repeat || 'never')
  const [repeatOpen, setRepeatOpen] = useState(false)
  const [hasDate, setHasDate] = useState(!!date)

  const sheetRef = useRef()
  const dragStartY = useRef(0)
  const dragOffsetY = useRef(0)
  const dragFrame = useRef(null)
  const calSwipeStartX = useRef(0)
  const calSwipeStartY = useRef(0)

  const isDuration = mode === 'duration'
  const selectedRepeatLabel = REPEAT_OPTIONS.find(opt => opt.value === selectedRepeat)?.label || 'Nie'

  const startTimeValue = useCallback((nextHour = hour, nextMinute = minute, enabled = timeEnabled) => (
    enabled ? `${nextHour}:${nextMinute}` : null
  ), [hour, minute, timeEnabled])

  const endTimeValue = useCallback((nextHour = endHour, nextMinute = endMinute, nextMode = mode, enabled = timeEnabled) => (
    enabled && nextMode === 'duration' ? `${nextHour}:${nextMinute}` : null
  ), [endHour, endMinute, mode, timeEnabled])

  const setSheetY = useCallback((y) => {
    dragOffsetY.current = Math.max(0, y)
    if (dragFrame.current) return

    dragFrame.current = requestAnimationFrame(() => {
      dragFrame.current = null
      if (sheetRef.current) {
        sheetRef.current.style.transform = `translate3d(0, ${dragOffsetY.current}px, 0)`
      }
    })
  }, [])

  useEffect(() => {
    requestAnimationFrame(() => {
      if (sheetRef.current) sheetRef.current.style.transform = 'translate3d(0, 0, 0)'
    })

    return () => {
      if (dragFrame.current) cancelAnimationFrame(dragFrame.current)
    }
  }, [])

  const close = useCallback(() => {
    if (sheetRef.current) {
      if (dragFrame.current) cancelAnimationFrame(dragFrame.current)
      dragFrame.current = null
      sheetRef.current.style.transform = 'translate3d(0, 100%, 0)'
      setTimeout(onClose, 320)
    } else {
      onClose()
    }
  }, [onClose])

  const handleTouchStart = (e) => {
    dragStartY.current = e.touches[0].clientY
    dragOffsetY.current = 0
    if (sheetRef.current) sheetRef.current.style.transition = 'none'
  }

  const handleTouchMove = (e) => {
    const dy = e.touches[0].clientY - dragStartY.current
    if (dy > 0) setSheetY(dy)
  }

  const handleTouchEnd = (e) => {
    const dy = e.changedTouches[0].clientY - dragStartY.current
    if (dragFrame.current) cancelAnimationFrame(dragFrame.current)
    dragFrame.current = null
    if (sheetRef.current) sheetRef.current.style.transition = 'transform 320ms cubic-bezier(0.32,0.72,0,1)'
    if (dy > 120) {
      close()
    } else if (sheetRef.current) {
      sheetRef.current.style.transform = 'translate3d(0, 0, 0)'
    }
  }

  const commitChange = useCallback((nextDate, nextTime, nextRepeat, nextEndDate, nextEndTime, nextMode = mode) => {
    const durationMode = nextMode === 'duration'
    onChange(
      nextDate,
      nextTime,
      nextRepeat,
      durationMode && nextDate && nextEndDate && nextEndDate !== nextDate ? nextEndDate : null,
      durationMode && nextTime && nextEndTime ? nextEndTime : null
    )
  }, [mode, onChange])

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return
    setMode(nextMode)
    setRangeTarget('start')
    setTimeTarget('start')
    const nextEnd = nextMode === 'duration' ? (selectedEndDate || selectedDate) : selectedDate
    setSelectedEndDate(nextEnd)
    commitChange(
      hasDate ? selectedDate : null,
      startTimeValue(),
      selectedRepeat,
      nextEnd,
      endTimeValue(undefined, undefined, nextMode),
      nextMode
    )
  }

  const selectDate = (day) => {
    const ds = formatDate(day)
    setHasDate(true)

    if (!isDuration) {
      setSelectedDate(ds)
      setSelectedEndDate(ds)
      commitChange(ds, startTimeValue(), selectedRepeat, ds, null, 'date')
      return
    }

    if (rangeTarget === 'end') {
      const nextStart = selectedDate && ds < selectedDate ? ds : selectedDate
      const nextEnd = selectedDate && ds < selectedDate ? selectedDate : ds
      setSelectedDate(nextStart)
      setSelectedEndDate(nextEnd)
      commitChange(nextStart, startTimeValue(), selectedRepeat, nextEnd, endTimeValue())
    } else {
      const nextEnd = selectedEndDate && selectedEndDate >= ds ? selectedEndDate : ds
      setSelectedDate(ds)
      setSelectedEndDate(nextEnd)
      setRangeTarget('end')
      commitChange(ds, startTimeValue(), selectedRepeat, nextEnd, endTimeValue())
    }
  }

  const clearDate = () => {
    setHasDate(false)
    setTimeEnabled(false)
    setTimeCollapsed(false)
    setSelectedRepeat('never')
    setRepeatOpen(false)
    setSelectedEndDate(selectedDate)
    commitChange(null, null, 'never', null, null)
  }

  const handleTimeToggle = () => {
    const next = !timeEnabled
    setTimeEnabled(next)
    setTimeCollapsed(false)
    commitChange(
      hasDate ? selectedDate : null,
      startTimeValue(hour, minute, next),
      selectedRepeat,
      selectedEndDate,
      endTimeValue(endHour, endMinute, mode, next)
    )
  }

  const handleHourChange = (h) => {
    if (!isDuration || timeTarget === 'start') {
      setHour(h)
      if (timeEnabled) commitChange(selectedDate, `${h}:${minute}`, selectedRepeat, selectedEndDate, endTimeValue())
    } else {
      setEndHour(h)
      if (timeEnabled) commitChange(selectedDate, startTimeValue(), selectedRepeat, selectedEndDate, `${h}:${endMinute}`)
    }
  }

  const handleMinuteChange = (m) => {
    if (!isDuration || timeTarget === 'start') {
      setMinute(m)
      if (timeEnabled) commitChange(selectedDate, `${hour}:${m}`, selectedRepeat, selectedEndDate, endTimeValue())
    } else {
      setEndMinute(m)
      if (timeEnabled) commitChange(selectedDate, startTimeValue(), selectedRepeat, selectedEndDate, `${endHour}:${m}`)
    }
  }

  const handleRepeat = (r) => {
    setSelectedRepeat(r)
    setRepeatOpen(false)
    commitChange(hasDate ? selectedDate : null, startTimeValue(), r, selectedEndDate, endTimeValue())
  }

  const handleCalTouchStart = (e) => {
    calSwipeStartX.current = e.touches[0].clientX
    calSwipeStartY.current = e.touches[0].clientY
  }

  const handleCalTouchEnd = (e) => {
    const dx = e.changedTouches[0].clientX - calSwipeStartX.current
    const dy = e.changedTouches[0].clientY - calSwipeStartY.current
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 50) {
      if (dx < 0) {
        setCurrentMonth(m => addMonths(m, 1))
      } else {
        setCurrentMonth(m => addMonths(m, -1))
      }
    }
  }

  const weeks = getWeeksInMonth(currentMonth)
  const selectedDateObj = hasDate ? new Date(selectedDate + 'T12:00:00') : null
  const selectedEndDateObj = hasDate && isDuration ? new Date(selectedEndDate + 'T12:00:00') : null
  const currentHour = !isDuration || timeTarget === 'start' ? hour : endHour
  const currentMinute = !isDuration || timeTarget === 'start' ? minute : endMinute

  return (
    <div className="fixed inset-0 z-[90] flex items-end h-dvh">
      <div className="absolute inset-0 bg-black/50 dark:bg-transparent" onClick={close} />
      <div
        ref={sheetRef}
        style={{
          transform: 'translate3d(0, 100%, 0)',
          transition: 'transform 320ms cubic-bezier(0.32,0.72,0,1)',
          paddingBottom: 0,
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
        }}
        className="relative w-full bg-white dark:bg-black rounded-t-2xl max-h-[90vh] overflow-y-auto scrollbar-hide shadow-2xl dark:ring-1 dark:ring-white/10 dark:shadow-[0_-18px_42px_rgba(255,255,255,0.08)] transform-gpu will-change-transform"
      >
        <div
          className="flex items-center justify-between px-4 py-4 cursor-grab touch-none"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <span className="text-lg font-semibold text-gray-800 dark:text-white">
            {format(currentMonth, 'MMMM yyyy', { locale: de })}
          </span>
          <button
            onClick={close}
            className="p-2 text-gray-400 active:text-gray-800 dark:active:text-white"
          >
            <Check size={22} />
          </button>
        </div>

        <div className="px-4 mb-3 flex gap-2">
          <button
            onClick={() => handleModeChange('date')}
            className={`px-3 py-1.5 rounded-full text-base transition-colors ${
              mode === 'date'
                ? 'bg-orange-500 text-white'
                : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300'
            }`}
          >
            Datum
          </button>
          <button
            onClick={() => handleModeChange('duration')}
            className={`px-3 py-1.5 rounded-full text-base transition-colors ${
              mode === 'duration'
                ? 'bg-orange-500 text-white'
                : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300'
            }`}
          >
            Dauer
          </button>
        </div>

        <div className="grid grid-cols-7 px-2 mb-1">
          {DAY_NAMES.map(d => (
            <div key={d} className="text-center text-[13px] text-gray-400 dark:text-gray-500 font-medium py-1">
              {d}
            </div>
          ))}
        </div>

        <div
          className="px-2 mb-4"
          onTouchStart={handleCalTouchStart}
          onTouchEnd={handleCalTouchEnd}
        >
          {weeks.map((week, wi) => (
            <div key={wi} className="grid grid-cols-7">
              {week.map((day, di) => {
                const inMonth = day.getMonth() === currentMonth.getMonth()
                const dayStr = formatDate(day)
                const selStart = hasDate && selectedDateObj && isSameDay(day, selectedDateObj)
                const selEnd = hasDate && isDuration && selectedEndDateObj && isSameDay(day, selectedEndDateObj)
                const inRange = hasDate && isDuration && selectedDate && selectedEndDate && dayStr > selectedDate && dayStr < selectedEndDate
                const tod = isToday(day)
                return (
                  <div key={di} className={`h-9 flex items-center justify-center ${inRange ? 'bg-orange-500/15' : ''}`}>
                    <button
                      onClick={() => selectDate(day)}
                      className={`h-9 w-9 mx-auto flex items-center justify-center rounded-full text-base transition-colors ${
                        selStart || selEnd
                          ? 'bg-orange-500 text-white'
                          : tod
                          ? 'text-orange-400'
                          : inMonth
                          ? 'text-gray-700 dark:text-gray-200'
                          : 'text-gray-300 dark:text-gray-600'
                      }`}
                    >
                      {day.getDate()}
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
        </div>

        {hasDate && (
          <div className="px-4 mb-3 flex gap-2 flex-wrap">
            {isDuration ? (
              <>
                <button
                  onClick={() => setRangeTarget('start')}
                  className={`px-3 py-1.5 rounded-full text-base transition-colors ${
                    rangeTarget === 'start'
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300'
                  }`}
                >
                  Start {format(new Date(`${selectedDate}T12:00:00`), 'd. MMM', { locale: de })}
                </button>
                <button
                  onClick={() => setRangeTarget('end')}
                  className={`px-3 py-1.5 rounded-full text-base transition-colors ${
                    rangeTarget === 'end'
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300'
                  }`}
                >
                  Ende {format(new Date(`${selectedEndDate}T12:00:00`), 'd. MMM', { locale: de })}
                </button>
              </>
            ) : (
              <button className="px-3 py-1.5 rounded-full bg-orange-500 text-white text-base">
                {format(new Date(`${selectedDate}T12:00:00`), 'd. MMM', { locale: de })}
              </button>
            )}
          </div>
        )}

        <div className="px-4 mb-3">
          <button
            onClick={clearDate}
            className={`inline-flex items-center px-3 py-1.5 rounded-full text-base transition-colors ${
              !hasDate
                ? 'bg-orange-500 text-white'
                : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300'
            }`}
          >
            <span>Kein Datum</span>
          </button>
        </div>

        <div className="px-4 mb-2">
          <button onClick={handleTimeToggle} className="flex items-center gap-3 w-full py-2">
            <Clock size={18} className="text-gray-400" />
            <span className="text-base text-gray-600 dark:text-gray-300 flex-1 text-left">Uhrzeit</span>
            <div
              className={`w-11 h-6 rounded-full transition-colors ${
                timeEnabled ? 'bg-orange-500' : 'bg-gray-200 dark:bg-[#3a3a3c]'
              }`}
            >
              <div
                className={`w-5 h-5 bg-white rounded-full mt-0.5 transition-transform shadow-sm ${
                  timeEnabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </div>
          </button>
        </div>

        {timeEnabled && timeCollapsed && (
          <div className="px-4 mb-3 flex gap-2 flex-wrap">
            <button
              className="px-3 py-1.5 rounded-full bg-orange-500 text-white text-base"
              onClick={() => { setTimeTarget('start'); setTimeCollapsed(false) }}
            >
              {isDuration ? `Start ${hour}:${minute}` : `${hour}:${minute}`}
            </button>
            {isDuration && (
              <button
                className="px-3 py-1.5 rounded-full bg-gray-100 dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300 text-base"
                onClick={() => { setTimeTarget('end'); setTimeCollapsed(false) }}
              >
                Ende {endHour}:{endMinute}
              </button>
            )}
          </div>
        )}

        {timeEnabled && !timeCollapsed && (
          <div className="mb-4">
            <div className="px-4 mb-2 flex gap-2">
              <button
                onClick={() => setTimeTarget('start')}
                className={`px-3 py-1.5 rounded-full text-base transition-colors ${
                  !isDuration || timeTarget === 'start'
                    ? 'bg-orange-500 text-white'
                    : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300'
                }`}
              >
                {isDuration ? `Start ${hour}:${minute}` : `${hour}:${minute}`}
              </button>
              {isDuration && (
                <button
                  onClick={() => setTimeTarget('end')}
                  className={`px-3 py-1.5 rounded-full text-base transition-colors ${
                    timeTarget === 'end'
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300'
                  }`}
                >
                  Ende {endHour}:{endMinute}
                </button>
              )}
            </div>
            <div className="flex px-8 gap-4">
              <ScrollWheel items={HOURS} value={currentHour} onChange={handleHourChange} />
              <div className="flex items-center text-3xl text-gray-400 pb-2 self-center">:</div>
              <ScrollWheel items={MINUTES} value={currentMinute} onChange={handleMinuteChange} />
            </div>
            <div className="flex justify-center mt-2 px-4">
              <button
                onClick={() => {
                  setTimeCollapsed(true)
                  setTimeEnabled(true)
                  commitChange(selectedDate, `${hour}:${minute}`, selectedRepeat, selectedEndDate, endTimeValue())
                }}
                className="flex items-center gap-2 px-5 py-2 bg-orange-500 text-white rounded-full text-base font-medium active:bg-orange-600"
              >
                <Check size={16} />
                Übernehmen
              </button>
            </div>
          </div>
        )}

        <div className="px-4 pb-4">
          <button
            onClick={() => setRepeatOpen(open => !open)}
            className="w-full flex items-center justify-between rounded-2xl bg-gray-100 dark:bg-[#2c2c2e] px-3 py-2 text-left active:bg-gray-200 dark:active:bg-[#3a3a3c]"
          >
            <span>
              <span className="block text-[12px] uppercase tracking-wider text-gray-400 dark:text-gray-500">Wiederholen</span>
              <span className="text-base text-gray-700 dark:text-gray-200">{selectedRepeatLabel}</span>
            </span>
            <ChevronDown size={18} className={`text-gray-400 transition-transform ${repeatOpen ? 'rotate-180' : ''}`} />
          </button>

          {repeatOpen && (
            <div className="mt-2 rounded-2xl bg-gray-100 dark:bg-[#1c1c1e] overflow-hidden">
              {REPEAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => handleRepeat(opt.value)}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-base text-gray-700 dark:text-gray-200 active:bg-gray-200 dark:active:bg-[#2c2c2e]"
                >
                  <span>{opt.label}</span>
                  {selectedRepeat === opt.value && <Check size={18} className="text-orange-500" />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="h-10 bg-white dark:bg-black" />
      </div>
    </div>
  )
}
