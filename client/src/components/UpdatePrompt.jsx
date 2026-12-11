import { useRegisterSW } from 'virtual:pwa-register/react'
import { UPDATE_CHECK_INTERVAL_MS } from '../pwa/updatePolicy.js'

/**
 * Registers the service worker and shows two notices:
 * - "Ready to play offline" once the game has been cached.
 * - "Update available" when a new version is waiting. The new version is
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
      className="absolute inset-x-2 bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded border-2 border-yellow-300 bg-black/90 px-3 py-2 font-mono text-[clamp(10px,5cqw,13px)] text-white"
    >
      <span>{needRefresh ? 'A new version is ready.' : 'Ready to play offline.'}</span>
      <span className="flex gap-2">
        {needRefresh && (
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="min-h-9 rounded bg-yellow-300 px-3 font-bold text-black uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Update
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setOfflineReady(false)
            setNeedRefresh(false)
          }}
          className="min-h-9 rounded border border-white/40 px-3 uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          {needRefresh ? 'Later' : 'OK'}
        </button>
      </span>
    </div>
  )
}
