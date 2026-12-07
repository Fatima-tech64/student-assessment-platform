import { ApiError } from '../lib/ApiError.js'
import { paginationMeta } from '../lib/pagination.js'
import { Assignment } from '../models/Assignment.js'
import { Attempt } from '../models/Attempt.js'
import { Notification } from '../models/Notification.js'
import { Result } from '../models/Result.js'
import { Test } from '../models/Test.js'
import { TestVersion } from '../models/TestVersion.js'
import { User } from '../models/User.js'
import { getInstituteId } from './academic.service.js'
import { recordAudit } from './audit.service.js'
import { maybeCreateProgressionRequestForResult } from './levelProgression.service.js'

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100
const clampPercent = (value) => Math.max(0, Math.min(100, round2(value)))

const refJson = (doc) =>
  doc && (doc.code || doc.name || doc.title)
    ? { id: doc._id?.toString?.() || String(doc), code: doc.code || '', name: doc.name || '', title: doc.title || '' }
    : null

const sameSet = (left, right) =>
  left.length === right.length && left.every((value, index) => value === right[index])

const answerMap = (attempt) =>
  new Map((attempt.answers || []).map((answer) => [String(answer.questionId), answer]))

const questionMap = (snapshot) =>
  new Map((snapshot?.questions || []).map((question) => [String(question.question), question]))

function optionOrderFor(order, question) {
  return order.optionOrder?.length === question.options.length
    ? order.optionOrder
    : question.options.map((_, index) => index)
}

export function scoreAttempt(attempt, snapshot) {
  const questions = questionMap(snapshot)
  const answers = answerMap(attempt)
  const negativeMarking = Boolean(attempt.policy?.negativeMarking ?? snapshot.rules?.negativeMarking)
  let correctCount = 0
  let wrongCount = 0
  let unansweredCount = 0
  let negativeDeduction = 0

  const breakdown = (attempt.questionOrder || [])
    .map((order) => {
      const question = questions.get(String(order.questionId))
      if (!question) return null
      const answer = answers.get(String(order.questionId)) || { selected: [], text: '' }
      const selected = [...new Set((answer.selected || []).map(Number))]
      const text = String(answer.text || '')
      const optionOrder = optionOrderFor(order, question)
      const snapshotSelected = [...new Set(selected.map((index) => optionOrder[index]).filter(Number.isInteger))].sort(
        (left, right) => left - right,
      )
      const correct = [...new Set(question.correct || [])].sort((left, right) => left - right)
      const presentedOptions = optionOrder.map((index) => question.options[index])
      const presentedCorrect = correct
        .map((index) => optionOrder.indexOf(index))
        .filter((index) => index >= 0)
        .sort((left, right) => left - right)

      const isChoice = question.type !== 'short_answer'
      const answered = isChoice ? selected.length > 0 : text.trim().length > 0
      let marksAwarded = 0
      let isCorrect = false
      let reviewRequired = false
      let reviewStatus = 'not_required'

      if (!isChoice) {
        if (answered) {
          reviewRequired = true
          reviewStatus = 'pending'
        } else {
          unansweredCount += 1
        }
      } else if (answered && sameSet(snapshotSelected, correct)) {
        marksAwarded = Number(question.marks) || 0
        isCorrect = true
        correctCount += 1
      } else if (answered) {
        marksAwarded = negativeMarking ? -Math.abs(Number(question.negativeMarks) || 0) : 0
        negativeDeduction += Math.abs(Math.min(0, marksAwarded))
        wrongCount += 1
      } else {
        unansweredCount += 1
      }

      return {
        questionId: String(question.question),
        questionVersion: question.questionVersion || 1,
        type: question.type,
        text: question.text,
        options: presentedOptions,
        selected,
        correct: presentedCorrect,
        correctAnswerText: question.answerText || '',
        explanation: question.explanation || '',
        topic: question.topic || null,
        tags: question.tags || [],
        marks: Number(question.marks) || 0,
        negativeMarks: Number(question.negativeMarks) || 0,
        marksAwarded,
        answered,
        correctAnswer: isCorrect,
        reviewRequired,
        reviewStatus,
        reviewerMarks: null,
        feedback: '',
        reviewedBy: null,
        reviewedAt: null,
        timeSpentSeconds: Number(answer.timeSpentSeconds) || 0,
        firstInteractionAt: answer.firstInteractionAt || null,
        lastInteractionAt: answer.lastInteractionAt || null,
        answerChanges: Number(answer.answerChanges) || 0,
        views: Number(answer.views) || 0,
      }
    })
    .filter(Boolean)

  const totalMarks = Number(snapshot.totalMarks) || breakdown.reduce((sum, item) => sum + item.marks, 0)
  const passMarks =
    Number(snapshot.passMarks) ||
    Math.ceil((totalMarks * (Number(snapshot.rules?.passPercent) || 0)) / 100)
  const marks = round2(breakdown.reduce((sum, item) => sum + item.marksAwarded, 0))
  const manualReviewPending = breakdown.filter(
    (item) => item.reviewRequired && item.reviewStatus === 'pending',
  ).length

  return {
    breakdown,
    totalMarks: round2(totalMarks),
    passMarks: round2(passMarks),
    marks,
    percentage: totalMarks > 0 ? clampPercent((marks / totalMarks) * 100) : 0,
    passed: marks >= passMarks,
    negativeDeduction: round2(negativeDeduction),
    correctCount,
    wrongCount,
    unansweredCount,
    totalQuestions: breakdown.length,
    answeredCount: breakdown.filter((item) => item.answered).length,
    manualReviewPending,
    requiresManualReview: manualReviewPending > 0,
  }
}

