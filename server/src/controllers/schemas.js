import { z } from 'zod'
import { GAME_MODES, LIMITS, RACER_IDS } from '../config/gameRules.js'

// All schemas are strict: unknown fields are rejected.

export const registerSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_]{3,20}$/, 'Username must be 3 to 20 letters, numbers or underscores'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'Email is too long')
    .pipe(z.email('Enter a valid email address')),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
})

export const loginSchema = z.strictObject({
  // Username or email.
  login: z.string().trim().min(1, 'Enter your username or email').max(254),
  password: z.string().min(1, 'Enter your password').max(128),
})

const count = z.number().int().min(0)

export const submitScoreSchema = z.strictObject({
  score: count,
  distance: count.max(LIMITS.maxDistance),
  carsPassed: count,
  duration: z.number().min(0).max(LIMITS.maxDuration),
  gameMode: z.enum(GAME_MODES).default('classic'),
})

export const leaderboardQuerySchema = z.strictObject({
  mode: z.enum(GAME_MODES).default('classic'),
  limit: z.coerce.number().int().min(1).max(50).default(10),
})

export const updatePlayerSchema = z.strictObject({
  selectedCar: z.enum(RACER_IDS, { error: 'Unknown racer' }),
})
