import { Router } from 'express'
import { databaseState } from '../db/connect.js'

export const healthRouter = Router()

healthRouter.get('/health', (req, res) => {
  res.status(200).json({
    data: {
      status: 'ok',
      service: 'sunrise-api',
      version: process.env.npm_package_version || '0.1.0',
      uptimeSeconds: Math.round(process.uptime()),
      database: databaseState(),
      timestamp: new Date().toISOString(),
    },
    requestId: req.id,
  })
})

healthRouter.get('/ready', (req, res) => {
  const database = databaseState()
  const ready = database.ready
  res.status(ready ? 200 : 503).json({
    data: {
      status: ready ? 'ready' : 'not_ready',
      database,
      timestamp: new Date().toISOString(),
    },
    requestId: req.id,
  })
})
