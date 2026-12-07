import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { env } from '../config/env.js'
import { asyncHandler } from '../lib/asyncHandler.js'
import { ApiError } from '../lib/ApiError.js'
import { hashToken, randomToken } from '../lib/crypto.js'
import { hashPassword, verifyPassword, dummyPasswordCheck } from '../lib/password.js'
import { validateBody } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { issueCsrfToken } from '../middleware/csrf.js'
import { AuthChallenge } from '../models/AuthChallenge.js'
import { PasswordResetToken } from '../models/PasswordResetToken.js'
import { Session } from '../models/Session.js'
import { User } from '../models/User.js'
import {
  consumeChallenge,
  createChallenge,
  failChallenge,
  issueSession,
  resolveChallenge,
  clearMfaCookie,
  clearSessionCookie,
  listUserSessions,
  resolveSession,
  revokeAllUserSessions,
  revokeSession,
  MFA_COOKIE_NAME,
} from '../services/session.service.js'
import {
  decryptedMfaSecret,
  encryptedMfaSecret,
  generateMfaSecret,
  mfaQrDataUrl,
  mfaUri,
  verifyMfaCode,
} from '../services/mfa.service.js'

const MAX_FAILED_LOGINS = 5
const LOCK_MINUTES = 15

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(180),
  password: z.string().min(1, 'Enter your password.').max(200),
})

const codeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code.'),
})

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(180),
})

const resetSchema = z.object({
  token: z.string().trim().min(20).max(500),
  password: z.string().min(10, 'Use at least 10 characters.').max(200),
})

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(10, 'Use at least 10 characters.').max(200),
})

const authLimiter = env.isTest
  ? (_req, _res, next) => next()
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(ApiError.tooManyRequests()),
    })

const resetLimiter = env.isTest
  ? (_req, _res, next) => next()
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 5,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(ApiError.tooManyRequests()),
    })

export const authRouter = Router()

authRouter.get('/csrf', (req, res) => {
  res.status(200).json({ data: { token: issueCsrfToken(req, res) }, requestId: req.id })
})

authRouter.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase()
    const user = await User.findOne({ email }).select('+passwordHash')

    if (!user) {
      await dummyPasswordCheck(req.body.password)
      throw ApiError.unauthorized('Email or password is incorrect.')
    }

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      await dummyPasswordCheck(req.body.password)
      throw ApiError.unauthorized('Email or password is incorrect.')
    }

    if (user.status !== 'active') {
      await verifyPassword(req.body.password, user.passwordHash)
      throw ApiError.forbidden('This account is not available. Contact your administrator.')
    }

    const passwordMatches = await verifyPassword(req.body.password, user.passwordHash)
    if (!passwordMatches) {
      user.failedLoginAttempts = Number(user.failedLoginAttempts || 0) + 1
      if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
        user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
      }
      await user.save()
      throw ApiError.unauthorized('Email or password is incorrect.')
    }

    user.failedLoginAttempts = 0
    user.lockedUntil = undefined
    user.lastLoginAt = new Date()
    await user.save()

    // Local development and the in-memory demo run without a second factor.
    // Production and the automated test environment still enforce admin MFA.
    const demoMfaBypass = env.demoMode || env.isDevelopment

    if (user.role === 'admin' && !demoMfaBypass) {
      if (user.mfaEnabled) {
        const { expiresAt } = await createChallenge(user, req, res, { type: 'mfa' })
        return res.status(200).json({
          data: { mfaRequired: true, challengeExpiresAt: expiresAt },
          requestId: req.id,
        })
      }

      const secret = generateMfaSecret()
      const otpauthUrl = mfaUri(user.email, secret)
      const qrDataUrl = await mfaQrDataUrl(otpauthUrl)
      const { expiresAt } = await createChallenge(user, req, res, {
        type: 'mfa_setup',
        secretEncrypted: encryptedMfaSecret(secret),
      })
      return res.status(200).json({
        data: {
          mfaSetupRequired: true,
          secret,
          otpauthUrl,
          qrDataUrl,
          challengeExpiresAt: expiresAt,
        },
        requestId: req.id,
      })
    }

    const { session, expiresAt, idleExpiresAt } = await issueSession(user, req, res)
    return res.status(200).json({
      data: {
        user: user.toSafeJSON(),
        session: { id: session._id.toString(), expiresAt, idleExpiresAt },
        mfaBypassed: user.role === 'admin' && demoMfaBypass,
      },
      requestId: req.id,
    })
  }),
)

authRouter.post(
  '/mfa/verify',
  authLimiter,
  validateBody(codeSchema),
  asyncHandler(async (req, res) => {
    const challenge = await resolveChallenge(req, 'mfa')
    const user = await User.findById(challenge.user._id).select('+mfaSecret')

    if (!user || user.status !== 'active' || !user.mfaEnabled || !user.mfaSecret) {
      throw ApiError.unauthorized('This account cannot complete verification. Sign in again.')
    }

    const secret = decryptedMfaSecret(user.mfaSecret)
    if (!verifyMfaCode(req.body.code, secret)) {
      await failChallenge(challenge)
      return
    }

    await consumeChallenge(challenge, res)
    user.lastLoginAt = new Date()
    await user.save()

    const { session, expiresAt, idleExpiresAt } = await issueSession(user, req, res)
    return res.status(200).json({
      data: {
        user: user.toSafeJSON(),
        session: { id: session._id.toString(), expiresAt, idleExpiresAt },
      },
      requestId: req.id,
    })
  }),
)

