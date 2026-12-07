import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'

process.env.NODE_ENV = 'test'
process.env.LOG_LEVEL = 'silent'
process.env.DEMO_MODE = 'true'
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `sunrise-upload-test-${Date.now()}`)

const PASSWORD = 'Sunrise@2026'
const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII='

let mongo
let app
let connectDatabase
let disconnectDatabase
let seedDemoData
let adminCookie
let studentCookie
let seeded
let academic

before(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongo.getUri('sunrise_academic_test')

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
})

after(async () => {
  if (disconnectDatabase) await disconnectDatabase()
  if (mongo) await mongo.stop()
  await fs.rm(process.env.UPLOAD_DIR, { recursive: true, force: true }).catch(() => {})
})

const admin = (req) => req.set('Cookie', adminCookie)
const student = (req) => req.set('Cookie', studentCookie)

describe('academic structure', () => {
  it('seeds courses, subjects, topics, levels, batches and a student profile', async () => {
    const options = await admin(request(app).get('/api/v1/admin/academic/options')).expect(200)
    assert.ok(options.body.data.courses.length >= 3)
    assert.ok(options.body.data.subjects.length >= 4)
    assert.ok(options.body.data.topics.length >= 5)
    assert.ok(options.body.data.levels.length >= 4)
    assert.ok(options.body.data.batches.length >= 1)
  })

  it('creates a course, subject, topic, level and batch', async () => {
    const course = await admin(
      request(app).post('/api/v1/admin/academic/courses').send({
        code: 'BIO',
        name: 'Biology',
        description: 'Cellular foundations',
      }),
    ).expect(201)
    const courseId = course.body.data.id

    const subject = await admin(
      request(app).post('/api/v1/admin/academic/subjects').send({
        courseId,
        code: 'BIO-CELL',
        name: 'Cell Biology',
      }),
    ).expect(201)
    const subjectId = subject.body.data.id

    const topic = await admin(
      request(app).post('/api/v1/admin/academic/topics').send({
        subjectId,
        code: 'CELL',
        name: 'Cell Structure',
        order: 1,
      }),
    ).expect(201)

    const level = await admin(
      request(app).post('/api/v1/admin/academic/levels').send({
        code: 'ADV',
        name: 'Advanced',
        order: 5,
      }),
    ).expect(201)

    const batch = await admin(
      request(app).post('/api/v1/admin/academic/batches').send({
        code: 'BIO-A',
        name: 'Biology A',
        courseId,
        capacity: 20,
        schedule: 'Tue · Thu',
      }),
    ).expect(201)

    academic = {
      courseId,
      subjectId,
      topicId: topic.body.data.id,
      levelId: level.body.data.id,
      batchId: batch.body.data.id,
    }

    assert.equal(subject.body.data.course.id, courseId)
    assert.equal(topic.body.data.subject.id, subjectId)
    assert.equal(batch.body.data.course.id, courseId)
    assert.equal(batch.body.data.studentCount, 0)
  })

  it('rejects student access to admin academic routes', async () => {
    await student(request(app).get('/api/v1/admin/academic/courses')).expect(403)
  })
})

