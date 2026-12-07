import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  ListChecks,
  Send,
  ShieldCheck,
  Target,
  Timer,
  X,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useLevelAssignments } from '../../hooks/useLevelAssignments'
import { formatLevelSubject, levelOrder } from '../../lib/levels'

const formatTimestamp = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export default function TestStatus() {
  const { testId } = useParams()
  const { session, submissions } = useApp()
  const { assignments, currentLevel, progression, loading } = useLevelAssignments()

  if (loading) {
    return (
      <div className="student-page test-status">
        <div className="level-access-unavailable">
          <ShieldCheck size={22} />
          <h1>Loading your assessment…</h1>
        </div>
      </div>
    )
  }

  const assignment = assignments.find((item) => item.testId === testId)
  const submission = (submissions || []).find(
    (item) => item.testId === testId && (!session?.id || item.studentId === session.id),
  )

  if (!assignment) {
    return (
      <div className="student-page test-status">
        <Link to="/student/tests" className="student-back-link">
          <ArrowLeft size={14} /> Back to my tests
        </Link>
        <div className="level-access-unavailable">
          <ShieldCheck size={24} />
          <h1>This assessment is not on your list</h1>
          <p>It may have been withdrawn or assigned to another level.</p>
          <Link to="/student/tests" className="btn btn--primary">My tests</Link>
        </div>
      </div>
    )
  }

  const order = levelOrder(assignment.level)
  const request =
    (progression?.requests || []).find(
      (item) => Number(item.completedLevel?.order) === Number(order),
    ) || null
  const submittedAt =
    formatTimestamp(submission?.submittedAtIso) ||
    submission?.submittedAt ||
    formatTimestamp(progression?.completedLevels?.find((item) => item.order === order)?.completedAt) ||
    formatTimestamp(request?.completionDate)

  const reviewFinished = Boolean(request && request.status !== 'Pending')
  const decision = !request
    ? {
        tone: 'pending',
        icon: Clock3,
        title: 'Faculty review',
        copy: 'Your completion will be reviewed before the next level unlocks.',
        meta: 'Awaiting review',
      }
    : request.status === 'Approved'
      ? {
          tone: 'done',
          icon: BadgeCheck,
          title: `${request.requestedLevel?.name || 'Next level'} access granted`,
          copy: 'Faculty approved this completion. The next level is now open for you.',
          meta: 'Access granted',
        }
      : request.status === 'Rejected'
        ? {
            tone: 'rejected',
            icon: X,
            title: `${request.requestedLevel?.name || 'Next level'} request not approved`,
            copy: request.rejectionReason || 'Faculty asked you to review their feedback before trying again.',
            meta: 'Access remains unchanged',
          }
        : {
            tone: 'active',
            icon: Clock3,
            title: `${request.requestedLevel?.name || 'Next level'} access requested`,
            copy: `Your ${request.completedLevel?.name || assignment.level} completion has been sent to the administrator. You will be notified when access is decided.`,
            meta: 'Awaiting administrator approval',
          }
  const DecisionIcon = decision.icon

  return (
    <div className="student-page test-status">
      <Link to="/student/tests" className="student-back-link">
        <ArrowLeft size={14} /> Back to my tests
      </Link>

      <header className="test-status__head">
        <div>
          <span className="test-status__kicker"><CheckCircle2 size={13} /> Completed assessment</span>
          <h1>{assignment.title}</h1>
          <p>{formatLevelSubject(assignment.level, assignment.subject)} · {assignment.mode === 'practical' ? 'Practical lab' : 'MCQ'}</p>
        </div>
        <span className="test-status__done"><CheckCircle2 size={15} /> Done</span>
      </header>

      <div className="test-status__grid">
        <section className="test-status__timeline">
          <div className="test-status__section-head">
            <span className="eyebrow">What happens next</span>
            <h2>Assessment timeline</h2>
          </div>

          <ol className="test-status__steps">
            <li className="is-done">
              <span className="test-status__marker"><Check size={14} /></span>
              <div className="test-status__step-copy">
                <strong>Submitted</strong>
                <p>Your answers were saved securely and the attempt was closed.</p>
                {submittedAt && <small><CalendarClock size={12} /> {submittedAt}</small>}
              </div>
            </li>
            <li className={reviewFinished ? 'is-done' : 'is-done is-current'}>
              <span className="test-status__marker"><Send size={14} /></span>
              <div className="test-status__step-copy">
                <strong>Sent for review</strong>
                <p>
                  {reviewFinished
                    ? 'Faculty have reviewed this attempt.'
                    : 'Your attempt is with faculty. They check the result and any integrity signals before deciding progression.'}
                </p>
                <small><Clock3 size={12} /> {reviewFinished ? 'Review complete' : 'Faculty review in progress'}</small>
              </div>
            </li>
            <li className={`is-${decision.tone}`}>
              <span className="test-status__marker"><DecisionIcon size={14} /></span>
              <div className="test-status__step-copy">
                <strong>{decision.title}</strong>
                <p>{decision.copy}</p>
                <small>
                  {decision.tone === 'done' ? <BadgeCheck size={12} /> : decision.tone === 'rejected' ? <X size={12} /> : <Clock3 size={12} />}
                  {decision.meta}
                </small>
              </div>
            </li>
          </ol>

          <div className="test-status__note">
            <ShieldCheck size={15} />
            <p>Scores, rankings and result details stay with faculty. Your portal shows completion and access status only.</p>
          </div>
        </section>

        <aside className="test-status__side">
          <section className="test-status__summary">
            <div className="test-status__section-head">
              <span className="eyebrow">Attempt record</span>
              <h2>Test details</h2>
            </div>
            <dl>
              <div><dt><FileText size={13} /> Level</dt><dd>{assignment.level}</dd></div>
              <div><dt><ListChecks size={13} /> Questions</dt><dd>{assignment.questions}</dd></div>
              <div><dt><Timer size={13} /> Duration</dt><dd>{assignment.duration} minutes</dd></div>
              <div><dt><Target size={13} /> Total marks</dt><dd>{assignment.marks}</dd></div>
              <div><dt><CalendarClock size={13} /> Submitted</dt><dd>{submittedAt || 'Recorded'}</dd></div>
            </dl>
          </section>

          <section className="test-status__next">
            <span className="test-status__next-icon"><BadgeCheck size={18} /></span>
            <div>
              <span>Current access</span>
              <strong>{currentLevel?.name || assignment.level}</strong>
              <p>
                {decision.tone === 'done'
                  ? 'Your next level is open. New assessments will appear on My tests.'
                  : decision.tone === 'rejected'
                    ? 'Your current level remains active. Contact faculty if you need help with the next attempt.'
                    : 'The next level unlocks only after faculty approve this completion.'}
              </p>
            </div>
          </section>

          <div className="test-status__actions">
            <Link to="/student/tests" className="btn btn--primary btn--block">
              My tests <ArrowRight size={14} />
            </Link>
            <Link to="/student" className="btn btn--outline btn--block">
              Back to home
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
