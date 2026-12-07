import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import { authenticator } from 'otplib'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'

process.env.NODE_ENV = 'test'
process.env.LOG_LEVEL = 'silent'
process.env.DEMO_MODE = 'false'

const PASSWORD = 'Sunrise@2026'

let mongo
let app
let connectDatabase
let disconnectDatabase
let hashPassword
let User
let Session
let requireAuth
let requireRole
let errorHandler
let requestId
let assertOwnership
let csrfProtection
let env
let adminUser
let studentUser
let lockedUser
let passwordUser

before(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongo.getUri('sunrise_auth_test')

  ;({ connectDatabase, disconnectDatabase } = await import('../src/db/connect.js'))
  await connectDatabase(process.env.MONGODB_URI)

  ;({ app } = await import('../src/app.js'))
  ;({ hashPassword } = await import('../src/lib/password.js'))
  ;({ User } = await import('../src/models/User.js'))
  ;({ Session } = await import('../src/models/Session.js'))
  ;({ requireAuth, requireRole } = await import('../src/middleware/auth.js'))
  ;({ errorHandler } = await import('../src/middleware/errorHandler.js'))
  ;({ requestId } = await import('../src/middleware/requestId.js'))
  ;({ assertOwnership } = await import('../src/lib/authorization.js'))
  ;({ csrfProtection } = await import('../src/middleware/csrf.js'))
  ;({ env } = await import('../src/config/env.js'))

  const passwordHash = await hashPassword(PASSWORD)
  adminUser = await User.create({
    email: 'admin.phase2@sunrisecybersec.in',
    passwordHash,
    name: 'Phase Two Admin',
    role: 'admin',
    status: 'active',
  })
  studentUser = await User.create({
    email: 'student.phase2@sunrisecybersec.in',
    passwordHash,
    name: 'Phase Two Student',
    role: 'student',
    status: 'active',
    studentId: 'STU-PHASE2',
    title: 'CEH v13 · Batch 04',
  })
  lockedUser = await User.create({
    email: 'locked.phase2@sunrisecybersec.in',
    passwordHash,
    name: 'Locked Student',
    role: 'student',
    status: 'active',
    studentId: 'STU-LOCKED',
  })
  passwordUser = await User.create({
    email: 'password.phase2@sunrisecybersec.in',
    passwordHash,
    name: 'Password Student',
    role: 'student',
    status: 'active',
    studentId: 'STU-PASSWORD',
  })
})

after(async () => {
  if (disconnectDatabase) await disconnectDatabase()
  if (mongo) await mongo.stop()
})

function cookieFrom(response) {
  return (response.headers['set-cookie'] || []).map((cookie) => cookie.split(';')[0]).join('; ')
}

function login(email, password = PASSWORD) {
  return request(app).post('/api/v1/auth/login').send({ email, password })
}

describe('CSRF token endpoint', () => {
  it('issues a readable CSRF cookie with a matching token', async () => {
    const response = await request(app).get('/api/v1/auth/csrf').expect(200)
    assert.match(response.body.data.token, /^[A-Za-z0-9_-]{40,}$/)
    const cookie = (response.headers['set-cookie'] || []).find((value) => value.startsWith('sunrise_csrf='))
    assert.ok(cookie)
    assert.ok(!cookie.includes('HttpOnly'))
    assert.equal(cookie.split(';')[0].split('=')[1], response.body.data.token)
  })

  it('rejects unsafe requests without a matching double-submit token', () => {
    const previous = env.isTest
    env.isTest = false
    try {
      const cookieToken = 'a'.repeat(64)
      const matching = (overrides = {}) => ({
        method: 'POST',
        path: '/admin/tests',
        cookies: { sunrise_csrf: cookieToken },
        get: () => cookieToken,
        ...overrides,
      })
      let matchingError = null
      csrfProtection(matching(), {}, (error) => {
        matchingError = error || null
      })
      assert.equal(matchingError, null)

      let missingError = null
      csrfProtection(
        matching({ get: () => 'b'.repeat(64) }),
        {},
        (error) => {
          missingError = error || null
        },
      )
      assert.equal(missingError?.statusCode, 403)
      assert.equal(missingError?.code, 'CSRF_ERROR')

      let safeError = null
      csrfProtection(matching({ method: 'GET', get: () => '' }), {}, (error) => {
        safeError = error || null
      })
      assert.equal(safeError, null)
    } finally {
      env.isTest = previous
    }
  })
})

