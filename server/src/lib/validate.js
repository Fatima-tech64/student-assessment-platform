import { ApiError } from './ApiError.js'

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))
      return next(ApiError.badRequest('Check the highlighted fields and try again.', details))
    }
    req.body = result.data
    return next()
  }
}
