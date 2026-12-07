import { randomUUID } from 'node:crypto'
import { ApiError } from '../lib/ApiError.js'
import { paginationMeta } from '../lib/pagination.js'
import { createRandom, shuffle } from '../lib/seededRandom.js'
import { Assignment } from '../models/Assignment.js'
import { Attempt } from '../models/Attempt.js'
import { IntegrityEvent } from '../models/IntegrityEvent.js'
import { TestVersion } from '../models/TestVersion.js'
import { logger } from '../lib/logger.js'
import { getInstituteId } from './academic.service.js'
import { recordAudit } from './audit.service.js'
import { ensureResultForAttempt, releaseResultAfterIntegrityReview } from './result.service.js'
import { assertStudentCanAccessTest } from './levelProgression.service.js'

const INTEGRITY_GROUPS = {
  fullscreen_exit: 'fullscreen',
  visibility_change: 'tab',
  focus_loss: 'tab',
  copy: 'other',
  paste: 'other',
  cut: 'other',
  context_menu: 'other',
  keyboard_shortcut: 'other',
  other: 'other',
}

const questionMap = (snapshot) =>
  new Map((snapshot?.questions || []).map((question) => [String(question.question), question]))

const policyOf = (attempt) => attempt.policy || {}

function buildQuestionOrder(snapshot, rules, seed) {
  const random = createRandom(seed)
  let questions = [...(snapshot.questions || [])]
  if (rules.shuffleQuestions) questions = shuffle(questions, random)
  return questions.map((question) => {
    let optionOrder = (question.options || []).map((_, index) => index)
    if (rules.shuffleOptions && optionOrder.length > 1) optionOrder = shuffle(optionOrder, random)
    return { questionId: String(question.question), optionOrder }
  })
}

function answerMap(attempt) {
  return new Map((attempt.answers || []).map((answer) => [String(answer.questionId), answer]))
}

function questionPayload(attempt, snapshot, number, order) {
  const question = questionMap(snapshot).get(order.questionId)
  if (!question) return null
  const options = order.optionOrder.map((index) => question.options[index])
  return {
    id: order.questionId,
    number,
    type: question.type,
    text: question.text,
    options,
    marks: question.marks,
    negativeMarks: question.negativeMarks || 0,
  }
}

function answerPayload(attempt, snapshot) {
  const answers = answerMap(attempt)
  return (attempt.questionOrder || []).map((order, index) => {
    const question = questionMap(snapshot).get(order.questionId)
    const answer = answers.get(order.questionId)
    return {
      questionId: order.questionId,
      number: index + 1,
      type: question?.type || null,
      selected: answer?.selected || [],
      text: answer?.text || '',
      updatedAt: answer?.updatedAt || null,
      timeSpentSeconds: answer?.timeSpentSeconds || 0,
      firstInteractionAt: answer?.firstInteractionAt || null,
      lastInteractionAt: answer?.lastInteractionAt || null,
      answerChanges: answer?.answerChanges || 0,
      views: answer?.views || 0,
    }
  })
}

function countsOf(attempt) {
  return {
    fullscreen: attempt.integrity?.counts?.fullscreen || 0,
    tab: attempt.integrity?.counts?.tab || 0,
    other: attempt.integrity?.counts?.other || 0,
    total: attempt.integrity?.counts?.total || 0,
  }
}

function remaining(attempt, now = new Date()) {
  if (attempt.status !== 'in_progress') return 0
  return Math.max(0, Math.ceil((new Date(attempt.expiresAt).getTime() - now.getTime()) / 1000))
}

