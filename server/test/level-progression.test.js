import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'

process.env.NODE_ENV = 'test'
process.env.LOG_LEVEL = 'silent'
process.env.DEMO_MODE = 'true'
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `sunrise-level-progression-${Date.now()}`)
process.env.SMTP_HOST = 'smtp.test.local'
process.env.SMTP_PORT = '2525'
process.env.SMTP_USER = 'smtp-test-user'
process.env.SMTP_PASS = 'smtp-test-pass'
process.env.ADMIN_EMAIL = 'admin@sunrise.test'
process.env.SMTP_FROM = 'Sunrise Assessment <assessment@sunrise.test>'
process.env.CLIENT_ORIGIN = 'http://127.0.0.1:5173'

const PASSWORD = 'Sunrise@2026'
const SECOND_PASSWORD = 'Sunrise@2027'

let mongo
let app
let connectDatabase
let disconnectDatabase
let seedDemoData
let User
let hashPassword
let setEmailTransportForTests
let resetEmailTransportForTests
let adminCookie
let studentCookie
let secondCookie
let academic
let levelOne
let levelTwo
let levelThree
let courseId
let questionBank
let levelOneTest
let levelTwoTest
let levelThreeTest
let levelOneAssignment
let levelTwoAssignment
let levelThreeAssignment
let secondLevelOneAssignment
let secondLevelTwoAssignment
let secondUserId
let primaryUserId
let sentEmails = []
let failNextEmail = false

before(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongo.getUri('sunrise_level_progression')

  ;({ connectDatabase, disconnectDatabase } = await import('../src/db/connect.js'))
  await connectDatabase(process.env.MONGODB_URI)
  ;({ app } = await import('../src/app.js'))
  ;({ seedDemoData } = await import('../src/services/demo-seed.service.js'))
  ;({ User } = await import('../src/models/User.js'))
  ;({ hashPassword } = await import('../src/lib/password.js'))
  ;({ setEmailTransportForTests, resetEmailTransportForTests } = await import('../src/services/email.service.js'))

  setEmailTransportForTests({
    async sendMail(message) {
      if (failNextEmail) {
        failNextEmail = false
        throw new Error('SMTP sandbox unavailable')
      }
      sentEmails.push(message)
      return { messageId: `test-message-${sentEmails.length}` }
    },
  })

  const seeded = await seedDemoData()
  primaryUserId = seeded.users.find((user) => user.role === 'student')._id.toString()

  const login = async (email, password = PASSWORD) => {
    const response = await request(app).post('/api/v1/auth/login').send({ email, password }).expect(200)
    return (response.headers['set-cookie'] || []).map((cookie) => cookie.split(';')[0]).join('; ')
  }

  adminCookie = await login('priya.nair@sunrisecybersec.in')
  studentCookie = await login('aarav.mehta@student.sunrisecybersec.in')

  const options = await admin(request(app).get('/api/v1/admin/academic/options')).expect(200)
  academic = options.body.data
  levelOne = academic.levels.find((level) => level.code === 'LEVEL1')
  levelTwo = academic.levels.find((level) => level.code === 'LEVEL2')
  levelThree = academic.levels.find((level) => level.code === 'LEVEL3')
  assert.ok(levelOne?.progressionOrder === 1)
  assert.ok(levelTwo?.progressionOrder === 2)
  assert.ok(levelThree?.progressionOrder === 3)
  courseId = academic.courses.find((course) => course.code === 'CEH').id

  const questionResponse = await admin(request(app).get('/api/v1/admin/questions?limit=100')).expect(200)
  questionBank = questionResponse.body.data.questions
    .filter((question) => question.course?.id === courseId)
    .filter((question) => ['single_choice', 'multiple_select', 'true_false'].includes(question.type))
    .slice(0, 3)
  assert.ok(questionBank.length >= 2)

  const createPublishedTest = async (title, levelId) => {
    const created = await admin(
      request(app).post('/api/v1/admin/tests').send({
        title,
        description: 'Level progression integration test',
        instructions: 'Answer the questions and submit.',
        courseId,
        levelId,
        rules: {
          durationMinutes: 20,
          passPercent: 40,
          negativeMarking: false,
          shuffleQuestions: false,
          shuffleOptions: false,
          attemptsAllowed: 2,
          releaseResults: 'immediate',
          fullscreenLimit: 0,
          tabLimit: 0,
          integrityAction: 'warn',
        },
        selection: { mode: 'manual', questionIds: questionBank.slice(0, 2).map((question) => question.id) },
      }),
    ).expect(201)
    return admin(request(app).post(`/api/v1/admin/tests/${created.body.data.id}/publish`)).expect(200)
  }

  levelOneTest = (await createPublishedTest('Level 1 progression paper', levelOne.id)).body.data.test
  levelTwoTest = (await createPublishedTest('Level 2 progression paper', levelTwo.id)).body.data.test
  levelThreeTest = (await createPublishedTest('Level 3 progression paper', levelThree.id)).body.data.test

  const assign = async (testId, userId) => {
    const response = await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId,
        studentId: userId,
        startsAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        attemptsAllowed: 2,
      }),
    ).expect(201)
    return response.body.data.assignments[0].id
  }

  levelOneAssignment = await assign(levelOneTest.id, primaryUserId)
  levelTwoAssignment = await assign(levelTwoTest.id, primaryUserId)
  levelThreeAssignment = await assign(levelThreeTest.id, primaryUserId)

  const second = await admin(
    request(app).post('/api/v1/admin/students').send({
      name: 'Nisha Rao',
      email: 'nisha.rao@student.sunrisecybersec.in',
      studentId: 'STU-LEVEL-002',
      courseId: academic.batches[0].course.id,
      batchId: academic.batches[0].id,
      status: 'active',
    }),
  ).expect(201)
  secondUserId = second.body.data.userId
  await User.updateOne(
    { _id: secondUserId },
    { $set: { passwordHash: await hashPassword(SECOND_PASSWORD) } },
  )
  secondCookie = await login('nisha.rao@student.sunrisecybersec.in', SECOND_PASSWORD)
  secondLevelOneAssignment = await assign(levelOneTest.id, secondUserId)
  secondLevelTwoAssignment = await assign(levelTwoTest.id, secondUserId)
})

