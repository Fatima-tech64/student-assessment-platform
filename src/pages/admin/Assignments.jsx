import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  ExternalLink,
  Plus,
  SearchX,
  ShieldCheck,
  TimerReset,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  EmptyState,
  Field,
  Modal,
  PageHeader,
  ProgressBar,
  SearchInput,
  StatusBadge,
  Tabs,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { downloadCSV } from '../../lib/utils'
import {
  ASSIGNMENT_OVERRIDES_KEY,
  readAssignmentOverrides,
  saveAssignmentOverride,
} from '../../lib/assignmentOverrides'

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

const parseDisplayDateTime = (dateText, timeText = '') => {
  const dateMatch = String(dateText || '').match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/)
  if (!dateMatch) return null
  const day = Number(dateMatch[1])
  const month = MONTHS[dateMatch[2].slice(0, 3).toLowerCase()]
  const year = Number(dateMatch[3])
  if (month === undefined) return null
  const timeMatch = String(timeText || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i)
  let hours = 0
  let minutes = 0
  if (timeMatch) {
    hours = Number(timeMatch[1]) % 12
    minutes = Number(timeMatch[2])
    if (/pm/i.test(timeMatch[3] || '')) hours += 12
  }
  return new Date(year, month, day, hours, minutes)
}

const testStatus = (test, now) => {
  if (test.status === 'Completed') return 'Completed'
  const start = parseDisplayDateTime(test.startDate, test.startTime)
  const end = parseDisplayDateTime(test.endDate, test.endTime)
  if (end && end < now) return 'Completed'
  if (start && start > now) return 'Upcoming'
  return 'Active'
}

const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date())
const todayDate = new Date().getDate()

const days = Array.from({ length: 31 }, (_, index) => index + 1)
const emptyWeek = [null]
const calendarCells = [...emptyWeek, ...days]

