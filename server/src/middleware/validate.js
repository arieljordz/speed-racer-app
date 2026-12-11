import { HttpError } from './errors.js'

/**
 * Validates req.body (or req.query) against a zod schema and replaces it
 * with the parsed, typed value. Unknown fields are rejected by the schemas,
 * which also blocks MongoDB operator injection such as { "$gt": "" }.
 */
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {})
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }))
      throw new HttpError(400, 'validation_error', details[0]?.message ?? 'Invalid request', details)
    }
    // Express 5 makes req.query read-only, so parsed queries go elsewhere.
    if (source === 'query') req.validatedQuery = result.data
    else req[source] = result.data
    next()
  }
}