export function attemptSummary(attempt, { now = new Date(), admin = false } = {}) {
  return {
    id: attempt._id.toString(),
    assignmentId: attempt.assignment?._id?.toString?.() || attempt.assignment?.toString?.() || null,
    test: attempt.test
      ? { id: attempt.test._id?.toString?.() || attempt.test.toString?.(), title: attempt.test.title || '' }
      : null,
    ...(admin
      ? {
          student: attempt.student
            ? {
                id: attempt.student._id.toString(),
                name: attempt.student.name,
                email: attempt.student.email,
                studentId: attempt.student.studentId || '',
              }
            : null,
        }
      : {}),
    attemptNumber: attempt.attemptNumber,
    status: attempt.status,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    submittedAt: attempt.submittedAt,
    submitReason: attempt.submitReason,
    remainingSeconds: remaining(attempt, now),
    durationSeconds: attempt.durationSeconds,
    questionCount: (attempt.questionOrder || []).length,
    answeredCount: attempt.answeredCount || 0,
    lastSavedAt: attempt.lastSavedAt,
    canResume: attempt.status === 'in_progress' && remaining(attempt, now) > 0,
    policy: policyOf(attempt),
    integrity: {
      counts: countsOf(attempt),
      status: attempt.integrity?.status || 'clean',
      reviewRequired: Boolean(attempt.integrity?.reviewRequired),
      reviewStatus: attempt.integrity?.reviewStatus || 'none',
      ...(admin
        ? {
            reviewedBy: attempt.integrity?.reviewedBy?._id
              ? {
                  id: attempt.integrity.reviewedBy._id.toString(),
                  name: attempt.integrity.reviewedBy.name,
                  email: attempt.integrity.reviewedBy.email,
                }
              : attempt.integrity?.reviewedBy?.toString?.() || null,
            reviewedAt: attempt.integrity?.reviewedAt || null,
            reviewReason: attempt.integrity?.reviewReason || '',
          }
        : {}),
    },
  }
}

function integrityEventJson(event) {
  return {
    id: event._id.toString(),
    type: event.type,
    group: event.group,
    occurredAt: event.occurredAt,
    clientOccurredAt: event.clientOccurredAt,
    policyAction: event.policyAction,
    countsAfter: event.countsAfter,
    metadata: event.metadata,
  }
}

async function loadAttempt(id, studentId = null, { admin = false } = {}) {
  const institute = await getInstituteId()
  const filter = { _id: id, institute }
  if (studentId) filter.student = studentId
  const query = Attempt.findOne(filter)
    .populate('test', 'title status level')
    .populate('assignment', 'startsAt endsAt')
  if (admin) {
    query.populate('student', 'name email studentId').populate('integrity.reviewedBy', 'name email')
  }
  const attempt = await query
  if (!attempt) throw ApiError.notFound('Attempt not found.')
  return attempt
}

async function finaliseAttempt(attempt, { reason, requestId = '' }) {
  if (attempt.status !== 'in_progress') return attempt
  const now = new Date()
  const automatic = reason === 'time_expired' || reason === 'integrity_threshold'
  const status = automatic ? 'auto_submitted' : 'submitted'
  const updated = await Attempt.findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress' },
    {
      $set: {
        status,
        submittedAt: now,
        submitReason: reason,
      },
    },
    { new: true },
  )
  if (!updated) return Attempt.findById(attempt._id)

  await Assignment.updateOne(
    { _id: updated.assignment },
    {
      $inc: { attemptsUsed: 1 },
      $set: { inProgressAttempt: null, lastAttemptStatus: status },
    },
  )
  await recordAudit({
    institute: updated.institute,
    actor: updated.student,
    action: status === 'auto_submitted' ? 'attempt.auto_submitted' : 'attempt.submitted',
    entityType: 'Attempt',
    entityId: updated._id,
    reason,
    metadata: {
      attemptNumber: updated.attemptNumber,
      testId: updated.test?.toString?.() || updated.test,
      integrity: countsOf(updated),
    },
    requestId,
  })

  try {
    await ensureResultForAttempt(updated, { requestId })
  } catch (error) {
    logger.error({ err: error, attemptId: updated._id.toString() }, 'Automatic scoring failed')
  }
  return updated
}

async function expireIfNeeded(attempt, requestId = '') {
  if (attempt.status === 'in_progress' && new Date(attempt.expiresAt) <= new Date()) {
    return finaliseAttempt(attempt, { reason: 'time_expired', requestId })
  }
  return attempt
}

async function sweepExpiredAttempts(institute, filter = {}) {
  const now = new Date()
  const attempts = await Attempt.find({
    institute,
    ...filter,
    status: 'in_progress',
    expiresAt: { $lte: now },
  }).limit(100)
  for (const attempt of attempts) {
    await finaliseAttempt(attempt, { reason: 'time_expired' })
  }
}

export async function sweepAllExpiredAttempts() {
  const attempts = await Attempt.find({
    status: 'in_progress',
    expiresAt: { $lte: new Date() },
  }).limit(200)
  let finalised = 0
  for (const attempt of attempts) {
    await finaliseAttempt(attempt, { reason: 'time_expired' })
    finalised += 1
  }
  return finalised
}