after(async () => {
  resetEmailTransportForTests?.()
  if (disconnectDatabase) await disconnectDatabase()
  if (mongo) await mongo.stop()
})

const admin = (req) => req.set('Cookie', adminCookie)
const student = (req) => req.set('Cookie', studentCookie)
const secondStudent = (req) => req.set('Cookie', secondCookie)

async function startAndSubmit(assignmentId, cookie, { duplicate = false } = {}) {
  const started = await cookie(request(app).post(`/api/v1/student/assignments/${assignmentId}/start`))
  assert.equal(started.status, 201)
  const attempt = started.body.data.attempt
  const answers = attempt.questions.map((question) => {
    const source = questionBank.find((entry) => entry.id === question.id)
    return {
      questionId: question.id,
      selected: source?.correct || [],
      text: '',
    }
  })
  await cookie(
    request(app).patch(`/api/v1/student/attempts/${attempt.id}/answers`).send({ answers }),
  ).expect(200)
  const submitted = await cookie(request(app).post(`/api/v1/student/attempts/${attempt.id}/submit`)).expect(200)
  assert.equal(submitted.body.data.attempt.status, 'submitted')
  if (duplicate) {
    const again = await cookie(request(app).post(`/api/v1/student/attempts/${attempt.id}/submit`)).expect(200)
    assert.equal(again.body.data.attempt.id, attempt.id)
  }
  return attempt.id
}

async function requestsForStudent(userId, status = 'all') {
  const response = await admin(
    request(app).get(`/api/v1/admin/level-requests?status=${status}&limit=100`),
  ).expect(200)
  return response.body.data.requests.filter((item) => item.student.id === userId)
}

