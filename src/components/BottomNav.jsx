import { CalendarDays, List, Settings } from 'lucide-react'

const TABS = [
  { id: 'calendar', Icon: CalendarDays },
  { id: 'todos', Icon: List },
  { id: 'settings', Icon: Settings },
]

export default function BottomNav({ activeTab, onTabChange }) {
  return (
    <div className="soft-tabbar-edge relative z-50 flex flex-col bg-white dark:bg-black">
      <div className="flex">
        {TABS.map(({ id, Icon }) => {
          const active = activeTab === id
          return (
            <button
              key={id}
              onClick={() => onTabChange(id)}
              className={`flex-1 flex flex-col items-center justify-end pt-2 pb-1 gap-1 transition-colors active:scale-95 ${active ? 'text-orange-500' : 'text-gray-400 dark:text-zinc-500'}`}
            >
              <Icon size={26} strokeWidth={active ? 2.15 : 1.75} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
