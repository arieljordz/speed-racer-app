// Decides whether, and how, the game can be installed on this device.

export const INSTALL_METHOD = {
  // The browser gave us its own install dialog to open (Chrome, Edge, ...).
  prompt: 'prompt',
  // iPhone and iPad have no such dialog: the player uses the Share menu.
  iosShare: 'iosShare',
}

function isInstalled(win) {
  return win.navigator.standalone === true || Boolean(win.matchMedia?.('(display-mode: standalone)').matches)
}

function isIos({ userAgent = '', maxTouchPoints = 0 }) {
  // iPads present themselves as Macs, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
}

/**
 * Keeps the browser's install event until the player asks to install.
 * Must be created at startup: the event can fire before the menu renders.
 *
 * @param {Window} win
 */
export function createInstallPrompt(win) {
  const fallback = isIos(win.navigator) && !isInstalled(win) ? INSTALL_METHOD.iosShare : null
  const listeners = new Set()
  let promptEvent = null

  const setPromptEvent = (event) => {
    promptEvent = event
    listeners.forEach((listener) => listener())
  }

  win.addEventListener('beforeinstallprompt', (event) => {
    // Stops the browser's own banner: the menu has a button instead.
    event.preventDefault()
    setPromptEvent(event)
  })
  win.addEventListener('appinstalled', () => setPromptEvent(null))

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    /** One of INSTALL_METHOD, or null when there is nothing to offer. */
    getMethod: () => (promptEvent ? INSTALL_METHOD.prompt : fallback),

    /** Opens the browser's install dialog. Call from a click. */
    async install() {
      const event = promptEvent
      if (!event) return
      // Each event works once. If the player says no, the browser sends a
      // new one when it is ready to be asked again.
      setPromptEvent(null)
      try {
        await event.prompt()
      } catch {
        // The browser refused to open the dialog; the game is unaffected.
      }
    },
  }
}
