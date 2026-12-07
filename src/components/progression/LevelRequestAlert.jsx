import { Link } from 'react-router-dom'
import { ArrowRight, BadgeCheck, Clock3 } from 'lucide-react'
import { useLevelRequestQueue } from '../../hooks/useLevelRequestQueue'

export default function LevelRequestAlert() {
  const { requests, counts } = useLevelRequestQueue(3)
  const latest = requests[0]

  if (!latest) return null

  return (
    <section className="level-request-alert" aria-label="Pending level access request">
      <span className="level-request-alert__icon"><BadgeCheck size={20} /></span>
      <div className="level-request-alert__copy">
        <span className="level-request-alert__kicker">
          <Clock3 size={12} /> Level access request · {counts.pending || requests.length} pending
        </span>
        <strong>
          {latest.studentName} completed {latest.completedLevel?.name} and requested {latest.requestedLevel?.name} access.
        </strong>
        <p>
          {latest.percentage}% in {latest.assessment?.name || 'the level assessment'} · review the result before granting the next level.
        </p>
      </div>
      <Link to="/admin/level-requests" className="level-request-alert__action">
        Review request <ArrowRight size={14} />
      </Link>
    </section>
  )
}
