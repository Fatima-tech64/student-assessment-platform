import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { Attempt } from '../src/models/Attempt.js'
import { User } from '../src/models/User.js'
import { hashPassword } from '../src/lib/password.js'

process.env.NODE_ENV = 'test'
process.env.LOG_LEVEL = 'silent'
process.env.DEMO_MODE = 'true'
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `sunrise-test-phase78-${Date.now()}`)

const PASSWORD = 'Sunrise@2026'
const SECOND_PASSWORD = 'Sunrise@Second7'

let mongo
let app
let connectDatabase
let disconnectDatabase
let seedDemoData
let adminCookie
let studentCookie
let secondStudentCookie
let seeded
let questions
let academic
let batch
let baseTest
let baseAssignmentId
let warnTest
let warnAssignmentId
let autoTest
let autoAssignmentId
let flagTest
let flagAssignmentId
let baseAttemptId

before(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongo.getUri('sunrise_attempts_integrity')

  ;({ connectDatabase, disconnectDatabase } = await import('../src/db/connect.js'))
  await connectDatabase(process.env.MONGODB_URI)
  ;({ app } = await import('../src/app.js'))
  ;({ seedDemoData } = await import('../src/services/demo-seed.service.js'))
  seeded = await seedDemoData()

  const adminLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'priya.nair@sunrisecybersec.in', password: PASSWORD })
    .expect(200)
  adminCookie = (adminLogin.headers['set-cookie'] || []).map((cookie) => cookie.split(';')[0]).join('; ')

  const studentLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'aarav.mehta@student.sunrisecybersec.in', password: PASSWORD })
    .expect(200)
  studentCookie = (studentLogin.headers['set-cookie'] || []).map((cookie) => cookie.split(';')[0]).join('; ')

  const questionList = await admin(request(app).get('/api/v1/admin/questions?limit=100')).expect(200)
  const options = await admin(request(app).get('/api/v1/admin/academic/options')).expect(200)
  academic = options.body.data
  const cehCourseId = academic.courses.find((course) => course.code === 'CEH').id
  questions = questionList.body.data.questions
    .filter((question) => question.status === 'published' && question.course?.id === cehCourseId)
    .slice(0, 3)
  batch = academic.batches[0]

  const secondStudent = await admin(
    request(app).post('/api/v1/admin/students').send({
      name: 'Second Attempt Student',
      email: 'attempt.second@student.sunrisecybersec.in',
      studentId: 'STU-ATTEMPT-002',
      courseId: batch.course.id,
      batchId: batch.id,
      status: 'active',
    }),
  ).expect(201)
  await User.updateOne(
    { _id: secondStudent.body.data.userId },
    { $set: { passwordHash: await hashPassword(SECOND_PASSWORD) } },
  )
  const secondLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'attempt.second@student.sunrisecybersec.in', password: SECOND_PASSWORD })
    .expect(200)
  secondStudentCookie = (secondLogin.headers['set-cookie'] || []).map((cookie) => cookie.split(';')[0]).join('; ')

  baseTest = await createPublishedTest('Attempt lifecycle test', {
    durationMinutes: 30,
    attemptsAllowed: 2,
    integrityAction: 'warn',
    fullscreenLimit: 2,
    tabLimit: 2,
  })
  baseAssignmentId = await assignTest(baseTest.test.id, { attemptsAllowed: 2 })

  warnTest = await createPublishedTest('Integrity warning test', {
    durationMinutes: 30,
    attemptsAllowed: 1,
    integrityAction: 'warn',
    fullscreenLimit: 2,
    tabLimit: 2,
  })
  warnAssignmentId = await assignTest(warnTest.test.id, { attemptsAllowed: 1 })

  autoTest = await createPublishedTest('Integrity auto-submit test', {
    durationMinutes: 30,
    attemptsAllowed: 1,
    integrityAction: 'auto_submit',
    fullscreenLimit: 1,
    tabLimit: 2,
  })
  autoAssignmentId = await assignTest(autoTest.test.id, { attemptsAllowed: 1 })

  flagTest = await createPublishedTest('Integrity flag test', {
    durationMinutes: 30,
    attemptsAllowed: 1,
    integrityAction: 'flag',
    fullscreenLimit: 1,
    tabLimit: 2,
  })
  flagAssignmentId = await assignTest(flagTest.test.id, { attemptsAllowed: 1 })
})

after(async () => {
  if (disconnectDatabase) await disconnectDatabase()
  if (mongo) await mongo.stop()
})

