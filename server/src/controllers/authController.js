import bcrypt from 'bcryptjs'
import { signToken } from '../middleware/auth.js'
import { HttpError } from '../middleware/errors.js'
import { User } from '../models/User.js'
import { getOrCreatePlayer } from '../services/players.js'

const BCRYPT_ROUNDS = 12
// Compared against when no user matches, so a failed login takes the same
// time whether or not the account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS)

export function createAuthController(config) {
  return {
    async register(req, res) {
      const { username, email, password } = req.body
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
      const user = await User.create({ username, email, passwordHash })
      const player = await getOrCreatePlayer(user._id)
      res.status(201).json({ token: signToken(user, config), user: user.toPublic(), player: player.toPublic() })
    },

    async login(req, res) {
      const login = req.body.login.toLowerCase()
      const field = login.includes('@') ? 'email' : 'usernameLower'
      const user = await User.findOne({ [field]: login }).select('+passwordHash')
      const valid = await bcrypt.compare(req.body.password, user?.passwordHash ?? DUMMY_HASH)
      if (!user || !valid) {
        throw new HttpError(401, 'invalid_credentials', 'Incorrect username, email or password')
      }
      const player = await getOrCreatePlayer(user._id)
      res.json({ token: signToken(user, config), user: user.toPublic(), player: player.toPublic() })
    },
  }
}