async function detailPayload(attempt, { admin = false } = {}) {
  const version = await TestVersion.findById(attempt.testVersion).lean()
  if (!version) throw ApiError.notFound('Attempt snapshot not found.')
  const summary = attemptSummary(attempt, { admin })
  const answers = answerMap(attempt)
  const questions = (attempt.questionOrder || [])
    .map((order, index) => {
      const payload = questionPayload(attempt, version.snapshot, index + 1, order)
      if (!payload) return null
      const answer = answers.get(order.questionId)
      return {
        ...payload,
        flagged: (attempt.flagged || []).includes(order.questionId),
        answer: { selected: answer?.selected || [], text: answer?.text || '' },
      }
    })
    .filter(Boolean)
  return {
    ...summary,
    serverNow: new Date(),
    instructions: version.snapshot.instructions,
    description: version.snapshot.description,
    navigation: version.snapshot.rules?.navigation || 'free',
    questions,
    answers: answerPayload(attempt, version.snapshot),
    analytics: attempt.analytics || {},
    flagged: attempt.flagged || [],
  }
}

export async function startAttempt(studentId, assignmentId, requestId = '') {
  const assignment = await Assignment.findOne({ _id: assignmentId, student: studentId })
    .populate('test', 'title status level')
    .lean()
  if (!assignment) throw ApiError.notFound('Assignment not found.')
  if (assignment.cancelledAt) throw ApiError.conflict('This assignment has been cancelled.')
  if (!assignment.test || assignment.test.status !== 'published') {
    throw ApiError.conflict('This test is not available for attempts.')
  }

  await assertStudentCanAccessTest(studentId, assignment.test.level, assignment.institute)

  const now = new Date()
  if (now < new Date(assignment.startsAt)) throw ApiError.conflict('This assessment window has not opened yet.')
  if (now > new Date(assignment.endsAt)) throw ApiError.conflict('This assessment window has closed.')

  const existing = await Attempt.findOne({
    assignment: assignment._id,
    student: studentId,
    status: 'in_progress',
  }).populate('test', 'title status level')
  if (existing) {
    if (new Date(existing.expiresAt) > now) {
      return { attempt: await detailPayload(existing), resumed: true }
    }
    await finaliseAttempt(existing, { reason: 'time_expired', requestId })
  }

  const submittedCount = await Attempt.countDocuments({
    assignment: assignment._id,
    student: studentId,
    status: { $in: ['submitted', 'auto_submitted'] },
  })
  if (assignment.attemptsUsed !== submittedCount) {
    await Assignment.updateOne({ _id: assignment._id }, { $set: { attemptsUsed: submittedCount } })
  }
  const effectiveAttempts = (assignment.attemptsAllowed || 1) + (assignment.extraAttempts || 0)
  if (submittedCount >= effectiveAttempts) {
    throw ApiError.conflict('You have used all attempts for this assignment.')
  }

  const version = await TestVersion.findById(assignment.testVersion).lean()
  if (!version) throw ApiError.conflict('The published test snapshot is missing.')
  const policy = assignment.policy || version.snapshot.rules || {}
  const seed = randomUUID()
  const questionOrder = buildQuestionOrder(version.snapshot, policy, seed)
  if (!questionOrder.length) throw ApiError.conflict('This test has no questions.')
  const durationSeconds = Math.max(1, Number(policy.durationMinutes || 1) * 60)
  const expiresAt = new Date(
    Math.min(now.getTime() + durationSeconds * 1000, new Date(assignment.endsAt).getTime()),
  )
  if (expiresAt <= now) throw ApiError.conflict('There is no time left in the assessment window.')

  let attempt
  try {
    attempt = await Attempt.create({
      institute: assignment.institute,
      assignment: assignment._id,
      test: assignment.test._id,
      testVersion: assignment.testVersion,
      student: studentId,
      attemptNumber: submittedCount + 1,
      status: 'in_progress',
      policy,
      seed,
      questionOrder,
      startedAt: now,
      expiresAt,
      durationSeconds,
    })
  } catch (error) {
    if (error?.code === 11000) {
      const current = await Attempt.findOne({
        assignment: assignment._id,
        student: studentId,
        status: 'in_progress',
      }).populate('test', 'title status level')
      if (current) return { attempt: await detailPayload(current), resumed: true }
    }
    throw error
  }

  await Assignment.updateOne(
    { _id: assignment._id },
    { $set: { inProgressAttempt: attempt._id } },
  )
  await recordAudit({
    institute: attempt.institute,
    actor: studentId,
    action: 'attempt.started',
    entityType: 'Attempt',
    entityId: attempt._id,
    metadata: {
      assignmentId: assignment._id.toString(),
      attemptNumber: attempt.attemptNumber,
      expiresAt,
      testVersion: assignment.testVersion.toString(),
    },
    requestId,
  })

  const populated = await loadAttempt(attempt._id, studentId)
  return { attempt: await detailPayload(populated), resumed: false }
}

