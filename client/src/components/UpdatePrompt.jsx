import { useRegisterSW } from 'virtual:pwa-register/react'
import { UPDATE_CHECK_INTERVAL_MS } from '../pwa/updatePolicy.js'

/**
 * Registers the service worker and shows two notices:
 * - "Ready to play offline" once the game has been cached.
 * - "A new version is ready" when a new version is waiting. The new version is
 *   only applied when the player chooses, never during a run.
 *
 * @param {{ visible: boolean }} props  false while a run is in progress;
 *   notices wait until the player is back on a menu screen.
 */
export function UpdatePrompt({ visible }) {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Long-open tabs (an installed app can stay open for days) check for
      // updates periodically, not only on page load.
      if (registration) {
        setInterval(() => {
          if (navigator.onLine) registration.update().catch(() => {})
        }, UPDATE_CHECK_INTERVAL_MS)
      }
    },
    onRegisterError() {
      // Without a service worker the game still works online; nothing to show.
    },
  })

  if (!visible || (!offlineReady && !needRefresh)) return null

  return (
    <div
      role="status"
      className="relative z-10 m-2 flex shrink-0 flex-wrap items-center justify-between gap-2 panel-card border-primary px-3 py-2 text-[clamp(12px,5cqw,14px)] font-medium text-white"
    >
      <span>{needRefresh ? 'A new version is ready.' : 'Ready to play offline.'}</span>
      <span className="flex gap-2">
        {needRefresh && (
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="small-button bg-primary text-ink hover:bg-primary-light"
          >
            Reload
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setOfflineReady(false)
            setNeedRefresh(false)
          }}
          className="small-button"
        >
          {needRefresh ? 'Later' : 'OK'}
        </button>
      </span>
    </div>
  )
}
