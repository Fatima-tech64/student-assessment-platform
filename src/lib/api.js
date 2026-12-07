const API_BASE = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', requestId = null, details = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
    this.details = details
  }
}

async function parseBody(response) {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { data: text }
  }
}

const CSRF_COOKIE = 'sunrise_csrf'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
let csrfTokenPromise = null

function readCsrfCookie() {
  if (typeof document === 'undefined') return ''
  const match = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${CSRF_COOKIE}=`))
  return match ? decodeURIComponent(match.slice(CSRF_COOKIE.length + 1)) : ''
}

async function fetchCsrfToken() {
  if (!csrfTokenPromise) {
    csrfTokenPromise = fetch(`${API_BASE}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        const payload = await parseBody(response)
        if (!response.ok) {
          throw new ApiError('Unable to establish a secure session.', {
            status: response.status,
            code: payload?.error?.code || 'CSRF_ERROR',
            requestId: payload?.requestId || response.headers.get('x-request-id'),
          })
        }
        return payload?.data?.token || readCsrfCookie()
      })
      .finally(() => {
        csrfTokenPromise = null
      })
  }
  return csrfTokenPromise
}

export async function getCsrfToken({ refresh = false } = {}) {
  if (!refresh) {
    const cookieToken = readCsrfCookie()
    if (cookieToken) return cookieToken
  }
  return fetchCsrfToken()
}

export async function apiRequest(path, options = {}, retry = true) {
  const { method = 'GET', body, headers = {}, signal } = options
  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  }

  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json'

  const unsafe = !SAFE_METHODS.has(String(method).toUpperCase())
  if (unsafe) {
    const token = await getCsrfToken()
    if (token) requestHeaders['X-CSRF-Token'] = token
  }

  let response
  try {
    response = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError('Unable to reach the assessment API.', { code: 'NETWORK_ERROR' })
  }

  const payload = await parseBody(response)
  const requestId = payload?.error?.requestId || payload?.requestId || response.headers.get('x-request-id')
  const contentType = response.headers.get('content-type') || ''

  if (!response.ok) {
    if (retry && response.status === 403 && payload?.error?.code === 'CSRF_ERROR') {
      await getCsrfToken({ refresh: true })
      return apiRequest(path, options, false)
    }
    throw new ApiError(payload?.error?.message || `Request failed with status ${response.status}.`, {
      status: response.status,
      code: payload?.error?.code || 'API_ERROR',
      requestId,
      details: payload?.error?.details || null,
    })
  }

  if (!contentType.includes('application/json') && response.status !== 204) {
    throw new ApiError('The assessment API returned an unexpected response.', {
      status: response.status,
      code: 'INVALID_RESPONSE',
      requestId,
    })
  }

  return payload?.data ?? payload
}

