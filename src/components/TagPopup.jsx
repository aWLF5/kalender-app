import { useState, useRef, useEffect, useCallback } from 'react'
import { Check } from 'lucide-react'
import { TAG_COLORS, getTagColor } from '../utils/dateHelpers'

export default function TagPopup({ tags, selectedTagId, onSelect, onClose, onAddTag }) {
  const [newColor, setNewColor] = useState(null)
  const [newName, setNewName] = useState('')

  const sheetRef = useRef()
  const dragStartY = useRef(0)
  const dragOffsetY = useRef(0)
  const dragFrame = useRef(null)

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

  const handleAdd = () => {
    if (!newColor) return
    const name = newName.trim() || TAG_COLORS.find(c => c.id === newColor)?.name || newColor
    onAddTag(newColor, name)
    setNewColor(null)
    setNewName('')
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end h-dvh">
      <div className="absolute inset-0 bg-black/50 dark:bg-transparent" onClick={close} />

      <div
        ref={sheetRef}
        className="relative w-full bg-white dark:bg-black rounded-t-2xl max-h-[85vh] overflow-y-auto scrollbar-hide shadow-2xl dark:ring-1 dark:ring-white/10 dark:shadow-[0_-18px_42px_rgba(255,255,255,0.08)] transform-gpu will-change-transform"
        style={{
          transform: 'translate3d(0, 100%, 0)',
          transition: 'transform 320ms cubic-bezier(0.32,0.72,0,1)',
          paddingBottom: 0,
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
        }}
      >
        {/* Header + drag handle */}
        <div
          className="flex items-center justify-between px-4 py-4 cursor-grab touch-none"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <span className="text-lg font-semibold text-gray-800 dark:text-white">Tags</span>
          <button onClick={close} className="p-2 text-gray-400 active:text-gray-800 dark:active:text-white">
            <Check size={20} />
          </button>
        </div>

        {/* Existing tags */}
        <div>
          <button
            onClick={() => { onSelect(null); close() }}
            className="flex items-center gap-3 w-full px-4 py-2.5 active:bg-gray-100 dark:active:bg-gray-800"
          >
            <div className="w-4 h-4 rounded-full border-2 border-dashed border-gray-300 dark:border-zinc-600 flex-shrink-0" />
            <span className="text-base text-gray-400 flex-1 text-left">Kein Tag</span>
            {!selectedTagId && <Check size={14} className="text-orange-500" />}
          </button>

          {tags.map(tag => {
            const color = getTagColor(tag.colorId)
            const isSelected = selectedTagId === tag.id
            return (
              <button
                key={tag.id}
                onClick={() => { onSelect(tag.id); close() }}
                className="flex items-center gap-3 w-full px-4 py-2.5 active:bg-gray-100 dark:active:bg-gray-800"
              >
                <div
                  className="w-4 h-4 rounded-full flex-shrink-0"
                  style={{ backgroundColor: color.dot }}
                />
                <span className="text-base text-gray-700 dark:text-gray-200 flex-1 text-left">{tag.name}</span>
                {isSelected && <Check size={14} className="text-orange-500" />}
              </button>
            )
          })}
        </div>

        {/* New tag */}
        <div className="px-4 pb-4">
          <p className="text-sm text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Neuer Tag</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {TAG_COLORS.map(c => (
              <button
                key={c.id}
                onClick={() => setNewColor(c.id)}
                className={`w-7 h-7 rounded-full transition-transform active:scale-95 ${
                  newColor === c.id ? 'ring-2 ring-gray-800 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-black' : ''
                }`}
                style={{ backgroundColor: c.dot }}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="Name (optional)"
              className="flex-1 bg-gray-100 dark:bg-[#2c2c2e] rounded-lg px-3 py-2 text-base text-gray-800 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-600 outline-none"
            />
            <button
              onClick={handleAdd}
              disabled={!newColor}
              className={`px-3 py-2 rounded-lg text-base font-medium transition-colors ${
                newColor
                  ? 'bg-orange-500 text-white active:bg-orange-600'
                  : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-300 dark:text-gray-600'
              }`}
            >
              +
            </button>
          </div>
        </div>
        <div className="h-10 bg-white dark:bg-black" />
      </div>
    </div>
  )
}
