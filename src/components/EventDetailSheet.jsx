import { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { format, parseISO } from 'date-fns'
import { de } from 'date-fns/locale'
import { ChevronLeft, Tag } from 'lucide-react'
import DateTimeSheet from './DateTimeSheet'
import TagPopup from './TagPopup'
import { getTagColor } from '../utils/dateHelpers'

function formatDateTimeDisplay(date, startTime, endDate, endTime) {
  if (!date) return ''
  try {
    const d = parseISO(date)
    if (endDate && endDate !== date) {
      const startLabel = `${format(d, 'd. MMM', { locale: de })}${startTime ? ` ${startTime}` : ''}`
      const endLabel = `${format(parseISO(endDate), 'd. MMM yyyy', { locale: de })}${endTime ? ` ${endTime}` : ''}`
      return `${startLabel} – ${endLabel}`
    }
    const datePart = format(d, 'd. MMM yyyy', { locale: de })
    if (startTime && endTime) return `${datePart}  •  ${startTime} – ${endTime}`
    return startTime ? `${datePart}  •  ${startTime}` : datePart
  } catch { return date }
}

export default function EventDetailSheet({ event, onSave, onDelete, onClose, tags, onAddTag }) {
  const initialDate = event && Object.prototype.hasOwnProperty.call(event, 'date')
    ? event.date
    : format(new Date(), 'yyyy-MM-dd')
  const [title, setTitle] = useState(event?.title || '')
  const [date, setDate] = useState(initialDate)
  const [endDate, setEndDate] = useState(event?.endDate || null)
  const [startTime, setStartTime] = useState(event?.startTime || null)
  const [endTime, setEndTime] = useState(event?.endTime || null)
  const [repeat, setRepeat] = useState(event?.repeat || 'never')
  const [tagId, setTagId] = useState(event?.tagId || null)
  const [content, setContent] = useState(event?.content || '')
  const [showDateSheet, setShowDateSheet] = useState(false)
  const [showTagPopup, setShowTagPopup] = useState(false)

  const pageRef = useRef()
  const innerRef = useRef()
  const titleRef = useRef()
  const textareaRef = useRef()
  const isNew = !event?.id

  // Touch tracking refs
  const touchStartX = useRef(0)
  const touchStartY = useRef(0)
  const isDragging = useRef(false)

  // Track X/Y transforms separately so viewport compensation + swipe work together
  const txRef = useRef('100%')
  const tyRef = useRef(0)

  const applyTransform = useCallback((tx, ty, transition) => {
    if (!pageRef.current) return
    if (tx !== undefined) txRef.current = tx
    if (ty !== undefined) tyRef.current = ty
    if (transition !== undefined) pageRef.current.style.transition = transition
    pageRef.current.style.transform = `translateX(${txRef.current}) translateY(${tyRef.current}px)`
  }, [])

  // Mount animation: slide in from right
  useEffect(() => {
    requestAnimationFrame(() => applyTransform('0px', undefined, 'transform 320ms cubic-bezier(0.32,0.72,0,1)'))
    const transformCleanup = setTimeout(() => {
      if (!pageRef.current || txRef.current !== '0px' || tyRef.current !== 0) return
      pageRef.current.style.transition = 'none'
      pageRef.current.style.transform = 'none'
    }, 340)
    if (isNew) {
      const focusTitle = () => titleRef.current?.focus({ preventScroll: true })
      focusTitle()
      requestAnimationFrame(focusTitle)
      setTimeout(focusTitle, 80)
    }
    return () => clearTimeout(transformCleanup)
  }, [applyTransform, isNew])

  // Resize inner content to visual viewport height so iOS never needs to scroll
  // the page when keyboard opens → eliminates the flicker entirely.
  // Outer div stays inset-0 so its background covers the area behind the keyboard.
  useEffect(() => {
    if (!window.visualViewport) return
    const update = () => {
      if (innerRef.current) innerRef.current.style.height = `${window.visualViewport.height}px`
    }
    update()
    window.visualViewport.addEventListener('resize', update)
    return () => window.visualViewport.removeEventListener('resize', update)
  }, [])

  const getCurrentData = useCallback(() => {
    const { _dot, checklist, todoItems, ...rest } = event || {}
    return {
      ...rest,
      title: title.trim() || 'Kein Titel',
      date,
      endDate: date && endDate && endDate !== date ? endDate : null,
      startTime: startTime || null,
      endTime: startTime && endTime ? endTime : null,
      repeat,
      tagId: tagId || null,
      tagColor: null,
      tagName: null,
      content,
    }
  }, [event, title, date, endDate, startTime, endTime, repeat, tagId, content])

  const save = useCallback(() => {
    const data = getCurrentData()
    const isEmpty = !title.trim() && !content.trim()
    if (isEmpty && isNew) return
    onSave(data)
  }, [getCurrentData, title, content, isNew, onSave])

  const closeSheet = useCallback(() => {
    save()
    if (pageRef.current) {
      applyTransform('100%', undefined, 'transform 300ms cubic-bezier(0.32,0.72,0,1)')
      setTimeout(onClose, 300)
    } else {
      onClose()
    }
  }, [save, onClose, applyTransform])

  // Swipe-right gesture handlers
  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX
    touchStartY.current = e.touches[0].clientY
    isDragging.current = false
    applyTransform(undefined, undefined, 'none')
  }

  const handleTouchMove = (e) => {
    const dx = e.touches[0].clientX - touchStartX.current
    const dy = e.touches[0].clientY - touchStartY.current

    if (!isDragging.current) {
      if (Math.abs(dx) > Math.abs(dy) && dx > 0) {
        isDragging.current = true
      } else if (Math.abs(dy) > Math.abs(dx)) {
        return
      }
    }

    if (isDragging.current && dx > 0) {
      applyTransform(`${dx}px`, undefined, 'none')
    }
  }

  const handleTouchEnd = (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX.current
    const transition = 'transform 300ms cubic-bezier(0.32,0.72,0,1)'
    if (isDragging.current && dx > 80) {
      save()
      applyTransform('100%', undefined, transition)
      setTimeout(onClose, 300)
    } else {
      applyTransform('0px', undefined, transition)
    }
    isDragging.current = false
  }

  // Smart time detection in title
  const timePattern = /\b([01]?[0-9]|2[0-3]):([0-5][0-9])\b/
  const detectedTime = timePattern.exec(title)?.[0] || null

  const applyDetectedTime = () => {
    if (!detectedTime) return
    setStartTime(detectedTime)
    setTitle(t => t.replace(detectedTime, '').replace(/\s+/g, ' ').trim())
  }

  const dismissDetectedTime = () => {
    // just let user keep typing, no state change needed
  }

  const focusContent = () => {
    requestAnimationFrame(() => {
      const textarea = textareaRef.current
      if (!textarea) return
      textarea.focus()
      const pos = textarea.value.length
      textarea.setSelectionRange(pos, pos)
    })
  }

  const handleContentKeyDown = (e) => {
    const textarea = e.target
    const { value, selectionStart, selectionEnd } = textarea

    // Space after a list marker at line start → convert to a styled list item.
    if (e.key === ' ') {
      const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
      const marker = value.slice(lineStart, selectionStart)
      if (marker === '-' || marker === '*') {
        e.preventDefault()
        const newVal = value.slice(0, selectionStart) + ' ' + value.slice(selectionEnd)
        setContent(newVal)
        requestAnimationFrame(() => textarea.setSelectionRange(selectionStart + 1, selectionStart + 1))
        return
      }
      if (/^\d+[.)]$/.test(marker)) {
        e.preventDefault()
        const newVal = value.slice(0, selectionStart) + ' ' + value.slice(selectionEnd)
        setContent(newVal)
        requestAnimationFrame(() => textarea.setSelectionRange(selectionStart + 1, selectionStart + 1))
        return
      }
    }

    if (e.key !== 'Enter') return

    const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
    const currentLine = value.slice(lineStart, selectionStart)

    // Continue bullet list (• or - or *)
    const bulletMatch = currentLine.match(/^(\s*[•\-\*] )/)
    if (bulletMatch) {
      e.preventDefault()
      const prefix = bulletMatch[0]
      const newValue = value.slice(0, selectionStart) + '\n' + prefix + value.slice(selectionEnd)
      setContent(newValue)
      const newPos = selectionStart + 1 + prefix.length
      requestAnimationFrame(() => textarea.setSelectionRange(newPos, newPos))
      return
    }

    // Continue numbered list (1. or 1))
    const numberedMatch = currentLine.match(/^(\s*)(\d+)([.)]) /)
    if (numberedMatch) {
      e.preventDefault()
      const [, indent, num, sep] = numberedMatch
      const prefix = `${indent}${parseInt(num) + 1}${sep} `
      const newValue = value.slice(0, selectionStart) + '\n' + prefix + value.slice(selectionEnd)
      setContent(newValue)
      const newPos = selectionStart + 1 + prefix.length
      requestAnimationFrame(() => textarea.setSelectionRange(newPos, newPos))
    }
  }

  const renderHighlightedNoteLine = (line, index) => {
    const bulletMatch = line.match(/^(\s*)(•|-|\*)\s+(.*)$/)
    if (bulletMatch) {
      return (
        <div key={index} className="min-h-[1.5em]">
          <span>{bulletMatch[1]}</span>
          <span className="text-orange-500">{bulletMatch[2]}</span>
          <span> {bulletMatch[3]}</span>
        </div>
      )
    }

    const numberMatch = line.match(/^(\s*)(\d+[.)])\s+(.*)$/)
    if (numberMatch) {
      return (
        <div key={index} className="min-h-[1.5em]">
          <span>{numberMatch[1]}</span>
          <span className="text-orange-500">{numberMatch[2]}</span>
          <span> {numberMatch[3]}</span>
        </div>
      )
    }

    return (
      <div key={index} className="min-h-[1.5em]">
        {line || <br />}
      </div>
    )
  }

  // Resolve tag display
  const currentTag = tagId ? tags.find(t => t.id === tagId) : null
  const tagColor = currentTag ? getTagColor(currentTag.colorId) : null

  return (
    <>
      <div
        ref={pageRef}
        style={{ transform: 'translateX(100%) translateY(0px)' }}
        className="fixed inset-0 z-[70] bg-white dark:bg-black h-dvh"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Inner wrapper sized to visual viewport — prevents iOS scroll-to-focus jump */}
        <div
          ref={innerRef}
          style={{ paddingTop: 72 }}
          className="flex flex-col overflow-hidden w-full h-full"
        >
        {/* Header */}
        <div className="flex items-center px-2 py-2 flex-shrink-0">
          <button
            onClick={closeSheet}
            className="p-1 text-gray-500 dark:text-gray-400 active:text-gray-800 dark:active:text-gray-100"
          >
            <ChevronLeft size={26} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-4 pb-4 flex flex-col">
          {/* Date/time */}
          <button
            onClick={() => {
              document.activeElement?.blur?.()
              setShowDateSheet(true)
            }}
            className="flex items-center w-full py-1.5 mb-2"
          >
            <span className="text-lg text-gray-500 dark:text-gray-400">
              {date ? formatDateTimeDisplay(date, startTime, endDate, endTime) : 'Datum hinzufügen'}
              {repeat && repeat !== 'never' && <span className="ml-2 text-orange-400">↻</span>}
            </span>
          </button>

          {/* Title */}
          <div className="pb-2 flex-shrink-0">
            <input
              ref={titleRef}
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Titel"
              className="w-full appearance-none border-0 p-0 text-[24px] leading-[1.18] font-semibold bg-transparent outline-none text-gray-800 dark:text-gray-100 placeholder-gray-300 dark:placeholder-gray-700"
            />
            {detectedTime && !startTime && (
              <div className="flex items-center gap-2 mt-2">
                <button
                  onClick={applyDetectedTime}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 rounded-full text-sm font-medium"
                >
                  <span>⏰</span>
                  {detectedTime} als Uhrzeit setzen
                </button>
                <button onClick={dismissDetectedTime} className="text-sm text-gray-400">✕</button>
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="relative flex-1 min-h-[220px] mt-2 text-[18px] leading-[1.5] font-normal tracking-normal">
            {!content.trim() && (
              <div className="pointer-events-none absolute inset-0 text-[18px] leading-[1.5] font-normal tracking-normal text-gray-300 dark:text-gray-700">
                Notizen, Listen...
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 whitespace-pre-wrap break-words text-[18px] leading-[1.5] font-normal tracking-normal text-gray-700 dark:text-gray-300"
            >
              {content ? content.split('\n').map(renderHighlightedNoteLine) : null}
            </div>
            <textarea
              ref={textareaRef}
              value={content}
              onChange={e => setContent(e.target.value)}
              onKeyDown={handleContentKeyDown}
              spellCheck={false}
              style={{
                WebkitTextFillColor: 'transparent',
                fontSize: '18px',
                lineHeight: '1.5',
                fontWeight: 400,
                letterSpacing: '0px',
              }}
              className="relative z-10 w-full h-full min-h-[220px] appearance-none border-0 p-0 bg-transparent outline-none resize-none text-transparent caret-gray-700 dark:caret-gray-200 whitespace-pre-wrap break-words font-normal tracking-normal"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 px-4 pt-2 pb-3 flex-shrink-0">
          <button
            onClick={() => setShowTagPopup(true)}
            className="w-11 h-11 rounded-full flex items-center justify-center bg-gray-100 dark:bg-[#1c1c1e] active:bg-gray-200 dark:active:bg-[#2c2c2e]"
            aria-label="Tag hinzufügen"
          >
            <Tag
              size={21}
              className="text-gray-500 dark:text-gray-400"
              style={tagColor ? { color: tagColor.dot } : undefined}
            />
          </button>
        </div>
        </div>{/* end innerRef */}
      </div>

      {showDateSheet && createPortal(
        <DateTimeSheet
          date={date}
          endDate={endDate}
          startTime={startTime}
          endTime={endTime}
          repeat={repeat}
          onChange={(d, t, r, e, et) => { setDate(d); setStartTime(t); setRepeat(r); setEndDate(e || null); setEndTime(et || null) }}
          onClose={() => setShowDateSheet(false)}
        />,
        document.body
      )}

      {showTagPopup && createPortal(
        <TagPopup
          tags={tags}
          selectedTagId={tagId}
          onSelect={(id) => setTagId(id)}
          onClose={() => setShowTagPopup(false)}
          onAddTag={(colorId, name) => {
            const newTag = onAddTag(colorId, name)
            setTagId(newTag.id)
          }}
        />,
        document.body
      )}
    </>
  )
}