export function resultJson(result, { admin = false, includeBreakdown = false } = {}) {
  const test = result.test
  const payload = {
    id: result._id.toString(),
    attemptId: result.attempt?._id?.toString?.() || result.attempt?.toString?.() || null,
    assignmentId: result.assignment?._id?.toString?.() || result.assignment?.toString?.() || null,
    test: test?._id
      ? {
          id: test._id.toString(),
          title: test.title,
          status: test.status || null,
          course: refJson(result.course || test.course),
          subject: refJson(result.subject || test.subject),
          level: refJson(result.level || test.level),
        }
      : { id: result.test?.toString?.() || null, title: '', course: null, subject: null, level: null },
    ...(admin
      ? {
          student: result.student?._id
            ? {
                id: result.student._id.toString(),
                name: result.student.name,
                email: result.student.email,
                studentId: result.student.studentId || '',
                initials: result.student.initials || '',
              }
            : { id: result.student?.toString?.() || null },
          batch: refJson(result.batch),
        }
      : {}),
    attemptNumber: result.attemptNumber,
    status: result.status,
    releasePolicy: result.releasePolicy,
    marks: result.marks,
    totalMarks: result.totalMarks,
    percentage: result.percentage,
    passMarks: result.passMarks,
    passed: result.passed,
    negativeDeduction: result.negativeDeduction,
    correctCount: result.correctCount,
    wrongCount: result.wrongCount,
    unansweredCount: result.unansweredCount,
    totalQuestions: result.totalQuestions,
    answeredCount: result.answeredCount,
    requiresManualReview: result.requiresManualReview,
    manualReviewPending: result.manualReviewPending,
    feedback: result.feedback,
    analytics: result.analytics || {},
    submittedAt: result.submittedAt,
    evaluatedAt: result.evaluatedAt,
    releasedAt: result.releasedAt,
    releaseMode: result.releaseMode,
    releaseReason: admin ? result.releaseReason : undefined,
    createdAt: result.createdAt,
    updatedAt: result.updatedAt,
  }

  if (includeBreakdown) {
    payload.breakdown = (result.breakdown || []).map((item, index) => ({
      number: index + 1,
      questionId: item.questionId,
      type: item.type,
      text: item.text,
      options: item.options,
      selected: item.selected,
      correct: item.correct,
      correctAnswerText: item.correctAnswerText,
      explanation: item.explanation,
      topic: item.topic?.toString?.() || item.topic || null,
      tags: item.tags,
      marks: item.marks,
      negativeMarks: item.negativeMarks,
      marksAwarded: item.marksAwarded,
      answered: item.answered,
      correctAnswer: item.correctAnswer,
      reviewRequired: item.reviewRequired,
      reviewStatus: item.reviewStatus,
      reviewerMarks: item.reviewerMarks,
      feedback: item.feedback,
      timeSpentSeconds: item.timeSpentSeconds || 0,
      firstInteractionAt: item.firstInteractionAt || null,
      lastInteractionAt: item.lastInteractionAt || null,
      answerChanges: item.answerChanges || 0,
      views: item.views || 0,
      ...(admin ? { reviewedBy: item.reviewedBy?.toString?.() || null, reviewedAt: item.reviewedAt } : {}),
    }))
  }

  return payload
}