export async function getStudentAttempt(studentId, id, requestId = '') {
  const attempt = await loadAttempt(id, studentId)
  const current = await expireIfNeeded(attempt, requestId)
  if (current !== attempt) return detailPayload(await loadAttempt(id, studentId))
  return detailPayload(attempt)
}

export async function listStudentAttempts(studentId, query = {}) {
  const institute = await getInstituteId()
  await sweepExpiredAttempts(institute, { student: studentId })
  const filter = { institute, student: studentId }
  if (query.status && query.status !== 'all') filter.status = query.status
  if (query.assignmentId) filter.assignment = query.assignmentId
  if (query.testId) filter.test = query.testId
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20))
  const total = await Attempt.countDocuments(filter)
  const docs = await Attempt.find(filter)
    .populate('test', 'title status level')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean()
  return {
    attempts: docs.map((attempt) => attemptSummary(attempt)),
    pagination: paginationMeta(total, page, limit),
  }
}

export async function saveAnswers(studentId, id, payload, requestId = '') {
  const attempt = await loadAttempt(id, studentId)
  const current = await expireIfNeeded(attempt, requestId)
  if (current.status !== 'in_progress') {
    throw ApiError.conflict('This attempt has already been submitted.', {
      attemptId: id,
      status: current.status,
    })
  }
  if (payload.idempotencyKey && attempt.lastSaveKey === payload.idempotencyKey) {
    return detailPayload(attempt)
  }

  const version = await TestVersion.findById(attempt.testVersion).lean()
  if (!version) throw ApiError.notFound('Attempt snapshot not found.')
  const snapshot = version.snapshot
  const questions = questionMap(snapshot)
  const orders = new Map(attempt.questionOrder.map((order) => [String(order.questionId), order]))
  const existing = answerMap(attempt)
  const now = new Date()

  for (const incoming of payload.answers || []) {
    const question = questions.get(String(incoming.questionId))
    const order = orders.get(String(incoming.questionId))
    if (!question || !order) throw ApiError.badRequest('An answer refers to a question outside this attempt.')
    const optionCount = question.type === 'short_answer' ? 0 : order.optionOrder.length
    const selected = [...new Set((incoming.selected || []).map(Number))]
    if (selected.some((index) => !Number.isInteger(index) || index < 0 || index >= optionCount)) {
      throw ApiError.badRequest('An answer option is outside the valid range.')
    }
    if (['single_choice', 'true_false'].includes(question.type) && selected.length > 1) {
      throw ApiError.badRequest('Choose only one option for this question.')
    }
    if (question.type === 'short_answer') {
      existing.set(String(incoming.questionId), {
        questionId: String(incoming.questionId),
        selected: [],
        text: String(incoming.text || '').slice(0, 5000),
        updatedAt: now,
        timeSpentSeconds: Number(incoming.timeSpentSeconds) || 0,
        firstInteractionAt: incoming.firstInteractionAt || null,
        lastInteractionAt: incoming.lastInteractionAt || null,
        answerChanges: Number(incoming.answerChanges) || 0,
        views: Number(incoming.views) || 0,
      })
    } else {
      existing.set(String(incoming.questionId), {
        questionId: String(incoming.questionId),
        selected,
        text: '',
        updatedAt: now,
        timeSpentSeconds: Number(incoming.timeSpentSeconds) || 0,
        firstInteractionAt: incoming.firstInteractionAt || null,
        lastInteractionAt: incoming.lastInteractionAt || null,
        answerChanges: Number(incoming.answerChanges) || 0,
        views: Number(incoming.views) || 0,
      })
    }
  }

  const flagged = payload.flagged
    ? [...new Set(payload.flagged.map(String))].filter((questionId) => orders.has(questionId))
    : attempt.flagged
  const answers = [...existing.values()]
  const answeredCount = answers.filter((answer) => answer.selected.length > 0 || answer.text.trim()).length
  const updated = await Attempt.findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress', expiresAt: { $gt: now } },
    {
      $set: {
        answers,
        flagged,
        answeredCount,
        lastSavedAt: now,
        lastSaveKey: payload.idempotencyKey || '',
        ...(payload.analytics ? { analytics: payload.analytics } : {}),
      },
    },
    { new: true },
  )
  if (!updated) {
    const fresh = await Attempt.findById(attempt._id)
    if (fresh && fresh.status === 'in_progress' && new Date(fresh.expiresAt) <= now) {
      await finaliseAttempt(fresh, { reason: 'time_expired', requestId })
      throw ApiError.conflict('The attempt expired and was submitted automatically.', {
        attemptId: id,
        status: 'auto_submitted',
      })
    }
    throw ApiError.conflict('This attempt has already been submitted.')
  }
  return detailPayload(updated)
}