describe('student session lifecycle', () => {
  let cookie

  it('signs in, exposes only the safe user shape and returns the current session', async () => {
    const response = await login(studentUser.email).expect(200)
    cookie = cookieFrom(response)

    assert.equal(response.body.data.user.role, 'student')
    assert.equal(response.body.data.user.email, studentUser.email)
    assert.equal(response.body.data.user.passwordHash, undefined)
    assert.equal(response.body.data.user.mfaSecret, undefined)
    assert.ok(response.headers['set-cookie'][0].includes('HttpOnly'))
    assert.ok(response.headers['set-cookie'][0].includes('SameSite=Lax'))

    const me = await request(app).get('/api/v1/auth/me').set('Cookie', cookie).expect(200)
    assert.equal(me.body.data.user.id, studentUser.id)
    assert.equal(me.body.data.user.role, 'student')

    const sessions = await request(app).get('/api/v1/auth/sessions').set('Cookie', cookie).expect(200)
    assert.equal(sessions.body.data.sessions.length, 1)
    assert.equal(sessions.body.data.sessions[0].current, true)
  })

  it('rejects a wrong password without revealing whether the email exists', async () => {
    const wrong = await login(studentUser.email, 'wrong-password').expect(401)
    assert.equal(wrong.body.error.message, 'Email or password is incorrect.')

    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'not-a-real-user@example.com', password: 'wrong-password' })
      .expect(401)
    assert.equal(unknown.body.error.message, wrong.body.error.message)
  })

  it('revokes the session on logout', async () => {
    await request(app).post('/api/v1/auth/logout').set('Cookie', cookie).expect(204)
    await request(app).get('/api/v1/auth/me').set('Cookie', cookie).expect(401)
  })
})

describe('login lockout', () => {
  it('locks the account after repeated failed attempts', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await login(lockedUser.email, 'wrong-password').expect(401)
    }

    const locked = await login(lockedUser.email).expect(401)
    assert.equal(locked.body.error.message, 'Email or password is incorrect.')

    const stored = await User.findById(lockedUser._id)
    assert.ok(stored.lockedUntil)
    assert.ok(new Date(stored.lockedUntil).getTime() > Date.now())
  })
})

