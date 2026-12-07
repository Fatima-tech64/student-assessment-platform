import { ApiError } from '../lib/ApiError.js'
import { Assignment } from '../models/Assignment.js'
import { Result } from '../models/Result.js'
import { Test } from '../models/Test.js'
import { getInstituteId } from './academic.service.js'

const bestByStudent = (results) => {
  const best = new Map()
  for (const result of results) {
    const key = String(result.student?._id || result.student)
    const current = best.get(key)
    if (
      !current ||
      result.percentage > current.percentage ||
      (result.percentage === current.percentage && result.marks > current.marks) ||
      (result.percentage === current.percentage &&
        result.marks === current.marks &&
        new Date(result.submittedAt) < new Date(current.submittedAt))
    ) {
      best.set(key, result)
    }
  }
  return [...best.values()]
}

const rankRows = (results) =>
  [...results]
    .sort(
      (left, right) =>
        right.percentage - left.percentage ||
        right.marks - left.marks ||
        new Date(left.submittedAt) - new Date(right.submittedAt),
    )
    .map((result, index) => ({
      rank: index + 1,
      studentId: result.student?._id?.toString?.() || result.student?.toString?.() || null,
      name: result.student?.name || 'Student',
      initials: result.student?.initials || '',
      studentCode: result.student?.studentId || '',
      batch: result.batch?.name || '',
      batchId: result.batch?._id?.toString?.() || result.batch?.toString?.() || null,
      percentage: result.percentage,
      marks: result.marks,
      totalMarks: result.totalMarks,
      submittedAt: result.submittedAt,
      attemptNumber: result.attemptNumber,
    }))

export async function getLeaderboard({ testId, batchId, limit = 100 } = {}) {
  const institute = await getInstituteId()
  if (!testId) throw ApiError.badRequest('Choose a test to load its leaderboard.')
  const test = await Test.findOne({ _id: testId, institute }).select('title showLeaderboard leaderboardRelease leaderboardPublishedAt').lean()
  if (!test) throw ApiError.notFound('Test not found.')

  const filter = { institute, test: testId, status: 'released' }
  if (batchId) filter.batch = batchId
  const results = await Result.find(filter)
    .populate('student', 'name initials studentId')
    .populate('batch', 'name')
    .select('student batch percentage marks totalMarks submittedAt attemptNumber')
    .lean()

  const rows = rankRows(bestByStudent(results)).slice(0, Math.min(200, Math.max(1, Number(limit) || 100)))
  const batchMap = new Map()
  for (const row of rows) {
    const key = row.batchId || 'unassigned'
    const current = batchMap.get(key) || { rank: 0, batchId: row.batchId, batch: row.batch || 'Unassigned', scoreTotal: 0, count: 0, best: 0 }
    current.scoreTotal += row.percentage
    current.count += 1
    current.best = Math.max(current.best, row.percentage)
    batchMap.set(key, current)
  }
  const batchRows = [...batchMap.values()]
    .map((entry) => ({
      ...entry,
      average: Math.round(entry.scoreTotal / Math.max(1, entry.count)),
    }))
    .sort((left, right) => right.average - left.average || right.best - left.best)
    .map((entry, index) => ({ ...entry, rank: index + 1 }))

  return {
    test: { id: test._id.toString(), title: test.title },
    rows,
    batchRows,
    generatedAt: new Date().toISOString(),
  }
}

export async function getStudentLeaderboard(studentId, query = {}) {
  const institute = await getInstituteId()
  if (!query.testId) throw ApiError.badRequest('Choose a test to load its leaderboard.')
  const test = await Test.findOne({ _id: query.testId, institute })
    .select('title showLeaderboard leaderboardRelease leaderboardPublishedAt')
    .lean()
  if (!test) throw ApiError.notFound('Test not found.')
  if (!test.showLeaderboard) throw ApiError.forbidden('The leaderboard is disabled for this test.')
  if (test.leaderboardRelease === 'manual' && !test.leaderboardPublishedAt) {
    throw ApiError.conflict('The leaderboard has not been released yet.')
  }
  if (test.leaderboardRelease === 'after_window' && !test.leaderboardPublishedAt) {
    const activeAssignment = await Assignment.exists({
      institute,
      test: test._id,
      cancelledAt: null,
      endsAt: { $gt: new Date() },
    })
    if (activeAssignment) throw ApiError.conflict('The leaderboard will be available after the test window closes.')
  }
  const leaderboard = await getLeaderboard({ testId: query.testId, batchId: query.batchId, limit: query.limit })
  return {
    ...leaderboard,
    rows: leaderboard.rows.map((row) => ({
      ...row,
      you: row.studentId === studentId,
    })),
  }
}
