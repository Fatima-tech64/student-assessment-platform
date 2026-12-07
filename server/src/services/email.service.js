import nodemailer from 'nodemailer'
import { env } from '../config/env.js'
import { logger } from '../lib/logger.js'
import { levelCompletionAdminEmail } from '../templates/levelCompletionAdminEmail.js'
import { levelApprovalStudentEmail } from '../templates/levelApprovalStudentEmail.js'
import { levelRejectionStudentEmail } from '../templates/levelRejectionStudentEmail.js'

let cachedTransport = null
let transportOverride = null

function appUrl(path) {
  const base = String(env.appBaseUrl || '').replace(/\/+$/, '')
  return `${base}/#/${String(path || '').replace(/^\/+/, '')}`
}

function getTransport() {
  if (transportOverride) return transportOverride
  if (!env.emailConfigured) return null
  if (cachedTransport) return cachedTransport
  cachedTransport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.smtpSecure,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
    socketTimeout: 20_000,
  })
  return cachedTransport
}

export function setEmailTransportForTests(transport) {
  transportOverride = transport
  cachedTransport = null
}

export function resetEmailTransportForTests() {
  transportOverride = null
  cachedTransport = null
}

function baseNotification(status, extra = {}) {
  return {
    status,
    attemptedAt: new Date(),
    sentAt: null,
    error: '',
    messageId: '',
    ...extra,
  }
}

export async function sendEmail({ to, subject, html, text, kind = 'notification', requestId = '' }) {
  const transport = getTransport()
  if (!transport) {
    logger.warn({ kind, requestId }, 'SMTP is not configured; notification was not sent')
    return baseNotification(env.emailConfigured ? 'failed' : 'not_configured', {
      error: env.emailConfigured ? 'SMTP transport could not be created.' : 'SMTP is not configured.',
    })
  }

  const attemptedAt = new Date()
  try {
    const info = await transport.sendMail({
      from: env.SMTP_FROM || env.ADMIN_EMAIL,
      to,
      subject,
      html,
      text,
      replyTo: env.ADMIN_EMAIL || undefined,
    })
    logger.info({ kind, to, messageId: info?.messageId || '', requestId }, 'SMTP notification sent')
    return baseNotification('sent', {
      attemptedAt,
      sentAt: new Date(),
      messageId: info?.messageId || '',
    })
  } catch (error) {
    logger.error(
      { kind, to, err: error?.message || String(error), requestId },
      'SMTP notification failed',
    )
    return baseNotification('failed', {
      attemptedAt,
      error: String(error?.message || error).slice(0, 1000),
    })
  }
}

export async function sendLevelCompletionAdminNotification(request, { requestId = '' } = {}) {
  if (!env.ADMIN_EMAIL) {
    return baseNotification(env.emailConfigured ? 'failed' : 'not_configured', {
      error: 'ADMIN_EMAIL is not configured.',
    })
  }
  if (request.adminNotification?.status === 'sent') {
    return request.adminNotification
  }
  const email = levelCompletionAdminEmail({
    request,
    reviewUrl: appUrl('/admin/level-requests'),
  })
  return sendEmail({
    to: env.ADMIN_EMAIL,
    subject: email.subject,
    html: email.html,
    text: email.text,
    kind: 'level-completion-admin',
    requestId,
  })
}

export async function sendLevelApprovalStudentNotification(request, { requestId = '' } = {}) {
  if (request.studentNotification?.status === 'sent') return request.studentNotification
  const email = levelApprovalStudentEmail({
    request,
    dashboardUrl: appUrl('/student'),
  })
  return sendEmail({
    to: request.studentEmail,
    subject: email.subject,
    html: email.html,
    text: email.text,
    kind: 'level-approval-student',
    requestId,
  })
}

export async function sendLevelRejectionStudentNotification(request, { requestId = '' } = {}) {
  if (request.studentNotification?.status === 'sent') return request.studentNotification
  const email = levelRejectionStudentEmail({
    request,
    dashboardUrl: appUrl('/student'),
  })
  return sendEmail({
    to: request.studentEmail,
    subject: email.subject,
    html: email.html,
    text: email.text,
    kind: 'level-rejection-student',
    requestId,
  })
}

export function notificationJson(notification) {
  if (!notification) return null
  return {
    status: notification.status,
    attemptedAt: notification.attemptedAt || null,
    sentAt: notification.sentAt || null,
    error: notification.error || '',
    messageId: notification.messageId || '',
  }
}
