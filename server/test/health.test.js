import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import request from 'supertest'

process.env.NODE_ENV = 'test'
process.env.LOG_LEVEL = 'silent'

let app

before(async () => {
  ;({ app } = await import('../src/app.js'))
})

test('GET /api/v1/health returns liveness data and a request id', async () => {
  const response = await request(app).get('/api/v1/health').expect(200)

  assert.equal(response.body.data.status, 'ok')
  assert.equal(response.body.data.service, 'sunrise-api')
  assert.equal(response.body.data.database.ready, false)
  assert.ok(response.headers['x-request-id'])
  assert.equal(response.body.requestId, response.headers['x-request-id'])
  assert.match(response.headers['permissions-policy'] || '', /camera=\(\)/)
  assert.match(response.headers['x-content-type-options'] || '', /nosniff/)
})

test('GET /api/v1/ready returns 503 without a database', async () => {
  const response = await request(app).get('/api/v1/ready').expect(503)
  assert.equal(response.body.data.status, 'not_ready')
})

test('unknown routes use the standard error envelope', async () => {
  const response = await request(app).get('/api/v1/does-not-exist').expect(404)

  assert.equal(response.body.error.code, 'NOT_FOUND')
  assert.ok(response.body.error.message)
  assert.ok(response.body.error.requestId)
})

test('an incoming request id is preserved', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .set('x-request-id', 'test-request-123')
    .expect(200)

  assert.equal(response.headers['x-request-id'], 'test-request-123')
  assert.equal(response.body.requestId, 'test-request-123')
})
