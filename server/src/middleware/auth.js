import { ApiError } from '../lib/ApiError.js'
import { resolveSession, revokeSession } from '../services/session.service.js'

export async function requireAuth(req, _res, next) {
  try {
    const session = await resolveSession(req)
    if (!session) throw ApiError.unauthorized('Sign in to continue.')
    req.authSession = session
    req.user = session.user
    next()
  } catch (error) {
    next(error)
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized('Sign in to continue.'))
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden('You do not have permission to perform this action.'))
    }
    return next()
  }
}

export async function revokeCurrentSession(req, reason = 'Signed out') {
  if (!req.authSession) return
  await revokeSession(req.authSession, reason)
}
