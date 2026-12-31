import { useSyncExternalStore } from 'react'
import { createInstallPrompt } from '../pwa/installPrompt.js'

// Created on import, before the first render, so the event is never missed.
const installPrompt = createInstallPrompt(window)

/** How the game can be installed here (INSTALL_METHOD or null), and the action. */
export function useInstallPrompt() {
  const method = useSyncExternalStore(installPrompt.subscribe, installPrompt.getMethod)
  return { method, install: installPrompt.install }
}
