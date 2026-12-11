import { HttpError } from '../middleware/errors.js'
import { User } from '../models/User.js'
import { getOrCreatePlayer, rankForScore } from '../services/players.js'

export async function getMe(req, res) {
  const user = await User.findById(req.user.id)
  if (!user) throw new HttpError(401, 'invalid_token', 'This account no longer exists. Please sign in again.')
  const player = await getOrCreatePlayer(user._id)
  res.json({ user: user.toPublic(), player: player.toPublic(), rank: await rankForScore(player.bestScore) })
}

/** Changes the player's own profile choices (currently the selected racer). */
export async function updateMe(req, res) {
  const user = await User.findById(req.user.id)
  if (!user) throw new HttpError(401, 'invalid_token', 'This account no longer exists. Please sign in again.')
  const player = await getOrCreatePlayer(user._id)
  player.selectedCar = req.body.selectedCar
  await player.save()
  res.json({ player: player.toPublic() })
}
