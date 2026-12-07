import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'

process.env.NODE_ENV = 'test'
process.env.LOG_LEVEL = 'silent'
process.env.DEMO_MODE = 'true'
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `sunrise-test-results-${Date.now()}`)

const PASSWORD = 'Sunrise@2026'

let mongo
let app
let connectDatabase
let disconnectDatabase
let seedDemoData
let adminCookie
let studentCookie
let testId

before(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongo.getUri('sunrise_results_reports')
  ;({ connectDatabase, disconnectDatabase } = await import('../src/db/connect.js'))
  await connectDatabase(process.env.MONGODB_URI)
  ;({ app } = await import('../src/app.js'))
  ;({ seedDemoData } = await import('../src/services/demo-seed.service.js'))
  await seedDemoData()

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

  const tests = await admin(request(app).get('/api/v1/admin/tests?limit=10')).expect(200)
  testId = tests.body.data.tests[0]?.id
  assert.ok(testId)
})

after(async () => {
  if (disconnectDatabase) await disconnectDatabase()
  if (mongo) await mongo.stop()
})

const admin = (req) => req.set('Cookie', adminCookie)
const student = (req) => req.set('Cookie', studentCookie)

describe('results, report export and leaderboard APIs', () => {
  it('keeps results and leaderboard in the admin API only', async () => {
    const adminResults = await admin(request(app).get('/api/v1/admin/results')).expect(200)
    assert.ok(Array.isArray(adminResults.body.data.results))
    await student(request(app).get('/api/v1/student/results')).expect(404)
    await student(request(app).get('/api/v1/student/leaderboard')).expect(404)
  })

  it('exports report data as CSV and PDF', async () => {
    const csv = await admin(request(app).get('/api/v1/admin/reports/export?format=csv')).expect(200)
    assert.match(csv.headers['content-type'], /text\/csv/)
    assert.ok(csv.text.includes('Attempt'))

    const pdf = await admin(request(app).get('/api/v1/admin/reports/export?format=pdf')).expect(200)
    assert.match(pdf.headers['content-type'], /application\/pdf/)
    assert.ok(pdf.body.subarray(0, 4).toString() === '%PDF')
  })

  it('returns an admin leaderboard for a test', async () => {
    const response = await admin(request(app).get(`/api/v1/admin/leaderboard?testId=${testId}`)).expect(200)
    assert.equal(response.body.data.test.id, testId)
    assert.ok(Array.isArray(response.body.data.rows))
    assert.ok(Array.isArray(response.body.data.batchRows))
  })

  it('enforces role boundaries on result and report routes', async () => {
    await student(request(app).get('/api/v1/admin/results')).expect(403)
    await student(request(app).get('/api/v1/admin/reports/export?format=csv')).expect(403)
    await admin(request(app).get('/api/v1/student/results')).expect(403)
  })
})
