import { levelOrder } from './levels'

const STORAGE_KEY = 'sunrise-level-progression'
const DEMO_STUDENT_ID = 'STU-2026-041'

export const demoProgressionLevels = [
  { id: 'level-1', code: 'LEVEL1', name: 'Level 01', order: 1 },
  { id: 'level-2', code: 'LEVEL2', name: 'Level 02', order: 2 },
  { id: 'level-3', code: 'LEVEL3', name: 'Level 03', order: 3 },
  { id: 'level-4', code: 'LEVEL4', name: 'Level 04', order: 4 },
  { id: 'level-5', code: 'LEVEL5', name: 'Level 05', order: 5 },
  { id: 'level-6', code: 'LEVEL6', name: 'Level 06', order: 6 },
  { id: 'level-7', code: 'LEVEL7', name: 'Level 07', order: 7 },
]

const levelById = (id) => demoProgressionLevels.find((level) => level.id === id) || null

const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()

export function createDemoProgressionState() {
  const completionDate = hoursAgo(3)
  const requestedAt = hoursAgo(2)
  return {
    authorizedLevelId: 'level-1',
    completedLevels: [
      {
        levelId: 'level-1',
        assessmentId: 'T-301',
        resultId: 'demo-result-level-1',
        score: 27,
        totalMarks: 32,
        completedAt: completionDate,
      },
    ],
    requests: [
      {
        id: 'LPR-DEMO-001',
        student: {
          id: 'STU-2026-041',
          name: 'Aarav Mehta',
          studentId: 'STU-2026-041',
          email: 'aarav.mehta@student.sunrisecybersec.in',
          status: 'active',
          initials: 'AM',
        },
        studentName: 'Aarav Mehta',
        studentId: 'STU-2026-041',
        studentEmail: 'aarav.mehta@student.sunrisecybersec.in',
        completedLevelId: 'level-1',
        requestedLevelId: 'level-2',
        assessment: {
          id: 'T-301',
          name: 'CEH v13 · Ethical Hacking Foundations',
        },
        resultId: 'demo-result-level-1',
        score: 27,
        totalMarks: 32,
        percentage: 84,
        completionStatus: 'Completed',
        completionDate,
        status: 'Pending',
        rejectionReason: '',
        reviewedBy: null,
        reviewedAt: null,
        createdAt: requestedAt,
        updatedAt: requestedAt,
        notifications: {
          admin: { status: 'skipped', attemptedAt: requestedAt, sentAt: null, error: 'Demo mode', messageId: '' },
          student: { status: 'pending', attemptedAt: null, sentAt: null, error: '', messageId: '' },
        },
        studentProfile: {
          phone: '+91 98450 21148',
          guardianName: 'Rakesh Mehta',
          guardianPhone: '+91 98450 00000',
          course: 'CEH v13 - EC Council',
          batch: 'Level 01',
          joinedAt: '2026-06-12T00:00:00.000Z',
        },
        assessmentDetail: {
          id: 'T-301',
          title: 'CEH v13 · Ethical Hacking Foundations',
          totalMarks: 32,
          passMarks: 13,
          status: 'published',
        },
        result: {
          id: 'demo-result-level-1',
          marks: 27,
          totalMarks: 32,
          percentage: 84,
          passMarks: 13,
          passed: true,
          status: 'released',
          correctCount: 7,
          wrongCount: 1,
          unansweredCount: 0,
          totalQuestions: 8,
          submittedAt: completionDate,
          breakdown: [],
        },
      },
    ],
  }
}

export function readDemoProgression() {
  if (typeof window === 'undefined') return createDemoProgressionState()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seeded = createDemoProgressionState()
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed = JSON.parse(raw)
    return parsed && Array.isArray(parsed.requests) ? parsed : createDemoProgressionState()
  } catch {
    return createDemoProgressionState()
  }
}

function writeDemoProgression(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    window.dispatchEvent(new CustomEvent('sunrise-progression-updated'))
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
  return state
}

