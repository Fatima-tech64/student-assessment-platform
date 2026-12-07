import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock3,
  GraduationCap,
  ListChecks,
  LockKeyhole,
  Play,
  ShieldCheck,
  Target,
  Timer,
  TimerReset,
  Zap,
} from 'lucide-react'
import { Badge, LoadingState, ProgressBar } from '../../components/ui'
import StudentProgressionPanel from '../../components/progression/StudentProgressionPanel'
import { useApp } from '../../context/AppContext'
import { useFacultyNotifications } from '../../hooks/useFacultyNotifications'
import { useLevelAssignments } from '../../hooks/useLevelAssignments'
import { timeAgo } from '../../lib/utils'
import { formatLevelSubject, levelOrder } from '../../lib/levels'

function useCountdown() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  const end = new Date(now)
  end.setHours(23, 59, 0, 0)
  const diff = Math.max(0, end.getTime() - now.getTime())
  const hours = Math.floor(diff / 3600000)
  const minutes = Math.floor((diff % 3600000) / 60000)
  const seconds = Math.floor((diff % 60000) / 1000)
  return {
    label: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
    hours,
  }
}

const greeting = () => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const dateLabel = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: '2-digit',
  month: 'long',
}).format(new Date())

const dueChip = (value = '') => {
  if (value.startsWith('Tomorrow')) return { day: '02', month: 'Dec' }
  if (value.startsWith('Today')) return { day: '01', month: 'Dec' }
  const [day, month] = value.replace(',', '').split(' ')
  return { day: day?.padStart(2, '0') || '01', month: month?.slice(0, 3) || 'Dec' }
}

const notificationMeta = {
  assignment: { icon: CalendarClock, tone: 'assignment' },
  extension: { icon: TimerReset, tone: 'extension' },
  attempt: { icon: ListChecks, tone: 'attempt' },
  level: { icon: GraduationCap, tone: 'level' },
  warning: { icon: ShieldCheck, tone: 'warning' },
  info: { icon: Bell, tone: 'info' },
}

