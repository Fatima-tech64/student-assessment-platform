import { useMemo } from 'react'
import { useApp } from '../context/AppContext'
import { levelOrder } from '../lib/levels'
import { useStudentProgression } from './useStudentProgression'

/**
 * Faculty notifications visible to the signed-in student. Notifications can
 * target an individual student, one or more batches/levels, or a test level.
 * Future-level notifications are withheld until the level is unlocked.
 */
export function useFacultyNotifications() {
  const {
    session,
    batches,
    studentNotifications,
    markStudentNotificationsRead,
    markStudentNotificationRead,
  } = useApp()
  const progression = useStudentProgression()
  const currentOrder = Number(progression.currentLevel?.order || 0)

  const currentGroup =
    batches.find((batch) => batch.id === session?.batchId) ||
    batches.find((batch) => batch.name === session?.title) ||
    batches.find((batch) => batch.level === session?.title) ||
    null

  const notifications = useMemo(() => {
    if (!session) return []
    const aliases = new Set(
      [
        session.batchId,
        session.batch,
        session.title,
        session.course,
        currentGroup?.id,
        currentGroup?.name,
        currentGroup?.level,
        currentGroup?.course,
        currentGroup?.track,
        currentGroup?.code,
        progression.currentLevel?.name,
        progression.currentLevel?.code,
      ]
        .filter(Boolean)
        .flatMap((value) => {
          const text = String(value).trim()
          const number = text.match(/(\d+)/)?.[1]
          return [
            text,
            text.toLowerCase(),
            number,
            number ? `Level ${number}` : '',
            number ? `Level ${String(number).padStart(2, '0')}` : '',
          ]
        })
        .filter(Boolean),
    )
    const matchesAudience = (values) =>
      (Array.isArray(values) ? values : values ? [values] : []).some((value) => {
        const text = String(value ?? '').trim()
        if (!text) return false
        return aliases.has(text) || aliases.has(text.toLowerCase())
      })

    return studentNotifications
      .filter((item) => {
        if (!item) return false
        const level = levelOrder(item.level)
        if (currentOrder && level && level > currentOrder) return false
        const studentIds = Array.isArray(item.studentIds) ? item.studentIds : []
        const batchesForItem = Array.isArray(item.batches)
          ? item.batches
          : item.batch
            ? [item.batch]
            : []
        const hasAudience = studentIds.length > 0 || batchesForItem.length > 0
        if (!hasAudience) return true
        return studentIds.includes(session.id) || matchesAudience(batchesForItem)
      })
      .sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0))
  }, [currentGroup, currentOrder, session, studentNotifications])

  const unread = notifications.filter((item) => item.unread).length

  return {
    notifications,
    unread,
    markAllRead: () => markStudentNotificationsRead(notifications.map((item) => item.id)),
    markRead: markStudentNotificationRead,
  }
}
