import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardX,
  Clock3,
  Download,
  Eye,
  FileText,
  Fingerprint,
  Flag,
  Keyboard,
  Lock,
  MonitorCheck,
  Save,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Unlock,
  Users,
} from 'lucide-react'
import {
  Avatar,
  Drawer,
  Field,
  PageHeader,
  StatusBadge,
  Tabs,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { EXAM_SECURITY_COPY, EXAM_SECURITY_FEATURES } from '../../lib/examSecurity'
import { auditLog, integrityEvents, results } from '../../data/mockData'
import { downloadCSV } from '../../lib/utils'

const eventIcon = (event) => {
  if (event.includes('Tab') || event.includes('window')) return Eye
  if (event.includes('Fullscreen')) return MonitorCheck
  if (event.includes('Paste') || event.includes('Copy')) return ClipboardX
  if (event.includes('Keyboard')) return Keyboard
  if (event.includes('Policy') || event.includes('limit')) return ShieldAlert
  return Activity
}

export default function Security() {
  const { toast, examSecurity, updateExamSecurity, activity, logActivity } = useApp()
  const [tab, setTab] = useState('events')
  const [severity, setSeverity] = useState('all')
  const [query, setQuery] = useState('')
  const [auditQuery, setAuditQuery] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [activeEvent, setActiveEvent] = useState(null)
  const [reviewNote, setReviewNote] = useState('')
  const [policySaved, setPolicySaved] = useState(false)
  const [policy, setPolicy] = useState({
    fullscreenLimit: 1,
    tabLimit: 2,
    action: 'Auto-submit after exceeding limit',
    warnBefore: true,
    keyboardAnalytics: false,
    retention: '12 months',
  })

  const liveIntegrityEvents = useMemo(
    () =>
      activity
        .filter((entry) => entry.type === 'integrity')
        .map((entry) => ({
          id: entry.id,
          student: entry.actor || 'Student',
          test: entry.testId || 'Assessment',
          event: entry.title || 'Integrity signal',
          detail: entry.detail || '',
          severity: /fullscreen|clipboard|paste|copy/i.test(entry.title || '')
            ? 'high'
            : /tab|focus|page/i.test(entry.title || '')
              ? 'medium'
              : 'low',
          time: new Date(entry.createdAt).toLocaleString([], {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }),
          action: 'Recorded',
          attempt: entry.id,
          live: true,
        })),
    [activity],
  )

  const eventSource = useMemo(() => [...liveIntegrityEvents, ...integrityEvents], [liveIntegrityEvents])

  const filteredEvents = useMemo(
    () =>
      eventSource.filter((event) => {
        const matchesSeverity = severity === 'all' || event.severity === severity
        const text = `${event.student} ${event.test} ${event.event} ${event.detail}`.toLowerCase()
        return matchesSeverity && text.includes(query.toLowerCase())
      }),
    [eventSource, severity, query],
  )

  const liveAudit = useMemo(
    () =>
      activity.map((entry) => ({
        id: entry.id.replace('ACT', 'AUD'),
        actor: entry.actor || 'System',
        role: entry.role || 'system',
        action: entry.title || 'Platform activity',
        target: entry.detail || entry.testId || 'Platform',
        time: new Date(entry.createdAt).toLocaleString([], {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        ip: 'current session',
      })),
    [activity],
  )

  const auditSource = useMemo(() => [...liveAudit, ...auditLog], [liveAudit])

  const filteredAudit = auditSource.filter((item) =>
    `${item.actor} ${item.action} ${item.target}`.toLowerCase().includes(auditQuery.toLowerCase()),
  )

  const flagged = results.filter((result) => result.status === 'Flagged')
  const flaggedAttempts = [
    {
      id: 'ATT-906',
      student: 'Kabir Anand',
      initials: 'KA',
      color: '#4D6A70',
      test: 'CEH v13 · Recon & Scanning Diagnostic',
      events: 4,
      summary: '3 tab changes · 2 fullscreen exits · 1 paste attempt',
      recommendation: 'Auto-submitted after policy limit',
      severity: 'critical',
    },
    {
      id: 'ATT-903',
      student: 'Aarav Mehta',
      initials: 'AM',
      color: '#2C6971',
      test: 'CEH v13 · Recon & Scanning Diagnostic',
      events: 1,
      summary: '1 tab change · resumed within 4 seconds',
      recommendation: 'Warning issued · likely accidental',
      severity: 'low',
    },
  ]

  const openReview = (event) => {
    setActiveEvent(event)
    setReviewNote('')
    setReviewOpen(true)
  }

  const saveReview = (decision) => {
    setReviewOpen(false)
    logActivity({
      type: 'review',
      title: `Integrity review · ${decision}`,
      detail: `${activeEvent?.student || 'Student'} · ${activeEvent?.test || 'Assessment'}${reviewNote.trim() ? ` · note: ${reviewNote.trim()}` : ''}`,
      audience: 'admin',
      role: 'admin',
      testId: activeEvent?.testId || null,
      studentId: activeEvent?.studentId || null,
    })
    toast(
      decision === 'reviewed' ? 'Attempt marked reviewed' : decision === 'cleared' ? 'Flag cleared' : 'Escalated to academic office',
      decision === 'escalated' ? 'warning' : 'success',
      'Decision, reviewer and timestamp were written to the immutable audit log.',
    )
  }

  const savePolicy = () => {
    setPolicySaved(true)
    logActivity({
      type: 'policy',
      title: 'Security defaults updated',
      detail: `Fullscreen limit ${policy.fullscreenLimit} · tab limit ${policy.tabLimit} · ${policy.action}`,
      audience: 'admin',
      role: 'admin',
    })
    toast('Security defaults saved', 'success', 'New attempts use these thresholds. Active attempts keep their original policy snapshot.')
  }

  const toggleModeSecurity = (mode, featureKey, value) => {
    updateExamSecurity(mode, featureKey, value)
    const feature = EXAM_SECURITY_FEATURES.find((item) => item.key === featureKey)
    toast(
      `${EXAM_SECURITY_COPY[mode].short} · ${feature?.label || 'Security'} ${value ? 'enabled' : 'disabled'}`,
      'success',
      mode === 'practical'
        ? 'Practical-friendly defaults prevent false flags during legitimate lab and terminal work.'
        : 'MCQ full-screen remains locked on. The change applies the next time an attempt starts.',
    )
  }

  const exportAudit = () => {
    downloadCSV('sunrise-audit-log.csv', [
      ['Audit ID', 'Actor', 'Role', 'Action', 'Target', 'Timestamp', 'IP address'],
      ...auditSource.map((item) => [item.id, item.actor, item.role, item.action, item.target, item.time, item.ip]),
    ])
    logActivity({
      type: 'export',
      title: 'Audit log exported',
      detail: `${auditSource.length} entries · CSV download`,
      audience: 'admin',
      role: 'admin',
    })
    toast('Audit log exported', 'success', 'Export action recorded in the security log.')
  }

  return (
    <div className="page security-page">
      <PageHeader
        eyebrow="Governance · Security centre"
        title="Security &amp; audit"
        subtitle="Configure fair integrity rules, review detectable events and keep a traceable record of every administrative action."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={exportAudit}><Download size={15} /> Export audit log</button>
            <button type="button" className="btn btn--primary" onClick={() => setTab('policies')}><ShieldCheck size={15} /> Review policies</button>
          </>
        }
      />

      <section className="security-posture">
        <div className="security-posture__left">
          <span className="security-posture__shield"><ShieldCheck size={25} /></span>
          <div>
            <span className="security-posture__eyebrow">Platform security posture</span>
            <h2>Layered protection, honestly explained</h2>
            <p>MFA enforced for admins · HttpOnly sessions · server-authoritative timing · audit trail protected from modification.</p>
            <div className="security-posture__chips">
              <span><Lock size={11} /> TLS 1.3</span>
              <span><Fingerprint size={11} /> TOTP MFA</span>
              <span><Server size={11} /> Private database</span>
              <span><FileText size={11} /> Audit retention 12 months</span>
            </div>
          </div>
        </div>
        <div className="security-posture__score">
          <div className="posture-ring" style={{ '--score': '92%' }}>
            <div><strong>92</strong><span>/ 100</span></div>
          </div>
          <div><strong>No critical findings</strong><span>Last verified 2 hours ago</span><small>OWASP ASVS 5.0 baseline</small></div>
        </div>
      </section>

      <div className="security-tabs">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: 'events', label: 'Integrity events', count: eventSource.length },
            { id: 'policies', label: 'Security & test rules' },
            { id: 'audit', label: 'Audit log', count: auditSource.length },
          ]}
        />
      </div>

      {tab === 'events' && (
        <>
          <div className="security-summary">
            <div><span className="security-summary__icon security-summary__icon--danger"><Flag size={16} /></span><div><strong>1</strong><span>Flagged attempt</span><small>auto-submitted today</small></div></div>
            <div><span className="security-summary__icon security-summary__icon--warning"><ShieldAlert size={16} /></span><div><strong>{eventSource.length}</strong><span>Policy events</span><small>last 30 days</small></div></div>
            <div><span className="security-summary__icon security-summary__icon--info"><MonitorCheck size={16} /></span><div><strong>3</strong><span>Fullscreen exits</span><small>detected &amp; logged</small></div></div>
            <div><span className="security-summary__icon security-summary__icon--green"><CheckCircle2 size={16} /></span><div><strong>98%</strong><span>Clean sessions</span><small>no policy event</small></div></div>
          </div>

          <div className="security-grid">
            <section className="card card--flush">
              <div className="filter-bar">
                <div className="filter-bar__left">
                  <div className="search-field">
                    <Search size={15} />
                    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search student, test or event…" aria-label="Search integrity events" />
                  </div>
                  <select className="select select--compact" value={severity} onChange={(event) => setSeverity(event.target.value)} aria-label="Filter by severity">
                    <option value="all">All severities</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div className="filter-bar__right">
                  <span className="filter-count">{filteredEvents.length} events</span>
                  <span className="live-dot" />
                  <span className="filter-count">Live</span>
                </div>
              </div>
              <div className="security-event-list">
                {filteredEvents.map((event) => {
                  const Icon = eventIcon(event.event)
                  return (
                    <article className={`security-event security-event--${event.severity}`} key={event.id}>
                      <span className={`security-event__icon security-event__icon--${event.severity}`}><Icon size={15} /></span>
                      <div className="security-event__copy">
                        <div className="security-event__title">
                          <strong>{event.event}</strong>
                          <StatusBadge status={event.severity === 'critical' ? 'Critical' : event.severity === 'high' ? 'High' : event.severity === 'medium' ? 'Medium' : 'Low'} />
                        </div>
                        <p>{event.detail}</p>
                        <div className="security-event__meta">
                          <span><Users size={10} /> {event.student}</span>
                          <span><FileText size={10} /> {event.test}</span>
                          <span><Clock3 size={10} /> {event.time}</span>
                          <span><ShieldCheck size={10} /> {event.action}</span>
                        </div>
                      </div>
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => openReview(event)}>Review</button>
                    </article>
                  )
                })}
                {!filteredEvents.length && <p className="inline-empty">No integrity events match this filter.</p>}
              </div>
              <div className="table-footer">
                <span>Events are timestamped server-side and cannot be edited by students.</span>
                <span>Not proof of cheating on their own</span>
              </div>
            </section>

            <aside className="stack">
              <section className="card">
                <div className="card__header">
                  <div><h2>Attempts to review</h2><p>Policy limits were reached</p></div>
                  <span className="attention-count">{flaggedAttempts.length}</span>
                </div>
                <div className="flagged-list">
                  {flaggedAttempts.map((attempt) => (
                    <div className="flagged-item" key={attempt.id}>
                      <div className="flagged-item__head">
                        <Avatar name={attempt.student} initials={attempt.initials} color={attempt.color} size="sm" />
                        <div><strong>{attempt.student}</strong><small>{attempt.test}</small></div>
                        <StatusBadge status={attempt.severity === 'critical' ? 'Flagged' : 'Review'} />
                      </div>
                      <p>{attempt.summary}</p>
                      <div className="flagged-item__foot">
                        <span>{attempt.recommendation}</span>
                        <button type="button" className="link-arrow" onClick={() => openReview({ ...integrityEvents.find((event) => event.attempt === attempt.id), student: attempt.student })}>
                          Open <Eye size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="card security-limits-card">
                <div className="card__header"><div><h2>Honest limitations</h2><p>What the browser can and cannot do</p></div><AlertTriangle size={15} className="text-muted" /></div>
                <div className="card__body">
                  <p className="security-limits-card__lead">
                    A browser can detect selected signals, but it cannot reliably block a second phone, external notes, virtual machines or every OS shortcut.
                  </p>
                  <ul>
                    <li><Check size={12} /> Detectable events are recorded and reviewed.</li>
                    <li><Check size={12} /> Thresholds are configurable per test.</li>
                    <li><Check size={12} /> Students see the exact rule before starting.</li>
                    <li><AlertTriangle size={12} /> Detection is not proof of misconduct.</li>
                  </ul>
                </div>
              </section>
            </aside>
          </div>
        </>
      )}

      {tab === 'policies' && (
        <>
          <section className="card mode-security-card">
            <div className="card__header">
              <div>
                <h2>Examination mode security</h2>
                <p>Applied automatically from the assessment type when a student starts an attempt</p>
              </div>
              <span className="chip chip--lime"><ShieldCheck size={12} /> Enforced in runner</span>
            </div>
            <div className="card__body">
              <div className="mode-security-table">
                <div className="mode-security-row mode-security-row--head">
                  <span>Security feature</span>
                  {['mcq', 'practical'].map((mode) => (
                    <span className="mode-security-col" key={mode}>
                      <span className={`mode-pill mode-pill--${mode}`}>{EXAM_SECURITY_COPY[mode].short}</span>
                      <small>{EXAM_SECURITY_COPY[mode].description}</small>
                    </span>
                  ))}
                </div>
                {EXAM_SECURITY_FEATURES.map((feature) => (
                  <div className="mode-security-row" key={feature.key}>
                    <div className="mode-security-feature">
                      <strong>{feature.label}</strong>
                      <p>{feature.hint}</p>
                    </div>
                    {['mcq', 'practical'].map((mode) => (
                      <div className="mode-security-cell" key={mode} data-mode={EXAM_SECURITY_COPY[mode].short}>
                        <span className="mode-security-cell__label">{EXAM_SECURITY_COPY[mode].short}</span>
                        {feature.locked || mode === 'practical' ? (
                          <span className={`mode-lock mode-lock--${mode === 'mcq' && feature.locked ? 'on' : 'off'}`}>
                            {mode === 'mcq' && feature.locked ? <Lock size={11} /> : <Unlock size={11} />}
                            {mode === 'mcq' && feature.locked ? 'Always on' : 'Never'}
                          </span>
                        ) : (
                          <label className="toggle">
                            <input
                              type="checkbox"
                              checked={Boolean(examSecurity[mode][feature.key])}
                              onChange={(event) => toggleModeSecurity(mode, feature.key, event.target.checked)}
                              aria-label={`${EXAM_SECURITY_COPY[mode].short} · ${feature.label}`}
                            />
                            <span className="toggle__track" />
                          </label>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div className="mode-security-note">
                <MonitorCheck size={14} />
                <p>
                  MCQ examinations always request full-screen before the first question and block answering until it is active.
                  Practical examinations are always windowed and fully unmonitored: full-screen, tab switching, page exits, clipboard,
                  right-click and violation tracking are permanently off. Students use their own tools and environment; the paper only
                  presents the questions and collects their response.
                </p>
              </div>
            </div>
          </section>

          <div className="security-grid policy-tab-grid">
            <section className="card">
              <div className="card__header">
                <div><h2>Anti-cheating thresholds</h2><p>MCQ papers only · practical attempts are always unmonitored</p></div>
                <span className="chip chip--lime">MCQ rules</span>
              </div>
            <div className="card__body">
              <div className="field-grid">
                <Field label="Allowed fullscreen exits" htmlFor="policy-fullscreen" hint="A separate limit for this specific policy event.">
                  <input id="policy-fullscreen" type="number" min="0" max="20" className="input" value={policy.fullscreenLimit} onChange={(event) => setPolicy({ ...policy, fullscreenLimit: event.target.value })} />
                </Field>
                <Field label="Allowed tab / window changes" htmlFor="policy-tabs" hint="Visibility and focus losses are counted separately.">
                  <input id="policy-tabs" type="number" min="0" max="20" className="input" value={policy.tabLimit} onChange={(event) => setPolicy({ ...policy, tabLimit: event.target.value })} />
                </Field>
                <Field label="Action when a limit is crossed" htmlFor="policy-action" className="field-span-2">
                  <select id="policy-action" className="select" value={policy.action} onChange={(event) => setPolicy({ ...policy, action: event.target.value })}>
                    <option>Auto-submit after exceeding limit</option>
                    <option>Auto-submit on reaching limit</option>
                    <option>Warn only, require admin review</option>
                  </select>
                </Field>
              </div>
              <div className="toggle-row">
                <span className="toggle-row__copy"><strong>Warn before auto-submit</strong><p>Show a warning and force-save the latest answers before finalising.</p></span>
                <label className="toggle"><input type="checkbox" checked={policy.warnBefore} onChange={(event) => setPolicy({ ...policy, warnBefore: event.target.checked })} /><span className="toggle__track" /></label>
              </div>
              <div className="mode-policy-lock">
                <Lock size={13} />
                <p><strong>Full-screen is locked by mode.</strong> MCQ always requires it; practical examinations never force it. Configure the remaining detections in the examination mode matrix above.</p>
              </div>
              <div className="toggle-row">
                <span className="toggle-row__copy"><strong>Collect keyboard interaction counts</strong><p>Counts only, never actual characters. Disclose in the privacy notice.</p></span>
                <label className="toggle"><input type="checkbox" checked={policy.keyboardAnalytics} onChange={(event) => setPolicy({ ...policy, keyboardAnalytics: event.target.checked })} /><span className="toggle__track" /></label>
              </div>
              <div className="field-grid" style={{ marginTop: 14 }}>
                <Field label="Event retention" htmlFor="policy-retention">
                  <select id="policy-retention" className="select" value={policy.retention} onChange={(event) => setPolicy({ ...policy, retention: event.target.value })}>
                    <option>6 months</option>
                    <option>12 months</option>
                    <option>24 months</option>
                  </select>
                </Field>
              </div>
              <div className="policy-actions">
                <span className="builder-autosave"><Check size={13} /> {policySaved ? 'Saved just now' : 'Unsaved policy changes'}</span>
                <button type="button" className="btn btn--primary" onClick={savePolicy}><Save size={15} /> Save defaults</button>
              </div>
            </div>
          </section>

          <aside className="stack">
            <section className="card">
              <div className="card__header"><div><h2>Student disclosure</h2><p>Displayed before acknowledgement</p></div><Eye size={15} className="text-muted" /></div>
              <div className="card__body">
                <div className="student-rule-preview">
                  <span><ShieldCheck size={13} /> Test rules</span>
                  <p>
                    <strong>MCQ papers:</strong> full-screen is compulsory. You may leave full-screen <strong>{policy.fullscreenLimit}</strong> time{Number(policy.fullscreenLimit) === 1 ? '' : 's'} and switch tabs <strong>{policy.tabLimit}</strong> time{Number(policy.tabLimit) === 1 ? '' : 's'} before the attempt is <strong>{policy.action === 'Warn only, require admin review' ? 'flagged for review' : 'automatically submitted'}</strong>.
                    <br />
                    <strong>Practical papers:</strong> stay windowed and fully unmonitored. Full-screen, tab, page exit, clipboard and right-click checks are all off; students use their own tools and environment.
                  </p>
                </div>
                <div className="info-note">
                  <AlertTriangle size={14} />
                  <p>The exact rule must be shown to students before they start. Policy changes never silently alter an attempt that is already in progress.</p>
                </div>
              </div>
            </section>
            <section className="card">
              <div className="card__header"><div><h2>Detection coverage</h2><p>Implemented controls</p></div></div>
              <div className="card__body detection-list">
                <div><span><MonitorCheck size={14} /></span><div><strong>Fullscreen exit</strong><p>Logged with timestamp and policy action.</p></div><CheckCircle2 size={14} /></div>
                <div><span><Eye size={14} /></span><div><strong>Tab / visibility change</strong><p>Page Visibility API + focus loss.</p></div><CheckCircle2 size={14} /></div>
                <div><span><ClipboardX size={14} /></span><div><strong>Copy / paste</strong><p>Blocked where possible, attempts logged.</p></div><CheckCircle2 size={14} /></div>
                <div><span><Timer size={14} /></span><div><strong>Server timer</strong><p>Auto-submit at expiry, independent of device clock.</p></div><CheckCircle2 size={14} /></div>
                <div><span><Users size={14} /></span><div><strong>Concurrent sessions</strong><p>Attempt locks prevent parallel active sessions.</p></div><CheckCircle2 size={14} /></div>
              </div>
            </section>
          </aside>
          </div>
        </>
      )}

      {tab === 'audit' && (
        <section className="card card--flush audit-card">
          <div className="filter-bar">
            <div className="filter-bar__left">
              <div className="search-field">
                <Search size={15} />
                <input value={auditQuery} onChange={(event) => setAuditQuery(event.target.value)} placeholder="Search actor, action or target…" aria-label="Search audit log" />
              </div>
              <span className="filter-count">{filteredAudit.length} entries · immutable</span>
            </div>
            <div className="filter-bar__right">
              <button type="button" className="btn btn--outline btn--sm" onClick={exportAudit}><Download size={13} /> Export</button>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table mobile-stack-table">
              <thead>
                <tr><th>Audit ID</th><th>Actor</th><th>Action</th><th>Target</th><th>Timestamp</th><th>IP address</th></tr>
              </thead>
              <tbody>
                {filteredAudit.map((entry) => (
                  <tr key={entry.id}>
                    <td data-label="Audit ID"><span className="cell-mono">{entry.id}</span></td>
                    <td className="mobile-stack-table__primary"><span className="cell-title">{entry.actor}</span><span className="cell-sub">{entry.role}</span></td>
                    <td data-label="Action"><span className="audit-action">{entry.action}</span></td>
                    <td data-label="Target">{entry.target}</td>
                    <td data-label="Timestamp">{entry.time}</td>
                    <td data-label="IP address"><span className="cell-mono">{entry.ip}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <span>Audit records are append-only and access-restricted.</span>
            <span>Logins, policy changes, exports and overrides are recorded</span>
          </div>
        </section>
      )}

      <Drawer
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review integrity event"
        subtitle={activeEvent ? `${activeEvent.attempt || 'Attempt'} · ${activeEvent.student}` : ''}
        width="520px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => saveReview('cleared')}>Clear flag</button>
            <button type="button" className="btn btn--outline" onClick={() => saveReview('escalated')}>Escalate</button>
            <button type="button" className="btn btn--primary" onClick={() => saveReview('reviewed')}><CheckCircle2 size={14} /> Mark reviewed</button>
          </>
        }
      >
        {activeEvent && (
          <>
            <div className={`review-hero review-hero--${activeEvent.severity || 'medium'}`}>
              <span className="review-hero__icon"><ShieldAlert size={20} /></span>
              <div><h3>{activeEvent.event}</h3><p>{activeEvent.detail}</p><StatusBadge status={activeEvent.severity === 'critical' ? 'Critical' : activeEvent.severity === 'high' ? 'High' : activeEvent.severity === 'medium' ? 'Medium' : 'Low'} /></div>
            </div>
            <div className="detail-grid">
              <div><span>Student</span><strong>{activeEvent.student}</strong></div>
              <div><span>Test</span><strong>{activeEvent.test}</strong></div>
              <div><span>Attempt</span><strong>{activeEvent.attempt}</strong></div>
              <div><span>Detected</span><strong>{activeEvent.time}</strong></div>
              <div><span>Policy action</span><strong>{activeEvent.action}</strong></div>
              <div><span>Event ID</span><strong>{activeEvent.id}</strong></div>
            </div>
            <div className="review-timeline">
              <h4>Event timeline</h4>
              {[
                ['Attempt started', 'Fullscreen requested · server timer started'],
                [activeEvent.event, activeEvent.detail],
                ['Policy evaluated', activeEvent.action],
                ['Attempt finalised', 'Latest saved answers submitted · awaiting review'],
              ].map(([title, detail], index) => (
                <div className={`review-timeline__item ${index === 1 ? 'is-key' : ''}`} key={title}>
                  <span>{index + 1}</span>
                  <div><strong>{title}</strong><p>{detail}</p></div>
                </div>
              ))}
            </div>
            <Field label="Review note" htmlFor="review-note" hint="Stored in the audit log with your identity and timestamp.">
              <textarea id="review-note" className="textarea" rows="3" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} placeholder="Record what you reviewed and why you reached this decision…" />
            </Field>
            <div className="info-note">
              <AlertTriangle size={14} />
              <p>Do not rely on a single browser event as proof of misconduct. Review the full timeline and follow the institute’s academic policy.</p>
            </div>
          </>
        )}
      </Drawer>
    </div>
  )
}