export const api = {
  health: () => apiRequest('/health'),
  readiness: () => apiRequest('/ready'),
  csrfToken: () => getCsrfToken({ refresh: true }),
  institute: () => apiRequest('/institute'),
  login: (email, password) =>
    apiRequest('/auth/login', { method: 'POST', body: { email, password } }),
  verifyMfa: (code) => apiRequest('/auth/mfa/verify', { method: 'POST', body: { code } }),
  verifyMfaSetup: (code) => apiRequest('/auth/mfa/setup/verify', { method: 'POST', body: { code } }),
  me: () => apiRequest('/auth/me'),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  sessions: () => apiRequest('/auth/sessions'),
  revokeSession: (id) => apiRequest(`/auth/sessions/${id}`, { method: 'DELETE' }),
  forgotPassword: (email) => apiRequest('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token, password) =>
    apiRequest('/auth/reset-password', { method: 'POST', body: { token, password } }),
  changePassword: (currentPassword, newPassword) =>
    apiRequest('/auth/password', { method: 'PATCH', body: { currentPassword, newPassword } }),
  listTests: (query = '') => apiRequest(`/admin/tests${query ? `?${query}` : ''}`),
  createTest: (payload) => apiRequest('/admin/tests', { method: 'POST', body: payload }),
  getTest: (id) => apiRequest(`/admin/tests/${id}`),
  updateTest: (id, payload) => apiRequest(`/admin/tests/${id}`, { method: 'PATCH', body: payload }),
  publishTest: (id) => apiRequest(`/admin/tests/${id}/publish`, { method: 'POST' }),
  unpublishTest: (id) => apiRequest(`/admin/tests/${id}/unpublish`, { method: 'POST' }),
  duplicateTest: (id) => apiRequest(`/admin/tests/${id}/duplicate`, { method: 'POST' }),
  archiveTest: (id) => apiRequest(`/admin/tests/${id}/archive`, { method: 'POST' }),
  previewTest: (id) => apiRequest(`/admin/tests/${id}/preview`),
  testVersions: (id) => apiRequest(`/admin/tests/${id}/versions`),
  listAssignments: (query = '') => apiRequest(`/admin/assignments${query ? `?${query}` : ''}`),
  createAssignments: (payload) => apiRequest('/admin/assignments', { method: 'POST', body: payload }),
  getAssignment: (id) => apiRequest(`/admin/assignments/${id}`),
  extendAssignment: (id, payload) =>
    apiRequest(`/admin/assignments/${id}/extend`, { method: 'POST', body: payload }),
  extraAttempt: (id, payload) =>
    apiRequest(`/admin/assignments/${id}/extra-attempt`, { method: 'POST', body: payload }),
  cancelAssignment: (id, payload) =>
    apiRequest(`/admin/assignments/${id}/cancel`, { method: 'POST', body: payload }),
  remindAssignment: (id, payload) =>
    apiRequest(`/admin/assignments/${id}/remind`, { method: 'POST', body: payload }),
  assignmentCalendar: (query = '') => apiRequest(`/admin/assignments/calendar${query ? `?${query}` : ''}`),
  auditLogs: (query = '') => apiRequest(`/admin/audit${query ? `?${query}` : ''}`),
  studentAssignments: (query = '') => apiRequest(`/student/assignments${query ? `?${query}` : ''}`),
  studentAssignment: (id) => apiRequest(`/student/assignments/${id}`),
  notifications: (query = '') => apiRequest(`/student/notifications${query ? `?${query}` : ''}`),
  markNotificationRead: (id) => apiRequest(`/student/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => apiRequest('/student/notifications/read-all', { method: 'PATCH' }),
  startAttempt: (assignmentId) =>
    apiRequest(`/student/assignments/${assignmentId}/start`, { method: 'POST' }),
  studentAttempts: (query = '') => apiRequest(`/student/attempts${query ? `?${query}` : ''}`),
  studentAttempt: (id) => apiRequest(`/student/attempts/${id}`),
  saveAttemptAnswers: (id, payload) =>
    apiRequest(`/student/attempts/${id}/answers`, { method: 'PATCH', body: payload }),
  submitAttempt: (id, payload = {}) =>
    apiRequest(`/student/attempts/${id}/submit`, { method: 'POST', body: payload }),
  recordIntegrityEvent: (id, payload) =>
    apiRequest(`/student/attempts/${id}/integrity`, { method: 'POST', body: payload }),
  adminResults: (query = '') => apiRequest(`/admin/results${query ? `?${query}` : ''}`),
  adminResult: (id) => apiRequest(`/admin/results/${id}`),
  releaseResult: (id, payload = {}) => apiRequest(`/admin/results/${id}/release`, { method: 'POST', body: payload }),
  reviewResult: (id, payload) => apiRequest(`/admin/results/${id}/review`, { method: 'POST', body: payload }),
  releaseTestResults: (testId, payload = {}) =>
    apiRequest(`/admin/tests/${testId}/release-results`, { method: 'POST', body: payload }),
  adminLeaderboard: (query = '') => apiRequest(`/admin/leaderboard${query ? `?${query}` : ''}`),
  reportExportUrl: (query = '') => `${API_BASE}/admin/reports/export${query ? `?${query}` : ''}`,
  adminAttempts: (query = '') => apiRequest(`/admin/attempts${query ? `?${query}` : ''}`),
  adminAttempt: (id) => apiRequest(`/admin/attempts/${id}`),
  attemptIntegrity: (id) => apiRequest(`/admin/attempts/${id}/integrity`),
  integrityReviewQueue: (query = '') => apiRequest(`/admin/integrity/review${query ? `?${query}` : ''}`),
  reviewAttempt: (id, payload) =>
    apiRequest(`/admin/attempts/${id}/review`, { method: 'PATCH', body: payload }),
  adminLevelRequests: (query = '') =>
    apiRequest(`/admin/level-requests${query ? `?${query}` : ''}`),
  adminLevelRequest: (id) => apiRequest(`/admin/level-requests/${id}`),
  approveLevelRequest: (id) =>
    apiRequest(`/admin/level-requests/${id}/approve`, { method: 'POST' }),
  rejectLevelRequest: (id, reason) =>
    apiRequest(`/admin/level-requests/${id}/reject`, { method: 'POST', body: { reason } }),
  studentProgression: () => apiRequest('/student/progression'),
}