export async function submitAttempt(studentId, id, requestId = '') {
  const attempt = await loadAttempt(id, studentId)
  if (attempt.status !== 'in_progress') return detailPayload(attempt)
  const current = await expireIfNeeded(attempt, requestId)
  if (current.status !== 'in_progress') {
    return detailPayload(await loadAttempt(id, studentId))
  }
  await finaliseAttempt(current, { reason: 'student_submitted', requestId })
  return detailPayload(await loadAttempt(id, studentId))
}

export async function recordIntegrityEvent(studentId, id, payload, req = {}) {
  const attempt = await loadAttempt(id, studentId)
  if (attempt.status !== 'in_progress') {
    throw ApiError.conflict('Integrity events can only be recorded while an attempt is in progress.')
  }
  if (new Date(attempt.expiresAt) <= new Date()) {
    await finaliseAttempt(attempt, { reason: 'time_expired', requestId: req.id || '' })
    throw ApiError.conflict('The attempt expired and was submitted automatically.')
  }

  const group = INTEGRITY_GROUPS[payload.type] || 'other'
  const increments = {
    'integrity.counts.total': 1,
    [`integrity.counts.${group}`]: 1,
  }
  const incremented = await Attempt.findOneAndUpdate(
    { _id: attempt._id, student: studentId, status: 'in_progress' },
    { $inc: increments },
    { new: true },
  )
  if (!incremented) throw ApiError.conflict('This attempt has already been submitted.')

  const counts = countsOf(incremented)
  const policy = policyOf(incremented)
  const limit =
    group === 'fullscreen'
      ? Number(policy.fullscreenLimit)
      : group === 'tab'
        ? Number(policy.tabLimit)
        : null
  const effectiveLimit = Number.isFinite(limit) ? Math.max(1, limit) : null
  const thresholdReached = effectiveLimit !== null && counts[group] >= effectiveLimit
  const thresholdExceeded = effectiveLimit !== null && counts[group] > effectiveLimit
  const configuredAction = policy.integrityAction || 'warn'
  let action = 'logged'
  if (configuredAction === 'auto_submit' && thresholdReached) {
    action = 'auto_submit'
  } else if (configuredAction === 'auto_submit_after_exceed' && thresholdExceeded) {
    action = 'auto_submit'
  } else if (configuredAction === 'flag' && thresholdReached) {
    action = 'flag'
  } else if (thresholdReached) {
    action = 'warn'
  }

  const reviewRequired = action === 'auto_submit' || action === 'flag'
  const status = reviewRequired ? 'flagged' : 'warned'
  const integrityUpdate = {
    'integrity.status': status,
    ...(reviewRequired
      ? { 'integrity.reviewRequired': true, 'integrity.reviewStatus': 'pending' }
      : {}),
  }
  await Attempt.updateOne({ _id: incremented._id }, { $set: integrityUpdate })

  const event = await IntegrityEvent.create({
    institute: incremented.institute,
    attempt: incremented._id,
    assignment: incremented.assignment,
    test: incremented.test,
    student: incremented.student,
    type: payload.type,
    group,
    occurredAt: new Date(),
    clientOccurredAt: payload.occurredAt || null,
    policyAction: action,
    countsAfter: counts,
    metadata: payload.metadata || {},
    ip: req.ip || '',
    userAgent: req.get?.('user-agent') || '',
    requestId: req.id || '',
  })

  if (action === 'auto_submit') {
    await finaliseAttempt(incremented, { reason: 'integrity_threshold', requestId: req.id || '' })
  }
  if (action === 'flag' || action === 'auto_submit') {
    await recordAudit({
      institute: incremented.institute,
      actor: incremented.student,
      action: action === 'flag' ? 'integrity.flagged' : 'integrity.auto_submitted',
      entityType: 'Attempt',
      entityId: incremented._id,
      reason: action === 'flag' ? 'Integrity threshold requires review' : 'Integrity threshold auto-submitted the attempt',
      metadata: { eventType: payload.type, counts, limit },
      requestId: req.id || '',
    })
  }

  const updated = await loadAttempt(id, studentId)
  return {
    attempt: await detailPayload(updated),
    event: integrityEventJson(event),
    action,
    thresholdReached,
  }
}

