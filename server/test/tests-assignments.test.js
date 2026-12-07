import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'

process.env.NODE_ENV = 'test'
process.env.LOG_LEVEL = 'silent'
process.env.DEMO_MODE = 'true'
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `sunrise-test-phase56-${Date.now()}`)

const PASSWORD = 'Sunrise@2026'

let mongo
let app
let connectDatabase
let disconnectDatabase
let seedDemoData
let adminCookie
let studentCookie
let seeded
let questions
let academic
let manualTestId
let manualTest
let assignmentId

before(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongo.getUri('sunrise_tests_assignments')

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
  questions = questionList.body.data.questions.filter(
    (question) => question.status === 'published' && question.course?.id === cehCourseId,
  )
})

after(async () => {
  if (disconnectDatabase) await disconnectDatabase()
  if (mongo) await mongo.stop()
})

const admin = (req) => req.set('Cookie', adminCookie)
const student = (req) => req.set('Cookie', studentCookie)
const iso = (offsetMs) => new Date(Date.now() + offsetMs).toISOString()

async function createAndPublish({
  title,
  selection,
  rules = {},
  courseId = academic.courses.find((course) => course.code === 'CEH').id,
}) {
  const created = await admin(
    request(app).post('/api/v1/admin/tests').send({
      title,
      description: 'Integration-test assessment',
      instructions: 'Answer all questions. Do not leave fullscreen.',
      courseId,
      rules,
      selection,
    }),
  )
  assert.equal(created.status, 201)
  const published = await admin(request(app).post(`/api/v1/admin/tests/${created.body.data.id}/publish`)).expect(200)
  return published.body.data
}

