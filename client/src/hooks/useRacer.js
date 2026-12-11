import { useEffect, useRef, useState } from 'react'
import { getRacer, isRacerId } from '../game/config/racers.js'
import { loadProgress, saveRacer } from '../services/localProgress.js'

/**
 * The player's chosen racer. Saved locally, and synced to the account when
 * signed in.
 *
 * When the account's choice changes on the server (at sign-in, or after a
 * pick on another device), it replaces the local one. A pick made here is
 * saved locally first, then sent to the server; if that fails (offline),
 * the local pick stays until the account's choice next changes.
 *
 * @param {{ api: object, account: { session: object | null, profile: object | null } }} options
 */
export function useRacer({ api, account }) {
  const [racerId, setRacerId] = useState(() => loadProgress().racerId)
  // The last server value applied, so repeated profile reloads with the
  // same value do not undo a local pick that has not reached the server.
  const appliedServerId = useRef(null)
  const serverId = account.profile?.player?.selectedCar

  useEffect(() => {
    if (!isRacerId(serverId) || serverId === appliedServerId.current) return
    appliedServerId.current = serverId
    setRacerId(saveRacer(serverId))
  }, [serverId])

  // Signing out forgets which server value was applied, so the next
  // account's choice is always taken.
  useEffect(() => {
    if (!account.session) appliedServerId.current = null
  }, [account.session])

  const chooseRacer = (id) => {
    const saved = saveRacer(id)
    setRacerId(saved)
    const session = account.session
    if (session && api.isConfigured) {
      api
        .updatePlayer({ selectedCar: saved }, session.token)
        .then(() => {
          appliedServerId.current = saved
        })
        .catch(() => {
          // Offline or server asleep: the local pick still applies.
        })
    }
  }

  return { racer: getRacer(racerId), chooseRacer }
}
