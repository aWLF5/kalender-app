import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, isSameDay, isSameMonth, addMonths, subMonths,
  parseISO, isToday, getWeek, addWeeks, subWeeks, eachWeekOfInterval
} from 'date-fns'
import { de } from 'date-fns/locale'

export const LOCALE = de

export const TAG_COLORS = [
  { id: 'orange',  name: 'Orange',  bg: 'bg-orange-500', text: 'text-orange-500', dot: '#f97316' },
  { id: 'blue',    name: 'Blau',    bg: 'bg-blue-500',   text: 'text-blue-500',   dot: '#3b82f6' },
  { id: 'green',   name: 'Grün',    bg: 'bg-green-500',  text: 'text-green-500',  dot: '#22c55e' },
  { id: 'purple',  name: 'Lila',    bg: 'bg-purple-500', text: 'text-purple-500', dot: '#a855f7' },
  { id: 'red',     name: 'Rot',     bg: 'bg-red-500',    text: 'text-red-500',    dot: '#ef4444' },
  { id: 'yellow',  name: 'Gelb',    bg: 'bg-yellow-400', text: 'text-yellow-400', dot: '#facc15' },
  { id: 'pink',    name: 'Pink',    bg: 'bg-pink-500',   text: 'text-pink-500',   dot: '#ec4899' },
  { id: 'teal',    name: 'Türkis',  bg: 'bg-teal-500',   text: 'text-teal-500',   dot: '#14b8a6' },
]

export const DEFAULT_EVENT_COLOR = '#9ca3af'
export const GOOGLE_EVENT_COLOR = '#4b5563'

export const getTagColor = (tagColorId) =>
  TAG_COLORS.find(c => c.id === tagColorId) || TAG_COLORS[0]

export const formatDate = (date) => format(date, 'yyyy-MM-dd')

export const getWeeksInMonth = (date) => {
  const start = startOfWeek(startOfMonth(date), { weekStartsOn: 1 })
  const end = endOfWeek(endOfMonth(date), { weekStartsOn: 1 })
  const days = eachDayOfInterval({ start, end })
  const weeks = []
  for (let i = 0; i < days.length; i += 7) {
    const week = days.slice(i, i + 7)
    if (isSameMonth(week[0], date)) weeks.push(week)
  }
  return weeks
}

export const getCalendarWeeks = (startDate, endDate) =>
  eachWeekOfInterval({ start: startDate, end: endDate }, { weekStartsOn: 1 })
    .map(weekStart => eachDayOfInterval({
      start: weekStart,
      end: endOfWeek(weekStart, { weekStartsOn: 1 }),
    }))

export const getWeekDays = (date) => {
  const start = startOfWeek(date, { weekStartsOn: 1 })
  const end = endOfWeek(date, { weekStartsOn: 1 })
  return eachDayOfInterval({ start, end })
}

export const formatMonthYear = (date) =>
  format(date, 'MMMM yyyy', { locale: de })

export const formatDayName = (date) =>
  format(date, 'EEE', { locale: de }).toUpperCase()

export const formatDayFull = (date) =>
  format(date, 'd. MMMM yyyy', { locale: de })

export const getKW = (date) => getWeek(date, { weekStartsOn: 1, firstWeekContainsDate: 4 })

export { isSameDay, isSameMonth, isToday, addMonths, subMonths, parseISO, format, addWeeks, subWeeks, startOfMonth }