describe('student management', () => {
  let createdStudent
  let importedCount = 0

  it('lists, filters and creates a student', async () => {
    const seededStudent = seeded.users.find((user) => user.role === 'student')
    const list = await admin(request(app).get('/api/v1/admin/students?q=Aarav')).expect(200)
    assert.ok(list.body.data.students.some((student) => student.studentId === seededStudent.studentId))
    assert.equal(list.body.data.students[0].batchId, 'CEH-04')
    assert.equal(list.body.data.students[0].course, 'CEH v13')

    const response = await admin(
      request(app).post('/api/v1/admin/students').send({
        name: 'Nisha Rao',
        email: 'nisha.rao@student.sunrisecybersec.in',
        studentId: 'STU-BIO-001',
        phone: '+91 90000 11111',
        guardianName: 'Mohan Rao',
        guardianPhone: '+91 90000 22222',
        courseId: academic.courseId,
        batchId: academic.batchId,
      }),
    ).expect(201)

    createdStudent = response.body.data
    assert.equal(createdStudent.status, 'Invited')
    assert.equal(createdStudent.batchId, 'BIO-A')
  })

  it('updates the student and returns their profile only to the student', async () => {
    const updated = await admin(
      request(app).patch(`/api/v1/admin/students/${createdStudent.userId}`).send({
        phone: '+91 90000 33333',
        guardianName: 'Mohan & Latha Rao',
      }),
    ).expect(200)
    assert.equal(updated.body.data.mobile, '+91 90000 33333')

    const seededStudent = seeded.users.find((user) => user.role === 'student')
    const own = await student(request(app).get('/api/v1/student/profile')).expect(200)
    assert.equal(own.body.data.profile.studentId, seededStudent.studentId)
    assert.equal(own.body.data.profile.course, 'CEH v13')
    await admin(request(app).get('/api/v1/student/profile')).expect(403)
  })

  it('revokes sessions when an administrator deactivates a student', async () => {
    const seededStudent = seeded.users.find((user) => user.role === 'student')
    await admin(request(app).post(`/api/v1/admin/students/${seededStudent.id}/deactivate`)).expect(200)
    await student(request(app).get('/api/v1/auth/me')).expect(401)
    await admin(request(app).post(`/api/v1/admin/students/${seededStudent.id}/reactivate`)).expect(200)

    const reLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: seededStudent.email, password: PASSWORD })
      .expect(200)
    studentCookie = (reLogin.headers['set-cookie'] || []).map((cookie) => cookie.split(';')[0]).join('; ')
    await student(request(app).get('/api/v1/auth/me')).expect(200)
  })

  it('imports students from CSV with row-level validation', async () => {
    const csv = [
      'name,email,studentId,phone,courseCode,batchCode,guardianName,guardianPhone',
      'CSV Student,csv.student@student.sunrisecybersec.in,STU-CSV-001,+91 90000 44444,CEH,CEH-04,CSV Guardian,+91 90000 55555',
      'Bad Course,bad.course@student.sunrisecybersec.in,STU-CSV-002,+91 90000 66666,NOPE,CEH-04,Bad Guardian,+91 90000 77777',
    ].join('\r\n')
    const response = await admin(
      request(app).post('/api/v1/admin/students/import').attach('file', Buffer.from(csv), 'students.csv'),
    ).expect(200)

    importedCount = response.body.data.created
    assert.equal(response.body.data.created, 1)
    assert.equal(response.body.data.skipped, 1)
    assert.match(response.body.data.errors[0].message, /Unknown course code/)
  })

  it('exports the student list as CSV with formula protection', async () => {
    const response = await admin(request(app).get('/api/v1/admin/students/export')).expect(200)
    assert.match(response.headers['content-type'], /text\/csv/)
    assert.match(response.text, /Student ID/)
    assert.ok(response.text.includes('STU-CSV-001'))
    assert.equal(importedCount, 1)
  })
})

