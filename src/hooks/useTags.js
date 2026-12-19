import { useState, useCallback } from 'react'
import { v4 as uuidv4 } from 'uuid'

const STORAGE_KEY = 'kalender_tags'

const load = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') }
  catch { return [] }
}
const save = (tags) => localStorage.setItem(STORAGE_KEY, JSON.stringify(tags))

export function useTags() {
  const [tags, setTags] = useState(load)

  const updateAndSave = useCallback((updater) => {
    setTags(prev => { const next = updater(prev); save(next); return next })
  }, [])

  const addTag = useCallback((colorId, name) => {
    const newTag = { id: uuidv4(), colorId, name }
    updateAndSave(prev => [...prev, newTag])
    return newTag
  }, [updateAndSave])

  const updateTag = useCallback((id, changes) => {
    updateAndSave(prev => prev.map(t => t.id === id ? { ...t, ...changes } : t))
  }, [updateAndSave])

  const deleteTag = useCallback((id) => {
    updateAndSave(prev => prev.filter(t => t.id !== id))
  }, [updateAndSave])

  const getTagById = useCallback((id) => {
    return tags.find(t => t.id === id) ?? null
  }, [tags])

  const replaceTags = useCallback((nextTags) => {
    const safeTags = Array.isArray(nextTags) ? nextTags : []
    setTags(safeTags)
    save(safeTags)
  }, [])

  return { tags, addTag, updateTag, deleteTag, getTagById, replaceTags }
}
