import compression from 'compression'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import pinoHttp from 'pino-http'
import { env } from './config/env.js'
import { ApiError } from './lib/ApiError.js'
import { csrfProtection } from './middleware/csrf.js'
import { errorHandler } from './middleware/errorHandler.js'
import { notFoundHandler } from './middleware/notFound.js'
import { requestId } from './middleware/requestId.js'
import { logger } from './lib/logger.js'
import { apiRouter } from './routes/index.js'

export const app = express()

app.disable('x-powered-by')

if (env.isProduction) app.set('trust proxy', 1)

app.use(requestId)
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => req.id,
    autoLogging: {
      ignore: (req) => req.url === '/api/v1/health',
    },
  }),
)
app.use(helmet())
app.use((req, res, next) => {
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)',
  )
  next()
})
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.clientOrigins.includes(origin)) return callback(null, true)
      return callback(null, false)
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  }),
)
app.use(compression())
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: false, limit: '1mb' }))
app.use(cookieParser())

app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 500,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(ApiError.tooManyRequests()),
  }),
)

app.get('/', (req, res) => {
  res.status(200).json({
    data: {
      service: 'Sunrise CyberSec Assessment API',
      environment: env.NODE_ENV,
      health: '/api/v1/health',
      readiness: '/api/v1/ready',
    },
    requestId: req.id,
  })
})

app.use('/api/v1', csrfProtection)
app.use('/api/v1', apiRouter)
app.use(notFoundHandler)
app.use(errorHandler)
