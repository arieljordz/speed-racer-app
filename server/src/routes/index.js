import { Router } from 'express'
import mongoose from 'mongoose'
import { createAuthController } from '../controllers/authController.js'
import { getMe, updateMe } from '../controllers/playerController.js'
import {
  leaderboardQuerySchema,
  loginSchema,
  registerSchema,
  submitScoreSchema,
  updatePlayerSchema,
} from '../controllers/schemas.js'
import { getLeaderboard, submitScore } from '../controllers/scoreController.js'
import { optionalAuth, requireAuth } from '../middleware/auth.js'
import { createRateLimiter } from '../middleware/rateLimit.js'
import { validate } from '../middleware/validate.js'

export function createApiRouter(config) {
  const router = Router()
  const auth = createAuthController(config)
  const authLimiter = createRateLimiter(config.rateLimits.auth, config.visitorIpHeader)
  const scoreLimiter = createRateLimiter(config.rateLimits.scores, config.visitorIpHeader)
  const readLimiter = createRateLimiter(config.rateLimits.reads, config.visitorIpHeader)

  // Used by Render's health check and the client's warm-up ping. Reports
  // 503 while the database is unreachable so the host can see the problem.
  router.get('/health', (req, res) => {
    const databaseReady = mongoose.connection.readyState === 1
    res.status(databaseReady ? 200 : 503).json({ status: databaseReady ? 'ok' : 'unavailable' })
  })

  router.post('/auth/register', authLimiter, validate(registerSchema), auth.register)
  router.post('/auth/login', authLimiter, validate(loginSchema), auth.login)

  router.get('/players/me', readLimiter, requireAuth(config), getMe)
  // Profile writes are rare; they share the score limiter's budget.
  router.patch('/players/me', scoreLimiter, requireAuth(config), validate(updatePlayerSchema), updateMe)

  router.post('/scores', scoreLimiter, requireAuth(config), validate(submitScoreSchema), submitScore)
  router.get('/leaderboard', readLimiter, optionalAuth(config), validate(leaderboardQuerySchema, 'query'), getLeaderboard)

  return router
}
