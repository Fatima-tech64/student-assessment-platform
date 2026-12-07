import 'dotenv/config'
import { z } from 'zod'

const DEFAULT_DEV_MFA_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/sunrise_assessment'),
  CLIENT_ORIGIN: z.string().default('http://127.0.0.1:5173'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SESSION_COOKIE_NAME: z.string().min(1).default('sunrise_session'),
  SESSION_TTL_MINUTES: z.coerce.number().int().positive().default(480),
  SESSION_IDLE_MINUTES: z.coerce.number().int().positive().default(60),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  MFA_CHALLENGE_TTL_MINUTES: z.coerce.number().int().positive().default(10),
  MFA_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-f]{64}$/i, 'MFA_ENCRYPTION_KEY must be 64 hexadecimal characters (32 bytes).')
    .default(DEFAULT_DEV_MFA_KEY),
  MFA_ISSUER: z.string().min(1).default('Sunrise CyberSec Assessment'),
  UPLOAD_DIR: z.string().min(1).default('private/uploads'),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(20).default(5),
  SMTP_HOST: z.string().trim().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(2525),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  SMTP_USER: z.string().trim().default(''),
  SMTP_PASS: z.string().default(''),
  ADMIN_EMAIL: z.string().trim().email().or(z.literal('')).default(''),
  SMTP_FROM: z.string().trim().default(''),
  APP_BASE_URL: z.string().trim().url().or(z.literal('')).default(''),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n')
  throw new Error(`Invalid environment configuration:\n${issues}`)
}

if (parsed.data.NODE_ENV === 'production' && parsed.data.MFA_ENCRYPTION_KEY === DEFAULT_DEV_MFA_KEY) {
  throw new Error('MFA_ENCRYPTION_KEY must be configured with a unique production key.')
}

if (parsed.data.NODE_ENV === 'production' && parsed.data.DEMO_MODE) {
  throw new Error('DEMO_MODE must be false in production.')
}

export const env = {
  ...parsed.data,
  demoMode: parsed.data.DEMO_MODE,
  isProduction: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
  isDevelopment: parsed.data.NODE_ENV === 'development',
  clientOrigins: parsed.data.CLIENT_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  smtpSecure:
    parsed.data.SMTP_SECURE === undefined
      ? parsed.data.SMTP_PORT === 465
      : parsed.data.SMTP_SECURE,
  emailConfigured: Boolean(
    parsed.data.SMTP_HOST &&
      parsed.data.SMTP_USER &&
      parsed.data.SMTP_PASS &&
      parsed.data.ADMIN_EMAIL &&
      parsed.data.SMTP_FROM,
  ),
  appBaseUrl:
    parsed.data.APP_BASE_URL ||
    parsed.data.CLIENT_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .find(Boolean) ||
    'http://127.0.0.1:5173',
}
