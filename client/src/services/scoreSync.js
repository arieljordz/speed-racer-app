// Posts finished runs to the global leaderboard. Runs that cannot be sent
// (offline, server asleep or down) wait in local storage and are sent the
// next time the player is online and signed in as the same account.
import { ApiError } from './api.js'

export const PENDING_KEY = 'retro-racing:pending:v1'
const MAX_PENDING = 20

export const SYNC_STATUS = {
  posted: 'posted',
  queued: 'queued',
  rejected: 'rejected',
}

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function isRun(run) {
  return (
    run &&
    [run.score, run.distance, run.carsPassed].every((n) => Number.isSafeInteger(n) && n >= 0) &&
    Number.isFinite(run.duration)
  )
}

/** @returns {Array<{ userId: string, run: object }>} */
export function loadPending(storage = defaultStorage()) {
  try {
    const data = JSON.parse(storage?.getItem(PENDING_KEY) ?? '[]')
    return Array.isArray(data) ? data.filter((item) => typeof item?.userId === 'string' && isRun(item.run)) : []
  } catch {
    return []
  }
}

function savePending(items, storage) {
  try {
    if (items.length === 0) storage?.removeItem(PENDING_KEY)
    else storage?.setItem(PENDING_KEY, JSON.stringify(items.slice(-MAX_PENDING)))
  } catch {
    // Storage blocked: queued runs are lost on reload.
  }
}

function toServerRun(run) {
  const { score, distance, carsPassed, duration, gameMode = 'classic' } = run
  return { score, distance, carsPassed, duration, gameMode }
}

/**
 * Sends one run, queueing it if the server cannot be reached.
 * @returns {Promise<{ status: string, rank?: number, message?: string }>}
 */
export async function submitRun(run, { api, session, storage = defaultStorage() }) {
  try {
    const result = await api.submitScore(toServerRun(run), session.token)
    return { status: SYNC_STATUS.posted, rank: result.rank, isPersonalBest: result.isPersonalBest }
  } catch (error) {
    // Temporary problems and expired sessions keep the run for later.
    if (!(error instanceof ApiError) || error.isTemporary || error.status === 401) {
      savePending([...loadPending(storage), { userId: session.user.id, run: toServerRun(run) }], storage)
      return { status: SYNC_STATUS.queued, message: error.message, unauthorized: error.status === 401 }
    }
    return { status: SYNC_STATUS.rejected, message: error.message }
  }
}

/**
 * Sends queued runs that belong to the signed-in account, oldest first.
 * Stops at the first temporary failure; drops runs the server rejects.
 * @returns {Promise<number>} how many runs were posted
 */
export async function flushPending({ api, session, storage = defaultStorage() }) {
  const pending = loadPending(storage)
  const mine = pending.filter((item) => item.userId === session.user.id)
  if (mine.length === 0) return 0

  const others = pending.filter((item) => item.userId !== session.user.id)
  let posted = 0
  const remaining = []
  for (let i = 0; i < mine.length; i++) {
    try {
      await api.submitScore(mine[i].run, session.token)
      posted++
    } catch (error) {
      if (!(error instanceof ApiError) || error.isTemporary || error.status === 401) {
        remaining.push(...mine.slice(i))
        break
      }
      // Rejected by the server: drop it.
    }
  }
  savePending([...others, ...remaining], storage)
  return posted
}