describe('tests and snapshots', () => {
  it('creates a draft test and blocks publishing without questions', async () => {
    const created = await admin(
      request(app).post('/api/v1/admin/tests').send({
        title: 'Empty draft test',
        courseId: academic.courses[0].id,
        rules: { durationMinutes: 20 },
      }),
    ).expect(201)

    assert.equal(created.body.data.status, 'draft')
    assert.equal(created.body.data.questionCount, 0)
    await admin(request(app).post(`/api/v1/admin/tests/${created.body.data.id}/publish`)).expect(400)
  })

  it('publishes a manual test as an immutable snapshot', async () => {
    const selected = questions.slice(0, 3)
    const published = await createAndPublish({
      title: 'Manual snapshot test',
      selection: { mode: 'manual', questionIds: selected.map((question) => question.id) },
      rules: {
        durationMinutes: 25,
        passPercent: 50,
        shuffleQuestions: true,
        shuffleOptions: true,
        negativeMarking: true,
        attemptsAllowed: 2,
      },
    })

    manualTestId = published.test.id
    manualTest = published.test
    assert.equal(published.version, 1)
    assert.equal(published.test.status, 'published')
    assert.equal(published.test.totalQuestions, 3)
    assert.equal(published.test.publishedVersion, 1)
    assert.equal(published.snapshot.questions.length, 3)
    assert.ok(published.snapshot.questions.every((question) => Array.isArray(question.correct)))

    const preview = await admin(request(app).get(`/api/v1/admin/tests/${manualTestId}/preview`)).expect(200)
    assert.equal(preview.body.data.source, 'published_snapshot')
    assert.equal(preview.body.data.version, 1)
    assert.deepEqual(
      preview.body.data.questions.map((question) => question.question),
      published.snapshot.questions.map((question) => question.question),
    )

    const versions = await admin(request(app).get(`/api/v1/admin/tests/${manualTestId}/versions`)).expect(200)
    assert.equal(versions.body.data.versions.length, 1)
    assert.equal(versions.body.data.versions[0].questionCount, 3)
  })

  it('rejects student access to test preview and admin test routes', async () => {
    await student(request(app).get(`/api/v1/admin/tests/${manualTestId}/preview`)).expect(403)
    await student(request(app).get('/api/v1/admin/tests')).expect(403)
    await student(request(app).get('/api/v1/admin/assignments')).expect(403)
  })

  it('never changes a published snapshot when the source question is edited', async () => {
    const previewBefore = await admin(request(app).get(`/api/v1/admin/tests/${manualTestId}/preview`)).expect(200)
    const first = previewBefore.body.data.questions[0]

    await admin(
      request(app).patch(`/api/v1/admin/questions/${first.question}`).send({
        text: `${questions.find((question) => question.id === first.question)?.text || first.text} (revised)`,
        marks: Number(first.marks) + 1,
      }),
    ).expect(200)

    const previewAfter = await admin(request(app).get(`/api/v1/admin/tests/${manualTestId}/preview`)).expect(200)
    const sameQuestion = previewAfter.body.data.questions.find((question) => question.question === first.question)
    assert.equal(sameQuestion.text, first.text)
    assert.equal(sameQuestion.marks, first.marks)
  })

  it('edits a published test by creating a new immutable version', async () => {
    const selected = questions.slice(0, 2)
    const published = await createAndPublish({
      title: 'Editable published test',
      selection: { mode: 'manual', questionIds: selected.map((question) => question.id) },
      rules: { durationMinutes: 30, passPercent: 40 },
    })

    const edited = await admin(
      request(app).patch(`/api/v1/admin/tests/${published.test.id}`).send({
        title: 'Editable published test · revised',
        rules: { durationMinutes: 45 },
      }),
    ).expect(200)

    assert.equal(edited.body.data.title, 'Editable published test · revised')
    assert.equal(edited.body.data.status, 'published')
    assert.equal(edited.body.data.publishedVersion, 2)

    const versions = await admin(request(app).get(`/api/v1/admin/tests/${published.test.id}/versions`)).expect(200)
    assert.equal(versions.body.data.versions.length, 2)
    assert.equal(versions.body.data.versions[0].version, 2)
    assert.equal(versions.body.data.versions[1].snapshot.rules.durationMinutes, 30)

    const preview = await admin(request(app).get(`/api/v1/admin/tests/${published.test.id}/preview`)).expect(200)
    assert.equal(preview.body.data.version, 2)
    assert.equal(preview.body.data.snapshot.rules.durationMinutes, 45)
    assert.equal(preview.body.data.questions.length, 2)
  })

  it('resolves random pools into a stable published snapshot', async () => {
    const level = academic.levels.find((item) => item.code === 'LEVEL2')
    const published = await createAndPublish({
      title: 'Random snapshot test',
      selection: {
        mode: 'random',
        pools: [
          {
            courseId: academic.courses.find((course) => course.code === 'CEH').id,
            levelId: level.id,
            count: 2,
          },
        ],
      },
      rules: { shuffleQuestions: true, shuffleOptions: true },
    })

    assert.equal(published.snapshot.questions.length, 2)
    assert.ok(published.snapshot.seed)
    const firstPreview = await admin(request(app).get(`/api/v1/admin/tests/${published.test.id}/preview`)).expect(200)
    const secondPreview = await admin(request(app).get(`/api/v1/admin/tests/${published.test.id}/preview`)).expect(200)
    assert.deepEqual(
      firstPreview.body.data.questions.map((question) => question.question),
      secondPreview.body.data.questions.map((question) => question.question),
    )

    const insufficient = await admin(
      request(app).post('/api/v1/admin/tests').send({
        title: 'Impossible random pool',
        courseId: academic.courses[0].id,
        selection: { mode: 'random', pools: [{ courseId: academic.courses[0].id, count: 50 }] },
      }),
    ).expect(201)
    await admin(request(app).post(`/api/v1/admin/tests/${insufficient.body.data.id}/publish`)).expect(400)

    await admin(request(app).post(`/api/v1/admin/tests/${published.test.id}/unpublish`)).expect(200)
    const republished = await admin(request(app).post(`/api/v1/admin/tests/${published.test.id}/publish`)).expect(200)
    assert.equal(republished.body.data.version, 2)
    const versions = await admin(request(app).get(`/api/v1/admin/tests/${published.test.id}/versions`)).expect(200)
    assert.equal(versions.body.data.versions.length, 2)

    const duplicate = await admin(request(app).post(`/api/v1/admin/tests/${published.test.id}/duplicate`)).expect(201)
    assert.equal(duplicate.body.data.status, 'draft')
    assert.match(duplicate.body.data.title, /copy/)
    await admin(request(app).post(`/api/v1/admin/tests/${duplicate.body.data.id}/archive`)).expect(200)
    await admin(request(app).post(`/api/v1/admin/tests/${published.test.id}/archive`)).expect(200)
  })
})