function recompute(result) {
  const marks = round2(result.breakdown.reduce((sum, item) => sum + Number(item.marksAwarded || 0), 0))
  const manualReviewPending = result.breakdown.filter(
    (item) => item.reviewRequired && item.reviewStatus === 'pending',
  ).length
  result.marks = marks
  result.percentage = result.totalMarks > 0 ? clampPercent((marks / result.totalMarks) * 100) : 0
  result.passed = marks >= result.passMarks
  result.manualReviewPending = manualReviewPending
  result.requiresManualReview = manualReviewPending > 0
  result.status = manualReviewPending > 0 ? 'pending_review' : 'evaluated'
  return result
}

async function updateAssignmentResultStatus(result) {
  await Assignment.updateOne(
    { _id: result.assignment },
    { $set: { lastResult: result._id, lastResultStatus: result.status } },
  )
}

async function createResultNotification(result) {
  try {
    const test = await Test.findById(result.test).select('title').lean()
    await Notification.create({
      institute: result.institute,
      user: result.student,
      type: 'result',
      title: `Result released: ${test?.title || 'Assessment'}`,
      body: 'Your evaluated result is now available in the student portal.',
      link: `/student/results/${result._id}`,
      assignment: result.assignment,
      dedupeKey: `result-release:${result._id}`,
    })
  } catch (error) {
    if (error?.code !== 11000) throw error
  }
}

async function applyRelease(result, { mode, actor = null, reason = '', requestId = '' } = {}) {
  const now = new Date()
  const updated = await Result.findOneAndUpdate(
    { _id: result._id, status: 'evaluated' },
    {
      $set: {
        status: 'released',
        releasedAt: now,
        releasedBy: mode === 'manual' ? actor : null,
        releaseMode: mode,
        releaseReason: reason,
      },
    },
    { new: true },
  )
  if (!updated) return Result.findById(result._id)

  await updateAssignmentResultStatus(updated)
  await createResultNotification(updated)
  await recordAudit({
    institute: updated.institute,
    actor: actor || updated.assignedBy || updated.student,
    action: mode === 'manual' ? 'result.released' : 'result.auto_released',
    entityType: 'Result',
    entityId: updated._id,
    reason: reason || (mode === 'manual' ? 'Result released by faculty' : 'Result released by policy'),
    metadata: {
      testId: updated.test?.toString?.() || updated.test,
      studentId: updated.student?.toString?.() || updated.student,
      releasePolicy: updated.releasePolicy,
      marks: updated.marks,
      totalMarks: updated.totalMarks,
      percentage: updated.percentage,
    },
    requestId,
  })
  return updated
}

async function maybeAutoRelease(result, attempt, assignment, { requestId = '' } = {}) {
  if (!result || result.status !== 'evaluated') return result
  if (attempt?.integrity?.reviewRequired) return result
  if (result.releasePolicy === 'immediate') {
    return applyRelease(result, {
      mode: 'auto',
      actor: assignment?.assignedBy || null,
      reason: 'Released immediately after evaluation',
      requestId,
    })
  }
  if (result.releasePolicy === 'after_window' && assignment && new Date(assignment.endsAt) <= new Date()) {
    return applyRelease(result, {
      mode: 'auto',
      actor: assignment.assignedBy || null,
      reason: 'Released after the assignment window closed',
      requestId,
    })
  }
  return result
}

