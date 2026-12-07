import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Clock3,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { api } from '../../lib/api'
import {
  approveDemoLevelRequest,
  getDemoLevelRequest,
  listDemoLevelRequests,
  rejectDemoLevelRequest,
  syncDemoProgressionFromSubmissions,
} from '../../lib/levelProgressionDemo'
import { Avatar, Drawer, EmptyState, LoadingState, Modal, StatusBadge, Table } from '../ui'

const STATUS_TABS = [
  { id: 'all', label: 'All requests', countKey: 'all' },
  { id: 'pending', label: 'Pending', countKey: 'pending' },
  { id: 'approved', label: 'Approved', countKey: 'approved' },
  { id: 'rejected', label: 'Rejected', countKey: 'rejected' },
]

const statusTone = { Pending: 'warning', Approved: 'success', Rejected: 'danger' }

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const emailLabel = (status) => {
  if (!status) return 'Not attempted'
  return {
    sent: 'Delivered',
    failed: 'Failed',
    skipped: 'Skipped',
    not_configured: 'SMTP not configured',
    pending: 'Pending',
  }[status] || status
}

export default function LevelRequestsPanel({ compact = false, limit }) {
  const { session, toast, addStudentNotification, submissions, tests } = useApp()
  const isDemo = Boolean(session?.demo)
  const pageLimit = limit || (compact ? 4 : 50)
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [requests, setRequests] = useState([])
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detailId, setDetailId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (isDemo) {
        // Make sure a completed current-level paper reaches the queue even if
        // it was submitted before the student opened their progression view.
        syncDemoProgressionFromSubmissions({ submissions, tests })
        const data = listDemoLevelRequests({ status, q: query, limit: pageLimit })
        setRequests(data.requests)
        setCounts(data.counts)
      } else {
        const params = new URLSearchParams({ status, limit: String(pageLimit) })
        if (query.trim()) params.set('q', query.trim())
        const data = await api.adminLevelRequests(params.toString())
        setRequests(data.requests || [])
        setCounts(data.counts || { all: 0, pending: 0, approved: 0, rejected: 0 })
      }
    } catch (loadError) {
      setError(loadError?.message || 'Level progression requests could not be loaded.')
      setRequests([])
    } finally {
      setLoading(false)
    }
  }, [isDemo, pageLimit, query, status, submissions, tests])

  useEffect(() => {
    const timer = window.setTimeout(load, query ? 280 : 0)
    return () => window.clearTimeout(timer)
  }, [load, query])

  const openDetail = async (id) => {
    setDetailId(id)
    setDetail(null)
    setDetailLoading(true)
    try {
      if (isDemo) setDetail(getDemoLevelRequest(id))
      else setDetail(await api.adminLevelRequest(id))
    } catch (detailError) {
      toast('Request unavailable', 'error', detailError?.message || 'The request could not be loaded.')
      setDetailId(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const closeDetail = () => {
    setDetailId(null)
    setDetail(null)
    setConfirm(null)
    setRejectReason('')
  }

  const runAction = async () => {
    if (!confirm?.request) return
    setActionLoading(true)
    try {
      let updated
      if (confirm.type === 'approve') {
        updated = isDemo
          ? approveDemoLevelRequest(confirm.request.id)
          : await api.approveLevelRequest(confirm.request.id)
        addStudentNotification({
          title: `${confirm.request.requestedLevel.name} unlocked`,
          body: `Faculty approved your ${confirm.request.completedLevel.name} completion. You can now access ${confirm.request.requestedLevel.name} assessments.`,
          type: 'level',
          studentIds: [confirm.request.studentId],
          level: confirm.request.requestedLevel.name,
          actor: session?.name || 'Faculty',
        })
        toast('Access granted', 'success', `${confirm.request.requestedLevel.name} has been unlocked for ${confirm.request.studentName}.`)
      } else {
        if (rejectReason.trim().length < 3) {
          toast('Reason required', 'warning', 'Add a short reason before rejecting this request.')
          setActionLoading(false)
          return
        }
        updated = isDemo
          ? rejectDemoLevelRequest(confirm.request.id, rejectReason)
          : await api.rejectLevelRequest(confirm.request.id, rejectReason)
        addStudentNotification({
          title: `${confirm.request.requestedLevel.name} request reviewed`,
          body: `Faculty reviewed your request to unlock ${confirm.request.requestedLevel.name}. Your current access remains ${confirm.request.completedLevel.name}. Check your learning progress for feedback.`,
          type: 'warning',
          studentIds: [confirm.request.studentId],
          level: confirm.request.completedLevel.name,
          actor: session?.name || 'Faculty',
        })
        toast('Request rejected', 'info', 'The next level remains locked and the student has been notified.')
      }
      setConfirm(null)
      setRejectReason('')
      setDetail(updated)
      await load()
    } catch (actionError) {
      toast('Action could not be completed', 'error', actionError?.message || 'Please try again.')
    } finally {
      setActionLoading(false)
    }
  }

  const selected = useMemo(() => requests.find((request) => request.id === confirm?.request?.id) || null, [confirm, requests])
  const activeTab = STATUS_TABS.find((tab) => tab.id === status) || STATUS_TABS[0]

  return (
    <section className={`progression-panel ${compact ? 'is-compact' : ''}`}>
      <div className="progression-panel__head">
        <div>
          <span className="progression-kicker"><BadgeCheck size={14} /> Level progression</span>
          <h2>Level progression requests</h2>
          <p>Review successful level completions and grant the next level manually. Nothing unlocks automatically.</p>
        </div>
        <div className="progression-panel__actions">
          <span className="progression-open"><i /> {counts.pending || 0} pending</span>
          <button type="button" className="progression-refresh" onClick={load} aria-label="Refresh level requests" disabled={loading}>
            <RefreshCw size={15} className={loading ? 'is-spinning' : ''} />
          </button>
          {compact && (
            <Link to="/admin/level-requests" className="progression-view-all">
              View all <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </div>

      <div className="progression-toolbar">
        <div className="progression-tabs" role="tablist" aria-label="Filter level requests">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={status === tab.id}
              className={status === tab.id ? 'is-active' : ''}
              onClick={() => setStatus(tab.id)}
            >
              {tab.label}
              <span>{counts[tab.countKey] || 0}</span>
            </button>
          ))}
        </div>
        <label className="progression-search">
          <Search size={15} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search student or level…"
            aria-label="Search level progression requests"
          />
        </label>
      </div>

      {error ? (
        <div className="progression-error">
          <ShieldCheck size={18} />
          <div>
            <strong>Requests are unavailable</strong>
            <span>{error}</span>
          </div>
          <button type="button" onClick={load}>Try again</button>
        </div>
      ) : loading ? (
        <LoadingState label="Loading level progression requests…" rows={3} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={BadgeCheck}
          title={activeTab.id === 'all' ? 'No progression requests yet' : `No ${activeTab.label.toLowerCase()}`}
          description="When a student passes a configured level, the completion request will appear here for manual review."
        />
      ) : (
        <div className="progression-table-wrap">
          <Table tableClassName="mobile-stack-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Email</th>
                <th>Completed</th>
                <th>Score</th>
                <th>Requested</th>
                <th>Request date</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <td className="mobile-stack-table__primary">
                    <div className="progression-student">
                      <Avatar name={request.studentName} initials={request.student?.initials || ''} color="#013F48" size="sm" />
                      <div>
                        <strong>{request.studentName}</strong>
                        <small>{request.studentId || '—'}</small>
                      </div>
                    </div>
                  </td>
                  <td className="mobile-stack-table__primary" data-label="Email"><span className="progression-email">{request.studentEmail}</span></td>
                  <td data-label="Completed">
                    <span className="progression-level">{request.completedLevel.name}</span>
                    <small className="progression-sub">Assessment completed</small>
                  </td>
                  <td data-label="Score"><strong className="progression-score">{request.percentage}%</strong><small className="progression-sub">{request.score}/{request.totalMarks}</small></td>
                  <td data-label="Requested"><span className="progression-level">{request.requestedLevel.name}</span></td>
                  <td data-label="Request date"><span className="progression-date">{formatDate(request.createdAt)}</span></td>
                  <td data-label="Status"><StatusBadge tone={statusTone[request.status] || 'neutral'} dot>{request.status}</StatusBadge></td>
                  <td className="mobile-stack-table__actions">
                    <button type="button" className="progression-review" onClick={() => openDetail(request.id)}>
                      {request.status === 'Pending' ? 'Review' : 'View'} <ArrowRight size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}

      <Drawer
        open={Boolean(detailId)}
        onClose={closeDetail}
        title="Level progression request"
        subtitle={detail ? `${detail.studentName} · ${detail.completedLevel.name} → ${detail.requestedLevel.name}` : 'Loading request details…'}
        width="620px"
        footer={
          detail ? (
            <div className="progression-drawer__footer">
              {detail.status === 'Pending' ? (
                <>
                  <button type="button" className="progression-detail-link" onClick={() => setConfirm({ type: 'view', request: detail })}>
                    <UserRound size={14} /> View student details
                  </button>
                  <div className="progression-drawer__actions">
                    <button type="button" className="btn btn--outline" onClick={() => setConfirm({ type: 'reject', request: detail })}>
                      <X size={14} /> Reject request
                    </button>
                    <button type="button" className="btn btn--primary" onClick={() => setConfirm({ type: 'approve', request: detail })}>
                      <Check size={15} /> Approve &amp; grant access
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className={`progression-reviewed-note is-${detail.status.toLowerCase()}`}>
                    {detail.status === 'Approved' ? <Check size={14} /> : <X size={14} />}
                    {detail.status} {detail.reviewedAt ? `on ${formatDate(detail.reviewedAt)}` : ''}
                  </span>
                  <button type="button" className="btn btn--outline" onClick={closeDetail}>Close</button>
                </>
              )}
            </div>
          ) : null
        }
      >
        {detailLoading ? (
          <LoadingState label="Loading request details…" rows={4} />
        ) : detail ? (
          <div className="progression-detail">
            <div className="progression-detail__banner">
              <div>
                <span className="progression-kicker"><BadgeCheck size={13} /> Request {detail.id}</span>
                <h3>{detail.completedLevel.name} completed · {detail.requestedLevel.name} requested</h3>
                <p>{detail.assessment.name}</p>
              </div>
              <StatusBadge tone={statusTone[detail.status] || 'neutral'} dot>{detail.status}</StatusBadge>
            </div>

            <section className="progression-detail__section">
              <h4>Student details</h4>
              <div className="progression-detail__grid">
                <div><span>Name</span><strong>{detail.studentName}</strong></div>
                <div><span>Student ID</span><strong>{detail.studentId || '—'}</strong></div>
                <div><span>Email</span><strong>{detail.studentEmail}</strong></div>
                <div><span>Course</span><strong>{detail.studentProfile?.course || '—'}</strong></div>
                <div><span>Level</span><strong>{detail.studentProfile?.batch || '—'}</strong></div>
                <div><span>Phone</span><strong>{detail.studentProfile?.phone || '—'}</strong></div>
              </div>
            </section>

            <section className="progression-detail__section">
              <h4>Completion</h4>
              <div className="progression-detail__grid">
                <div><span>Completed level</span><strong>{detail.completedLevel.name}</strong></div>
                <div><span>Requested level</span><strong>{detail.requestedLevel.name}</strong></div>
                <div><span>Assessment</span><strong>{detail.assessment.name}</strong></div>
                <div><span>Score</span><strong>{detail.score} / {detail.totalMarks} ({detail.percentage}%)</strong></div>
                <div><span>Completed at</span><strong>{formatDate(detail.completionDate)}</strong></div>
                <div><span>Current status</span><strong>{detail.completionStatus}</strong></div>
              </div>
            </section>

            {detail.result && (
              <section className="progression-detail__section">
                <h4>Assessment results</h4>
                <div className="progression-result-summary">
                  <div><strong>{detail.result.percentage}%</strong><span>Score</span></div>
                  <div><strong>{detail.result.correctCount}</strong><span>Correct</span></div>
                  <div><strong>{detail.result.wrongCount}</strong><span>Incorrect</span></div>
                  <div><strong>{detail.result.passed ? 'Pass' : 'Not passed'}</strong><span>Result</span></div>
                </div>
                {detail.result.breakdown?.length > 0 && (
                  <div className="progression-breakdown">
                    {detail.result.breakdown.map((item, index) => (
                      <div key={item.questionId}>
                        <span>{String(index + 1).padStart(2, '0')}</span>
                        <p>{item.text}</p>
                        <strong>{item.marksAwarded}/{item.marks}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {detail.rejectionReason && (
              <section className="progression-detail__section is-rejection">
                <h4><X size={14} /> Rejection reason</h4>
                <p>{detail.rejectionReason}</p>
              </section>
            )}

            <section className="progression-detail__section">
              <h4>Notifications</h4>
              <div className="progression-notifications">
                <span><Mail size={13} /> Administrator email <em>{emailLabel(detail.notifications?.admin?.status)}</em></span>
                <span><Mail size={13} /> Student email <em>{emailLabel(detail.notifications?.student?.status)}</em></span>
              </div>
            </section>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(confirm)}
        onClose={() => {
          setConfirm(null)
          setRejectReason('')
        }}
        title={confirm?.type === 'approve' ? 'Grant the next level?' : confirm?.type === 'reject' ? 'Reject this request?' : 'Student details'}
        subtitle={selected ? `${selected.studentName} · ${selected.completedLevel.name} → ${selected.requestedLevel.name}` : ''}
        width="500px"
        footer={
          confirm?.type === 'approve' ? (
            <div className="progression-modal-actions">
              <button type="button" className="btn btn--outline" onClick={() => setConfirm(null)} disabled={actionLoading}>Cancel</button>
              <button type="button" className="btn btn--primary" onClick={runAction} disabled={actionLoading}>
                {actionLoading ? 'Granting access…' : 'Approve & grant access'}
              </button>
            </div>
          ) : confirm?.type === 'reject' ? (
            <div className="progression-modal-actions">
              <button type="button" className="btn btn--outline" onClick={() => setConfirm(null)} disabled={actionLoading}>Cancel</button>
              <button type="button" className="btn btn--danger" onClick={runAction} disabled={actionLoading}>
                {actionLoading ? 'Rejecting…' : 'Reject request'}
              </button>
            </div>
          ) : (
            <Link className="btn btn--outline" to={`/admin/students?student=${encodeURIComponent(selected?.studentId || '')}`} onClick={() => setConfirm(null)}>
              <UserRound size={14} /> Open student directory
            </Link>
          )
        }
      >
        {confirm?.type === 'approve' ? (
          <div className="progression-confirm">
            <p>Approving this request will unlock <strong>{selected?.requestedLevel.name}</strong> for <strong>{selected?.studentName}</strong> after server-side completion verification.</p>
            <div className="progression-confirm__facts">
              <span><ShieldCheck size={13} /> Completion verified from the scored result</span>
              <span><Clock3 size={13} /> {formatDate(selected?.completionDate)}</span>
              <span><BadgeCheck size={13} /> {selected?.score}/{selected?.totalMarks} ({selected?.percentage}%)</span>
            </div>
            <p className="progression-confirm__note">The student will receive an email when SMTP notifications are configured.</p>
          </div>
        ) : confirm?.type === 'reject' ? (
          <div className="progression-confirm">
            <p>The next level will stay locked. Add a clear reason for the student and the audit trail.</p>
            <label className="progression-reason">
              <span>Rejection reason <em>*</em></span>
              <textarea
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder="Explain what the student needs to do before requesting access again."
                rows={4}
                maxLength={1000}
              />
            </label>
          </div>
        ) : (
          <div className="progression-confirm">
            <p>The full student, assessment and result details are already visible in the request drawer. Open the student directory for the institute-wide record.</p>
          </div>
        )}
      </Modal>
    </section>
  )
}
