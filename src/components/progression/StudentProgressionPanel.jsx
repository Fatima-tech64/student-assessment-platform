import { useMemo, useState } from 'react'
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  GraduationCap,
  LockKeyhole,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useStudentProgression } from '../../hooks/useStudentProgression'
import { LoadingState, StatusBadge } from '../ui'

const statusTone = {
  Completed: 'success',
  Unlocked: 'info',
  'Awaiting Approval': 'warning',
  Rejected: 'danger',
  Locked: 'neutral',
}

const statusIcon = {
  Completed: CheckCircle2,
  Unlocked: ShieldCheck,
  'Awaiting Approval': Clock3,
  Rejected: X,
  Locked: LockKeyhole,
}

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

export default function StudentProgressionPanel() {
  const { progression, loading, error } = useStudentProgression()
  const [historyOpen, setHistoryOpen] = useState(false)

  const pendingRequest = useMemo(
    () => progression?.requests?.find((request) => request.status === 'Pending') || null,
    [progression],
  )
  const rejection = useMemo(
    () => progression?.requests?.find((request) => request.status === 'Rejected') || null,
    [progression],
  )

  if (loading) {
    return (
      <section className="student-progression student-progression--loading">
        <LoadingState label="Loading learning progress…" rows={2} />
      </section>
    )
  }

  if (error || !progression) {
    return (
      <section className="student-progression student-progression--error">
        <ShieldCheck size={18} />
        <div>
          <strong>Learning progress is unavailable</strong>
          <p>{error || 'Please refresh the page to try again.'}</p>
        </div>
      </section>
    )
  }

  const { currentLevel, levels } = progression

  return (
    <section className="student-progression">
      <div className="student-progression__head">
        <div>
          <span className="student-progression__kicker"><GraduationCap size={13} /> My learning progress</span>
          <h2>Level progression</h2>
          <p>Complete your current level, wait for faculty review, then the next level will unlock.</p>
        </div>
        <div className="student-progression__current">
          <span>Current access</span>
          <strong>{currentLevel?.name || '—'}</strong>
        </div>
      </div>

      {pendingRequest && (
        <div className="student-progression__notice is-pending">
          <Clock3 size={17} />
          <div>
            <strong>{pendingRequest.requestedLevel.name} is awaiting administrator approval</strong>
            <span>Your {pendingRequest.completedLevel.name} completion was recorded on {formatDate(pendingRequest.completionDate)}. The next level stays locked until faculty review.</span>
          </div>
          <StatusBadge tone="warning" dot>Pending</StatusBadge>
        </div>
      )}

      {rejection && (
        <div className="student-progression__notice is-rejected">
          <X size={17} />
          <div>
            <strong>{rejection.requestedLevel.name} access was not granted</strong>
            <span>{rejection.rejectionReason || 'Please contact the assessment desk for more information.'}</span>
          </div>
          <StatusBadge tone="danger" dot>Rejected</StatusBadge>
        </div>
      )}

      <div className="student-progression__track">
        {levels.map((level, index) => {
          const Icon = statusIcon[level.status] || LockKeyhole
          const isLast = index === levels.length - 1
          return (
            <div className={`student-progress-step is-${level.status.toLowerCase().replace(/\s+/g, '-')}`} key={level.id}>
              <div className="student-progress-step__marker">
                <span>{level.order}</span>
                <i><Icon size={14} /></i>
              </div>
              <div className="student-progress-step__copy">
                <strong>{level.name}</strong>
                <StatusBadge tone={statusTone[level.status] || 'neutral'} dot>{level.status}</StatusBadge>
                {level.status === 'Completed' && (
                  <small>Completed on {formatDate(level.completedAt)}</small>
                )}
                {level.status === 'Awaiting Approval' && <small>Submitted for faculty review</small>}
                {level.status === 'Unlocked' && <small>You can access this level</small>}
                {level.status === 'Locked' && <small>Complete the previous level and wait for approval</small>}
                {level.status === 'Rejected' && <small>{level.rejectionReason || 'Review the feedback before trying again'}</small>}
              </div>
              {!isLast && <span className="student-progress-step__line" aria-hidden="true" />}
            </div>
          )
        })}
      </div>

      <div className="student-progression__foot">
        <span><BadgeCheck size={14} /> Only an administrator can unlock the next level</span>
        <button type="button" className="student-progression__history-toggle" onClick={() => setHistoryOpen((open) => !open)} aria-expanded={historyOpen}>
          {historyOpen ? 'Hide' : 'View'} progression history <ChevronRight size={14} className={historyOpen ? 'is-open' : ''} />
        </button>
      </div>

      {historyOpen && (
        <div className="student-progression__history">
          {progression.requests.length === 0 ? (
            <p>No level requests have been submitted yet.</p>
          ) : (
            progression.requests.map((request) => (
              <div className="student-progression__history-row" key={request.id}>
                <span className="student-progression__history-icon">
                  {request.status === 'Approved' ? <Check size={14} /> : request.status === 'Rejected' ? <X size={14} /> : <Clock3 size={14} />}
                </span>
                <div>
                  <strong>{request.completedLevel.name} → {request.requestedLevel.name}</strong>
                  <small>{request.assessment.name} · {formatDate(request.createdAt)}</small>
                  {request.rejectionReason && <p>{request.rejectionReason}</p>}
                </div>
                <StatusBadge tone={statusTone[request.status] || 'neutral'} dot>{request.status}</StatusBadge>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  )
}
