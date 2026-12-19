import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import EventList from './EventList'
import EventDetailSheet from './EventDetailSheet'

function sortTodos(events) {
  return [...events].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    return 0
  })
}

export default function TodoScreen({ events, addEvent, updateEvent, deleteEvent, tags, addTag }) {
  const [editingEvent, setEditingEvent] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const todos = useMemo(() => sortTodos(events.filter(event => !event.date)), [events])

  const handleOpenEvent = (event) => {
    setEditingEvent(event)
    setSheetOpen(true)
  }

  const handleNewTodo = () => {
    setEditingEvent({ date: null, title: '', content: '' })
    setSheetOpen(true)
  }

  const handleSaveEvent = (data) => {
    if (data.id) updateEvent(data.id, data)
    else addEvent(data)
  }

  const handleToggleComplete = (id) => {
    const todo = events.find(event => event.id === id)
    if (!todo) return
    updateEvent(id, { completed: !todo.completed })
  }

  return (
    <div className="flex flex-col h-full bg-white dark:bg-black relative overflow-hidden pt-11">
      <div className="soft-header-edge px-4 pb-4 flex-shrink-0 bg-white dark:bg-black relative z-20">
        <h1 className="text-xl font-bold text-gray-800 dark:text-gray-100">To Do</h1>
      </div>

      <EventList
        selectedDate={null}
        events={todos}
        tags={tags}
        onOpenEvent={handleOpenEvent}
        onToggleComplete={handleToggleComplete}
        onDeleteEvent={deleteEvent}
        contentClassName="pt-2"
      />

      <button
        onClick={handleNewTodo}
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
}
