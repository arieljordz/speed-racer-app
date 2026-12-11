import jwt from 'jsonwebtoken'
import { HttpError } from './errors.js'

export function signToken(user, config) {
  return jwt.sign({ sub: String(user._id), username: user.username }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  })
}

function readToken(req, config) {
  const header = req.get('authorization') ?? ''
  const [scheme, token] = header.split(' ')
  if (scheme !== 'Bearer' || !token) return null
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })
    return { id: payload.sub, username: payload.username }
  } catch {
    throw new HttpError(401, 'invalid_token', 'Your session has expired. Please sign in again.')
  }
}

/** Requires a valid Bearer token; sets req.user. */
export function requireAuth(config) {
  return (req, res, next) => {
    const user = readToken(req, config)
    if (!user) throw new HttpError(401, 'unauthorized', 'Sign in to do this')
    req.user = user
    next()
  }
}

/** Sets req.user when a valid token is sent; otherwise continues as a guest. */
export function optionalAuth(config) {
  return (req, res, next) => {
    try {
      req.user = readToken(req, config)
    } catch {
      req.user = null
    }
    next()
  }
}
