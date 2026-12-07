import { useMemo } from 'react'
import { useApp } from '../context/AppContext'
import { levelOrder } from '../lib/levels'
import { useStudentProgression } from './useStudentProgression'

/**
 * Returns every assessment explicitly assigned to the signed-in student, to
 * their batch/level, or marked for all levels. Visibility follows the admin
 * assignment rather than the test's level label, so a paper scheduled from the
 * admin workspace always reaches the students it was assigned to. Attempt
 * eligibility and level progression remain enforced by the API.
 *
 * Assessments from a level the student has already completed are marked done
 * so a previously passed level never appears as an active or in-progress test.
 */
export function useLevelAssignments() {
  const { studentAssignments, session, submissions } = useApp()
  const progression = useStudentProgression()
  const currentOrder = Number(
    progression.currentLevel?.order ||
      levelOrder(session?.title || session?.level || '') ||
      0,
  )

  const assignments = useMemo(() => {
    const statusRank = (assignment) => {
      if (assignment.status === 'Completed') return 2
      return levelOrder(assignment.level) === currentOrder ? 0 : 1
    }
    // A submitted paper is done even while the test window is still open.
    const submittedTests = new Set(
      (submissions || [])
        .filter((item) => !session?.id || item.studentId === session.id)
        .map((item) => item.testId),
    )
    return studentAssignments
      .filter((assignment) => {
        const order = levelOrder(assignment.level)
        // Future-level papers never appear, even when an administrator
        // assigned one directly. Students see their current and completed
        // levels only.
        return !order || !currentOrder || order <= currentOrder
      })
      .map((assignment) => {
        const order = levelOrder(assignment.level)
        const submitted = submittedTests.has(assignment.testId)
        if (!order) {
          return submitted
            ? {
                ...assignment,
                status: 'Completed',
                submitted: true,
                urgent: false,
                starts: 'Submitted for review',
              }
            : assignment
        }
        // Anything below the authorised level is a completed level.
        if (currentOrder && order < currentOrder) {
          return {
            ...assignment,
            status: 'Completed',
            completed: true,
            submitted,
            urgent: false,
            starts: 'Level completed',
          }
        }
        if (submitted) {
          return {
            ...assignment,
            status: 'Completed',
            completed: false,
            submitted: true,
            urgent: false,
            starts: 'Submitted for review',
          }
        }
        return assignment
      })
      .sort(
        (left, right) =>
          statusRank(left) - statusRank(right) ||
          (levelOrder(left.level) || 99) - (levelOrder(right.level) || 99),
      )
  }, [currentOrder, session?.id, studentAssignments, submissions])

  return {
    ...progression,
    assignments,
    allAssignments: studentAssignments,
  }
}