export async function ensureResultForAttempt(attemptOrId, { requestId = '' } = {}) {
  const attempt =
    typeof attemptOrId === 'string' || attemptOrId?._id
      ? await Attempt.findById(attemptOrId._id || attemptOrId).lean()
      : null
  if (!attempt) throw ApiError.notFound('Attempt not found.')
  if (attempt.status === 'in_progress') {
    throw ApiError.conflict('A result cannot be created before the attempt is submitted.')
  }

  const existing = await Result.findOne({ attempt: attempt._id })
  if (existing) {
    await maybeCreateProgressionRequestForResult(existing._id, { requestId })
    return existing
  }

  const assignment = await Assignment.findById(attempt.assignment).lean()
  if (!assignment) throw ApiError.notFound('Assignment not found.')
  const version = await TestVersion.findById(attempt.testVersion).lean()
  if (!version) throw ApiError.notFound('Attempt snapshot not found.')

  const scored = scoreAttempt(attempt, version.snapshot)
  const releasePolicy =
    attempt.policy?.releaseResults || version.snapshot.rules?.releaseResults || assignment.policy?.releaseResults || 'manual'
  const now = new Date()

  let result
  try {
    result = await Result.create({
      institute: attempt.institute,
      attempt: attempt._id,
      assignment: attempt.assignment,
      test: attempt.test,
      testVersion: attempt.testVersion,
      student: attempt.student,
      batch: assignment.batch || null,
      course: version.snapshot.course || null,
      subject: version.snapshot.subject || null,
      level: version.snapshot.level || null,
      assignedBy: assignment.assignedBy || null,
      attemptNumber: attempt.attemptNumber,
      status: scored.requiresManualReview ? 'pending_review' : 'evaluated',
      releasePolicy,
      releaseDueAt: assignment.endsAt,
      ...scored,
      analytics: attempt.analytics || {},
      submittedAt: attempt.submittedAt || now,
      evaluatedAt: now,
    })
  } catch (error) {
    if (error?.code === 11000) return Result.findOne({ attempt: attempt._id })
    throw error
  }

  await updateAssignmentResultStatus(result)
  await recordAudit({
    institute: result.institute,
    actor: assignment.assignedBy || attempt.student,
    action: result.status === 'pending_review' ? 'result.pending_review' : 'result.evaluated',
    entityType: 'Result',
    entityId: result._id,
    reason:
      result.status === 'pending_review'
        ? 'Objective marking complete; short answers await review'
        : 'Objective marking complete',
    metadata: {
      attemptId: attempt._id.toString(),
      testId: result.test.toString(),
      marks: result.marks,
      totalMarks: result.totalMarks,
      percentage: result.percentage,
      manualReviewPending: result.manualReviewPending,
    },
    requestId,
  })

  await maybeCreateProgressionRequestForResult(result._id, { requestId })
  return maybeAutoRelease(result, attempt, assignment, { requestId })
}

export async function releaseDueResults(institute) {
  const now = new Date()
  const results = await Result.find({
    institute,
    status: 'evaluated',
    releasePolicy: { $in: ['immediate', 'after_window'] },
  })
    .sort({ submittedAt: 1 })
    .limit(500)

  let released = 0
  for (const result of results) {
    const [attempt, assignment] = await Promise.all([
      Attempt.findById(result.attempt).select('integrity').lean(),
      Assignment.findById(result.assignment).select('endsAt assignedBy').lean(),
    ])
    if (!attempt || !assignment) continue
    if (attempt.integrity?.reviewRequired) continue
    if (result.releasePolicy === 'after_window' && new Date(assignment.endsAt) > now) continue
    const before = result.status
    await applyRelease(result, {
      mode: 'auto',
      actor: assignment.assignedBy || null,
      reason:
        result.releasePolicy === 'immediate'
          ? 'Released immediately after evaluation'
          : 'Released after the assignment window closed',
    })
    if (before !== 'released') released += 1
  }
  return released
}

export async function releaseResultAfterIntegrityReview(attemptId, { actorId, decision, requestId = '' } = {}) {
  if (decision !== 'cleared') return null
  const result = await Result.findOne({ attempt: attemptId })
  if (!result || result.status !== 'evaluated') return null
  const [attempt, assignment] = await Promise.all([
    Attempt.findById(result.attempt).select('integrity').lean(),
    Assignment.findById(result.assignment).select('endsAt assignedBy').lean(),
  ])
  if (!attempt || attempt.integrity?.reviewRequired || !assignment) return null
  if (result.releasePolicy === 'immediate') {
    return applyRelease(result, {
      mode: 'auto',
      actor: actorId || assignment.assignedBy || null,
      reason: 'Integrity review cleared; released by policy',
      requestId,
    })
  }
  if (result.releasePolicy === 'after_window' && new Date(assignment.endsAt) <= new Date()) {
    return applyRelease(result, {
      mode: 'auto',
      actor: actorId || assignment.assignedBy || null,
      reason: 'Integrity review cleared after the assignment window closed',
      requestId,
    })
  }
  return null
}

async function loadResult(id, { studentId = null, admin = false } = {}) {
  const institute = await getInstituteId()
  const filter = { _id: id, institute }
  if (studentId) filter.student = studentId
  if (!admin) filter.status = 'released'
  const result = await Result.findOne(filter)
    .populate('test', 'title status rules')
    .populate('course', 'code name')
    .populate('subject', 'code name')
    .populate('level', 'code name')
    .populate('batch', 'code name')
    .populate('student', 'name email studentId initials')
    .populate('assignment', 'startsAt endsAt dueAt attemptsAllowed')
  if (!result) throw ApiError.notFound('Result not found.')
  return result
}

