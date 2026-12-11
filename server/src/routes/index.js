import { Router } from 'express'
import { createAuthController } from '../controllers/authController.js'
import { getMe } from '../controllers/playerController.js'
import { leaderboardQuerySchema, loginSchema, registerSchema, submitScoreSchema } from '../controllers/schemas.js'
import { getLeaderboard, submitScore } from '../controllers/scoreController.js'
import { optionalAuth, requireAuth } from '../middleware/auth.js'
import { createRateLimiter } from '../middleware/rateLimit.js'
import { validate } from '../middleware/validate.js'

export function createApiRouter(config) {
  const router = Router()
  const auth = createAuthController(config)
  const authLimiter = createRateLimiter(config.rateLimits.auth)
  const scoreLimiter = createRateLimiter(config.rateLimits.scores)
  const readLimiter = createRateLimiter(config.rateLimits.reads)

  router.get('/health', (req, res) => res.json({ status: 'ok' }))

  router.post('/auth/register', authLimiter, validate(registerSchema), auth.register)
  router.post('/auth/login', authLimiter, validate(loginSchema), auth.login)

  router.get('/players/me', readLimiter, requireAuth(config), getMe)

  router.post('/scores', scoreLimiter, requireAuth(config), validate(submitScoreSchema), submitScore)
  router.get('/leaderboard', readLimiter, optionalAuth(config), validate(leaderboardQuerySchema, 'query'), getLeaderboard)

  return router
}
