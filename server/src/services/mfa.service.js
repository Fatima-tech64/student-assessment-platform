import { authenticator } from 'otplib'
import QRCode from 'qrcode'
import { env } from '../config/env.js'
import { decryptSecret, encryptSecret } from '../lib/crypto.js'

authenticator.options = { window: 1 }

export function generateMfaSecret() {
  return authenticator.generateSecret()
}

export function mfaUri(email, secret) {
  return authenticator.keyuri(email, env.MFA_ISSUER, secret)
}

export async function mfaQrDataUrl(uri) {
  return QRCode.toDataURL(uri, { margin: 1, width: 220, color: { dark: '#0c1727', light: '#ffffff' } })
}

export function verifyMfaCode(code, secret) {
  return authenticator.check(String(code).trim(), secret)
}

export function encryptedMfaSecret(secret) {
  return encryptSecret(secret)
}

export function decryptedMfaSecret(payload) {
  return decryptSecret(payload)
}
