import { useState, useEffect } from 'react'

const STORAGE_KEY = 'kalender_settings'

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"theme":"dark"}')
  } catch {
    return { theme: 'dark' }
  }
}

export function useSettings() {
  const [settings, setSettings] = useState(load)

  useEffect(() => {
    const root = document.documentElement
    if (settings.theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  const setTheme = (theme) => setSettings(s => ({ ...s, theme }))

  return { settings, setTheme }
}