describe('admin MFA', () => {
  let secret
  let adminCookie
  let setupCookie

  it('requires setup before an unenrolled admin can sign in', async () => {
    const response = await login(adminUser.email).expect(200)

    assert.equal(response.body.data.mfaSetupRequired, true)
    assert.equal(response.body.data.user, undefined)
    assert.match(response.body.data.secret, /^[A-Z2-7]+=*$/)
    assert.match(response.body.data.otpauthUrl, /^otpauth:\/\/totp\//)
    assert.match(response.body.data.qrDataUrl, /^data:image\/png;base64,/)
    secret = response.body.data.secret
    setupCookie = cookieFrom(response)
  })

  it('rejects an invalid setup code and then enables MFA with a valid code', async () => {
    await request(app)
      .post('/api/v1/auth/mfa/setup/verify')
      .set('Cookie', setupCookie)
      .send({ code: '000000' })
      .expect(401)

    const verify = await request(app)
      .post('/api/v1/auth/mfa/setup/verify')
      .set('Cookie', setupCookie)
      .send({ code: authenticator.generate(secret) })
      .expect(200)

    assert.equal(verify.body.data.user.role, 'admin')
    assert.equal(verify.body.data.user.mfaEnabled, true)
    adminCookie = cookieFrom(verify)

    const me = await request(app).get('/api/v1/auth/me').set('Cookie', adminCookie).expect(200)
    assert.equal(me.body.data.user.mfaEnabled, true)
  })

  it('requires a TOTP code on the next login and issues a fresh session', async () => {
    const loginResponse = await login(adminUser.email).expect(200)
    assert.equal(loginResponse.body.data.mfaRequired, true)
    assert.equal(loginResponse.body.data.mfaSetupRequired, undefined)

    const mfaCookie = cookieFrom(loginResponse)
    const verify = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .set('Cookie', mfaCookie)
      .send({ code: authenticator.generate(secret) })
      .expect(200)

    assert.equal(verify.body.data.user.role, 'admin')
    const sessionCookie = cookieFrom(verify)
    await request(app).get('/api/v1/auth/me').set('Cookie', sessionCookie).expect(200)
  })

  it('enforces role boundaries through requireRole', async () => {
    const testApp = express()
    testApp.use(requestId)
    testApp.use(cookieParser())
    testApp.get('/admin-only', requireAuth, requireRole('admin'), (req, res) => {
      res.status(200).json({ ok: true, role: req.user.role })
    })
    testApp.use(errorHandler)

    const studentLogin = await login(studentUser.email).expect(200)
    const studentCookie = cookieFrom(studentLogin)

    const denied = await request(testApp)
      .get('/admin-only')
      .set('Cookie', studentCookie)
      .expect(403)
    assert.equal(denied.body.error.code, 'FORBIDDEN')

    const adminResponse = await request(testApp)
      .get('/admin-only')
      .set('Cookie', adminCookie)
      .expect(200)
    assert.equal(adminResponse.body.role, 'admin')
  })
})

describe('password reset and revocation', () => {
  let resetCookie

  it('resets the password with a single-use token and revokes existing sessions', async () => {
    const loginResponse = await login(studentUser.email).expect(200)
    resetCookie = cookieFrom(loginResponse)

    const forgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: studentUser.email })
      .expect(202)
    const token = forgot.body.data.devResetToken
    assert.ok(token)

    await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, password: 'Changed@2026' })
      .expect(200)

    await request(app).get('/api/v1/auth/me').set('Cookie', resetCookie).expect(401)

    await login(studentUser.email).expect(401)
    await login(studentUser.email, 'Changed@2026').expect(200)

    const reused = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, password: 'Another@2026' })
      .expect(400)
    assert.equal(reused.body.error.message, 'This reset link is invalid or has expired.')
  })

  it('rejects a session when the account is deactivated', async () => {
    const loginResponse = await login(studentUser.email, 'Changed@2026').expect(200)
    const activeCookie = cookieFrom(loginResponse)
    await request(app).get('/api/v1/auth/me').set('Cookie', activeCookie).expect(200)

    await User.updateOne({ _id: studentUser._id }, { $set: { status: 'inactive' } })
    await request(app).get('/api/v1/auth/me').set('Cookie', activeCookie).expect(401)

    const revoked = await Session.countDocuments({
      user: studentUser._id,
      revokedReason: 'Account is not active',
    })
    assert.equal(revoked, 1)

    await User.updateOne({ _id: studentUser._id }, { $set: { status: 'active' } })
  })
})

describe('password change', () => {
  it('revokes the old session, rotates the cookie and requires the new password', async () => {
    const loginResponse = await login(passwordUser.email).expect(200)
    const oldCookie = cookieFrom(loginResponse)

    const changed = await request(app)
      .patch('/api/v1/auth/password')
      .set('Cookie', oldCookie)
      .send({ currentPassword: PASSWORD, newPassword: 'ChangedPass@2026' })
      .expect(200)

    const newCookie = cookieFrom(changed)
    assert.ok(newCookie)
    await request(app).get('/api/v1/auth/me').set('Cookie', oldCookie).expect(401)
    await request(app).get('/api/v1/auth/me').set('Cookie', newCookie).expect(200)

    await login(passwordUser.email, PASSWORD).expect(401)
    await login(passwordUser.email, 'ChangedPass@2026').expect(200)
  })
})

describe('ownership guard', () => {
  it('allows the owner and blocks another user id', () => {
    assert.doesNotThrow(() => assertOwnership({ id: 'user-1', role: 'student' }, 'user-1'))
    assert.throws(
      () => assertOwnership({ id: 'user-1', role: 'student' }, 'user-2'),
      (error) => error.statusCode === 403,
    )
  })
})
