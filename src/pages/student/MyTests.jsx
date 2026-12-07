import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock3,
  GraduationCap,
  ListChecks,
  Play,
  ShieldCheck,
  Target,
  Timer,
} from 'lucide-react'
import { Badge, EmptyState, LoadingState } from '../../components/ui'
import { useLevelAssignments } from '../../hooks/useLevelAssignments'

const filters = [
  { id: 'all', label: 'All tests' },
  { id: 'In progress', label: 'In progress' },
  { id: 'Not started', label: 'Upcoming' },
  { id: 'Completed', label: 'Completed' },
]

export default function MyTests() {
  const { assignments, currentLevel, loading, error } = useLevelAssignments()
  const [filter, setFilter] = useState('all')
  const visible = useMemo(
    () => (filter === 'all' ? assignments : assignments.filter((item) => item.status === filter)),
    [assignments, filter],
  )
  const levelName = currentLevel?.name || 'your current level'

  return (
    <div className="stu-page">
      <header className="stu-page__head">
        <div>
          <span className="stu-page__eyebrow">Assessment queue</span>
          <h1>My tests</h1>
          <p>Every assessment for your current and completed levels appears here. Faculty approval still controls progression to the next level.</p>
        </div>
        <span className="stu-level-chip">
          <GraduationCap size={14} />
          {currentLevel?.name || 'Level loading'}
        </span>
      </header>

      <div className="stu-toolbar">
        <div className="stu-tabs" role="tablist" aria-label="Filter tests">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              className={filter === item.id ? 'is-active' : ''}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
              <span>{item.id === 'all' ? assignments.length : assignments.filter((a) => a.status === item.id).length}</span>
            </button>
          ))}
        </div>
        <span className="stu-toolbar__note"><Clock3 size={12} /> All times in IST</span>
      </div>

      {loading && !assignments.length ? (
        <div className="stu-panel">
          <LoadingState label="Loading your level assessments…" rows={3} />
        </div>
      ) : error ? (
        <div className="stu-panel stu-note">
          <ShieldCheck size={15} />
          <p>{error}</p>
          <Link to="/student">Back to home</Link>
        </div>
      ) : (
        <div className="stu-panel stu-test-list">
          {visible.map((assignment) => (
            <article className="stu-test-row" key={assignment.id}>
              <span className={`stu-test-row__icon ${assignment.urgent ? 'is-urgent' : ''}`}>
                {assignment.status === 'In progress' ? (
                  <Play size={18} />
                ) : assignment.status === 'Completed' ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <ListChecks size={18} />
                )}
              </span>
              <div className="stu-test-row__copy">
                <div className="stu-test-row__top">
                  <span>{assignment.level} · {assignment.subject} · {assignment.mode === 'practical' ? 'Practical lab' : 'MCQ'}</span>
                  <Badge tone={assignment.status === 'In progress' ? 'warning' : 'neutral'} dot>
                    {assignment.status}
                  </Badge>
                </div>
                <h2>{assignment.title}</h2>
                <div className="stu-test-row__meta">
                  <span><ListChecks size={11} /> {assignment.questions} questions</span>
                  <span><Timer size={11} /> {assignment.duration} min</span>
                  <span><Target size={11} /> {assignment.marks} marks</span>
                  <span className={assignment.urgent ? 'is-urgent' : ''}><CalendarClock size={11} /> {assignment.due}</span>
                </div>
              </div>
              <div className="stu-test-row__side">
                <span className="stu-test-row__starts">
                  {assignment.status === 'Completed'
                    ? assignment.submitted
                      ? 'Submitted for review'
                      : 'Level completed'
                    : assignment.starts}
                </span>
                {assignment.status === 'Completed' ? (
                  <Link
                    to={`/student/tests/${assignment.testId}/status`}
                    className="stu-test-row__done"
                    aria-label={`Open the completion timeline for ${assignment.title}`}
                  >
                    <CheckCircle2 size={13} /> Done <ChevronRight size={12} />
                  </Link>
                ) : (
                  <Link
                    to={`/student/instructions/${assignment.testId}`}
                    className={`btn ${assignment.status === 'In progress' ? 'btn--accent' : 'btn--outline'} btn--sm`}
                  >
                    {assignment.status === 'In progress' ? 'Resume' : 'View test'} <ChevronRight size={13} />
                  </Link>
                )}
              </div>
            </article>
          ))}

          {!visible.length && (
            <EmptyState
              icon={CheckCircle2}
              title={filter === 'Completed' ? 'Nothing completed yet' : 'No assessments assigned yet'}
              description={
                filter === 'Completed'
                  ? 'Completed levels and submitted papers will be listed here.'
                  : `New tests and activities appear here as soon as faculty publish them for you or ${levelName}.`
              }
              action={<Link to="/student" className="btn btn--outline btn--sm">Back to home</Link>}
            />
          )}
        </div>
      )}

      <div className="stu-note">
        <CalendarClock size={15} />
        <p>Need an extension or missed a window? Contact your institute before the deadline — your faculty controls the schedule.</p>
        <Link to="/student/account">Account <ArrowRight size={12} /></Link>
      </div>
    </div>
  )
}
