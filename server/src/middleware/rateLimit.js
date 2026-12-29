import { isIP } from 'node:net'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'

/**
 * The visitor's address. visitorIpHeader is a header that the host's own
 * proxy always sets itself, so a visitor cannot fake it. Without a valid
 * one, falls back to Express's req.ip (see TRUST_PROXY).
 */
function visitorIp(req, visitorIpHeader) {
  const fromHeader = visitorIpHeader ? (req.get(visitorIpHeader) ?? '') : ''
  return isIP(fromHeader) ? fromHeader : req.ip
}

/** Creates a per-visitor rate limiter that answers in the API's error format. */
export function createRateLimiter({ windowMs, limit }, visitorIpHeader = null) {
  return rateLimit({
    windowMs,
    limit,
    // ipKeyGenerator counts an IPv6 visitor by network, not single address.
    keyGenerator: (req) => ipKeyGenerator(visitorIp(req, visitorIpHeader)),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ error: 'rate_limited', message: 'Too many requests. Please try again later.' })
    },
  })
}