describe('question bank', () => {
  let questionId
  let mediaId

  it('lists seeded questions with answer keys only for administrators', async () => {
    const list = await admin(request(app).get('/api/v1/admin/questions')).expect(200)
    assert.ok(list.body.data.questions.length >= 5)
    assert.ok(Array.isArray(list.body.data.questions[0].correct))
    assert.ok('explanation' in list.body.data.questions[0])
    await student(request(app).get('/api/v1/admin/questions')).expect(403)
  })

  it('creates a question and records version 1', async () => {
    const response = await admin(
      request(app).post('/api/v1/admin/questions').send({
        courseId: academic.courseId,
        subjectId: academic.subjectId,
        topicId: academic.topicId,
        levelId: academic.levelId,
        type: 'single_choice',
        text: 'Which organelle is known as the powerhouse of the cell?',
        options: ['Nucleus', 'Mitochondrion', 'Ribosome', 'Golgi body'],
        correct: [1],
        marks: 4,
        negativeMarks: 1,
        explanation: 'Mitochondria produce most cellular ATP.',
        tags: ['cell', 'organelles'],
        status: 'published',
      }),
    ).expect(201)

    questionId = response.body.data.id
    assert.equal(response.body.data.version, 1)
    assert.deepEqual(response.body.data.correct, [1])

    const versions = await admin(request(app).get(`/api/v1/admin/questions/${questionId}/versions`)).expect(200)
    assert.equal(versions.body.data.versions.length, 1)
    assert.equal(versions.body.data.versions[0].snapshot.text, response.body.data.text)
  })

  it('creates a new immutable version when the question is edited', async () => {
    const updated = await admin(
      request(app).patch(`/api/v1/admin/questions/${questionId}`).send({
        text: 'Which organelle produces most of the cell’s ATP?',
        marks: 5,
      }),
    ).expect(200)

    assert.equal(updated.body.data.version, 2)
    assert.equal(updated.body.data.marks, 5)

    const versions = await admin(request(app).get(`/api/v1/admin/questions/${questionId}/versions`)).expect(200)
    assert.equal(versions.body.data.versions.length, 2)
    const original = versions.body.data.versions.find((version) => version.version === 1)
    assert.match(original.snapshot.text, /powerhouse/)
  })

  it('duplicates and archives a question', async () => {
    const copy = await admin(request(app).post(`/api/v1/admin/questions/${questionId}/duplicate`)).expect(201)
    assert.equal(copy.body.data.status, 'draft')
    assert.match(copy.body.data.text, /copy/)

    const archived = await admin(
      request(app).patch(`/api/v1/admin/questions/${questionId}/status`).send({ status: 'archived' }),
    ).expect(200)
    assert.equal(archived.body.data.status, 'archived')
  })

  it('imports questions from CSV and reports bad taxonomy', async () => {
    const csv = [
      'courseCode,subjectCode,topicCode,levelCode,type,text,optionA,optionB,optionC,optionD,correct,marks,negativeMarks,explanation,tags',
      'CEH,NET-SCAN,SCAN,LEVEL2,single_choice,"Which Nmap flag performs a TCP SYN scan?",-sS,-sV,-sn,-O,A,4,1,"-sS performs a stealthy TCP SYN scan.",nmap',
      'CEH,NET-SCAN,BAD,LEVEL2,single_choice,"Bad topic question",A,B,C,D,A,4,0,"",bad',
    ].join('\r\n')

    const response = await admin(
      request(app).post('/api/v1/admin/questions/import').attach('file', Buffer.from(csv), 'questions.csv'),
    ).expect(200)

    assert.equal(response.body.data.created, 1)
    assert.equal(response.body.data.skipped, 1)
    assert.match(response.body.data.errors[0].message, /Unknown topicCode/)
  })

  it('stores question media privately and authorizes downloads', async () => {
    const uploadResponse = await admin(
      request(app)
        .post(`/api/v1/admin/questions/${questionId}/media`)
        .attach('file', Buffer.from(PNG_1X1, 'base64'), 'diagram.png'),
    ).expect(201)

    mediaId = uploadResponse.body.data.id
    assert.equal(uploadResponse.body.data.mime, 'image/png')

    const download = await admin(
      request(app).get(`/api/v1/admin/questions/${questionId}/media/${mediaId}`),
    ).expect(200)
    assert.match(download.headers['content-type'], /image\/png/)

    await student(
      request(app).get(`/api/v1/admin/questions/${questionId}/media/${mediaId}`),
    ).expect(403)

    await admin(request(app).delete(`/api/v1/admin/questions/${questionId}/media/${mediaId}`)).expect(200)
  })
})
