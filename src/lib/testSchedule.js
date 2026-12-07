const MONTHS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function parseScheduleDate(value) {
  if (!value) return null
  const match = String(value).trim().match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/)
  if (!match) return null
  const month = MONTHS[match[2].slice(0, 3).toLowerCase()]
  if (month === undefined) return null
  const date = new Date(Number(match[3]), month, Number(match[1]))
  return Number.isNaN(date.getTime()) ? null : date
}

export function parseScheduleTime(value) {
  const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!match) return null
  let hours = Number(match[1]) % 12
  if (match[3].toUpperCase() === 'PM') hours += 12
  return { hours, minutes: Number(match[2]) }
}

export function combineSchedule(dateValue, timeValue) {
  const date = parseScheduleDate(dateValue)
  if (!date) return null
  const time = parseScheduleTime(timeValue)
  if (time) date.setHours(time.hours, time.minutes, 0, 0)
  else date.setHours(0, 0, 0, 0)
  return date
}

export function testWindow(test) {
  return {
    start: combineSchedule(test?.startDate, test?.startTime),
    end: combineSchedule(test?.endDate, test?.endTime),
  }
}

export function getTestPhase(test, now = new Date()) {
  if (!test || test.archived) return 'archived'
  if (test.status === 'Draft') return 'draft'
  const { start, end } = testWindow(test)
  const stamp = now.getTime()
  if (start && stamp < start.getTime()) return 'upcoming'
  if (end && stamp > end.getTime()) return 'ended'
  if (start && end) return 'live'
  return test.status === 'Live' ? 'live' : 'scheduled'
}

export function isSameDay(left, right) {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  )
}

export function formatScheduleDate(date) {
  return `${String(date.getDate()).padStart(2, '0')} ${MONTH_LABELS[date.getMonth()]} ${date.getFullYear()}`
}

export function formatScheduleTime(date) {
  const hours = date.getHours()
  const suffix = hours >= 12 ? 'PM' : 'AM'
  const hour12 = hours % 12 || 12
  return `${String(hour12).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} ${suffix}`
}

export function formatLiveWindow(test, now = new Date()) {
  const phase = getTestPhase(test, now)
  const { start, end } = testWindow(test)
  if (phase === 'upcoming' && start) {
    return `Starts ${isSameDay(start, now) ? 'today' : formatScheduleDate(start)}, ${formatScheduleTime(start)}`
  }
  if (phase === 'ended' && end) {
    return `Window ended ${isSameDay(end, now) ? 'today' : formatScheduleDate(end)}, ${formatScheduleTime(end)}`
  }
  if (end) {
    return `Ends ${isSameDay(end, now) ? 'today' : formatScheduleDate(end)}, ${formatScheduleTime(end)}`
  }
  return 'Window not scheduled'
}

/**
 * Keep the demo live paper current. Only the seeded T-201 demo paper is
 * refreshed, and only when its stored window has already ended.
 */
export function refreshDemoLiveTest(tests, now = new Date()) {
  let changed = false
  const next = tests.map((test) => {
    if (test.id !== 'T-201' || test.archived || test.status !== 'Live') return test
    const { end } = testWindow(test)
    if (end && end.getTime() > now.getTime()) return test
    const start = new Date(now.getTime() - 30 * 60 * 1000)
    const finish = new Date(now.getTime() + 2 * 60 * 60 * 1000)
    changed = true
    return {
      ...test,
      startDate: formatScheduleDate(start),
      startTime: formatScheduleTime(start),
      endDate: formatScheduleDate(finish),
      endTime: formatScheduleTime(finish),
      updated: 'Today, just now',
    }
  })
  return { tests: changed ? next : tests, changed }
}
