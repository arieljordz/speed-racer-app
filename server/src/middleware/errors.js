/** An error with an HTTP status and a stable machine-readable code. */
export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export function notFound(req, res) {
  // A file missing now may exist after the next deploy.
  res.set('Cache-Control', 'no-store')
  res.status(404).json({ error: 'not_found', message: 'Route not found' })
}

// Express recognises error handlers by their four parameters.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.code, message: err.message, details: err.details })
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid_json', message: 'Request body is not valid JSON' })
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'payload_too_large', message: 'Request body is too large' })
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? 'value'
    const name = field.replace(/Lower$/, '')
    return res.status(409).json({ error: 'conflict', message: `That ${name} is already taken`, details: { field: name } })
  }
  // Bad requests caught by Express itself, such as a failed If-Match on a
  // file. The file's own long cache time must not apply to the error.
  if (err.status >= 400 && err.status < 500) {
    res.set('Cache-Control', 'no-store')
    return res.status(err.status).json({ error: 'bad_request', message: 'That request was not valid' })
  }

  console.error(err)
  return res.status(500).json({ error: 'server_error', message: 'Something went wrong' })
}
