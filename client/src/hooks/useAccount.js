import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api as defaultApi } from '../services/api.js'
import { flushPending } from '../services/scoreSync.js'
import { clearSession, loadSession, saveSession } from '../services/session.js'

/**
 * The optional online account: sign in, sign up, sign out, and the player's
 * profile from the server. Also sends any runs queued while offline.
 */
export function useAccount(api = defaultApi) {
  const [session, setSession] = useState(() => (api.isConfigured ? loadSession() : null))
  const [profile, setProfile] = useState(null)
  // The sync in progress, so overlapping calls cannot post a queued run twice.
  const syncing = useRef(null)
  // Cancels loading the profile when the session ends or the page closes.
  const sessionSignal = useRef(null)

  const signOut = useCallback(() => {
    clearSession()
    setSession(null)
    setProfile(null)
  }, [])

  const startSession = (data) => {
    const next = { token: data.token, user: data.user }
    saveSession(next)
    setSession(next)
    setProfile({ player: data.player, rank: null })
    return next
  }

  const signIn = async (login, password) => startSession(await api.login(login, password))
  const register = async (account) => startSession(await api.register(account))

  /** Loads the profile and sends queued runs. Signs out on an expired session. */
  const sync = useCallback(() => {
    if (!session) return Promise.resolve()
    if (syncing.current) return syncing.current
    const signal = sessionSignal.current
    syncing.current = (async () => {
      try {
        const loadProfile = async () => {
          const data = await api.me(session.token, { signal })
          if (!signal?.aborted) setProfile({ player: data.player, rank: data.rank })
        }
        // First, because it waits until the server answers: queued runs are
        // sent only once, so they must not go to a sleeping server.
        await loadProfile()
        if (signal?.aborted) return
        const posted = await flushPending({ api, session })
        if (posted > 0) await loadProfile()
      } catch (error) {
        if (signal?.aborted) return
        if (error instanceof ApiError && error.status === 401) signOut()
        // Server trouble: keep the cached session and try later.
      } finally {
        syncing.current = null
      }
    })()
    return syncing.current
  }, [api, session, signOut])

  // Wake the API once on load, signed in or not, so the first score post
  // or leaderboard view does not wait for a cold start.
  useEffect(() => {
    if (!api.isConfigured) return undefined
    const controller = new AbortController()
    api.warmUp({ signal: controller.signal })
    return () => controller.abort()
  }, [api])

  // Sync when signed in and whenever the connection comes back.
  useEffect(() => {
    if (!session) return undefined
    const controller = new AbortController()
    sessionSignal.current = controller.signal
    const timer = setTimeout(sync, 0)
    // Also retry when the player comes back to the app: the server may have
    // been asleep or down while the browser itself stayed online.
    const onVisible = () => document.visibilityState === 'visible' && sync()
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      controller.abort()
      clearTimeout(timer)
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [session, sync])

  return {
    isConfigured: api.isConfigured,
    session,
    user: session?.user ?? null,
    profile,
    signIn,
    register,
    signOut,
    sync,
  }
}
