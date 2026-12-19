import { getWeekDays, isSameDay } from '../utils/dateHelpers'
import { WeekRow } from './MonthView'

export default function WeekStrip({ selectedDate, onSelectDay, getEventsForDate }) {
  const days = getWeekDays(selectedDate)
  return (
    <div className="px-1 pt-2 pb-2">
      <WeekRow
        week={days}
        getEventsForDate={getEventsForDate}
        onSelectDay={(day) => (isSameDay(day, selectedDate) ? onSelectDay(null) : onSelectDay(day))}
        highlightedDate={selectedDate}
      />
    </div>
  )
}
