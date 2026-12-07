import { env } from '../config/env.js'
import { ApiError } from '../lib/ApiError.js'
import { logger } from '../lib/logger.js'

export function errorHandler(error, req, res, _next) {
  let normalized = error

  if (error?.name === 'ValidationError') {
    normalized = new ApiError(
      400,
      'VALIDATION_ERROR',
      'Check the highlighted fields and try again.',
      Object.values(error.errors || {}).map((item) => ({ path: item.path, message: item.message })),
    )
  } else if (error?.name === 'CastError') {
    normalized = new ApiError(400, 'INVALID_ID', `Invalid value for ${error.path}.`)
  } else if (error?.code === 11000) {
    const fields = Object.keys(error.keyValue || {})
    normalized = new ApiError(409, 'DUPLICATE_RECORD', 'A record with this value already exists.', {
      fields,
    })
  } else if (error?.name === 'MulterError') {
    normalized = new ApiError(400, 'UPLOAD_ERROR', error.message)
  }

  const isOperational = normalized instanceof ApiError && normalized.isOperational
  const statusCode = isOperational ? normalized.statusCode : 500
  const code = isOperational ? normalized.code : 'INTERNAL_ERROR'
  const message = isOperational ? normalized.message : 'An unexpected error occurred.'

  const logPayload = {
    requestId: req.id,
    method: req.method,
    path: req.originalUrl,
    statusCode,
    code,
    err: error,
  }

  if (statusCode >= 500) logger.error(logPayload, 'Request failed')
  else logger.warn(logPayload, 'Request rejected')

  const body = {
    error: {
      code,
      message,
      requestId: req.id,
    },
  }

  if (isOperational && normalized.details !== undefined) {
    body.error.details = normalized.details
  }

  if (env.NODE_ENV === 'development' && !isOperational && error.stack) {
    body.error.stack = error.stack
  }

  if (res.headersSent) return
  res.status(statusCode).json(body)
}