export async function listAdminAttempts(query = {}) {
  const institute = await getInstituteId()
  await sweepExpiredAttempts(institute)
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20))
  const filter = { institute }
  if (query.testId) filter.test = query.testId
  if (query.studentId) filter.student = query.studentId
  if (query.assignmentId) filter.assignment = query.assignmentId
  if (query.status && query.status !== 'all') filter.status = query.status
  if (query.review === 'pending') {
    filter['integrity.reviewRequired'] = true
  } else if (query.review === 'resolved') {
    filter['integrity.reviewRequired'] = false
    filter['integrity.reviewStatus'] = { $in: ['cleared', 'confirmed'] }
  }
  const total = await Attempt.countDocuments(filter)
  const docs = await Attempt.find(filter)
    .populate('test', 'title')
    .populate('student', 'name email studentId')
    .sort({ startedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean()
  return {
    attempts: docs.map((attempt) => attemptSummary(attempt, { admin: true })),
    pagination: paginationMeta(total, page, limit),
  }
}

export async function getAdminAttempt(id) {
  const attempt = await loadAttempt(id, null, { admin: true })
  const current = await expireIfNeeded(attempt)
  const finalAttempt = current === attempt ? attempt : await loadAttempt(id, null, { admin: true })
  const events = await IntegrityEvent.find({ attempt: id }).sort({ occurredAt: 1 }).lean()
  return {
    attempt: await detailPayload(finalAttempt, { admin: true }),
    integrityEvents: events.map(integrityEventJson),
  }
}

export async function integrityTimeline(id) {
  const attempt = await loadAttempt(id, null, { admin: true })
  const current = await expireIfNeeded(attempt)
  const finalAttempt = current === attempt ? attempt : await loadAttempt(id, null, { admin: true })
  const events = await IntegrityEvent.find({ attempt: finalAttempt._id }).sort({ occurredAt: 1 }).lean()
  return {
    attempt: attemptSummary(finalAttempt, { admin: true }),
    events: events.map(integrityEventJson),
  }
}

export async function reviewQueue(query = {}) {
  const institute = await getInstituteId()
  await sweepExpiredAttempts(institute)
  const filter = { institute, 'integrity.reviewRequired': true }
  if (query.testId) filter.test = query.testId
  if (query.studentId) filter.student = query.studentId
  const docs = await Attempt.find(filter)
    .populate('test', 'title')
    .populate('student', 'name email studentId')
    .sort({ startedAt: 1 })
    .limit(200)
    .lean()
  return docs.map((attempt) => attemptSummary(attempt, { admin: true }))
}

export async function reviewAttempt(id, payload, adminId, requestId = '') {
  const attempt = await loadAttempt(id, null, { admin: true })
  if (!attempt.integrity?.reviewRequired && attempt.integrity?.reviewStatus !== 'pending') {
    throw ApiError.conflict('This attempt is not waiting for an integrity review.')
  }
  attempt.integrity.status = payload.decision
  attempt.integrity.reviewStatus = payload.decision
  attempt.integrity.reviewRequired = false
  attempt.integrity.reviewedBy = adminId
  attempt.integrity.reviewedAt = new Date()
  attempt.integrity.reviewReason = payload.reason
  await attempt.save()
  await recordAudit({
    institute: attempt.institute,
    actor: adminId,
    action: 'integrity.reviewed',
    entityType: 'Attempt',
    entityId: attempt._id,
    reason: payload.reason,
    metadata: { decision: payload.decision, attemptNumber: attempt.attemptNumber },
  })
  await releaseResultAfterIntegrityReview(attempt._id, {
    actorId: adminId,
    decision: payload.decision,
    requestId,
  })
  const events = await IntegrityEvent.find({ attempt: attempt._id }).sort({ occurredAt: 1 }).lean()
  const refreshed = await loadAttempt(attempt._id, null, { admin: true })
  return {
    attempt: await detailPayload(refreshed, { admin: true }),
    integrityEvents: events.map(integrityEventJson),
  }
}
