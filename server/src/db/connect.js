import mongoose from 'mongoose'
import { env } from '../config/env.js'
import { logger } from '../lib/logger.js'

const STATE_NAMES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
}

export async function connectDatabase(uri = env.MONGODB_URI) {
  mongoose.set('strictQuery', true)

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    autoIndex: !env.isProduction,
  })

  logger.info({ database: mongoose.connection.name }, 'Database connected')
  return mongoose.connection
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState === 0) return
  await mongoose.disconnect()
  logger.info('Database disconnected')
}

export function databaseState() {
  return {
    state: STATE_NAMES[mongoose.connection.readyState] || 'unknown',
    ready: mongoose.connection.readyState === 1,
    name: mongoose.connection.name || null,
  }
}
