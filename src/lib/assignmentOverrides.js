export const ASSIGNMENT_OVERRIDES_KEY = 'sunrise-shared-assignment-overrides'

export function readAssignmentOverrides() {
  try {
    const raw = window.localStorage.getItem(ASSIGNMENT_OVERRIDES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const batchesOf = (item) => {
  if (Array.isArray(item?.batches) && item.batches.length) return item.batches
  if (!item?.batch) return []
  return String(item.batch)
    .split('·')
    .map((value) => value.trim())
    .filter(Boolean)
}

export function findAssignmentOverride(testId, batch) {
  const overrides = readAssignmentOverrides()
  return (
    Object.values(overrides)
      .filter(
        (item) =>
          item.testId === testId &&
          (!batch || batchesOf(item).includes(batch) || item.batch === batch),
      )
      .sort((left, right) => new Date(right.at || 0) - new Date(left.at || 0))[0] || null
  )
}

export function saveAssignmentOverride(assignment, patch = {}) {
  const overrides = readAssignmentOverrides()
  const previous = overrides[assignment.id] || { minutes: 0, extraAttempts: 0 }
  const record = {
    ...previous,
    ...patch,
    assignmentId: assignment.id,
    testId: assignment.testId,
    batch: assignment.batch,
    batches: patch.batches || previous.batches || [],
    minutes: patch.minutes === undefined ? previous.minutes : Number(patch.minutes) || 0,
    extraAttempts:
      patch.extraAttempts === undefined ? previous.extraAttempts : Number(patch.extraAttempts) || 0,
    reason: patch.reason || previous.reason || '',
    actor: patch.actor || previous.actor || 'Administrator',
    at: new Date().toISOString(),
  }
  overrides[assignment.id] = record
  try {
    window.localStorage.setItem(ASSIGNMENT_OVERRIDES_KEY, JSON.stringify(overrides))
  } catch {
    /* storage can be unavailable in private browsing */
  }
  return record
}