const admin = (req) => req.set('Cookie', adminCookie)
const student = (req) => req.set('Cookie', studentCookie)
const secondStudent = (req) => req.set('Cookie', secondStudentCookie)
const iso = (offsetMs) => new Date(Date.now() + offsetMs).toISOString()

async function createPublishedTest(title, rules = {}) {
  const created = await admin(
    request(app).post('/api/v1/admin/tests').send({
      title,
      courseId: academic.courses.find((course) => course.code === 'CEH').id,
      instructions: 'Read each question and answer carefully.',
      rules: { durationMinutes: 30, ...rules },
      selection: { mode: 'manual', questionIds: questions.map((question) => question.id) },
    }),
  ).expect(201)
  return admin(request(app).post(`/api/v1/admin/tests/${created.body.data.id}/publish`)).expect(200).then((res) => res.body.data)
}

async function assignTest(testId, { attemptsAllowed = 1 } = {}) {
  const response = await admin(
    request(app).post('/api/v1/admin/assignments').send({
      testId,
      studentId: seeded.users.find((user) => user.role === 'student').id,
      startsAt: iso(-60 * 60 * 1000),
      endsAt: iso(7 * 24 * 60 * 60 * 1000),
      attemptsAllowed,
    }),
  )
  assert.equal(response.status, 201)
  return response.body.data.assignments[0].id
}