async function rankForResult(result) {
  const testId = result.test?._id || result.test
  const docs = await Result.find({ test: testId, status: 'released' })
    .select('student percentage marks submittedAt')
    .lean()
  const best = new Map()
  for (const doc of docs) {
    const key = String(doc.student)
    const current = best.get(key)
    if (
      !current ||
      doc.percentage > current.percentage ||
      (doc.percentage === current.percentage && doc.marks > current.marks) ||
      (doc.percentage === current.percentage &&
        doc.marks === current.marks &&
        new Date(doc.submittedAt) < new Date(current.submittedAt))
    ) {
      best.set(key, doc)
    }
  }
  const ordered = [...best.values()].sort(
    (left, right) =>
      right.percentage - left.percentage ||
      right.marks - left.marks ||
      new Date(left.submittedAt) - new Date(right.submittedAt),
  )
  const index = ordered.findIndex((doc) => String(doc.student) === String(result.student?._id || result.student))
  return index >= 0 ? index + 1 : null
}

export async function getAdminResult(id) {
  const result = await loadResult(id, { admin: true })
  const attempt = await Attempt.findById(result.attempt).select('status submitReason integrity startedAt submittedAt').lean()
  return {
    result: resultJson(result, { admin: true, includeBreakdown: true }),
    attempt: attempt
      ? {
          id: attempt._id.toString(),
          status: attempt.status,
          submitReason: attempt.submitReason,
          startedAt: attempt.startedAt,
          submittedAt: attempt.submittedAt,
          integrity: {
            counts: attempt.integrity?.counts || {},
            status: attempt.integrity?.status || 'clean',
            reviewRequired: Boolean(attempt.integrity?.reviewRequired),
            reviewStatus: attempt.integrity?.reviewStatus || 'none',
            reviewReason: attempt.integrity?.reviewReason || '',
          },
        }
      : null,
  }
}