authRouter.post(
  '/mfa/setup/verify',
  authLimiter,
  validateBody(codeSchema),
  asyncHandler(async (req, res) => {
    const challenge = await AuthChallenge.findOne({
      tokenHash: hashToken(req.cookies?.[MFA_COOKIE_NAME] || ''),
      type: 'mfa_setup',
      consumedAt: null,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: 5 },
    })
      .select('+secretEncrypted')
      .populate('user')

    if (!challenge?.user || !challenge.secretEncrypted) {
      throw ApiError.unauthorized('Your setup session has expired. Sign in again.')
    }

    const secret = decryptedMfaSecret(challenge.secretEncrypted)
    if (!verifyMfaCode(req.body.code, secret)) {
      await failChallenge(challenge)
      return
    }

    const user = await User.findById(challenge.user._id)
    if (!user || user.status !== 'active') throw ApiError.forbidden('This account is not available.')

    user.mfaEnabled = true
    user.mfaSecret = encryptedMfaSecret(secret)
    user.mfaEnrolledAt = new Date()
    user.lastLoginAt = new Date()
    await user.save()

    await consumeChallenge(challenge, res)
    const { session, expiresAt, idleExpiresAt } = await issueSession(user, req, res)
    return res.status(200).json({
      data: {
        user: user.toSafeJSON(),
        session: { id: session._id.toString(), expiresAt, idleExpiresAt },
      },
      requestId: req.id,
    })
  }),
)

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const session = await resolveSession(req)
    if (session) await revokeSession(session, 'Signed out')
    clearSessionCookie(res)
    clearMfaCookie(res)
    res.status(204).send()
  }),
)

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.status(200).json({
      data: {
        user: req.user.toSafeJSON(),
        session: {
          id: req.authSession._id.toString(),
          expiresAt: req.authSession.expiresAt,
          idleExpiresAt: req.authSession.idleExpiresAt,
        },
      },
      requestId: req.id,
    })
  }),
)

authRouter.get(
  '/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessions = await listUserSessions(req.user._id, req.authSession._id)
    res.status(200).json({ data: { sessions }, requestId: req.id })
  }),
)

authRouter.delete(
  '/sessions/:sessionId',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!/^[a-f0-9]{24}$/i.test(req.params.sessionId)) throw ApiError.notFound('Session not found.')

    const target = await Session.findOne({
      _id: req.params.sessionId,
      user: req.user._id,
      revokedAt: null,
    })

    if (!target) throw ApiError.notFound('Session not found.')

    await revokeSession(target, 'Revoked from session management')
    if (String(target._id) === String(req.authSession._id)) clearSessionCookie(res)
    res.status(204).send()
  }),
)

authRouter.post(
  '/forgot-password',
  resetLimiter,
  validateBody(forgotSchema),
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase()
    const user = await User.findOne({ email, status: 'active' })
    let resetToken = null

    if (user) {
      await PasswordResetToken.deleteMany({ user: user._id, usedAt: null })
      resetToken = randomToken(32)
      await PasswordResetToken.create({
        tokenHash: hashToken(resetToken),
        user: user._id,
        expiresAt: new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000),
        requestedIp: req.ip || '',
      })

      if (!env.isProduction) {
        const origin = env.clientOrigins[0] || 'http://127.0.0.1:5173'
        const resetUrl = `${origin}/#/login?resetToken=${resetToken}`
        res.locals.resetUrl = resetUrl
      }
    }

    const data = {
      message: 'If the account exists, a single-use recovery link has been sent.',
    }
    if (!env.isProduction) {
      data.devResetToken = resetToken
      data.devResetUrl = res.locals.resetUrl || null
    }

    return res.status(202).json({ data, requestId: req.id })
  }),
)

authRouter.post(
  '/reset-password',
  resetLimiter,
  validateBody(resetSchema),
  asyncHandler(async (req, res) => {
    const record = await PasswordResetToken.findOne({
      tokenHash: hashToken(req.body.token),
      usedAt: null,
      expiresAt: { $gt: new Date() },
    })

    if (!record) throw ApiError.badRequest('This reset link is invalid or has expired.')

    const user = await User.findById(record.user).select('+passwordHash')
    if (!user || user.status !== 'active') throw ApiError.badRequest('This reset link cannot be used.')

    user.passwordHash = await hashPassword(req.body.password)
    user.passwordChangedAt = new Date()
    user.failedLoginAttempts = 0
    user.lockedUntil = undefined
    await user.save()

    record.usedAt = new Date()
    await record.save()
    await revokeAllUserSessions(user._id, 'Password reset')
    clearSessionCookie(res)
    clearMfaCookie(res)

    return res.status(200).json({
      data: { message: 'Password updated. Sign in with the new password.' },
      requestId: req.id,
    })
  }),
)

authRouter.patch(
  '/password',
  requireAuth,
  validateBody(passwordChangeSchema),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash')
    if (!user) throw ApiError.unauthorized('Sign in to continue.')

    const matches = await verifyPassword(req.body.currentPassword, user.passwordHash)
    if (!matches) throw ApiError.badRequest('Current password is incorrect.')

    user.passwordHash = await hashPassword(req.body.newPassword)
    user.passwordChangedAt = new Date()
    await user.save()

    await revokeAllUserSessions(user._id, 'Password changed')
    const { session, expiresAt, idleExpiresAt } = await issueSession(user, req, res)

    return res.status(200).json({
      data: {
        user: user.toSafeJSON(),
        session: { id: session._id.toString(), expiresAt, idleExpiresAt },
      },
      requestId: req.id,
    })
  }),
)
