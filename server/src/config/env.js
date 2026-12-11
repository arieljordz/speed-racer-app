// Reads and validates configuration from environment variables. Secrets
// never have defaults in production: the server refuses to start instead.

const DEV_JWT_SECRET = 'dev-only-insecure-secret-change-me-0123456789'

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
    // Number of reverse proxies in front of the app (Render uses one), so
    // rate limiting sees the real client IP.
    trustProxy: Number(env.TRUST_PROXY ?? (isProduction ? 1 : 0)),
    rateLimits: {
      auth: { windowMs: 15 * 60 * 1000, limit: Number(env.RATE_LIMIT_AUTH ?? 20) },
      scores: { windowMs: 60 * 1000, limit: Number(env.RATE_LIMIT_SCORES ?? 30) },
      reads: { windowMs: 60 * 1000, limit: Number(env.RATE_LIMIT_READS ?? 120) },
    },
  }
}