describe('assignments and scheduling', () => {
  it('assigns a published test to a student and shows only their assignment', async () => {
    const assignment = await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId: manualTestId,
        studentId: seeded.users.find((user) => user.role === 'student').id,
        startsAt: iso(-60 * 60 * 1000),
        endsAt: iso(7 * 24 * 60 * 60 * 1000),
        attemptsAllowed: 2,
      }),
    ).expect(201)

    assert.equal(assignment.body.data.created, 1)
    assignmentId = assignment.body.data.assignments[0].id
    assert.equal(assignment.body.data.assignments[0].status, 'Not Started')
    assert.equal(assignment.body.data.assignments[0].phase, 'open')
    assert.equal(assignment.body.data.assignments[0].canStart, true)

    const dashboard = await student(request(app).get('/api/v1/student/assignments?scope=all')).expect(200)
    const found = dashboard.body.data.assignments.find((item) => item.id === assignmentId)
    assert.ok(found)
    assert.equal(found.test.id, manualTestId)
    assert.equal(found.questions, undefined)
    assert.equal(found.correct, undefined)

    const detail = await student(request(app).get(`/api/v1/student/assignments/${assignmentId}`)).expect(200)
    assert.match(detail.body.data.instructions, /Answer all questions/)
    assert.equal(detail.body.data.policy.navigation, 'free')
    assert.equal(detail.body.data.questions, undefined)
    await admin(request(app).get(`/api/v1/student/assignments/${assignmentId}`)).expect(403)
  })

  it('lists assignments, returns calendar events and blocks unpublishing', async () => {
    const list = await admin(request(app).get(`/api/v1/admin/assignments?testId=${manualTestId}`)).expect(200)
    assert.equal(list.body.data.assignments.length, 1)

    const calendar = await admin(request(app).get('/api/v1/admin/assignments/calendar')).expect(200)
    assert.ok(calendar.body.data.events.some((event) => event.assignmentId === assignmentId))

    const detail = await admin(request(app).get(`/api/v1/admin/assignments/${assignmentId}`)).expect(200)
    assert.equal(detail.body.data.test.title, manualTest.title)

    await admin(request(app).post(`/api/v1/admin/tests/${manualTestId}/unpublish`)).expect(409)
  })

  it('records an extension and exposes it to the student', async () => {
    const before = await admin(request(app).get(`/api/v1/admin/assignments/${assignmentId}`)).expect(200)
    const extended = await admin(
      request(app).post(`/api/v1/admin/assignments/${assignmentId}/extend`).send({
        minutes: 15,
        reason: 'Approved medical accommodation',
        notify: true,
      }),
    ).expect(200)

    assert.ok(new Date(extended.body.data.endsAt) > new Date(before.body.data.endsAt))
    assert.equal(extended.body.data.extensions.length, 1)
    assert.equal(extended.body.data.extensions[0].minutes, 15)

    const studentDetail = await student(request(app).get(`/api/v1/student/assignments/${assignmentId}`)).expect(200)
    assert.equal(studentDetail.body.data.extensions[0].reason, 'Approved medical accommodation')
  })

  it('adds an extra attempt with an audit entry', async () => {
    const updated = await admin(
      request(app).post(`/api/v1/admin/assignments/${assignmentId}/extra-attempt`).send({
        attempts: 1,
        reason: 'Network outage during the first attempt',
      }),
    ).expect(200)
    assert.equal(updated.body.data.extraAttempts, 1)
    assert.equal(updated.body.data.effectiveAttemptsAllowed, 3)

    const audit = await admin(
      request(app).get(`/api/v1/admin/audit?entityType=Assignment&entityId=${assignmentId}`),
    ).expect(200)
    assert.ok(audit.body.data.logs.some((log) => log.action === 'assignment.extension'))
    assert.ok(audit.body.data.logs.some((log) => log.action === 'assignment.extra_attempt'))
    assert.ok(audit.body.data.logs.every((log) => log.actor?.name === 'Priya Nair'))
  })

  it('sends a deduplicated reminder and lets the student read notifications', async () => {
    const first = await admin(
      request(app).post(`/api/v1/admin/assignments/${assignmentId}/remind`).send({
        message: 'Your assessment closes soon.',
      }),
    ).expect(200)
    assert.equal(first.body.data.sent, true)

    const second = await admin(
      request(app).post(`/api/v1/admin/assignments/${assignmentId}/remind`).send({}),
    ).expect(200)
    assert.equal(second.body.data.sent, false)
    assert.equal(second.body.data.alreadySent, true)

    const notifications = await student(request(app).get('/api/v1/student/notifications')).expect(200)
    assert.ok(notifications.body.data.notifications.length >= 2)
    const reminder = notifications.body.data.notifications.find((item) => item.title.startsWith('Reminder:'))
    assert.ok(reminder)

    await student(request(app).patch(`/api/v1/student/notifications/${reminder.id}/read`)).expect(200)
    const unread = await student(request(app).get('/api/v1/student/notifications?unread=true')).expect(200)
    assert.ok(unread.body.data.notifications.every((item) => item.readAt === null))
    await student(request(app).patch('/api/v1/student/notifications/read-all')).expect(200)
    const cleared = await student(request(app).get('/api/v1/student/notifications?unread=true')).expect(200)
    assert.equal(cleared.body.data.notifications.length, 0)
  })

  it('creates one assignment per student for a batch and skips repeats', async () => {
    const published = await createAndPublish({
      title: 'Batch scheduling test',
      selection: { mode: 'manual', questionIds: questions.slice(0, 2).map((question) => question.id) },
      rules: { durationMinutes: 15 },
    })
    const batch = academic.batches[0]

    const extraStudent = await admin(
      request(app).post('/api/v1/admin/students').send({
        name: 'Batch Peer',
        email: 'batch.peer@student.sunrisecybersec.in',
        studentId: 'STU-PHASE56-002',
        courseId: batch.course.id,
        batchId: batch.id,
        status: 'active',
      }),
    ).expect(201)
    assert.ok(extraStudent.body.data.id)

    const first = await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId: published.test.id,
        batchId: batch.id,
        startsAt: iso(-30 * 60 * 1000),
        endsAt: iso(2 * 24 * 60 * 60 * 1000),
      }),
    ).expect(201)
    assert.equal(first.body.data.created, 2)

    const repeat = await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId: published.test.id,
        batchId: batch.id,
        startsAt: iso(-30 * 60 * 1000),
        endsAt: iso(2 * 24 * 60 * 60 * 1000),
      }),
    ).expect(201)
    assert.equal(repeat.body.data.created, 0)
    assert.equal(repeat.body.data.skipped, 2)

    const roster = await admin(
      request(app).get(`/api/v1/admin/assignments?batchId=${batch.id}&testId=${published.test.id}`),
    ).expect(200)
    assert.equal(roster.body.data.assignments.length, 2)
  })

  it('marks expired assignments as not startable and hides cancelled ones', async () => {
    const published = await createAndPublish({
      title: 'Expired window test',
      selection: { mode: 'manual', questionIds: questions.slice(0, 2).map((question) => question.id) },
      rules: { durationMinutes: 15 },
    })
    const created = await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId: published.test.id,
        studentId: seeded.users.find((user) => user.role === 'student').id,
        startsAt: iso(-2 * 60 * 60 * 1000),
        endsAt: iso(-60 * 60 * 1000),
      }),
    ).expect(201)
    const expiredId = created.body.data.assignments[0].id
    assert.equal(created.body.data.assignments[0].status, 'Expired')
    assert.equal(created.body.data.assignments[0].canStart, false)

    const studentAssignments = await student(request(app).get('/api/v1/student/assignments?scope=all')).expect(200)
    const expired = studentAssignments.body.data.assignments.find((item) => item.id === expiredId)
    assert.equal(expired.status, 'Expired')
    assert.equal(expired.canStart, false)

    const cancelled = await admin(
      request(app).post(`/api/v1/admin/assignments/${expiredId}/cancel`).send({
        reason: 'Window replaced by a later assessment',
      }),
    ).expect(200)
    assert.equal(cancelled.body.data.status, 'Cancelled')

    const afterCancel = await student(request(app).get('/api/v1/student/assignments?scope=all')).expect(200)
    assert.equal(afterCancel.body.data.assignments.some((item) => item.id === expiredId), false)
  })

  it('records publishing and assignment actions in the test audit trail', async () => {
    const audit = await admin(
      request(app).get(`/api/v1/admin/audit?entityType=Test&entityId=${manualTestId}`),
    ).expect(200)
    const actions = audit.body.data.logs.map((log) => log.action)
    assert.ok(actions.includes('test.created'))
    assert.ok(actions.includes('test.published'))
    assert.ok(actions.includes('assignment.created'))
  })

  it('rejects assignment payloads with an invalid target or window', async () => {
    await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId: manualTestId,
        startsAt: iso(0),
        endsAt: iso(60 * 60 * 1000),
      }),
    ).expect(400)

    await admin(
      request(app).post('/api/v1/admin/assignments').send({
        testId: manualTestId,
        studentId: seeded.users.find((user) => user.role === 'student').id,
        startsAt: iso(60 * 60 * 1000),
        endsAt: iso(0),
      }),
    ).expect(400)
  })
})