describe('level progression and SMTP notifications', () => {
  it('detects Level 1 completion, saves one request and emails the administrator', async () => {
    sentEmails = []
    await startAndSubmit(levelOneAssignment, student, { duplicate: true })

    const requests = await requestsForStudent(primaryUserId, 'pending')
    assert.equal(requests.length, 1)
    const progression = requests[0]
    assert.equal(progression.completedLevel.order, 1)
    assert.equal(progression.requestedLevel.order, 2)
    assert.equal(progression.status, 'Pending')
    assert.equal(progression.score, progression.totalMarks)
    assert.equal(progression.percentage, 100)
    assert.equal(progression.notifications.admin.status, 'sent')
    assert.equal(progression.notifications.admin.messageId, 'test-message-1')

    const adminEmails = sentEmails.filter((email) => email.subject.includes('Level 1 Completed'))
    assert.equal(adminEmails.length, 1)
    assert.equal(adminEmails[0].to, 'admin@sunrise.test')
    assert.match(adminEmails[0].subject, /Level 1 Completed – Level 2 Access Approval Required/)
    assert.match(adminEmails[0].html, /Review Student Request/)
    assert.match(adminEmails[0].html, /Aarav Mehta/)
    assert.match(adminEmails[0].html, /\/#\/admin\/level-requests/)

    const studentProgression = await student(request(app).get('/api/v1/student/progression')).expect(200)
    assert.equal(studentProgression.body.data.currentLevel.order, 1)
    assert.equal(studentProgression.body.data.levels[0].status, 'Completed')
    assert.equal(studentProgression.body.data.levels[1].status, 'Awaiting Approval')
    assert.equal(studentProgression.body.data.levels[2].status, 'Locked')
    assert.equal(studentProgression.body.data.requests.length, 1)
    assert.equal(studentProgression.body.data.requests[0].score, undefined)
    assert.equal(studentProgression.body.data.levels[0].score, undefined)

    const detail = await admin(request(app).get(`/api/v1/admin/level-requests/${progression.id}`)).expect(200)
    assert.equal(detail.body.data.result.passed, true)
    assert.equal(detail.body.data.student.name, 'Aarav Mehta')
    assert.ok(detail.body.data.result.breakdown.length > 0)
  })

  it('keeps duplicate submissions idempotent and blocks Level 2 before approval', async () => {
    const requests = await requestsForStudent(primaryUserId)
    assert.equal(requests.length, 1)
    const adminEmails = sentEmails.filter((email) => email.subject.includes('Level 1 Completed'))
    assert.equal(adminEmails.length, 1)

    const blocked = await student(
      request(app).post(`/api/v1/student/assignments/${levelTwoAssignment}/start`),
    )
    assert.equal(blocked.status, 403)
    assert.match(blocked.body.error.message, /locked/i)

    await student(request(app).get(`/api/v1/student/assignments/${levelTwoAssignment}`)).expect(403)

    const studentAssignments = await student(request(app).get('/api/v1/student/assignments?scope=all')).expect(200)
    const hidden = studentAssignments.body.data.assignments.find((item) => item.id === levelTwoAssignment)
    assert.equal(hidden, undefined)
    assert.ok(
      studentAssignments.body.data.assignments.every(
        (item) => item.test?.level?.id !== levelTwo.id,
      ),
    )
    assert.ok(studentAssignments.body.data.assignments.some((item) => item.id === levelOneAssignment))
  })

  it('prevents student approval and only allows an authenticated admin', async () => {
    const progression = (await requestsForStudent(primaryUserId))[0]
    const forbidden = await student(
      request(app).post(`/api/v1/admin/level-requests/${progression.id}/approve`),
    )
    assert.equal(forbidden.status, 403)
    await student(request(app).get('/api/v1/admin/level-requests')).expect(403)
  })

  it('approves Level 2, updates the authorised level and emails the student', async () => {
    const progression = (await requestsForStudent(primaryUserId))[0]
    sentEmails = []
    const approved = await admin(
      request(app).post(`/api/v1/admin/level-requests/${progression.id}/approve`),
    ).expect(200)
    assert.equal(approved.body.data.status, 'Approved')
    assert.equal(approved.body.data.reviewedBy.name, 'Priya Nair')

    const studentEmails = sentEmails.filter((email) => email.to === 'aarav.mehta@student.sunrisecybersec.in')
    assert.equal(studentEmails.length, 1)
    assert.match(studentEmails[0].subject, /Level 2 access approved/)
    assert.match(studentEmails[0].html, /Level 2 is now available/)

    const studentProgression = await student(request(app).get('/api/v1/student/progression')).expect(200)
    assert.equal(studentProgression.body.data.currentLevel.order, 2)
    assert.equal(studentProgression.body.data.levels[0].status, 'Completed')
    assert.equal(studentProgression.body.data.levels[1].status, 'Unlocked')
    assert.equal(studentProgression.body.data.levels[2].status, 'Locked')

    const visible = await student(request(app).get('/api/v1/student/assignments?scope=all')).expect(200)
    assert.ok(visible.body.data.assignments.some((item) => item.id === levelTwoAssignment))
    assert.equal(visible.body.data.assignments.find((item) => item.id === levelOneAssignment), undefined)

    const started = await student(
      request(app).post(`/api/v1/student/assignments/${levelTwoAssignment}/start`),
    )
    assert.equal(started.status, 201)
    await student(request(app).post(`/api/v1/student/attempts/${started.body.data.attempt.id}/submit`)).expect(200)
  })

  it('logs a failed SMTP notification without losing the Level 2 progression record', async () => {
    failNextEmail = true
    await startAndSubmit(levelTwoAssignment, student, { duplicate: true })

    const pending = await requestsForStudent(primaryUserId, 'pending')
    const progression = pending.find((item) => item.completedLevel.order === 2)
    assert.ok(progression)
    assert.equal(progression.status, 'Pending')
    assert.equal(progression.notifications.admin.status, 'failed')
    assert.match(progression.notifications.admin.error, /SMTP sandbox unavailable/)

    const studentProgression = await student(request(app).get('/api/v1/student/progression')).expect(200)
    assert.equal(studentProgression.body.data.levels[2].status, 'Awaiting Approval')
  })

  it('approves Level 3 and rejects duplicate approval attempts safely', async () => {
    const progression = (await requestsForStudent(primaryUserId, 'pending')).find(
      (item) => item.completedLevel.order === 2,
    )
    sentEmails = []
    await admin(request(app).post(`/api/v1/admin/level-requests/${progression.id}/approve`)).expect(200)
    assert.equal(
      (await admin(request(app).post(`/api/v1/admin/level-requests/${progression.id}/approve`))).status,
      409,
    )

    const studentEmails = sentEmails.filter((email) => email.to === 'aarav.mehta@student.sunrisecybersec.in')
    assert.equal(studentEmails.length, 1)
    assert.match(studentEmails[0].subject, /Level 3 access approved/)

    const studentProgression = await student(request(app).get('/api/v1/student/progression')).expect(200)
    assert.equal(studentProgression.body.data.currentLevel.order, 3)
    assert.equal(studentProgression.body.data.levels[2].status, 'Unlocked')
    assert.equal(studentProgression.body.data.levels.length, 3)

    const startLevelThree = await student(
      request(app).post(`/api/v1/student/assignments/${levelThreeAssignment}/start`),
    )
    assert.equal(startLevelThree.status, 201)
  })

  it('rejects a separate request with a reason and keeps the next level locked', async () => {
    sentEmails = []
    await startAndSubmit(secondLevelOneAssignment, secondStudent)
    const pending = await requestsForStudent(secondUserId, 'pending')
    assert.equal(pending.length, 1)

    const rejected = await admin(
      request(app).post(`/api/v1/admin/level-requests/${pending[0].id}/reject`).send({
        reason: 'Assessment completion requires a faculty interview before the next level.',
      }),
    ).expect(200)
    assert.equal(rejected.body.data.status, 'Rejected')
    assert.match(rejected.body.data.rejectionReason, /faculty interview/)

    const studentEmails = sentEmails.filter((email) => email.to === 'nisha.rao@student.sunrisecybersec.in')
    assert.equal(studentEmails.length, 1)
    assert.match(studentEmails[0].subject, /Level 2 access request update/)

    const progression = await secondStudent(request(app).get('/api/v1/student/progression')).expect(200)
    assert.equal(progression.body.data.currentLevel.order, 1)
    assert.equal(progression.body.data.levels[1].status, 'Rejected')
    assert.match(progression.body.data.levels[1].rejectionReason, /faculty interview/)

    const blocked = await secondStudent(
      request(app).post(`/api/v1/student/assignments/${secondLevelTwoAssignment}/start`),
    )
    assert.equal(blocked.status, 403)
    assert.equal(
      (await admin(request(app).post(`/api/v1/admin/level-requests/${pending[0].id}/approve`))).status,
      409,
    )
  })
})
