import { randomToken } from '../lib/crypto.js'
import { ApiError } from '../lib/ApiError.js'
import { env } from '../config/env.js'

const CSRF_COOKIE = 'sunrise_csrf'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
const EXEMPT_PATHS = new Set([
  '/auth/login',
  '/auth/mfa/verify',
  '/auth/mfa/setup/verify',
  '/auth/forgot-password',
  '/auth/reset-password',
])

function cookieOptions() {
  return {
    httpOnly: false,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: 2 * 60 * 60 * 1000,
  }
}

export function issueCsrfToken(_req, res) {
  const token = randomToken(32)
  res.cookie(CSRF_COOKIE, token, cookieOptions())
  return token
}

export function csrfProtection(req, res, next) {
  if (env.isTest || SAFE_METHODS.has(req.method) || EXEMPT_PATHS.has(req.path)) return next()
  const cookieToken = req.cookies?.[CSRF_COOKIE] || ''
  const headerToken = req.get('x-csrf-token') || ''
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new ApiError(403, 'CSRF_ERROR', 'Refresh the page and try again. The security token is missing or expired.'))
  }
  return next()
}
