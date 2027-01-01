import { useSyncExternalStore } from 'react'
import { WAKE_STATUS, serverWake } from '../services/serverWake.js'

const MESSAGES = {
  [WAKE_STATUS.slow]: 'The server is waking up. After a quiet time this can take a minute.',
  [WAKE_STATUS.retrying]: 'Cannot reach the server. Trying again…',
  [WAKE_STATUS.offline]: 'You are offline. The app continues when you are connected.',
  [WAKE_STATUS.failed]: 'The server could not be reached.',
}

/**
 * Says why online data is not here yet. It has its own space above the game,
 * or beside it on wide screens, so it covers nothing. Hidden during a run or
 * race, which must not be resized (.server-notice in index.css).
 */
export function ServerNotice({ wake = serverWake }) {
  const status = useSyncExternalStore(wake.subscribe, wake.getStatus, wake.getStatus)
  return (
    // Always in the page: screen readers only announce changes inside a
    // status region they already know.
    <div role="status" className="server-notice shrink-0">
      {status && (
        <div className="mx-auto mb-3 flex w-fit max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 panel-card border-primary px-3 py-2 text-center text-sm font-medium text-white">
          <span>{MESSAGES[status]}</span>
          {status === WAKE_STATUS.failed && (
            <button type="button" onClick={wake.retry} className="small-button bg-primary text-ink hover:bg-primary-light">
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  )
}