export function demoRequestJson(request) {
  const completed = levelById(request.completedLevelId)
  const requested = levelById(request.requestedLevelId)
  return {
    id: request.id,
    student: request.student,
    studentName: request.studentName,
    studentId: request.studentId,
    studentEmail: request.studentEmail,
    completedLevel: completed
      ? { id: completed.id, name: completed.name, order: completed.order }
      : { id: request.completedLevelId, name: 'Level', order: 0 },
    requestedLevel: requested
      ? { id: requested.id, name: requested.name, order: requested.order }
      : { id: request.requestedLevelId, name: 'Level', order: 0 },
    assessment: request.assessment,
    score: request.score,
    totalMarks: request.totalMarks,
    percentage: request.percentage,
    completionStatus: request.completionStatus,
    completionDate: request.completionDate,
    status: request.status,
    rejectionReason: request.rejectionReason || '',
    reviewedBy: request.reviewedBy,
    reviewedAt: request.reviewedAt,
    notifications: request.notifications,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  }
}

export function listDemoLevelRequests({ status = 'all', q = '', limit = 100 } = {}) {
  const state = readDemoProgression()
  const term = String(q || '').trim().toLowerCase()
  const statusFilter = String(status || 'all').toLowerCase()
  const filtered = state.requests
    .filter(
      (request) =>
        statusFilter === 'all' || String(request.status || '').toLowerCase() === statusFilter,
    )
    .filter((request) => {
      if (!term) return true
      return [
        request.studentName,
        request.studentId,
        request.studentEmail,
        request.assessment?.name,
        levelById(request.completedLevelId)?.name,
        levelById(request.requestedLevelId)?.name,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    })
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
  const counts = { all: state.requests.length, pending: 0, approved: 0, rejected: 0 }
  for (const request of state.requests) {
    const key = String(request.status || '').toLowerCase()
    if (key in counts) counts[key] += 1
  }
  return {
    requests: filtered.slice(0, limit).map(demoRequestJson),
    counts,
    pagination: { page: 1, limit, total: filtered.length, pages: 1 },
  }
}

export function getDemoLevelRequest(id) {
  const state = readDemoProgression()
  const request = state.requests.find((entry) => entry.id === id)
  if (!request) throw new Error('Level progression request not found.')
  return {
    ...demoRequestJson(request),
    studentProfile: request.studentProfile,
    assessmentDetail: request.assessmentDetail,
    result: request.result,
  }
}

export function approveDemoLevelRequest(id) {
  const state = readDemoProgression()
  const request = state.requests.find((entry) => entry.id === id)
  if (!request) throw new Error('Level progression request not found.')
  if (request.status !== 'Pending') throw new Error('This request has already been reviewed.')
  const reviewedAt = new Date().toISOString()
  request.status = 'Approved'
  request.reviewedAt = reviewedAt
  request.reviewedBy = { id: 'ADM-01', name: 'Priya Nair', email: 'priya.nair@sunrisecybersec.in' }
  request.updatedAt = reviewedAt
  request.notifications = {
    ...request.notifications,
    student: { status: 'skipped', attemptedAt: reviewedAt, sentAt: null, error: 'Demo mode', messageId: '' },
  }
  state.authorizedLevelId = request.requestedLevelId
  if (!state.completedLevels.some((entry) => entry.levelId === request.completedLevelId)) {
    state.completedLevels.push({
      levelId: request.completedLevelId,
      assessmentId: request.assessment?.id || null,
      resultId: request.resultId,
      score: request.score,
      totalMarks: request.totalMarks,
      completedAt: request.completionDate,
    })
  }
  writeDemoProgression(state)
  return getDemoLevelRequest(id)
}

export function rejectDemoLevelRequest(id, reason) {
  const trimmed = String(reason || '').trim()
  if (trimmed.length < 3) throw new Error('Provide a rejection reason of at least 3 characters.')
  const state = readDemoProgression()
  const request = state.requests.find((entry) => entry.id === id)
  if (!request) throw new Error('Level progression request not found.')
  if (request.status !== 'Pending') throw new Error('This request has already been reviewed.')
  const reviewedAt = new Date().toISOString()
  request.status = 'Rejected'
  request.rejectionReason = trimmed
  request.reviewedAt = reviewedAt
  request.reviewedBy = { id: 'ADM-01', name: 'Priya Nair', email: 'priya.nair@sunrisecybersec.in' }
  request.updatedAt = reviewedAt
  request.notifications = {
    ...request.notifications,
    student: { status: 'skipped', attemptedAt: reviewedAt, sentAt: null, error: 'Demo mode', messageId: '' },
  }
  writeDemoProgression(state)
  return getDemoLevelRequest(id)
}

function demoStudentRequestJson(request) {
  const json = demoRequestJson(request)
  return {
    id: json.id,
    completedLevel: json.completedLevel,
    requestedLevel: json.requestedLevel,
    assessment: json.assessment,
    completionStatus: json.completionStatus,
    completionDate: json.completionDate,
    status: json.status,
    rejectionReason: json.rejectionReason,
    reviewedAt: json.reviewedAt,
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
  }
}

export function getDemoStudentProgression() {
  const state = readDemoProgression()
  const authorized = levelById(state.authorizedLevelId) || demoProgressionLevels[0]
  const completedByLevel = new Map(state.completedLevels.map((entry) => [entry.levelId, entry]))
  const pendingByRequested = new Map()
  const rejectedByRequested = new Map()
  for (const request of state.requests) {
    if (request.status === 'Pending') pendingByRequested.set(request.requestedLevelId, request)
    if (request.status === 'Rejected') rejectedByRequested.set(request.requestedLevelId, request)
  }

  return {
    currentLevel: authorized,
    levels: demoProgressionLevels.map((level) => {
      const completed = completedByLevel.get(level.id)
      const pending = pendingByRequested.get(level.id)
      const rejected = rejectedByRequested.get(level.id)
      let status = 'Locked'
      if (completed) status = 'Completed'
      else if (level.order <= authorized.order) status = 'Unlocked'
      else if (pending) status = 'Awaiting Approval'
      else if (rejected) status = 'Rejected'
      return {
        ...level,
        status,
        completedAt: completed?.completedAt || null,
        request: pending
          ? demoStudentRequestJson(pending)
          : rejected
            ? demoStudentRequestJson(rejected)
            : null,
        rejectionReason: rejected?.rejectionReason || '',
      }
    }),
    completedLevels: state.completedLevels.map((entry) => ({
      levelId: entry.levelId,
      assessmentId: entry.assessmentId,
      completedAt: entry.completedAt,
    })),
    requests: state.requests
      .slice()
      .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
      .map(demoStudentRequestJson),
  }
}

function upsertDemoCompletion(
  state,
  {
    levelNumber,
    testId,
    title,
    score = 0,
    totalMarks = 0,
    percentage = 0,
    passed = false,
    correctCount = 0,
    wrongCount = 0,
    unansweredCount = 0,
    totalQuestions = 0,
    completedAt = new Date().toISOString(),
  },
) {
  const authorized = levelById(state.authorizedLevelId)
  if (!authorized || Number(authorized.order) !== Number(levelNumber)) return null

  const resultId = `demo-result-${authorized.id}-${Date.now()}`
  let changed = false
  if (!state.completedLevels.some((entry) => entry.levelId === authorized.id)) {
    state.completedLevels.push({
      levelId: authorized.id,
      assessmentId: testId,
      resultId,
      score,
      totalMarks,
      completedAt,
    })
    changed = true
  }

  if (state.requests.some((request) => request.completedLevelId === authorized.id)) {
    if (changed) writeDemoProgression(state)
    return null
  }

  const next = demoProgressionLevels.find((item) => item.order === authorized.order + 1)
  if (!next) {
    if (changed) writeDemoProgression(state)
    return null
  }

  const seeded = createDemoProgressionState().requests[0]
  const request = {
    ...seeded,
    id: `LPR-DEMO-${Date.now()}`,
    completedLevelId: authorized.id,
    requestedLevelId: next.id,
    assessment: { id: testId, name: title },
    resultId,
    score,
    totalMarks,
    percentage,
    completionStatus: 'Completed',
    completionDate: completedAt,
    status: 'Pending',
    rejectionReason: '',
    reviewedBy: null,
    reviewedAt: null,
    createdAt: completedAt,
    updatedAt: completedAt,
    notifications: {
      admin: { status: 'skipped', attemptedAt: completedAt, sentAt: null, error: 'Demo mode', messageId: '' },
      student: { status: 'pending', attemptedAt: null, sentAt: null, error: '', messageId: '' },
    },
    assessmentDetail: {
      id: testId,
      title,
      totalMarks,
      passMarks: Math.ceil(totalMarks * 0.4),
      status: 'published',
    },
    result: {
      id: resultId,
      marks: score,
      totalMarks,
      percentage,
      passMarks: Math.ceil(totalMarks * 0.4),
      passed: Boolean(passed),
      status: 'released',
      correctCount,
      wrongCount,
      unansweredCount,
      totalQuestions,
      submittedAt: completedAt,
      breakdown: [],
    },
  }
  state.requests = [request, ...state.requests]
  writeDemoProgression(state)
  return request
}

/**
 * Demo-only bridge from a submitted mock test to the progression store. The
 * real API creates the same request from a server-scored Result. A completion
 * is queued for faculty review even when the score is below the pass mark, so
 * the administrator can see the attempt and decide whether access is granted.
 */
export function recordDemoLevelCompletion({
  level,
  testId,
  title,
  score = 0,
  totalMarks = 0,
  percentage = 0,
  passed = false,
  correctCount = 0,
  wrongCount = 0,
  unansweredCount = 0,
  totalQuestions = 0,
  completedAt = new Date().toISOString(),
}) {
  const levelNumber = Number(String(level || '').match(/(\d+)/)?.[1] || 0)
  if (!levelNumber) return null
  const state = readDemoProgression()
  return upsertDemoCompletion(state, {
    levelNumber,
    testId,
    title,
    score,
    totalMarks,
    percentage,
    passed,
    correctCount,
    wrongCount,
    unansweredCount,
    totalQuestions,
    completedAt,
  })
}

/**
 * Reconciles the demo progression store with already-recorded submissions and
 * completion history. This catches completions made before the progression
 * bridge existed (or in another tab) so the admin queue is never missing a
 * finished level.
 */
export function syncDemoProgressionFromSubmissions({
  submissions = [],
  tests = [],
  studentId = DEMO_STUDENT_ID,
} = {}) {
  const state = readDemoProgression()
  const authorized = levelById(state.authorizedLevelId)
  if (!authorized) return 0
  if (state.requests.some((request) => request.completedLevelId === authorized.id)) return 0

  const testById = new Map((tests || []).map((test) => [test.id, test]))
  const candidate = (submissions || [])
    .filter((item) => !studentId || item.studentId === studentId)
    .map((item) => ({ item, test: testById.get(item.testId) }))
    .filter(({ test }) => test && Number(levelOrder(test.level)) === Number(authorized.order))
    .sort((left, right) => {
      const leftTime = new Date(left.item.submittedAtIso || left.item.submittedAt || 0).getTime() || 0
      const rightTime = new Date(right.item.submittedAtIso || right.item.submittedAt || 0).getTime() || 0
      return rightTime - leftTime
    })[0]

  let completion
  if (candidate) {
    completion = {
      levelNumber: Number(authorized.order),
      testId: candidate.item.testId,
      title: candidate.item.test || candidate.test.title,
      score: Number(candidate.item.score) || 0,
      totalMarks: Number(candidate.item.total) || Number(candidate.test.totalMarks) || 0,
      percentage: Number(candidate.item.percent) || 0,
      passed: Boolean(candidate.item.pass),
      correctCount: Number(candidate.item.correct) || 0,
      wrongCount: Number(candidate.item.incorrect) || 0,
      unansweredCount: Number(candidate.item.unanswered) || 0,
      totalQuestions: Number(candidate.test.questions) || 0,
      completedAt: candidate.item.submittedAtIso || new Date().toISOString(),
    }
  } else {
    // Older demo stores may only have the completion history, without the
    // original submission. Still raise the review request from that record.
    const stored = (state.completedLevels || []).find((entry) => entry.levelId === authorized.id)
    if (!stored) return 0
    const test = testById.get(stored.assessmentId)
    const score = Number(stored.score) || 0
    const totalMarks = Number(stored.totalMarks) || Number(test?.totalMarks) || 0
    const percentage = totalMarks ? Math.round((score / totalMarks) * 100) : 0
    completion = {
      levelNumber: Number(authorized.order),
      testId: stored.assessmentId || test?.id,
      title: test?.title || `${authorized.name} assessment`,
      score,
      totalMarks,
      percentage,
      passed: totalMarks ? percentage >= 40 : true,
      completedAt: stored.completedAt || new Date().toISOString(),
    }
  }

  const request = upsertDemoCompletion(state, completion)
  return request ? 1 : 0
}