export default function StudentDashboard() {
  const { session, batches, liveAttempts, submissions } = useApp()
  const { assignments, currentLevel, progression, loading, error } = useLevelAssignments()
  const facultyNotifications = useFacultyNotifications()
  const currentBatch =
    batches.find((batch) => batch.id === session?.batchId) ||
    batches.find((batch) => batch.name === session?.title) ||
    null
  const fallbackLevel = currentBatch
    ? formatLevelSubject(currentBatch.level, currentBatch.course)
    : 'Level 01'
  const levelName = currentLevel?.name || fallbackLevel
  const countdown = useCountdown()
  const activeAssignments = assignments.filter((assignment) => assignment.status !== 'Completed')
  const submittedAssignment =
    assignments.find((assignment) => assignment.submitted && !assignment.completed) || null
  const focus =
    activeAssignments.find((assignment) => assignment.status === 'In progress') ||
    activeAssignments.find((assignment) => levelOrder(assignment.level) === Number(currentLevel?.order || 0)) ||
    activeAssignments[0] ||
    submittedAssignment ||
    null
  const upcoming = focus
    ? activeAssignments.filter((assignment) => assignment.id !== focus.id).slice(0, 2)
    : []
  const firstName = (session?.name || 'Aarav').split(' ')[0]
  const pendingRequest = progression?.requests?.find((request) => request.status === 'Pending') || null
  const rejectedRequest = progression?.requests?.find((request) => request.status === 'Rejected') || null
  const inProgress = assignments.filter((assignment) => assignment.status === 'In progress').length
  const completedCount = assignments.filter((assignment) => assignment.status === 'Completed').length
  const toAttempt = Math.max(0, assignments.length - completedCount)
  const liveAttempt = focus
    ? liveAttempts.find(
        (attempt) =>
          attempt.studentId === (session?.id || 'STU-2026-041') &&
          attempt.testId === focus.testId,
      )
    : null
  const focusSubmitted = focus
    ? submissions.some(
        (item) =>
          item.testId === focus.testId &&
          item.studentId === (session?.id || 'STU-2026-041') &&
          item.studentView,
      )
    : false
  const focusState = liveAttempt ? 'live' : focusSubmitted ? 'submitted' : 'next'
  const attemptProgress = liveAttempt
    ? Math.round((liveAttempt.answeredCount / Math.max(1, liveAttempt.totalQuestions)) * 100)
    : focusSubmitted
      ? 100
      : 0
  const attemptAnswered = liveAttempt
    ? `${liveAttempt.answeredCount} of ${liveAttempt.totalQuestions} answered`
    : focusSubmitted
      ? 'Submitted for faculty review'
      : 'Not started yet'
  if (loading && !progression) {
    return (
      <div className="sdash">
        <section className="stu-panel">
          <LoadingState label="Loading your current level…" rows={3} />
        </section>
      </div>
    )
  }

  return (
    <div className="sdash">
      <header className="sdash-head">
        <div>
          <span className="sdash-date">{dateLabel} · {levelName}</span>
          <h1>{greeting()}, <em className="welcome-name">{firstName}</em>.</h1>
          <p>
            You are working on {levelName}. Assessments for your current and completed levels appear here.
          </p>
        </div>
        <Link to="/student/tests" className="btn btn--outline sdash-head__action">
          My tests <ArrowRight size={14} />
        </Link>
      </header>

      {error && (
        <div className="sdash-level-error">
          <ShieldCheck size={16} />
          <span>{error}</span>
        </div>
      )}

      {focus ? (
        <section className="sdash-next">
          <div className="sdash-next__copy">
            <span className="sdash-next__kicker">
              {focusState === 'live' ? <Play size={12} /> : focusState === 'submitted' ? <CheckCircle2 size={12} /> : <Zap size={12} />}
              {focusState === 'live'
                ? 'In progress · resume assessment'
                : focusState === 'submitted'
                  ? 'Submitted · awaiting faculty review'
                  : 'Next test · start when ready'}
            </span>
            <h2>{focus.title}</h2>
            <p>{focus.level} · {focus.subject}</p>

            <div className="sdash-next__meta">
              <span><ListChecks size={13} /> {focus.questions} questions</span>
              <span><Timer size={13} /> {focus.duration} min</span>
              <span><Target size={13} /> {focus.marks} marks</span>
            </div>

            <div className="sdash-next__progress">
              <div>
                <span>Your attempt</span>
                <strong>{attemptAnswered}</strong>
              </div>
              <ProgressBar value={attemptProgress} color="#013F48" height={6} />
            </div>

            <div className="sdash-next__actions">
              {focusState === 'submitted' ? (
                <Link to="/student/tests" className="btn btn--accent btn--lg">
                  <ListChecks size={15} /> My tests
                </Link>
              ) : (
                <Link to={`/student/instructions/${focus.testId}`} className="btn btn--accent btn--lg">
                  <Play size={15} /> {focusState === 'live' ? 'Resume assessment' : 'Start assessment'}
                </Link>
              )}
              <Link to="/student/tests" className="sdash-next__secondary">
                All level tests <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          <div className="sdash-countdown">
            <span className="sdash-countdown__label"><Clock3 size={13} /> Closes in</span>
            <strong>{countdown.label}</strong>
            <span className="sdash-countdown__hint">
              {countdown.hours < 5 ? 'Less than 5 hours left' : 'Today at 11:59 PM'}
            </span>
            <div className="sdash-countdown__note">
              <ShieldCheck size={14} />
              <span>
                {focusState === 'submitted'
                  ? 'Your attempt is submitted. Faculty review decides when the next level opens.'
                  : 'Your answers save automatically. You can resume from any device.'}
              </span>
            </div>
          </div>
        </section>
      ) : (
        <section className="stu-panel sdash-level-empty">
          <span className="sdash-level-empty__icon"><GraduationCap size={20} /></span>
          <div>
            <h2>No assessments assigned yet</h2>
            <p>When faculty publish a paper for you or {levelName}, it will appear on My tests.</p>
          </div>
          <Link to="/student/tests" className="btn btn--outline btn--sm">My tests</Link>
        </section>
      )}

      <div className="sdash-stats">
        <article>
          <span className="sdash-stats__icon"><GraduationCap size={16} /></span>
          <div>
            <strong>{levelName}</strong>
            <span>Current authorised level</span>
          </div>
          <small>Faculty assigned</small>
        </article>
        <article>
          <span className="sdash-stats__icon"><ListChecks size={16} /></span>
          <div>
            <strong>{assignments.length}</strong>
            <span>Assigned assessments</span>
          </div>
          <small>
            {inProgress
              ? `${inProgress} in progress`
              : toAttempt
                ? `${toAttempt} to attempt`
                : 'All caught up'}
          </small>
        </article>
        <article>
          <span className="sdash-stats__icon"><LockKeyhole size={16} /></span>
          <div>
            <strong>{pendingRequest ? pendingRequest.requestedLevel.name : rejectedRequest ? 'Rejected' : 'Locked'}</strong>
            <span>Next level</span>
          </div>
          <small>
            {pendingRequest
              ? 'Awaiting administrator approval'
              : rejectedRequest
                ? 'Review faculty feedback below'
                : 'Complete your current level'}
          </small>
        </article>
      </div>

      <StudentProgressionPanel />

      <section className="stu-panel sdash-upcoming">
        <div className="stu-panel__head">
          <div>
            <h2>Level {currentLevel?.order || 1} queue</h2>
            <p>Assessments assigned to you</p>
          </div>
          <Link to="/student/tests" className="stu-text-link">
            My tests <ChevronRight size={13} />
          </Link>
        </div>

        <div className="sdash-upcoming__list">
          {upcoming.map((assignment) => {
            const due = dueChip(assignment.due)
            return (
              <article className="sdash-upcoming__item" key={assignment.id}>
                <span className="sdash-date-chip">
                  <strong>{due.day}</strong>
                  <small>{due.month}</small>
                </span>
                <div className="sdash-upcoming__copy">
                  <div className="sdash-upcoming__top">
                    <span>{assignment.level} · {assignment.subject}</span>
                    <Badge tone={assignment.status === 'In progress' ? 'warning' : 'neutral'} dot>
                      {assignment.status}
                    </Badge>
                  </div>
                  <h3>{assignment.title}</h3>
                  <div className="sdash-upcoming__meta">
                    <span><CalendarClock size={11} /> {assignment.starts}</span>
                    <span><Timer size={11} /> {assignment.duration} min</span>
                  </div>
                </div>
                <Link to={`/student/instructions/${assignment.testId}`} className="sdash-upcoming__action">
                  View <ChevronRight size={13} />
                </Link>
              </article>
            )
          })}
          {!upcoming.length && (
            <div className="sdash-empty">
              <CheckCircle2 size={18} />
              <strong>Nothing else at this level</strong>
              <span>New assessments appear as soon as faculty publish them.</span>
            </div>
          )}
        </div>

        <div className="sdash-upcoming__foot">
          <span><Clock3 size={12} /> All times shown in IST</span>
          <Link to="/student/tests">See all tests <ArrowRight size={11} /></Link>
        </div>
      </section>

      <section className="stu-panel sdash-faculty">
        <div className="sdash-faculty__head">
          <div>
            <h2>Faculty notifications</h2>
            <p>Assignment changes, extra time, extra attempts and level decisions.</p>
          </div>
          <div className="sdash-faculty__actions">
            {facultyNotifications.unread > 0 && (
              <span className="sdash-faculty__badge">{facultyNotifications.unread} new</span>
            )}
            {facultyNotifications.unread > 0 && (
              <button
                type="button"
                className="sdash-faculty__mark"
                onClick={() => facultyNotifications.markAllRead()}
              >
                Mark all read
              </button>
            )}
          </div>
        </div>
        {facultyNotifications.notifications.length ? (
          <div className="sdash-faculty__list">
            {facultyNotifications.notifications.slice(0, 5).map((item) => {
              const meta = notificationMeta[item.type] || notificationMeta.info
              const Icon = meta.icon
              return (
                <button
                  type="button"
                  className={`sdash-faculty__item ${item.unread ? 'is-unread' : ''}`}
                  key={item.id}
                  onClick={() => facultyNotifications.markRead(item.id)}
                >
                  <span className={`sdash-faculty__icon is-${meta.tone}`}><Icon size={14} /></span>
                  <span className="sdash-faculty__copy">
                    <strong>{item.title}</strong>
                    <p>{item.body}</p>
                    <small>{item.actor || 'Faculty'} · {timeAgo(item.createdAt)}</small>
                  </span>
                  {item.unread && <span className="sdash-faculty__dot" />}
                </button>
              )
            })}
          </div>
        ) : (
          <p className="sdash-faculty__empty">
            No faculty notifications yet. Assignment updates and level decisions will appear here.
          </p>
        )}
        <div className="sdash-faculty__foot">
          <span><Bell size={12} /> Notifications stay in your portal</span>
          <Link to="/student/tests">Open My tests <ArrowRight size={11} /></Link>
        </div>
      </section>

      <div className="sdash-help">
        <span>Need to reschedule or feeling unwell?</span>
        <Link to="/student/account">Contact your institute <ArrowRight size={12} /></Link>
      </div>
    </div>
  )
}