export async function listAdminResults(query = {}) {
  const institute = await getInstituteId()
  await releaseDueResults(institute)
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20))
  const filter = { institute }
  if (query.testId) filter.test = query.testId
  if (query.studentId) filter.student = query.studentId
  if (query.batchId) filter.batch = query.batchId
  if (query.courseId) filter.course = query.courseId
  if (query.levelId) filter.level = query.levelId
  if (query.attemptId) filter.attempt = query.attemptId
  if (query.status && query.status !== 'all') filter.status = query.status
  if (query.review === 'pending') filter.status = 'pending_review'
  if (query.from || query.to) {
    filter.submittedAt = {}
    if (query.from) filter.submittedAt.$gte = new Date(query.from)
    if (query.to) filter.submittedAt.$lte = new Date(query.to)
  }
  if (query.q) {
    const regex = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    const [users, tests] = await Promise.all([
      User.find({ role: 'student', $or: [{ name: regex }, { email: regex }, { studentId: regex }] })
        .select('_id')
        .limit(200)
        .lean(),
      Test.find({ title: regex }).select('_id').limit(200).lean(),
    ])
    filter.$or = [
      { student: { $in: users.map((user) => user._id) } },
      { test: { $in: tests.map((test) => test._id) } },
    ]
  }
  const total = await Result.countDocuments(filter)
  const docs = await Result.find(filter)
    .populate('test', 'title status')
    .populate('student', 'name email studentId initials')
    .populate('batch', 'code name')
    .populate('course', 'code name')
    .populate('level', 'code name')
    .sort({ submittedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean()
  return {
    results: docs.map((result) => resultJson(result, { admin: true })),
    pagination: paginationMeta(total, page, limit),
  }
}

export async function listStudentResults(studentId, query = {}) {
  const institute = await getInstituteId()
  await releaseDueResults(institute)
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20))
  const filter = { institute, student: studentId, status: 'released' }
  if (query.testId) filter.test = query.testId
  if (query.attemptId) filter.attempt = query.attemptId
  if (query.from || query.to) {
    filter.submittedAt = {}
    if (query.from) filter.submittedAt.$gte = new Date(query.from)
    if (query.to) filter.submittedAt.$lte = new Date(query.to)
  }
  const total = await Result.countDocuments(filter)
  const docs = await Result.find(filter)
    .populate('test', 'title status')
    .populate('course', 'code name')
    .populate('subject', 'code name')
    .populate('level', 'code name')
    .sort({ submittedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean()
  return {
    results: docs.map((result) => resultJson(result)),
    pagination: paginationMeta(total, page, limit),
  }
}

export async function getStudentResult(studentId, id) {
  const institute = await getInstituteId()
  await releaseDueResults(institute)
  const result = await loadResult(id, { studentId })
  const rank = await rankForResult(result)
  return {
    result: {
      ...resultJson(result, { includeBreakdown: true }),
      rank,
    },
  }
}

export async function reviewResult(id, payload, adminId, requestId = '') {
  const result = await loadResult(id, { admin: true })
  if (result.status === 'released') throw ApiError.conflict('A released result cannot be reviewed again.')
  const byQuestion = new Map(result.breakdown.map((item) => [item.questionId, item]))
  const seen = new Set()

  for (const review of payload.reviews || []) {
    if (seen.has(review.questionId)) throw ApiError.badRequest('Each question can be reviewed once per request.')
    seen.add(review.questionId)
    const item = byQuestion.get(review.questionId)
    if (!item) throw ApiError.badRequest('A review refers to a question outside this result.')
    if (item.type !== 'short_answer') throw ApiError.badRequest('Only short-answer questions need manual review.')
    if (review.marksAwarded > item.marks) {
      throw ApiError.badRequest('Awarded marks cannot exceed the question marks.')
    }
    item.reviewerMarks = review.marksAwarded
    item.marksAwarded = review.marksAwarded
    item.feedback = review.feedback || ''
    item.reviewStatus = 'reviewed'
    item.reviewedBy = adminId
    item.reviewedAt = new Date()
  }

  if (!seen.size) throw ApiError.badRequest('Provide at least one short-answer review.')
  if (payload.feedback !== undefined) result.feedback = payload.feedback
  recompute(result)
  await result.save()
  await updateAssignmentResultStatus(result)
  await recordAudit({
    institute: result.institute,
    actor: adminId,
    action: 'result.reviewed',
    entityType: 'Result',
    entityId: result._id,
    reason: payload.feedback || 'Short-answer review completed',
    metadata: {
      reviewedQuestions: [...seen],
      marks: result.marks,
      totalMarks: result.totalMarks,
      percentage: result.percentage,
      status: result.status,
    },
    requestId,
  })

  const attempt = await Attempt.findById(result.attempt).select('integrity').lean()
  const assignment = await Assignment.findById(result.assignment).lean()
  await maybeAutoRelease(result, attempt, assignment, { requestId })
  await maybeCreateProgressionRequestForResult(result._id, { requestId })
  return getAdminResult(id)
}

export async function releaseResult(id, payload, adminId, requestId = '') {
  const result = await loadResult(id, { admin: true })
  if (result.status === 'released') return getAdminResult(id)
  if (result.status === 'pending_review') {
    throw ApiError.conflict('Complete the short-answer review before releasing this result.')
  }
  const attempt = await Attempt.findById(result.attempt).select('integrity status').lean()
  if (attempt?.integrity?.reviewRequired) {
    throw ApiError.conflict('Complete the integrity review before releasing this result.')
  }
  await applyRelease(result, {
    mode: 'manual',
    actor: adminId,
    reason: payload.reason || 'Released by faculty',
    requestId,
  })
  return getAdminResult(id)
}

export async function bulkReleaseTestResults(testId, payload, adminId, requestId = '') {
  const institute = await getInstituteId()
  const results = await Result.find({ institute, test: testId, status: 'evaluated' }).limit(500)
  let released = 0
  let skipped = 0
  for (const result of results) {
    const attempt = await Attempt.findById(result.attempt).select('integrity').lean()
    if (attempt?.integrity?.reviewRequired) {
      skipped += 1
      continue
    }
    await applyRelease(result, {
      mode: 'manual',
      actor: adminId,
      reason: payload.reason || 'Released by faculty',
      requestId,
    })
    released += 1
  }
  await recordAudit({
    institute,
    actor: adminId,
    action: 'result.bulk_released',
    entityType: 'Test',
    entityId: testId,
    reason: payload.reason || 'Bulk result release',
    metadata: { released, skipped },
    requestId,
  })
  return { released, skipped }
}