export default function Assignments() {
  const { tests, students, batches, session, toast, addStudentNotification } = useApp()
  const navigate = useNavigate()
  const [overrides, setOverrides] = useState(() => readAssignmentOverrides())
  const [tab, setTab] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedDay, setSelectedDay] = useState(todayDate)
  const [extendOpen, setExtendOpen] = useState(false)
  const [activeAssignment, setActiveAssignment] = useState(null)
  const [extension, setExtension] = useState({ type: 'Time extension', minutes: 15, reason: '', notify: true })
  const [errors, setErrors] = useState({})

  useEffect(() => {
    const syncOverrides = (event) => {
      if (!event.key || event.key === ASSIGNMENT_OVERRIDES_KEY) {
        setOverrides(readAssignmentOverrides())
      }
    }
    window.addEventListener('storage', syncOverrides)
    return () => window.removeEventListener('storage', syncOverrides)
  }, [])

  const assignments = useMemo(() => {
    const now = new Date()
    return tests
      .filter((test) => !test.archived && test.status !== 'Draft' && test.status !== 'Archived')
      .map((test) => {
        const override =
          overrides[test.id] ||
          Object.values(overrides).find((item) => item.testId === test.id) ||
          null
        const extendedMinutes = Number(override?.minutes) || 0
        const extraAttempts = Number(override?.extraAttempts) || 0
        const batchNames = Array.isArray(test.batches) ? test.batches.filter(Boolean) : []
        const studentIds = Array.isArray(test.studentIds) ? test.studentIds.filter(Boolean) : []
        const studentNames = studentIds
          .map((id) => students.find((student) => student.id === id)?.name)
          .filter(Boolean)
        const batch = batchNames.length
          ? batchNames.join(' · ')
          : studentNames.length
            ? studentNames.length > 2
              ? `${studentNames.slice(0, 2).join(', ')} +${studentNames.length - 2}`
              : studentNames.join(', ')
            : studentIds.length
              ? `${studentIds.length} selected student${studentIds.length === 1 ? '' : 's'}`
              : 'Unassigned'
        const batchStudents = batchNames.length
          ? batches
              .filter((item) => batchNames.includes(item.name) || batchNames.includes(item.level))
              .reduce((sum, item) => sum + (Number(item.students) || 0), 0)
          : studentIds.length
        const assigned = Number(test.assigned) || batchStudents || 0
        const attempted = Number(test.attempted) || 0
        const completion = assigned
          ? Math.min(100, Math.round((attempted / assigned) * 100))
          : 0
        const startLabel =
          test.startDate && test.startDate !== '—'
            ? `${test.startDate}${test.startTime && test.startTime !== '—' ? `, ${test.startTime}` : ''}`
            : 'Not scheduled'
        const endLabel =
          test.endDate && test.endDate !== '—'
            ? `${test.endDate}${test.endTime && test.endTime !== '—' ? `, ${test.endTime}` : ''}`
            : 'Not scheduled'
        const levelColor = batches.find(
          (item) => batchNames.includes(item.name) || batchNames.includes(item.level),
        )?.color
        return {
          id: test.id,
          testId: test.id,
          title: test.title,
          batch,
          batches: batchNames,
          studentIds,
          level: test.level,
          students: assigned,
          attempted,
          window: `${startLabel} → ${endLabel}`,
          due: extendedMinutes ? `${endLabel} + ${extendedMinutes}m` : endLabel,
          status: testStatus(test, now),
          completion,
          avgScore: Number(test.avgScore) || 0,
          accent: test.accent || levelColor || '#013F48',
          extendedMinutes,
          extraAttempts,
          overrideReason: override?.reason || '',
          startDate: test.startDate,
          startTime: test.startTime,
          endDate: test.endDate,
          endTime: test.endTime,
        }
      })
      .sort((left, right) => {
        const rank = { Active: 0, Upcoming: 1, Completed: 2 }
        return (
          (rank[left.status] ?? 3) - (rank[right.status] ?? 3) ||
          (parseDisplayDateTime(left.startDate, left.startTime)?.getTime() || 0) -
            (parseDisplayDateTime(right.startDate, right.startTime)?.getTime() || 0)
        )
      })
  }, [batches, overrides, students, tests])

  const calendarEvents = useMemo(() => {
    const events = {}
    const add = (day, event) => {
      if (!day) return
      if (!events[day]) events[day] = []
      events[day].push(event)
    }
    assignments.forEach((assignment) => {
      const start = parseDisplayDateTime(assignment.startDate, assignment.startTime)
      const end = parseDisplayDateTime(assignment.endDate, assignment.endTime)
      add(start?.getDate(), {
        title: `${assignment.title} opens`,
        meta: `${assignment.batch} · ${assignment.startTime || '—'}`,
        type: assignment.status === 'Active' ? 'live' : 'upcoming',
      })
      add(end?.getDate(), {
        title: `${assignment.title} closes`,
        meta: `${assignment.batch} · ${assignment.endTime || '—'}`,
        type: assignment.status === 'Completed' ? 'past' : 'due',
      })
    })
    return events
  }, [assignments])

  const filtered = useMemo(
    () =>
      assignments.filter((assignment) => {
        const matchesTab = tab === 'all' || assignment.status.toLowerCase() === tab
        const matchesQuery = `${assignment.title} ${assignment.batch}`.toLowerCase().includes(query.toLowerCase())
        return matchesTab && matchesQuery
      }),
    [assignments, tab, query],
  )

  const openExtend = (assignment) => {
    setActiveAssignment(assignment)
    setExtension({ type: 'Time extension', minutes: 15, reason: '', notify: true })
    setErrors({})
    setExtendOpen(true)
  }

  const submitExtension = () => {
    if (!extension.reason.trim()) {
      setErrors({ reason: 'A recorded reason is required for every extension.' })
      return
    }
    const previousOverride =
      overrides[activeAssignment.id] ||
      Object.values(overrides)
        .filter((item) => item.testId === activeAssignment.testId)
        .sort((left, right) => new Date(right.at || 0) - new Date(left.at || 0))[0] ||
      null
    const addedMinutes = extension.type === 'Time extension' ? Number(extension.minutes) || 0 : 0
    const minutes = (Number(previousOverride?.minutes) || 0) + addedMinutes
    const extraAttempts =
      (Number(previousOverride?.extraAttempts) || 0) +
      (extension.type === 'Extra attempt' ? 1 : 0)
    saveAssignmentOverride(activeAssignment, {
      minutes,
      extraAttempts,
      batches: activeAssignment.batches,
      reason: extension.reason.trim(),
      actor: session?.name || 'Administrator',
    })
    setOverrides(readAssignmentOverrides())
    if (extension.notify) {
      addStudentNotification({
        title:
          extension.type === 'Time extension'
            ? `Extra ${addedMinutes} minutes added`
            : 'Extra attempt granted',
        body:
          extension.type === 'Time extension'
            ? `Faculty extended your time for ${activeAssignment.title} by ${addedMinutes} minutes. The updated window is shown on My tests.`
            : `Faculty granted one extra attempt for ${activeAssignment.title}. You can start it from My tests while the window is open.`,
        type: extension.type === 'Time extension' ? 'extension' : 'attempt',
        batches: activeAssignment.batches,
        studentIds: activeAssignment.studentIds,
        level: activeAssignment.level,
        testId: activeAssignment.testId,
        testTitle: activeAssignment.title,
        actor: session?.name || 'Faculty',
      })
    }
    setExtendOpen(false)
    toast(
      extension.type === 'Time extension' ? 'Time extension granted' : 'Extra attempt granted',
      'success',
      `${activeAssignment.batch} · reason recorded in the audit log. ${extension.notify ? 'Students have been notified.' : 'Student notification was left off.'}`,
    )
  }

  const exportSchedule = () => {
    downloadCSV('sunrise-test-schedule.csv', [
      ['Test', 'Level', 'Students', 'Window', 'Due', 'Status', 'Completion', 'Average'],
      ...assignments.map((assignment) => [
        assignment.title,
        assignment.batch,
        assignment.students,
        assignment.window,
        assignment.due,
        assignment.status,
        `${assignment.completion}%`,
        assignment.avgScore ? `${assignment.avgScore}%` : '—',
      ]),
    ])
    toast('Schedule exported', 'success', 'The assessment calendar has been downloaded.')
  }

  const counts = {
    all: assignments.length,
    active: assignments.filter((item) => item.status === 'Active').length,
    upcoming: assignments.filter((item) => item.status === 'Upcoming').length,
    completed: assignments.filter((item) => item.status === 'Completed').length,
  }

  const totalAssigned = assignments.reduce((sum, item) => sum + item.students, 0)
  const totalAttempted = assignments.reduce((sum, item) => sum + item.attempted, 0)
  const completionRate = totalAssigned ? Math.round((totalAttempted / totalAssigned) * 100) : 0

  const dayEvents = calendarEvents[selectedDay] || []

  return (
    <div className="page assignments-page">
      <PageHeader
        eyebrow="Assessments · Schedule"
        title="Assignments &amp; schedule"
        subtitle="A single view of every assessment window. Extend time or grant an extra attempt with a recorded reason."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={exportSchedule}>
              <Download size={15} /> Export schedule
            </button>
            <Link to="/admin/tests/new" className="btn btn--primary">
              <Plus size={16} /> Schedule a test
            </Link>
          </>
        }
      />

      <div className="summary-strip">
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--green"><ShieldCheck size={16} /></span>
          <div><strong>{counts.active}</strong><span>Active now</span></div>
          <small className="summary-item__note">server-timed</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--blue"><CalendarClock size={16} /></span>
          <div><strong>{counts.upcoming}</strong><span>Upcoming</span></div>
          <small className="summary-item__note">next 7 days</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--navy"><CheckCircle2 size={16} /></span>
          <div><strong>{counts.completed}</strong><span>Completed</span></div>
          <small className="summary-item__note">results available</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--purple"><Users size={16} /></span>
          <div><strong>{completionRate}%</strong><span>Completion rate</span></div>
          <small className="summary-item__note">across all windows</small>
        </div>
      </div>

      <div className="assignments-grid">
        <div className="stack">
          <section className="card card--flush">
            <div className="filter-bar">
              <div className="filter-bar__left">
                <Tabs
                  value={tab}
                  onChange={setTab}
                  items={[
                    { id: 'all', label: 'All', count: counts.all },
                    { id: 'active', label: 'Active', count: counts.active },
                    { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
                    { id: 'completed', label: 'Completed', count: counts.completed },
                  ]}
                />
              </div>
              <div className="filter-bar__right">
                <SearchInput value={query} onChange={setQuery} placeholder="Search test or level…" />
              </div>
            </div>

            <div className="assignment-list">
              {filtered.length === 0 ? (
                <EmptyState icon={SearchX} title="No assignments found" description="Try a different status or search term." />
              ) : (
                filtered.map((assignment) => (
                  <article className={`assignment-row assignment-row--${assignment.status.toLowerCase()}`} key={assignment.id}>
                    <span className="assignment-row__bar" style={{ background: assignment.accent }} />
                    <div className="assignment-row__top">
                      <div className="assignment-row__title">
                        <span className="assignment-row__eyebrow">{assignment.id} · {assignment.status === 'Active' ? 'Window open' : assignment.status}</span>
                        <Link to={`/admin/tests/${assignment.testId}`}>{assignment.title}</Link>
                        <p><Users size={11} /> {assignment.batch} · {assignment.students} students</p>
                      </div>
                      <div className="assignment-row__status">
                        <StatusBadge status={assignment.status} />
                        {assignment.status === 'Active' && <span className="live-dot" />}
                      </div>
                    </div>
                    <div className="assignment-row__schedule">
                      <span><CalendarClock size={12} /> {assignment.window}</span>
                      <span><Clock3 size={12} /> Due {assignment.due}</span>
                    </div>
                    {(assignment.extendedMinutes > 0 || assignment.extraAttempts > 0) && (
                      <div className="assignment-row__overrides">
                        {assignment.extendedMinutes > 0 && (
                          <span><TimerReset size={11} /> +{assignment.extendedMinutes} min extra time</span>
                        )}
                        {assignment.extraAttempts > 0 && (
                          <span><UserPlus size={11} /> +{assignment.extraAttempts} extra attempt{assignment.extraAttempts === 1 ? '' : 's'}</span>
                        )}
                      </div>
                    )}
                    <div className="assignment-row__foot">
                      <div className="assignment-row__progress">
                        <div className="row-between">
                          <span>Completion · {assignment.completion}%</span>
                          <span>{assignment.status === 'Completed' ? `Average ${assignment.avgScore}%` : `${Math.round((assignment.students * assignment.completion) / 100)} of ${assignment.students} submitted`}</span>
                        </div>
                        <ProgressBar value={assignment.completion} color={assignment.accent} height={5} />
                      </div>
                      <div className="assignment-row__actions">
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => openExtend(assignment)}>
                          <TimerReset size={14} /> Extend / extra attempt
                        </button>
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => navigate(`/admin/tests/${assignment.testId}`)}>
                          Open test <ExternalLink size={13} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
            <div className="table-footer">
              <span>{filtered.length} assignment windows · all changes recorded in the audit log</span>
              <span>Times shown in Asia/Kolkata (IST)</span>
            </div>
          </section>
        </div>

        <aside className="stack">
          <section className="card calendar-card">
            <div className="card__header">
              <div><h2>{monthLabel}</h2><p>Assessment calendar</p></div>
              <div className="calendar-nav">
                <button type="button" className="icon-btn" aria-label="Previous month"><ChevronLeft size={15} /></button>
                <button type="button" className="icon-btn" aria-label="Next month"><ChevronRight size={15} /></button>
              </div>
            </div>
            <div className="card__body">
              <div className="calendar-weekdays">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}
              </div>
              <div className="calendar-grid">
                {calendarCells.map((day, index) => {
                  if (!day) return <span className="calendar-day calendar-day--empty" key={`empty-${index}`} />
                  const events = calendarEvents[day]
                  return (
                    <button
                      type="button"
                      key={day}
                      className={`calendar-day ${day === todayDate ? 'is-today' : ''} ${selectedDay === day ? 'is-selected' : ''} ${events ? 'has-events' : ''}`}
                      onClick={() => setSelectedDay(day)}
                      aria-label={`December ${day}${events ? `, ${events.length} events` : ''}`}
                    >
                      {day}
                      {events && <span className="calendar-day__dots">{events.slice(0, 2).map((event, eventIndex) => <i key={eventIndex} className={`dot dot--${event.type}`} />)}</span>}
                    </button>
                  )
                })}
              </div>
              <div className="calendar-legend">
                <span><i className="dot dot--live" /> Live</span>
                <span><i className="dot dot--upcoming" /> Upcoming</span>
                <span><i className="dot dot--past" /> Completed</span>
              </div>
              <div className="calendar-day-events">
                <p className="calendar-day-events__title">
                  {String(selectedDay).padStart(2, '0')} {monthLabel.split(' ')[0]}
                </p>
                {dayEvents.length ? dayEvents.map((event) => (
                  <div className="calendar-event" key={event.title}>
                    <span className={`dot dot--${event.type}`} />
                    <div><strong>{event.title}</strong><small>{event.meta}</small></div>
                  </div>
                )) : (
                  <p className="inline-empty">No assessments on this day.</p>
                )}
              </div>
            </div>
          </section>

          <section className="card policy-hint-card">
            <div className="card__header"><div><h2>Administrator controls</h2><p>Audited, reversible and explained</p></div></div>
            <div className="card__body">
              <div className="policy-hint"><span><TimerReset size={14} /></span><div><strong>Extra time</strong><p>Grants minutes to every student in the assignment or one selected student.</p></div></div>
              <div className="policy-hint"><span><UserPlus size={14} /></span><div><strong>Extra attempt</strong><p>A new attempt is created without overwriting the original record.</p></div></div>
              <div className="policy-hint"><span><ShieldCheck size={14} /></span><div><strong>Recorded reason</strong><p>Every override is stored with actor, timestamp and justification.</p></div></div>
            </div>
          </section>
        </aside>
      </div>

      <Modal
        open={extendOpen}
        onClose={() => setExtendOpen(false)}
        title="Grant an extra attempt or time"
        subtitle={activeAssignment ? `${activeAssignment.title} · ${activeAssignment.batch}` : ''}
        width="560px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setExtendOpen(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={submitExtension}>
              <CheckCircle2 size={15} /> Apply &amp; record
            </button>
          </>
        }
      >
        <div className="chip-row" style={{ marginBottom: 14 }}>
          <span className="chip chip--navy"><Users size={11} /> {activeAssignment?.students} students</span>
          <span className="chip"><CalendarClock size={11} /> {activeAssignment?.due}</span>
          <StatusBadge status={activeAssignment?.status || 'Active'} />
        </div>
        <Tabs
          value={extension.type}
          onChange={(value) => setExtension({ ...extension, type: value })}
          items={[
            { id: 'Time extension', label: 'Time extension' },
            { id: 'Extra attempt', label: 'Extra attempt' },
          ]}
        />
        {extension.type === 'Time extension' ? (
          <Field label="Additional minutes" htmlFor="extension-minutes" hint="Applied from the current server time; remaining time is recalculated." className="extension-field">
            <select id="extension-minutes" className="select" value={extension.minutes} onChange={(event) => setExtension({ ...extension, minutes: Number(event.target.value) })}>
              <option value={10}>10 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={45}>45 minutes</option>
            </select>
          </Field>
        ) : (
          <div className="info-note extension-field">
            <UserPlus size={14} />
            <p>One additional attempt will be allowed. The original submission remains unchanged and both attempts stay in the report.</p>
          </div>
        )}
        <Field
          label="Reason for the change"
          required
          error={errors.reason}
          htmlFor="extension-reason"
          hint="Visible to authorised staff in the audit log, not to students."
        >
          <textarea
            id="extension-reason"
            className="textarea"
            rows="3"
            placeholder="e.g. Approved medical leave — verified by the academic office."
            value={extension.reason}
            onChange={(event) => setExtension({ ...extension, reason: event.target.value })}
          />
        </Field>
        <label className="toggle-row">
          <span className="toggle-row__copy"><strong>Notify affected students</strong><p>Send the updated window and attempt information to their portal.</p></span>
          <span className="toggle">
            <input type="checkbox" checked={extension.notify} onChange={(event) => setExtension({ ...extension, notify: event.target.checked })} />
            <span className="toggle__track" />
          </span>
        </label>
        <div className="info-note">
          <ShieldCheck size={14} />
          <p>This action is audited with your identity, timestamp, affected assignment and the reason provided. It cannot silently change other attempts.</p>
        </div>
      </Modal>
    </div>
  )
}
