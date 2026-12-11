import { HttpError } from '../middleware/errors.js'
import { Player } from '../models/Player.js'
import { Score } from '../models/Score.js'
import { User } from '../models/User.js'
import { rankForScore } from '../services/players.js'
import { checkRunPlausibility } from '../services/scoreValidation.js'

export async function submitScore(req, res) {
  const run = req.body
  const problem = checkRunPlausibility(run)
  if (problem) throw new HttpError(422, 'implausible_score', `Score rejected: ${problem}`)

  const user = await User.findById(req.user.id)
  if (!user) throw new HttpError(401, 'invalid_token', 'This account no longer exists. Please sign in again.')

  const entry = await Score.create({ ...run, userId: user._id, username: user.username })
  const player = await Player.findOneAndUpdate(
    { userId: user._id },
    { $inc: { totalGames: 1, totalDistance: run.distance }, $max: { bestScore: run.score } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  )

  res.status(201).json({
    score: { id: String(entry._id), score: entry.score, distance: entry.distance, createdAt: entry.createdAt },
    player: player.toPublic(),
    isPersonalBest: player.bestScore === run.score,
    rank: await rankForScore(player.bestScore),
  })
}

/** Top scores, one entry per player (their best), highest first. */
export async function getLeaderboard(req, res) {
  const { mode, limit } = req.validatedQuery
  const rows = await Score.aggregate([
    { $match: { gameMode: mode } },
    { $sort: { score: -1, createdAt: 1 } },
    {
      $group: {
        _id: '$userId',
        username: { $first: '$username' },
        score: { $first: '$score' },
        distance: { $first: '$distance' },
        createdAt: { $first: '$createdAt' },
      },
    },
    { $sort: { score: -1, createdAt: 1 } },
    { $limit: limit },
  ])

  const entries = rows.map((row, i) => ({
    rank: i + 1,
    username: row.username,
    score: row.score,
    distance: row.distance,
    createdAt: row.createdAt,
    isMe: Boolean(req.user && String(row._id) === req.user.id),
  }))

  let me = null
  if (req.user) {
    const player = await Player.findOne({ userId: req.user.id })
    if (player?.bestScore) me = { bestScore: player.bestScore, rank: await rankForScore(player.bestScore) }
  }

  res.json({ mode, entries, me })
}
