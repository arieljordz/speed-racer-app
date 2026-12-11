import { Player } from '../models/Player.js'

/** Returns the player profile for a user, creating it if missing. */
export function getOrCreatePlayer(userId) {
  return Player.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  )
}

/** Global rank of a best score: 1 + players with a strictly higher best. */
export async function rankForScore(bestScore) {
  if (!bestScore) return null
  return (await Player.countDocuments({ bestScore: { $gt: bestScore } })) + 1
}
