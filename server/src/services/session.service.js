import { env } from '../config/env.js'
import { hashToken, randomToken } from '../lib/crypto.js'
import { ApiError } from '../lib/ApiError.js'
import { AuthChallenge } from '../models/AuthChallenge.js'
import { Session } from '../models/Session.js'

export const MFA_COOKIE_NAME = 'sunrise_mfa'

export function sessionCookieOptions(maxAgeMs) {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    ...(maxAgeMs ? { maxAge: maxAgeMs } : {}),
  }
}

export function clearSessionCookie(res) {
  res.clearCookie(env.SESSION_COOKIE_NAME, sessionCookieOptions())
}

export function clearMfaCookie(res) {
  res.clearCookie(MFA_COOKIE_NAME, sessionCookieOptions())
}

function requestMeta(req) {
  return {
    ip: req.ip || req.socket?.remoteAddress || '',
    userAgent: String(req.headers['user-agent'] || '').slice(0, 400),
  }
}

export async function issueSession(user, req, res) {
  const now = Date.now()
  const token = randomToken(32)
  const expiresAt = new Date(now + env.SESSION_TTL_MINUTES * 60 * 1000)
  const idleExpiresAt = new Date(now + env.SESSION_IDLE_MINUTES * 60 * 1000)
  const { ip, userAgent } = requestMeta(req)

  const previous = getSessionToken(req)
  if (previous) {
    await Session.updateOne(
      { tokenHash: hashToken(previous), revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'Replaced by a new sign-in' } },
    )
  }

  const session = await Session.create({
    tokenHash: hashToken(token),
    user: user._id,
    userAgent,
    ip,
    lastSeenAt: new Date(now),
    idleExpiresAt,
    expiresAt,
  })

  res.cookie(env.SESSION_COOKIE_NAME, token, sessionCookieOptions(env.SESSION_TTL_MINUTES * 60 * 1000))
  return { session, token, expiresAt, idleExpiresAt }
}

export function getSessionToken(req) {
  return req.cookies?.[env.SESSION_COOKIE_NAME] || null
}

export async function resolveSession(req) {
  const token = getSessionToken(req)
  if (!token) return null

  const now = new Date()
  const session = await Session.findOne({
    tokenHash: hashToken(token),
    revokedAt: null,
    expiresAt: { $gt: now },
    idleExpiresAt: { $gt: now },
  }).populate('user')

  if (!session?.user) return null
  if (session.user.status !== 'active') {
    await revokeSession(session, 'Account is not active')
    return null
  }

  if (now.getTime() - new Date(session.lastSeenAt).getTime() > 60_000) {
    const idleExpiresAt = new Date(
      Math.min(
        new Date(session.expiresAt).getTime(),
        now.getTime() + env.SESSION_IDLE_MINUTES * 60 * 1000,
      ),
    )
    session.lastSeenAt = now
    session.idleExpiresAt = idleExpiresAt
    await session.save()
  }

  return session
}

export async function revokeSession(session, reason = 'Signed out') {
  if (!session || session.revokedAt) return
  session.revokedAt = new Date()
  session.revokedReason = reason
  await session.save()
}

export async function revokeAllUserSessions(userId, reason = 'Security action') {
  await Session.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  )
}

export async function listUserSessions(userId, currentSessionId) {
  const sessions = await Session.find({
    user: userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
    idleExpiresAt: { $gt: new Date() },
  })
    .sort({ lastSeenAt: -1 })
    .lean()

  return sessions.map((session) => ({
    id: session._id.toString(),
    ip: session.ip,
    userAgent: session.userAgent,
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    expiresAt: session.expiresAt,
    current: session._id.toString() === String(currentSessionId),
  }))
}

export async function createChallenge(user, req, res, { type, secretEncrypted, ttlMinutes = env.MFA_CHALLENGE_TTL_MINUTES } = {}) {
  const token = randomToken(32)
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000)
  const { ip, userAgent } = requestMeta(req)

  const challenge = await AuthChallenge.create({
    tokenHash: hashToken(token),
    user,
    type,
    secretEncrypted,
    expiresAt,
    ip,
    userAgent,
  })

  res.cookie(MFA_COOKIE_NAME, token, sessionCookieOptions(ttlMinutes * 60 * 1000))
  return { challenge, token, expiresAt }
}

export async function resolveChallenge(req, type) {
  const token = req.cookies?.[MFA_COOKIE_NAME]
  if (!token) throw ApiError.unauthorized('Your verification session has expired. Sign in again.')

  const challenge = await AuthChallenge.findOne({
    tokenHash: hashToken(token),
    type,
    consumedAt: null,
    expiresAt: { $gt: new Date() },
    attempts: { $lt: 5 },
  }).populate('user')

  if (!challenge?.user) throw ApiError.unauthorized('Your verification session has expired. Sign in again.')
  return challenge
}

export async function failChallenge(challenge, message = 'That code is not valid. Try again.') {
  challenge.attempts += 1
  if (challenge.attempts >= challenge.maxAttempts) {
    challenge.consumedAt = new Date()
    await challenge.save()
    throw ApiError.unauthorized('Too many verification attempts. Sign in again.')
  }
  await challenge.save()
  throw ApiError.unauthorized(message)
}

export async function consumeChallenge(challenge, res) {
  challenge.consumedAt = new Date()
  await challenge.save()
  clearMfaCookie(res)
}