describe('attempt engine', () => {
  it('starts a server-authoritative attempt without leaking answer keys', async () => {
    const response = await student(
      request(app).post(`/api/v1/student/assignments/${baseAssignmentId}/start`),
    ).expect(201)
    const attempt = response.body.data.attempt
    baseAttemptId = attempt.id

    assert.equal(response.body.data.resumed, false)
    assert.equal(attempt.status, 'in_progress')
    assert.equal(attempt.questions.length, 3)
    assert.ok(attempt.remainingSeconds > 0 && attempt.remainingSeconds <= 30 * 60)
    assert.ok(attempt.expiresAt)
    assert.equal(attempt.questions[0].correct, undefined)
    assert.equal(attempt.questions[0].explanation, undefined)
    assert.equal(attempt.questions[0].answerText, undefined)
    assert.ok(Array.isArray(attempt.questions[0].options))
    assert.equal(attempt.policy.navigation, 'free')

    const resumed = await student(
      request(app).post(`/api/v1/student/assignments/${baseAssignmentId}/start`),
    ).expect(200)
    assert.equal(resumed.body.data.resumed, true)
    assert.equal(resumed.body.data.attempt.id, baseAttemptId)

    const adminAssignment = await admin(
      request(app).get(`/api/v1/admin/assignments/${baseAssignmentId}`),
    ).expect(200)
    assert.equal(adminAssignment.body.data.status, 'In Progress')
    assert.equal(adminAssignment.body.data.attemptsUsed, 0)
    assert.equal(adminAssignment.body.data.inProgressAttempt, baseAttemptId)
  })

  it('saves answers idempotently and restores them on resume', async () => {
    const attempt = await student(
      request(app).get(`/api/v1/student/attempts/${baseAttemptId}`),
    ).expect(200)
    const firstQuestion = attempt.body.data.attempt.questions.find((question) => question.options.length)
    const secondQuestion = attempt.body.data.attempt.questions.find(
      (question) => question.id !== firstQuestion.id,
    )

    const saved = await student(
      request(app).patch(`/api/v1/student/attempts/${baseAttemptId}/answers`).send({
        answers: [{ questionId: firstQuestion.id, selected: [0] }],
        flagged: [secondQuestion.id],
        idempotencyKey: 'save-1',
      }),
    ).expect(200)
    assert.equal(saved.body.data.attempt.answeredCount, 1)
    assert.deepEqual(saved.body.data.attempt.flagged, [secondQuestion.id])
    const savedAt = saved.body.data.attempt.lastSavedAt

    const repeated = await student(
      request(app).patch(`/api/v1/student/attempts/${baseAttemptId}/answers`).send({
        answers: [{ questionId: firstQuestion.id, selected: [0] }],
        idempotencyKey: 'save-1',
      }),
    ).expect(200)
    assert.equal(repeated.body.data.attempt.lastSavedAt, savedAt)

    const resumed = await student(
      request(app).get(`/api/v1/student/attempts/${baseAttemptId}`),
    ).expect(200)
    const restored = resumed.body.data.attempt.questions.find((question) => question.id === firstQuestion.id)
    assert.deepEqual(restored.answer.selected, [0])
    assert.equal(resumed.body.data.attempt.answeredCount, 1)
    assert.ok(resumed.body.data.attempt.flagged.includes(secondQuestion.id))
  })

  it('enforces ownership and role boundaries', async () => {
    await secondStudent(request(app).get(`/api/v1/student/attempts/${baseAttemptId}`)).expect(404)
    await secondStudent(
      request(app).post(`/api/v1/student/assignments/${baseAssignmentId}/start`),
    ).expect(404)
    await admin(request(app).get(`/api/v1/student/attempts/${baseAttemptId}`)).expect(403)
    await student(request(app).get('/api/v1/admin/attempts')).expect(403)
    await student(request(app).get(`/api/v1/admin/attempts/${baseAttemptId}/integrity`)).expect(403)
  })

  it('submits idempotently, records attempts used and enforces the attempt limit', async () => {
    const first = await student(
      request(app).post(`/api/v1/student/attempts/${baseAttemptId}/submit`).send({
        idempotencyKey: 'submit-1',
      }),
    ).expect(200)
    assert.equal(first.body.data.attempt.status, 'submitted')
    assert.equal(first.body.data.attempt.submitReason, 'student_submitted')
    const submittedAt = first.body.data.attempt.submittedAt

    const duplicate = await student(
      request(app).post(`/api/v1/student/attempts/${baseAttemptId}/submit`).send({
        idempotencyKey: 'submit-1',
      }),
    ).expect(200)
    assert.equal(duplicate.body.data.attempt.status, 'submitted')
    assert.equal(duplicate.body.data.attempt.submittedAt, submittedAt)

    const assignment = await admin(
      request(app).get(`/api/v1/admin/assignments/${baseAssignmentId}`),
    ).expect(200)
    assert.equal(assignment.body.data.attemptsUsed, 1)
    assert.equal(assignment.body.data.status, 'Evaluated')
    assert.equal(assignment.body.data.inProgressAttempt, null)

    const secondAttempt = await student(
      request(app).post(`/api/v1/student/assignments/${baseAssignmentId}/start`),
    ).expect(201)
    await student(
      request(app).post(`/api/v1/student/attempts/${secondAttempt.body.data.attempt.id}/submit`).send({}),
    ).expect(200)

    const exhausted = await student(
      request(app).post(`/api/v1/student/assignments/${baseAssignmentId}/start`),
    ).expect(409)
    assert.match(exhausted.body.error.message, /used all attempts/i)

    await student(
      request(app).post(`/api/v1/student/attempts/${baseAttemptId}/integrity`).send({
        type: 'fullscreen_exit',
      }),
    ).expect(409)
  })

  it('rejects starts outside the assignment window', async () => {
    const expiredTest = await createPublishedTest('Expired attempt window', { durationMinutes: 10 })
    const assignment = await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId: expiredTest.test.id,
        studentId: seeded.users.find((user) => user.role === 'student').id,
        startsAt: iso(-2 * 60 * 60 * 1000),
        endsAt: iso(-60 * 60 * 1000),
      }),
    ).expect(201)
    const expiredAssignmentId = assignment.body.data.assignments[0].id
    const response = await student(
      request(app).post(`/api/v1/student/assignments/${expiredAssignmentId}/start`),
    ).expect(409)
    assert.match(response.body.error.message, /closed/i)
  })

  it('auto-submits an attempt when its server deadline passes', async () => {
    const expiryTest = await createPublishedTest('Expiry auto-submit test', { durationMinutes: 1 })
    const assignment = await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId: expiryTest.test.id,
        studentId: seeded.users.find((user) => user.role === 'student').id,
        startsAt: iso(-60 * 60 * 1000),
        endsAt: iso(2 * 60 * 60 * 1000),
        attemptsAllowed: 1,
      }),
    ).expect(201)
    const assignmentId = assignment.body.data.assignments[0].id
    const started = await student(
      request(app).post(`/api/v1/student/assignments/${assignmentId}/start`),
    ).expect(201)
    const attemptId = started.body.data.attempt.id
    const answerable = started.body.data.attempt.questions.find((question) => question.options.length)
    await student(
      request(app).patch(`/api/v1/student/attempts/${attemptId}/answers`).send({
        answers: [{ questionId: answerable.id, selected: [0] }],
      }),
    ).expect(200)

    await Attempt.updateOne({ _id: attemptId }, { $set: { expiresAt: new Date(Date.now() - 5000) } })
    const expired = await student(request(app).get(`/api/v1/student/attempts/${attemptId}`)).expect(200)
    assert.equal(expired.body.data.attempt.status, 'auto_submitted')
    assert.equal(expired.body.data.attempt.submitReason, 'time_expired')
    assert.equal(expired.body.data.attempt.remainingSeconds, 0)
    assert.equal(expired.body.data.attempt.answeredCount, 1)
    const savedAnswer = expired.body.data.attempt.questions.find((question) => question.id === answerable.id)
    assert.deepEqual(savedAnswer.answer.selected, [0])

    const assignmentAfter = await admin(
      request(app).get(`/api/v1/admin/assignments/${assignmentId}`),
    ).expect(200)
    assert.equal(assignmentAfter.body.data.attemptsUsed, 1)
    assert.equal(assignmentAfter.body.data.status, 'Evaluated')

    const duplicate = await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/submit`).send({}),
    ).expect(200)
    assert.equal(duplicate.body.data.attempt.status, 'auto_submitted')
  })

  it('locks concurrent starts to the same in-progress attempt', async () => {
    const lockTest = await createPublishedTest('Concurrent start test', { durationMinutes: 20 })
    const assignmentId = await assignTest(lockTest.test.id, { attemptsAllowed: 1 })

    const [first, second] = await Promise.all([
      student(request(app).post(`/api/v1/student/assignments/${assignmentId}/start`)),
      student(request(app).post(`/api/v1/student/assignments/${assignmentId}/start`)),
    ])
    assert.deepEqual([first.status, second.status].sort(), [200, 201])
    assert.equal(first.body.data.attempt.id, second.body.data.attempt.id)
  })

  it('lists only the signed-in student attempts', async () => {
    const list = await student(request(app).get('/api/v1/student/attempts?limit=50')).expect(200)
    assert.ok(list.body.data.attempts.length >= 3)
    assert.ok(list.body.data.attempts.every((attempt) => attempt.questions === undefined))
    const secondList = await secondStudent(request(app).get('/api/v1/student/attempts')).expect(200)
    assert.equal(secondList.body.data.attempts.length, 0)
  })
})

describe('integrity and review', () => {
  it('records fullscreen and tab events, applies warning limits and exposes an admin timeline', async () => {
    const started = await student(
      request(app).post(`/api/v1/student/assignments/${warnAssignmentId}/start`),
    ).expect(201)
    const attemptId = started.body.data.attempt.id
    const clientTime = new Date(Date.now() - 1000).toISOString()

    const first = await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/integrity`).send({
        type: 'fullscreen_exit',
        occurredAt: clientTime,
        metadata: { screen: 'window' },
      }),
    ).expect(201)
    assert.equal(first.body.data.action, 'logged')
    assert.equal(first.body.data.attempt.integrity.counts.fullscreen, 1)
    assert.equal(first.body.data.attempt.integrity.status, 'warned')
    assert.equal(first.body.data.attempt.status, 'in_progress')
    assert.equal(first.body.data.event.clientOccurredAt, clientTime)

    await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/integrity`).send({
        type: 'visibility_change',
      }),
    ).expect(201)
    const third = await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/integrity`).send({
        type: 'fullscreen_exit',
      }),
    ).expect(201)
    assert.equal(third.body.data.action, 'warn')
    assert.equal(third.body.data.thresholdReached, true)
    assert.equal(third.body.data.attempt.integrity.counts.total, 3)
    assert.equal(third.body.data.attempt.status, 'in_progress')

    const timeline = await admin(
      request(app).get(`/api/v1/admin/attempts/${attemptId}/integrity`),
    ).expect(200)
    assert.equal(timeline.body.data.events.length, 3)
    assert.deepEqual(
      timeline.body.data.events.map((event) => event.type),
      ['fullscreen_exit', 'visibility_change', 'fullscreen_exit'],
    )
    assert.equal(timeline.body.data.events[0].metadata.screen, 'window')

    const queue = await admin(request(app).get('/api/v1/admin/integrity/review')).expect(200)
    assert.equal(queue.body.data.attempts.some((attempt) => attempt.id === attemptId), false)
    await admin(
      request(app).patch(`/api/v1/admin/attempts/${attemptId}/review`).send({
        decision: 'cleared',
        reason: 'Not flagged',
      }),
    ).expect(409)
  })

  it('auto-submits an attempt when the configured integrity threshold is reached', async () => {
    const started = await student(
      request(app).post(`/api/v1/student/assignments/${autoAssignmentId}/start`),
    ).expect(201)
    const attemptId = started.body.data.attempt.id

    const event = await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/integrity`).send({
        type: 'fullscreen_exit',
      }),
    ).expect(201)
    assert.equal(event.body.data.action, 'auto_submit')
    assert.equal(event.body.data.thresholdReached, true)
    assert.equal(event.body.data.attempt.status, 'auto_submitted')
    assert.equal(event.body.data.attempt.submitReason, 'integrity_threshold')
    assert.equal(event.body.data.attempt.integrity.reviewRequired, true)

    await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/integrity`).send({
        type: 'visibility_change',
      }),
    ).expect(409)

    const assignment = await admin(
      request(app).get(`/api/v1/admin/assignments/${autoAssignmentId}`),
    ).expect(200)
    assert.equal(assignment.body.data.status, 'Evaluated')
    assert.equal(assignment.body.data.attemptsUsed, 1)

    const queue = await admin(request(app).get('/api/v1/admin/integrity/review')).expect(200)
    assert.ok(queue.body.data.attempts.some((attempt) => attempt.id === attemptId))
  })

  it('flags an attempt, requires human review and records the reviewer decision', async () => {
    const started = await student(
      request(app).post(`/api/v1/student/assignments/${flagAssignmentId}/start`),
    ).expect(201)
    const attemptId = started.body.data.attempt.id

    const event = await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/integrity`).send({
        type: 'fullscreen_exit',
      }),
    ).expect(201)
    assert.equal(event.body.data.action, 'flag')
    assert.equal(event.body.data.attempt.status, 'in_progress')
    assert.equal(event.body.data.attempt.integrity.status, 'flagged')
    assert.equal(event.body.data.attempt.integrity.reviewRequired, true)

    const queue = await admin(request(app).get('/api/v1/admin/integrity/review')).expect(200)
    assert.ok(queue.body.data.attempts.some((attempt) => attempt.id === attemptId))

    const reviewed = await admin(
      request(app).patch(`/api/v1/admin/attempts/${attemptId}/review`).send({
        decision: 'confirmed',
        reason: 'Repeated fullscreen exits were confirmed on review.',
      }),
    ).expect(200)
    assert.equal(reviewed.body.data.attempt.integrity.status, 'confirmed')
    assert.equal(reviewed.body.data.attempt.integrity.reviewRequired, false)
    assert.equal(reviewed.body.data.attempt.integrity.reviewStatus, 'confirmed')
    assert.equal(reviewed.body.data.attempt.integrity.reviewedBy.name, 'Priya Nair')

    const audit = await admin(
      request(app).get(`/api/v1/admin/audit?entityType=Attempt&entityId=${attemptId}`),
    ).expect(200)
    const reviewLog = audit.body.data.logs.find((log) => log.action === 'integrity.reviewed')
    assert.ok(reviewLog)
    assert.equal(reviewLog.metadata.decision, 'confirmed')
    assert.equal(reviewLog.actor.name, 'Priya Nair')

    const reviewAgain = await admin(
      request(app).patch(`/api/v1/admin/attempts/${attemptId}/review`).send({
        decision: 'cleared',
        reason: 'Second review should be rejected',
      }),
    ).expect(409)
    assert.match(reviewAgain.body.error.message, /not waiting/i)

    const submitted = await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/submit`).send({}),
    ).expect(200)
    assert.equal(submitted.body.data.attempt.status, 'submitted')
    assert.equal(submitted.body.data.attempt.integrity.reviewRequired, false)
  })

  it('waits until the threshold is exceeded for after-exceed policies', async () => {
    const afterExceed = await createPublishedTest('Integrity after-exceed test', {
      durationMinutes: 30,
      attemptsAllowed: 1,
      integrityAction: 'auto_submit_after_exceed',
      fullscreenLimit: 1,
      tabLimit: 2,
    })
    const assignmentId = await assignTest(afterExceed.test.id, { attemptsAllowed: 1 })
    const started = await student(
      request(app).post(`/api/v1/student/assignments/${assignmentId}/start`),
    ).expect(201)
    const attemptId = started.body.data.attempt.id

    const first = await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/integrity`).send({
        type: 'fullscreen_exit',
      }),
    ).expect(201)
    assert.equal(first.body.data.action, 'warn')
    assert.equal(first.body.data.thresholdReached, true)
    assert.equal(first.body.data.attempt.status, 'in_progress')

    const second = await student(
      request(app).post(`/api/v1/student/attempts/${attemptId}/integrity`).send({
        type: 'fullscreen_exit',
      }),
    ).expect(201)
    assert.equal(second.body.data.action, 'auto_submit')
    assert.equal(second.body.data.attempt.status, 'auto_submitted')
  })

  it('shows the review queue only to administrators and hides it from students', async () => {
    await student(request(app).get('/api/v1/admin/integrity/review')).expect(403)
    const adminView = await admin(request(app).get('/api/v1/admin/integrity/review')).expect(200)
    assert.ok(Array.isArray(adminView.body.data.attempts))
    const all = await admin(request(app).get('/api/v1/admin/attempts?review=pending')).expect(200)
    assert.ok(Array.isArray(all.body.data.attempts))
  })
})
