import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CircleDot,
  Clock3,
  Copy,
  Download,
  Eye,
  FileBarChart,
  FileText,
  Flag,
  Layers3,
  ListChecks,
  Maximize2,
  MonitorCheck,
  PenLine,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  ToggleLeft,
  Trophy,
  Trash2,
  Users,
} from 'lucide-react'
import {
  Avatar,
  EmptyState,
  Modal,
  PageHeader,
  ProgressBar,
  StatusBadge,
  Tabs,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { integrityEvents, results } from '../../data/mockData'
import { downloadCSV, timeAgo } from '../../lib/utils'
import { releaseResultsForTest } from '../../lib/resultRelease'
import { formatLevelSubject } from '../../lib/levels'

const typeIcons = {
  'Single choice': CircleDot,
  'Multiple select': ListChecks,
  'True / false': ToggleLeft,
  'Short answer': PenLine,
}

const statusOrder = ['Draft', 'Scheduled', 'Live', 'Completed']

export default function TestDetail() {
  const { testId } = useParams()
  const { tests, questions, batches, toast, activity, liveAttempts, submissions, logActivity, session, addTest, updateTest, deleteTest, addStudentNotification } = useApp()
  const navigate = useNavigate()
  const [tab, setTab] = useState('overview')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const test = tests.find((item) => item.id === testId)

  const testQuestions = useMemo(() => {
    if (!test) return []
    if (test.questionIds?.length) {
      return test.questionIds.map((id) => questions.find((question) => question.id === id)).filter(Boolean)
    }
    return questions
      .filter((question) => test.subject === 'Mixed' || question.subject === test.subject)
      .slice(0, Math.min(test.questions, 6))
  }, [test, questions])

  const testResults = useMemo(() => {
    if (!test) return []
    const liveResults = submissions.filter((result) => result.testId === test.id)
    const seededResults = results.filter(
      (result) => result.testId === test.id || (!result.testId && result.test === test.title),
    )
    return [...liveResults, ...seededResults]
  }, [test, submissions])

  const liveWriters = useMemo(
    () => (test ? liveAttempts.filter((attempt) => attempt.testId === test.id) : []),
    [liveAttempts, test],
  )

  const testEvents = useMemo(() => {
    if (!test) return []
    const liveEvents = activity
      .filter((event) => event.type === 'integrity' && event.testId === test.id)
      .map((event) => ({
        id: event.id,
        severity: 'warning',
        event: event.title,
        student: event.actor,
        time: timeAgo(event.createdAt),
        detail: event.detail,
        action: 'Review',
      }))
    const seededEvents = integrityEvents.filter(
      (event) => event.testId === test.id || (!event.testId && event.test === test.title),
    )
    return [...liveEvents, ...seededEvents]
  }, [test, activity])

  if (!test) {
    return (
      <div className="page">
        <EmptyState
          icon={FileText}
          title="Test not found"
          description="This test may have been archived or the link is out of date."
          action={<Link to="/admin/tests" className="btn btn--primary btn--sm">Back to tests</Link>}
        />
      </div>
    )
  }

  const currentStatusIndex = Math.max(0, statusOrder.indexOf(test.status))
  const liveSubmissions = testResults.filter((result) => result.live)
  const submittedCount = Math.min(test.assigned || 0, (test.attempted || 0) + liveSubmissions.length)
  const completion = test.assigned ? Math.round((submittedCount / test.assigned) * 100) : 0
  const assignedBatches = batches.filter((batch) => test.batches?.includes(batch.name))

  const duplicateTest = () => {
    const copy = addTest({
      ...test,
      id: `T-${Math.floor(210 + Math.random() * 90)}`,
      title: `${test.title} (copy)`,
      status: 'Draft',
      archived: false,
      archivedAt: null,
      attempted: 0,
      avgScore: 0,
      passRate: 0,
      assigned: 0,
      batches: [],
      studentIds: [],
      startDate: '—',
      startTime: '—',
      endDate: '—',
      endTime: '—',
      updated: 'Just now',
    })
    toast('Test duplicated', 'success', 'A new draft was created with the same question set. Edit and publish when ready.')
    navigate(`/admin/tests/${copy.id}/edit`)
  }

  const unpublishRecord = () => {
    if (test.status === 'Live') {
      toast('Live test cannot be unpublished', 'warning', 'Wait for the live window to close before moving this test back to draft.')
      return
    }
    updateTest(test.id, {
      status: 'Draft',
      startDate: '—',
      startTime: '—',
      endDate: '—',
      endTime: '—',
      assigned: 0,
      updated: 'Just now',
    })
    if ((test.batches || []).length || (test.studentIds || []).length) {
      addStudentNotification({
        title: 'Assessment withdrawn',
        body: `${test.title} is no longer available. Contact faculty if you have questions about this change.`,
        type: 'warning',
        batches: test.batches || [],
        studentIds: test.studentIds || [],
        level: test.level,
        testId: test.id,
        testTitle: test.title,
      })
    }
    toast('Test moved to draft', 'success', `${test.title} is no longer published to students.`)
  }

  const releaseResults = () => {
    releaseResultsForTest(test.id, {
      actor: session?.name || 'Administrator',
      reason: 'Released from the test detail screen',
    })
    logActivity({
      type: 'release',
      title: `Results released · ${test.title}`,
      detail: `Visible to ${test.batches?.join(', ') || 'assigned students'} · ${testResults.length} attempt${testResults.length === 1 ? '' : 's'} included`,
      audience: 'student',
      role: 'admin',
      testId: test.id,
    })
    toast('Results released', 'success', `Students in ${test.batches?.join(', ') || 'this test'} can now see their scores.`)
  }

  const archiveRecord = () => {
    updateTest(test.id, { archived: true, archivedAt: new Date().toISOString() })
    if (test.status !== 'Draft' && ((test.batches || []).length || (test.studentIds || []).length)) {
      addStudentNotification({
        title: 'Assessment removed',
        body: `${test.title} has been removed from your assessment queue. Contact faculty if you need help.`,
        type: 'warning',
        batches: test.batches || [],
        studentIds: test.studentIds || [],
        level: test.level,
        testId: test.id,
        testTitle: test.title,
      })
    }
    setArchiveOpen(false)
    toast('Test archived', 'success', `${test.title} is now in Archived. Restore it any time from the Archived tab.`)
    navigate('/admin/tests')
  }

  const restoreRecord = () => {
    updateTest(test.id, { archived: false, archivedAt: null })
    if (test.status !== 'Draft' && ((test.batches || []).length || (test.studentIds || []).length)) {
      addStudentNotification({
        title: 'Assessment restored',
        body: `${test.title} is available again. Check My tests for the current window.`,
        type: 'assignment',
        batches: test.batches || [],
        studentIds: test.studentIds || [],
        level: test.level,
        testId: test.id,
        testTitle: test.title,
      })
    }
    toast('Test restored', 'success', `${test.title} is active again.`)
  }

  const deleteRecord = () => {
    deleteTest(test.id)
    setDeleteOpen(false)
    toast('Test deleted', 'success', `${test.title} was permanently deleted.`)
    navigate('/admin/tests')
  }

  const exportResults = () => {
    downloadCSV(`${test.id}-results.csv`, [
      ['Student', 'Student ID', 'Level', 'Score', 'Total', 'Percent', 'Status', 'Submitted', 'Submission type', 'Tab changes', 'Fullscreen exits'],
      ...(testResults.length ? testResults : results.slice(0, 5)).map((result) => [
        result.student,
        result.studentId,
        result.batch,
        result.score,
        result.total,
        result.percent,
        result.status,
        result.submittedAt,
        result.submissionType,
        result.integrity.tabSwitches,
        result.integrity.fullscreenExits,
      ]),
    ])
    toast('Results exported', 'success', 'CSV includes integrity counts but never answer keys.')
  }

  return (
    <div className="page test-detail-page">
      <div className="record-back">
        <Link to="/admin/tests"><ArrowLeft size={14} /> Tests</Link>
        <span>/</span>
        <span>{test.id}</span>
      </div>

      <PageHeader
        eyebrow={`${test.id} · ${formatLevelSubject(test.level, test.subject)}`}
        title={test.title}
        subtitle={test.course}
        actions={
          <>
            <Link to={`/admin/tests/${test.id}/edit`} className="btn btn--outline">
              <PenLine size={15} /> Edit test
            </Link>
            <button type="button" className="btn btn--outline" onClick={() => setPreviewOpen(true)}>
              <Eye size={15} /> Preview
            </button>
            <button type="button" className="btn btn--outline" onClick={duplicateTest}>
              <Copy size={15} /> Duplicate
            </button>
            {test.archived ? (
              <button type="button" className="btn btn--primary" onClick={restoreRecord}>
                <ArchiveRestore size={15} /> Restore test
              </button>
            ) : test.status === 'Completed' ? (
              <button type="button" className="btn btn--primary" onClick={releaseResults}>
                <Send size={15} /> Release results
              </button>
            ) : test.status === 'Draft' ? (
              <button type="button" className="btn btn--primary" onClick={() => navigate('/admin/tests/new')}>
                <Play size={15} /> Continue building
              </button>
            ) : (
              <button type="button" className="btn btn--primary" onClick={() => toast('Monitoring view', 'info', 'Live proctoring event stream is open on the security screen.')}>
                <ShieldCheck size={15} /> Monitor live
              </button>
            )}
          </>
        }
      />

      <div className="record-statusbar">
        {statusOrder.map((status, index) => (
          <div
            key={status}
            className={`record-statusbar__step ${index === currentStatusIndex ? 'is-current' : ''} ${index < currentStatusIndex ? 'is-done' : ''}`}
          >
            <span>{index < currentStatusIndex ? <Check size={11} /> : index + 1}</span>
            <strong>{status}</strong>
          </div>
        ))}
        <div className="record-statusbar__meta">
          <span className={`chip ${test.mode === 'practical' ? 'chip--navy' : 'chip--lime'}`}>
            {test.mode === 'practical' ? <MonitorCheck size={11} /> : <Maximize2 size={11} />}
            {test.mode === 'practical' ? 'Practical · own environment' : 'MCQ · full-screen'}
          </span>
          {test.archived && <span className="chip"><Archive size={11} /> Archived</span>}
          <StatusBadge status={test.status} />
          <span>Updated {test.updated}</span>
        </div>
      </div>

      <div className="record-grid">
        <div className="stack">
          <section className="card card--flush">
            <div className="record-tabs">
              <Tabs
                variant="underline"
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'overview', label: 'Overview' },
                  { id: 'questions', label: 'Questions', count: testQuestions.length || test.questions },
                  { id: 'integrity', label: 'Integrity', count: testEvents.length },
                  { id: 'results', label: 'Results', count: testResults.length },
                ]}
              />
            </div>

            {tab === 'overview' && (
              <div className="record-panel">
                <div className="record-info-grid">
                  <div><span>Subject</span><strong>{test.subject}</strong></div>
                  <div><span>Level</span><strong>{test.level}</strong></div>
                  <div><span>Questions</span><strong>{test.questions}</strong></div>
                  <div><span>Total marks</span><strong>{test.totalMarks}</strong></div>
                  <div><span>Duration</span><strong>{test.duration} minutes</strong></div>
                  <div><span>Pass percentage</span><strong>{test.passPercent}%</strong></div>
                  <div><span>Attempts allowed</span><strong>{test.attemptsAllowed}</strong></div>
                  <div><span>Created by</span><strong>{test.createdBy}</strong></div>
                </div>

                <div className="record-section">
                  <h3><CalendarClock size={15} /> Schedule &amp; audience</h3>
                  <div className="record-schedule">
                    <div>
                      <span>Opens</span>
                      <strong>{test.startDate} · {test.startTime}</strong>
                    </div>
                    <span className="record-schedule__arrow"><ArrowRight size={15} /></span>
                    <div>
                      <span>Closes</span>
                      <strong>{test.endDate} · {test.endTime}</strong>
                    </div>
                    <StatusBadge status={test.status} />
                  </div>
                  <div className="assigned-batches">
                    <span className="assigned-batches__label">Assigned to</span>
                    {assignedBatches.length ? assignedBatches.map((batch) => (
                      <span className="chip chip--navy" key={batch.id}><Users size={11} /> {batch.name}</span>
                    )) : (
                      <span className="chip">{test.batches?.join(', ') || 'Not assigned yet'}</span>
                    )}
                  </div>
                </div>

                <div className="record-section">
                  <h3><ShieldCheck size={15} /> Rules &amp; integrity</h3>
                  <div className="record-rule-grid">
                    <div><span>Navigation</span><strong>{test.navigation}</strong></div>
                    <div><span>Shuffle questions</span><strong>{test.shuffleQuestions ? 'Yes' : 'No'}</strong></div>
                    <div><span>Shuffle options</span><strong>{test.shuffleOptions ? 'Yes' : 'No'}</strong></div>
                    <div><span>Negative marking</span><strong>{test.negativeMarking ? 'Enabled' : 'Disabled'}</strong></div>
                    <div><span>Fullscreen limit</span><strong>{test.fullscreenLimit} exits</strong></div>
                    <div><span>Tab-change limit</span><strong>{test.tabLimit} changes</strong></div>
                    <div><span>Threshold action</span><strong>{test.integrityAction}</strong></div>
                    <div><span>Late submission</span><strong>{test.latePolicy}</strong></div>
                  </div>
                </div>

                <div className="record-section">
                  <h3><Trophy size={15} /> Result release</h3>
                  <div className="release-row">
                    <div className="release-row__icon"><Send size={16} /></div>
                    <div><strong>{test.releaseResults}</strong><p>Leaderboard: {test.showLeaderboard ? test.leaderboardRelease : 'disabled for this test'}.</p></div>
                    <button type="button" className="btn btn--outline btn--sm" onClick={releaseResults}>Release now</button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'questions' && (
              <div className="record-panel">
                <div className="record-panel__head">
                  <div><h3>Question set</h3><p>Answer keys are visible to administrators only. Attempts keep a fixed snapshot.</p></div>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => navigate(`/admin/tests/${test.id}/edit`)}>
                    <Layers3 size={14} /> Edit question set
                  </button>
                </div>
                <div className="detail-question-list">
                  {testQuestions.map((question, index) => {
                    const Icon = typeIcons[question.type] || CircleDot
                    return (
                      <div className="detail-question" key={question.id}>
                        <span className="detail-question__number">{index + 1}</span>
                        <span className={`type-icon type-icon--${question.type === 'Short answer' ? 'amber' : question.type === 'Multiple select' ? 'purple' : 'blue'}`}><Icon size={14} /></span>
                        <div className="detail-question__copy">
                          <strong>{question.text}</strong>
                          <small>{question.id} · {question.topic} · {question.level} · {question.type}</small>
                          <div className="detail-question__answer">
                            <span>Key:</span>
                            {question.correct?.length
                              ? question.correct.map((answer) => <em key={answer}>{question.options[answer] || '—'}</em>)
                              : <em>Manual evaluation</em>}
                          </div>
                        </div>
                        <span className="detail-question__marks">+{question.marks}<small>−{question.negative}</small></span>
                      </div>
                    )
                  })}
                </div>
                <div className="info-note">
                  <ShieldCheck size={14} />
                  <p>Correct answers, explanations and scoring rules stay server-side. Students receive them only when the release policy permits.</p>
                </div>
              </div>
            )}

            {tab === 'integrity' && (
              <div className="record-panel">
                <div className="record-panel__head">
                  <div><h3>Integrity policy &amp; events</h3><p>Browser signals are logged with timestamps and reviewed by authorised staff.</p></div>
                  <Link to="/admin/security" className="btn btn--outline btn--sm"><ShieldCheck size={14} /> Security centre</Link>
                </div>
                <div className="policy-strip">
                  <div><span>Fullscreen exits</span><strong>{test.fullscreenLimit} allowed</strong></div>
                  <div><span>Tab changes</span><strong>{test.tabLimit} allowed</strong></div>
                  <div><span>On exceeding</span><strong>{test.integrityAction}</strong></div>
                  <div><span>Event retention</span><strong>Reviewed &amp; audited</strong></div>
                </div>
                {testEvents.length ? (
                  <div className="detail-event-list">
                    {testEvents.map((event) => (
                      <div className="detail-event" key={event.id}>
                        <span className={`severity-dot severity-dot--${event.severity}`} />
                        <div><strong>{event.event}</strong><small>{event.student} · {event.time}</small><p>{event.detail}</p></div>
                        <span className="detail-event__action">{event.action}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={ShieldCheck} title="No integrity events" description="Events such as tab changes or fullscreen exits will appear here with timestamps." />
                )}
                <div className="info-note">
                  <Flag size={14} />
                  <p>Events are policy signals, not conclusive proof of misconduct. Do not use them as the sole basis for an academic decision.</p>
                </div>
              </div>
            )}

            {tab === 'results' && (
              <div className="record-panel">
                <div className="record-panel__head">
                  <div><h3>Attempts &amp; results</h3><p>{testResults.length || 'No'} attempts · {liveSubmissions.length} submitted live from a student account.</p></div>
                  <div className="toolbar">
                    <button type="button" className="btn btn--outline btn--sm" onClick={exportResults}><Download size={14} /> Export CSV</button>
                    <button type="button" className="btn btn--primary btn--sm" onClick={() => navigate('/admin/reports')}><FileBarChart size={14} /> Full reports</button>
                  </div>
                </div>
                {testResults.length ? (
                  <div className="table-wrap">
                    <table className="data-table mobile-stack-table">
                      <thead><tr><th>Student</th><th>Score</th><th>Duration</th><th>Integrity</th><th>Status</th></tr></thead>
                      <tbody>
                        {testResults.map((result) => (
                          <tr key={result.id}>
                            <td className="mobile-stack-table__primary"><div className="cell-identity"><Avatar name={result.student} initials={result.initials} color={result.color} size="xs" /><div><span className="cell-title">{result.student}</span><span className="cell-sub">{result.batch}</span></div></div></td>
                            <td data-label="Score"><span className="cell-score">{result.percent}% <small>{result.score}/{result.total}</small></span></td>
                            <td data-label="Duration">{result.duration}</td>
                            <td data-label="Integrity">{result.integrity.tabSwitches + result.integrity.fullscreenExits > 2 ? <StatusBadge status="Flagged" /> : <span className="chip chip--lime">Clean</span>}</td>
                            <td data-label="Status"><StatusBadge status={result.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState icon={FileBarChart} title="No attempts yet" description="Results appear when students submit this test and evaluation completes." />
                )}
              </div>
            )}
          </section>
        </div>

        <aside className="stack">
          <section className="card record-live-card">
            <div className="record-live-card__head">
              <div>
                <span className="eyebrow">{test.status === 'Live' ? 'Happening now' : 'Assignment progress'}</span>
                <h3>{test.status === 'Live' ? 'Live monitoring' : 'Completion'}</h3>
              </div>
              <span className={`record-live-card__pulse ${test.status === 'Live' ? 'is-live' : ''}`} />
            </div>
            <div className="record-live-card__score">
              <strong>{completion}%</strong>
              <span>{submittedCount} of {test.assigned} submitted</span>
            </div>
            <ProgressBar value={completion} color="#013F48" height={6} />
            {liveWriters.length > 0 && (
              <div className="record-live-writers">
                <div className="record-live-writers__head">
                  <span>Writing now</span>
                  <strong>{liveWriters.length} active</strong>
                </div>
                {liveWriters.map((attempt) => {
                  const progress = Math.round((attempt.answeredCount / Math.max(1, attempt.totalQuestions)) * 100)
                  return (
                    <div className="record-live-writer" key={attempt.id}>
                      <Avatar name={attempt.student} initials={attempt.initials} color="#013F48" size="xs" />
                      <div className="record-live-writer__copy">
                        <strong>{attempt.student}</strong>
                        <small>Q{attempt.currentQuestion} of {attempt.totalQuestions} · {attempt.answeredCount} answered</small>
                      </div>
                      <div className="record-live-writer__bar"><span style={{ width: `${progress}%` }} /></div>
                    </div>
                  )
                })}
              </div>
            )}
            <div className="record-live-stats">
              <div><span>Average</span><strong>{test.avgScore || '—'}{test.avgScore ? '%' : ''}</strong></div>
              <div><span>Pass rate</span><strong>{test.passRate || '—'}{test.passRate ? '%' : ''}</strong></div>
              <div><span>Flagged</span><strong>{testResults.filter((result) => result.status === 'Flagged').length || 0}</strong></div>
            </div>
            <button type="button" className="btn btn--primary btn--block" onClick={() => navigate('/admin/security')}>
              <ShieldCheck size={15} /> Open integrity review
            </button>
          </section>

          <section className="card">
            <div className="card__header"><div><h2>Test timeline</h2><p>Server time · Asia/Kolkata</p></div><Clock3 size={15} className="text-muted" /></div>
            <div className="card__body timeline-list">
              <div className="timeline-item is-done"><span /><div><strong>Draft created</strong><small>{test.updated}</small></div></div>
              <div className={`timeline-item ${test.status !== 'Draft' ? 'is-done' : ''}`}><span /><div><strong>Questions configured</strong><small>{test.questions} questions · {test.totalMarks} marks</small></div></div>
              <div className={`timeline-item ${['Scheduled', 'Live', 'Completed'].includes(test.status) ? 'is-done' : ''}`}><span /><div><strong>Scheduled</strong><small>{test.startDate} · {test.startTime}</small></div></div>
              <div className={`timeline-item ${['Live', 'Completed'].includes(test.status) ? 'is-done' : ''}`}><span /><div><strong>Window closes</strong><small>{test.endDate} · {test.endTime}</small></div></div>
              <div className={`timeline-item ${test.status === 'Completed' ? 'is-done' : ''}`}><span /><div><strong>Results release</strong><small>{test.releaseResults}</small></div></div>
            </div>
          </section>

          <section className="card">
            <div className="card__header"><div><h2>Quick actions</h2><p>Administrator controls</p></div></div>
            <div className="record-actions-list">
              <button type="button" onClick={() => navigate(`/admin/tests/${test.id}/edit`)}><PenLine size={15} /> Edit test <span>Admin</span></button>
              <button type="button" onClick={exportResults}><Download size={15} /> Export results <span>CSV</span></button>
              <button type="button" onClick={() => setPreviewOpen(true)}><Eye size={15} /> Preview as student <span>Read-only</span></button>
              <button type="button" onClick={releaseResults}><Send size={15} /> Release results <span>Audited</span></button>
              <button type="button" onClick={() => toast('Extra attempt ready', 'info', 'Open the assignment to grant an audited extra attempt with a recorded reason.')}><Trophy size={15} /> Grant extra attempt <span>Reason required</span></button>
              {!test.archived && test.status !== 'Draft' && (
                <button type="button" onClick={unpublishRecord}><RotateCcw size={15} /> Unpublish to draft <span>Restorable</span></button>
              )}
              {test.archived ? (
                <button type="button" onClick={restoreRecord}><ArchiveRestore size={15} /> Restore test <span>Archived</span></button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (test.status === 'Live') {
                      toast('Live test cannot be archived', 'warning', 'Wait for the live window to close before archiving this test.')
                      return
                    }
                    setArchiveOpen(true)
                  }}
                >
                  <Archive size={15} /> Archive test <span>Restorable</span>
                </button>
              )}
              <button
                type="button"
                className="is-danger"
                onClick={() => {
                  if (test.status === 'Live') {
                    toast('Live test cannot be deleted', 'warning', 'Wait for the live window to close before deleting this test.')
                    return
                  }
                  setDeleteOpen(true)
                }}
              >
                <Trash2 size={15} /> Delete test <span>Permanent</span>
              </button>
            </div>
          </section>
        </aside>
      </div>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Student preview"
        subtitle={`${test.id} · read-only preview of the instructions and all ${testQuestions.length || test.questions} questions`}
        width="760px"
        footer={<button type="button" className="btn btn--primary" onClick={() => setPreviewOpen(false)}>Close preview</button>}
      >
        <div className="test-preview">
          <div className="test-preview__header">
            <div>
              <span className="chip chip--lime">{formatLevelSubject(test.level, test.subject)}</span>
              <h3>{test.title}</h3>
              <p>{formatLevelSubject(test.level, test.subject)}</p>
            </div>
            <div className="test-preview__timer"><Clock3 size={14} /> {test.duration}:00</div>
          </div>
          <div className="test-preview__meta">
            <span>{test.questions} questions</span>
            <span>{test.totalMarks} marks</span>
            <span>{test.passPercent}% to pass</span>
            <span>{test.navigation}</span>
          </div>
          <div className="test-preview__rules">
            <ShieldCheck size={14} />
            <p>Fullscreen exits: {test.fullscreenLimit} · Tab changes: {test.tabLimit} · {test.integrityAction}</p>
          </div>
          <div className="test-preview__questions">
            {testQuestions.map((question, questionIndex) => (
              <div className="test-preview__question" key={question.id}>
                <div className="test-preview__qhead">
                  <span>Question {questionIndex + 1} of {testQuestions.length}</span>
                  <span>+{question.marks} marks</span>
                </div>
                <h4>{question.text}</h4>
                <div className="test-preview__options">
                  {question.options.map((option, optionIndex) => (
                    <div key={option} className="test-preview__option"><span>{String.fromCharCode(65 + optionIndex)}</span><p>{option}</p></div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      <Modal
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title="Archive this test?"
        subtitle={`${test.id} · ${test.title}`}
        width="480px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setArchiveOpen(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={archiveRecord}>
              <Archive size={15} /> Archive test
            </button>
          </>
        }
      >
        <div className="test-manage-note">
          <span className="test-manage-note__icon"><Archive size={18} /></span>
          <div>
            <strong>Hidden, not deleted</strong>
            <p>The test disappears from active planning and student views. Restore it later from the Archived tab.</p>
          </div>
        </div>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this test permanently?"
        subtitle={`${test.id} · ${test.title}`}
        width="480px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteOpen(false)}>Cancel</button>
            <button type="button" className="btn btn--primary btn--danger" onClick={deleteRecord}>
              <Trash2 size={15} /> Delete permanently
            </button>
          </>
        }
      >
        <div className="test-manage-note is-danger">
          <span className="test-manage-note__icon"><Trash2 size={18} /></span>
          <div>
            <strong>This cannot be undone</strong>
            <p>The test will be removed from the workspace. Existing result records remain available for audit and reporting.</p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
