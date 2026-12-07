import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'

process.env.NODE_ENV = 'test'
process.env.LOG_LEVEL = 'silent'

let mongo
let app
let disconnectDatabase
let Institute

before(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongo.getUri('sunrise_assessment_test')

  const db = await import('../src/db/connect.js')
  disconnectDatabase = db.disconnectDatabase
  await db.connectDatabase(process.env.MONGODB_URI)

  ;({ app } = await import('../src/app.js'))
  ;({ Institute } = await import('../src/models/Institute.js'))
})

after(async () => {
  if (disconnectDatabase) await disconnectDatabase()
  if (mongo) await mongo.stop()
})

test('GET /api/v1/institute reads the seeded institute from MongoDB', async () => {
  await Institute.create({
    code: 'SUNRISE',
    name: 'Sunrise Institute',
    legalName: 'Sunrise Institute of Cyber Security',
    tagline: 'Learn · Hack · Defend',
    email: 'sunrisecybersec@gmail.com',
    phone: '+91 77009 65216',
    address:
      'Office No 201, 2nd Floor, Shreeji Villa, Lohar Ali Rd, near Thane Railway Station, Jambli Naka, Thane West, Maharashtra 400601',
    academicYear: '2026–27',
    status: 'active',
  })

  const response = await request(app).get('/api/v1/institute').expect(200)

  assert.equal(response.body.data.code, 'SUNRISE')
  assert.equal(response.body.data.name, 'Sunrise Institute')
  assert.equal(response.body.data.timezone, 'Asia/Kolkata')
  assert.ok(response.body.data.id)
  assert.ok(response.body.requestId)
})
