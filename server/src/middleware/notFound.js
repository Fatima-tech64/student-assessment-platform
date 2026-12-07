import { ApiError } from '../lib/ApiError.js'

export function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} does not exist.`))
}
