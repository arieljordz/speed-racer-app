import { useState } from 'react'
import { loadProgress, saveSettings } from '../services/localProgress.js'

/** Player settings, persisted to local storage on every change. */
export function useSettings() {
  const [settings, setSettings] = useState(() => loadProgress().settings)

  const setSetting = (key, value) => {
    setSettings(saveSettings({ ...settings, [key]: value }))
  }

  return [settings, setSetting]
}
