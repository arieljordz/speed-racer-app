import { rateLimit } from 'express-rate-limit'

/** Creates a per-IP rate limiter that answers in the API's error format. */
export function createRateLimiter({ windowMs, limit }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ error: 'rate_limited', message: 'Too many requests. Please try again later.' })
    },
  })
}
