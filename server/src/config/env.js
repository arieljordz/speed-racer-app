// Reads and validates configuration from environment variables. Secrets
// never have defaults in production: the server refuses to start instead.
import { fileURLToPath } from 'node:url'

// Where `npm run build` in client/ puts the built frontend.
const CLIENT_DIR = fileURLToPath(new URL('../../../client/dist', import.meta.url))

const DEV_JWT_SECRET = 'dev-only-insecure-secret-change-me-0123456789'

/** An integer setting within [min, max], or the fallback when unset or invalid. */
function intFrom(value, fallback, min, max) {
  const n = Number(value)
  return value !== undefined && value !== '' && Number.isInteger(n) && n >= min && n <= max ? n : fallback
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV ?? 'development'
  const isProduction = nodeEnv === 'production'
  const errors = []

  const mongoUri = env.MONGODB_URI ?? ''
  if (!mongoUri) errors.push('MONGODB_URI is required')

  let jwtSecret = env.JWT_SECRET ?? ''
  if (!jwtSecret) {
    if (isProduction) errors.push('JWT_SECRET is required in production')
    else jwtSecret = DEV_JWT_SECRET
  } else if (jwtSecret.length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters')
  }

  const corsOrigins = (env.CORS_ORIGINS ?? (isProduction ? '' : 'http://localhost:5173,http://localhost:4173'))
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
  if (isProduction && corsOrigins.length === 0) errors.push('CORS_ORIGINS is required in production')

  const port = Number(env.PORT ?? 4000)
  if (!Number.isInteger(port) || port <= 0) errors.push('PORT must be a positive integer')

  if (errors.length > 0) {
    throw new Error(`Invalid server configuration:\n- ${errors.join('\n- ')}`)
  }

  return {
    nodeEnv,
    isProduction,
    port,
    mongoUri,
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN ?? '7d',
    corsOrigins,
    // In production the server also serves the built frontend, if there is
    // one. In development it is always API-only (Vite serves the frontend).
    clientDir: isProduction ? CLIENT_DIR : null,
    // Render's traffic comes through Cloudflare, which puts the visitor's
    // address in this header itself. Rate limits use it in production only:
    // anywhere else, anyone could send it.
    visitorIpHeader: isProduction ? 'cf-connecting-ip' : null,
    // Number of reverse proxies in front of the app. Rate limits fall back
    // to the address this gives when the header above is missing.
    trustProxy: Number(env.TRUST_PROXY ?? (isProduction ? 1 : 0)),
    multiplayer: {
      // Also capped at the lane count (one starting lane each), see MultiplayerServer.
      maxPlayers: 4,
      // Players needed to start a race (private rooms and matchmaking).
      minPlayers: intFrom(env.MP_MIN_PLAYERS, 2, 1, 4),
      countdownMs: 3000,
      // Public matchmaking: a match is matchSize players (capped at
      // maxPlayers; lower it to test alone). Searching gives up after
      // matchTimeoutMs without a match, and once a match is found everyone
      // has acceptMs to accept it.
      matchSize: intFrom(env.MP_MATCH_SIZE, 4, 1, 4),
      matchTimeoutMs: intFrom(env.MP_MATCH_TIMEOUT_MS, 120_000, 1000, 600_000),
      acceptMs: intFrom(env.MP_ACCEPT_MS, 15_000, 1000, 120_000),
      // A player who drops out of a lobby keeps their place this long.
      reconnectGraceMs: intFrom(env.MP_RECONNECT_GRACE_MS, 30_000, 1000, 600_000),
      // After the winner finishes, others have this long to cross the line.
      finishWindowMs: intFrom(env.MP_FINISH_WINDOW_MS, 20_000, 0, 120_000),
      // Hard limit on race length.
      maxRaceMs: 4 * 60 * 1000,
      // Server sends positions this often.
      snapshotMs: 50,
    },
    rateLimits: {
      auth: { windowMs: 15 * 60 * 1000, limit: Number(env.RATE_LIMIT_AUTH ?? 20) },
      scores: { windowMs: 60 * 1000, limit: Number(env.RATE_LIMIT_SCORES ?? 30) },
      reads: { windowMs: 60 * 1000, limit: Number(env.RATE_LIMIT_READS ?? 120) },
    },
  }
}
