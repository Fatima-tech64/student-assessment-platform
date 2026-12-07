import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileBarChart,
  Flag,
  Play,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useApp } from '../../context/AppContext'
import { formatLiveWindow, getTestPhase, parseScheduleDate } from '../../lib/testSchedule'
import { results, scoreTrend } from '../../data/mockData'
import { timeAgo } from '../../lib/utils'
import { Avatar, Badge, Table } from '../../components/ui'
import LevelRequestsPanel from '../../components/progression/LevelRequestsPanel'
import LevelRequestAlert from '../../components/progression/LevelRequestAlert'

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="adash-tooltip">
      <span>{label}</span>
      {payload.map((entry) => (
        <div key={entry.name}>
          <i style={{ background: entry.color }} />
          <strong>{entry.value}%</strong>
          <small>{entry.name}</small>
        </div>
      ))}
    </div>
  )
}

const greeting = () => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const attentionItems = [
  {
    icon: ShieldAlert,
    tone: 'danger',
    label: 'Integrity review',
    tag: 'High',
    title: '1 attempt needs a human',
    helper: 'Kabir Anand exceeded the tab-change limit.',
    action: 'Review',
    to: '/admin/security',
  },
  {
    icon: Flag,
    tone: 'warning',
    label: 'Result release',
    tag: 'Due today',
    title: 'OWASP Top 10 results are ready',
    helper: 'Evaluation complete. Release is set to manual.',
    action: 'Release',
    to: '/admin/reports',
  },
  {
    icon: UserPlus,
    tone: 'success',
    label: 'Onboarding',
    tag: 'Routine',
    title: '2 invitations are pending',
    helper: 'Two invitees have not activated yet.',
    action: 'Nudge',
    to: '/admin/students',
  },
]

const sparkSets = {
  students: [18, 24, 21, 28, 25, 32, 29, 36, 33, 38, 41, 44],
  tests: [7, 11, 9, 14, 12, 17, 15, 20, 18, 23, 21, 25],
  score: [63, 67, 65, 71, 69, 72, 70, 74, 72, 75, 74, 77],
  reviews: [1, 2, 1, 3, 2, 4, 2, 3, 2, 4, 3, 3],
}

function Sparkline({ values, color }) {
  const width = 116
  const height = 34
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const points = values.map((value, index) => [
    (index / Math.max(1, values.length - 1)) * (width - 4) + 2,
    height - 4 - ((value - min) / span) * (height - 10),
  ])
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `2,${height} ${line} ${width - 2},${height}`
  const last = points[points.length - 1]

  return (
    <svg className="admd-spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <polygon points={area} fill={color} opacity="0.09" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="2.2" fill={color} />
    </svg>
  )
}

function HeroSecurityArt() {
  return (
    <svg className="admd-hero__art" viewBox="0 0 520 210" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="admd-hero-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <pattern id="admd-hero-dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.3" fill="#0b4a51" />
        </pattern>
      </defs>
      <circle cx="382" cy="112" r="188" fill="url(#admd-hero-glow)" />
      <g fill="none" stroke="#0b4a51" opacity="0.1">
        <circle cx="385" cy="115" r="164" />
        <circle cx="385" cy="115" r="125" strokeDasharray="1 7" />
        <circle cx="385" cy="115" r="194" strokeDasharray="1 9" />
        <path d="M205 54h62l20-20h74" />
        <path d="M219 168h44l22 22h92" />
      </g>
      <circle cx="385" cy="115" r="116" fill="url(#admd-hero-dots)" opacity="0.1" />
      <g transform="translate(355 48) scale(0.72)" fill="none" stroke="#0b4a51" strokeWidth="2" opacity="0.14">
        <path d="M68 2 126 26v48c0 38-24 66-58 82-34-16-58-44-58-82V26Z" />
        <rect x="51" y="70" width="34" height="28" rx="6" />
        <path d="M58 70V58a10 10 0 0 1 20 0v12" />
        <circle cx="68" cy="83" r="3" fill="#0b4a51" />
        <path d="M68 86v6" />
      </g>
      <g stroke="#7c5d0e" fill="none" opacity="0.16">
        <path d="M278 72c28-21 57-27 80-18" />
        <path d="M280 151c25 14 50 17 75 8" />
      </g>
    </svg>
  )
}

export default function AdminDashboard() {
  const { session, tests, students, activity, liveAttempts, submissions } = useApp()
  const [chartMode, setChartMode] = useState('average')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [activityScope, setActivityScope] = useState('all')
  const now = new Date()

  const liveTest = useMemo(() => {
    const available = tests.filter((test) => !test.archived)
    const current = available.find((test) => getTestPhase(test, now) === 'live')
    if (current) return current
    const upcoming = available
      .filter((test) => getTestPhase(test, now) === 'upcoming')
      .sort(
        (left, right) =>
          (parseScheduleDate(left.startDate)?.getTime() || 0) -
          (parseScheduleDate(right.startDate)?.getTime() || 0),
      )
    if (upcoming.length) return upcoming[0]
    return available.find((test) => test.status === 'Live') || null
  }, [tests, now])

  const livePhase = liveTest ? getTestPhase(liveTest, now) : 'none'
  const isLive = livePhase === 'live'
  const liveWindowLabel = liveTest ? formatLiveWindow(liveTest, now) : 'No live window scheduled'
  const liveSignalLabel = isLive
    ? 'Live now'
    : livePhase === 'upcoming'
      ? 'Next session'
      : livePhase === 'ended'
        ? 'Window ended'
        : 'No live session'
  const liveKicker = isLive ? 'Server-timed session' : livePhase === 'upcoming' ? 'Scheduled session' : 'Assessment session'

  const activeTests = useMemo(() => tests.filter((test) => !test.archived), [tests])
  const testCount = activeTests.length
  const liveCount = activeTests.filter((test) => getTestPhase(test, now) === 'live').length
  const upcomingCount = activeTests.filter((test) => getTestPhase(test, now) === 'upcoming').length
  const todayLabel = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(now)
  const dataKey = chartMode === 'average' ? 'average' : 'passRate'

  const allResults = useMemo(() => [...submissions, ...results], [submissions])
  const liveWriters = useMemo(
    () => (liveTest ? liveAttempts.filter((attempt) => attempt.testId === liveTest.id) : liveAttempts),
    [liveAttempts, liveTest],
  )
  const liveSubmissions = useMemo(
    () => (liveTest ? submissions.filter((result) => result.testId === liveTest.id) : submissions),
    [submissions, liveTest],
  )
  const submittedCount = (liveTest?.attempted || 0) + liveSubmissions.length
  const livePercent = liveTest ? Math.min(100, Math.round((submittedCount / Math.max(1, liveTest.assigned)) * 100)) : 0

  const latestOutcomes = useMemo(() => {
    const scoped = liveTest ? allResults.filter((item) => item.testId === liveTest.id) : []
    return (scoped.length ? scoped : allResults).slice(0, 3)
  }, [allResults, liveTest])

  const flaggedCount = useMemo(
    () => allResults.filter((item) => item.status === 'Flagged').length || 1,
    [allResults],
  )

  const averageScore = useMemo(() => {
    const evaluated = allResults.filter((item) => Number.isFinite(item.percent))
    if (!evaluated.length) return 77
    return Math.round(evaluated.reduce((sum, item) => sum + item.percent, 0) / evaluated.length)
  }, [allResults])

  const activeStudentCount = Math.max(114, students?.length || 0)

  const integrityTotal = Math.max(allResults.length, 1)
  const flaggedRate = Math.min(12, Math.round((flaggedCount / integrityTotal) * 100))
  const criticalRate = flaggedCount ? Math.min(4, Math.max(1, Math.round(flaggedRate / 3))) : 0
  const clearRate = Math.max(0, 100 - flaggedRate - criticalRate)

  const weeklyLabels = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = new Date(now)
        date.setDate(date.getDate() - (6 - index))
        return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' }).format(date)
      }),
    [now],
  )
  const weeklyValues = useMemo(() => {
    const base = [18, 24, 20, 31, 26, 34, 22]
    const scale = activityScope === 'mcq' ? 0.82 : activityScope === 'practical' ? 0.38 : 1
    return base.map((value) => Math.round(value * scale))
  }, [activityScope])

  const recentActivity = activity.slice(0, 3)
  const feedItems = useMemo(() => {
    if (recentActivity.length) return recentActivity
    return [
      {
        id: 'demo-start',
        type: 'start',
        title: 'Aarav Mehta resumed CEH v13',
        detail: 'Question 5 of 8 · answers autosaved',
        actor: 'Student portal',
        role: 'student',
        createdAt: new Date(now.getTime() - 12 * 60 * 1000).toISOString(),
      },
      {
        id: 'demo-release',
        type: 'release',
        title: 'OWASP Top 10 results queued',
        detail: '12 evaluated attempts waiting for release',
        actor: 'Priya Nair',
        role: 'admin',
        createdAt: new Date(now.getTime() - 34 * 60 * 1000).toISOString(),
      },
      {
        id: 'demo-integrity',
        type: 'integrity',
        title: 'Tab-change review completed',
        detail: 'Kabir Anand · warning issued',
        actor: 'Priya Nair',
        role: 'admin',
        createdAt: new Date(now.getTime() - 58 * 60 * 1000).toISOString(),
      },
    ]
  }, [recentActivity, now])

  const filteredResults = useMemo(() => {
    const term = query.trim().toLowerCase()
    return allResults.filter((item) => {
      const matchesQuery = !term || item.student.toLowerCase().includes(term) || item.test.toLowerCase().includes(term)
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'review' ? item.status === 'Flagged' : item.status === 'Evaluated')
      return matchesQuery && matchesStatus
    })
  }, [allResults, query, statusFilter])
  const recent = filteredResults.slice(0, 6)

  const activityIcon = (type) => {
    if (type === 'integrity') return ShieldAlert
    if (type === 'submit') return CheckCircle2
    if (type === 'release') return Send
    if (type === 'export') return FileBarChart
    if (type === 'start') return Play
    return Activity
  }

  const kpis = [
    {
      tone: 'teal',
      icon: Users,
      label: 'Active students',
      value: activeStudentCount,
      delta: '+8.2% vs last 7 days',
      deltaTone: 'up',
      spark: sparkSets.students,
      bar: '78%',
    },
    {
      tone: 'gold',
      icon: ClipboardCheck,
      label: 'Tests this week',
      value: testCount,
      delta: `${liveCount} live · ${upcomingCount} scheduled`,
      deltaTone: 'neutral',
      spark: sparkSets.tests,
      bar: '60%',
    },
    {
      tone: 'green',
      icon: Trophy,
      label: 'Average score',
      value: `${averageScore}%`,
      delta: '+3.1 pts vs last 7 days',
      deltaTone: 'up',
      spark: sparkSets.score,
      bar: `${averageScore}%`,
    },
    {
      tone: 'red',
      icon: ShieldAlert,
      label: 'Integrity reviews',
      value: flaggedCount,
      delta: 'Needs a person',
      deltaTone: 'alert',
      spark: sparkSets.reviews,
      bar: `${Math.min(100, flaggedCount * 24)}%`,
    },
  ]

  return (
    <div className="admd">
      <section className="admd-hero">
        <HeroSecurityArt />
        <div className="admd-hero__copy">
          <div className="admd-hero__meta">
            <span className="admd-hero__date">{todayLabel} · Academic year 2026–27</span>
            <span className="admd-status"><i /> Operational</span>
          </div>
          <h1>
            {greeting()},{' '}
            <em className="welcome-name">{session?.name?.split(' ')[0] || 'Priya'}</em>{' '}
            <span className="admd-wave" aria-hidden="true">👋</span>
          </h1>
          <p>Here&apos;s what needs your attention across Sunrise Institute today.</p>
          <div className="admd-hero__chips">
            <span><Activity size={14} /> {liveWriters.length} live attempt{liveWriters.length === 1 ? '' : 's'}</span>
            <span><ShieldCheck size={14} /> {flaggedCount} integrity review{flaggedCount === 1 ? '' : 's'}</span>
            <span><ClipboardCheck size={14} /> {liveTest ? `${liveTest.questions || 8} questions in the ${isLive ? 'live' : 'next'} paper` : 'No live paper scheduled'}</span>
          </div>
        </div>
        <div className="admd-hero__actions">
          <Link to="/admin/reports" className="admd-btn admd-btn--outline">
            <FileBarChart size={16} /> View reports
          </Link>
          <Link to="/admin/tests/new" className="admd-btn admd-btn--primary">
            <Plus size={17} /> Create test
          </Link>
        </div>
      </section>

      <LevelRequestAlert />

      <div className="admd-kpis">
        {kpis.map((kpi) => {
          const Icon = kpi.icon
          return (
            <article className={`admd-kpi is-${kpi.tone}`} key={kpi.label}>
              <div className="admd-kpi__head">
                <span className="admd-kpi__icon"><Icon size={19} strokeWidth={1.8} /></span>
                <span className="admd-kpi__label">{kpi.label}</span>
              </div>
              <div className="admd-kpi__main">
                <div>
                  <strong>{kpi.value}</strong>
                  <span className={`admd-kpi__delta is-${kpi.deltaTone}`}>
                    {kpi.deltaTone === 'up' && <ArrowUpRight size={12} />}
                    {kpi.delta}
                  </span>
                </div>
                <Sparkline values={kpi.spark} color={kpi.tone === 'teal' ? '#013F48' : kpi.tone === 'gold' ? '#B7861F' : kpi.tone === 'green' ? '#12805C' : '#C0392B'} />
              </div>
              <span className="admd-kpi__bar"><i style={{ width: kpi.bar }} /></span>
            </article>
          )
        })}
      </div>

      <div className="admd-focus">
        <section className="admd-live">
          <div className="admd-live__head">
            <span className={`admd-live__signal ${isLive ? 'is-live' : ''}`}><i /> {liveSignalLabel}</span>
            <span className="admd-live__time"><CalendarClock size={14} /> {liveWindowLabel}</span>
          </div>
          <div className="admd-live__body">
            <div className="admd-live__copy">
              <span className="admd-live__kicker">{liveKicker}</span>
              <h2>{liveTest?.title || 'CEH v13 · Recon & Scanning Diagnostic'}</h2>
              <p>{liveTest?.batches?.join(' · ') || 'Level 01'} · {liveTest?.questions || 8} questions · {liveTest?.duration || 30} min</p>
              <div className="admd-live__progress">
                <div>
                  <span>Submissions</span>
                  <strong>{submittedCount}<small> / {liveTest?.assigned ?? 32}</small></strong>
                </div>
                <div className="admd-live__bar"><span style={{ width: `${livePercent}%` }} /></div>
                <small>{livePercent}% complete · {liveWriters.length ? `${liveWriters.length} student${liveWriters.length === 1 ? '' : 's'} writing now` : 'No live attempts right now'}</small>
              </div>
            </div>
            <aside className="admd-live__stats">
              <div>
                <span>Submitted</span>
                <strong>{submittedCount}<small> / {liveTest?.assigned ?? 32}</small></strong>
                <i><span style={{ width: `${livePercent}%` }} /></i>
              </div>
              <div>
                <span>Writing now</span>
                <strong>{liveWriters.length}</strong>
                <i className="is-live"><span style={{ width: `${Math.min(100, liveWriters.length * 18)}%` }} /></i>
              </div>
              <div>
                <span>Integrity flags</span>
                <strong>{flaggedCount}</strong>
                <i className="is-alert"><span style={{ width: `${Math.min(100, flaggedCount * 24)}%` }} /></i>
              </div>
            </aside>
          </div>
          <div className="admd-live__latest">
            <div className="admd-live__latest-head">
              <span>Latest outcomes</span>
              <Link to={liveTest ? `/admin/tests/${liveTest.id}` : '/admin/tests'}>
                Open test <ChevronRight size={12} />
              </Link>
            </div>
            {latestOutcomes.length ? (
              <div className="admd-live__outcomes">
                {latestOutcomes.map((item) => (
                  <div className="admd-outcome" key={`${item.id}-${item.student}`}>
                    <Avatar name={item.student} initials={item.initials} color={item.percent >= 80 ? '#013F48' : '#7B908F'} size="xs" />
                    <div>
                      <strong>{item.student}</strong>
                      <small>{item.batch || 'Live cohort'}</small>
                    </div>
                    <span>{item.percent}%</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="admd-live__latest-empty">Fresh submissions from this live test will appear here.</p>
            )}
          </div>
          <div className="admd-live__foot">
            <Link to={liveTest ? `/admin/tests/${liveTest.id}` : '/admin/tests'} className="admd-btn admd-btn--outline">
              {isLive ? 'Go to live monitoring' : 'Open test'} <ArrowRight size={15} />
            </Link>
            <span><ShieldCheck size={14} /> Integrity signals are reviewed by a person</span>
          </div>
        </section>

        <section className="admd-queue">
          <div className="admd-panel__head">
            <div>
              <span className="admd-eyebrow"><Activity size={13} /> Operations queue</span>
              <h2>Today&apos;s priorities</h2>
            </div>
            <span className="admd-open">{attentionItems.length} open</span>
          </div>
          <div className="admd-priorities">
            {attentionItems.map((item, index) => {
              const Icon = item.icon
              return (
                <Link to={item.to} className={`admd-priority is-${item.tone}`} key={item.title}>
                  <span className="admd-priority__index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="admd-priority__icon"><Icon size={16} /></span>
                  <span className="admd-priority__copy">
                    <span className="admd-priority__meta">
                      <span>{item.label}</span>
                      <em className={`is-${item.tone}`}>{item.tag}</em>
                    </span>
                    <strong>{item.title}</strong>
                    <small>{item.helper}</small>
                  </span>
                  <span className="admd-priority__action">{item.action} <ArrowRight size={13} /></span>
                </Link>
              )
            })}
          </div>
          <div className="admd-queue__foot">
            <span><ShieldCheck size={13} /> Human review built in</span>
            <Link to="/admin/security">Open queue <ArrowRight size={13} /></Link>
          </div>
        </section>
      </div>

      <div className="admd-insights">
        <section className="admd-panel admd-activity-chart">
          <div className="admd-panel__head">
            <div>
              <h2>Test activity</h2>
              <p>Last 7 days</p>
            </div>
            <select className="admd-select" value={activityScope} onChange={(event) => setActivityScope(event.target.value)} aria-label="Filter test activity">
              <option value="all">All tests</option>
              <option value="mcq">MCQ only</option>
              <option value="practical">Practical only</option>
            </select>
          </div>
          <div className="admd-bars">
            <div className="admd-bars__axis">
              <span>40</span><span>30</span><span>20</span><span>10</span><span>0</span>
            </div>
            <div className="admd-bars__plot">
              {weeklyValues.map((value, index) => (
                <div className="admd-bar" key={weeklyLabels[index]}>
                  <span className="admd-bar__track">
                    <i style={{ height: `${(value / 40) * 100}%` }} title={`${value} tests`} />
                  </span>
                  <small>{weeklyLabels[index]}</small>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="admd-panel admd-integrity">
          <div className="admd-panel__head">
            <div>
              <h2>Integrity overview</h2>
              <p>Policy outcomes across released attempts</p>
            </div>
          </div>
          <div className="admd-integrity__body">
            <div
              className="admd-donut"
              style={{ background: `conic-gradient(#013F48 0 ${clearRate}%, #C9A227 ${clearRate}% ${clearRate + flaggedRate}%, #C0392B ${clearRate + flaggedRate}% 100%)` }}
              role="img"
              aria-label={`${clearRate}% clear, ${flaggedRate}% flagged, ${criticalRate}% critical`}
            >
              <span><strong>{clearRate}%</strong><small>Clear</small></span>
            </div>
            <div className="admd-legend">
              <div><i className="is-clear" /><span>Clear</span><strong>{clearRate}%</strong></div>
              <div><i className="is-watch" /><span>Flagged</span><strong>{flaggedRate}%</strong></div>
              <div><i className="is-alert" /><span>Critical</span><strong>{criticalRate}%</strong></div>
            </div>
          </div>
        </section>
      </div>

      <div className="admd-lower">
        <section className="admd-panel admd-performance">
          <div className="admd-panel__head">
            <div>
              <h2>Performance</h2>
              <p>Rolling six-week view across active levels</p>
            </div>
            <div className="admd-tabs" role="tablist" aria-label="Chart metric">
              <button type="button" role="tab" aria-selected={chartMode === 'average'} className={chartMode === 'average' ? 'is-active' : ''} onClick={() => setChartMode('average')}>Average score</button>
              <button type="button" role="tab" aria-selected={chartMode === 'passRate'} className={chartMode === 'passRate' ? 'is-active' : ''} onClick={() => setChartMode('passRate')}>Pass rate</button>
            </div>
          </div>
          <div className="admd-performance__body">
            <div className="admd-performance__summary">
              <span>{chartMode === 'average' ? 'Average score' : 'Pass rate'}</span>
              <strong>{chartMode === 'average' ? `${averageScore}%` : '86%'}</strong>
              <small><ArrowUpRight size={12} /> +3.1 pts vs last period</small>
            </div>
            <div className="admd-performance__chart">
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={scoreTrend} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="admdArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#013F48" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#013F48" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#E2EAE7" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#7B908F' }} dy={6} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#7B908F' }} domain={[40, 100]} tickFormatter={(value) => `${value}%`} />
                  <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#D5E0DC', strokeDasharray: '3 3' }} />
                  <Area type="monotone" dataKey={dataKey} name={chartMode === 'average' ? 'Average score' : 'Pass rate'} stroke="#013F48" strokeWidth={2.4} fill="url(#admdArea)" activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section className="admd-panel admd-feed">
          <div className="admd-panel__head">
            <div>
              <h2>Live activity</h2>
              <p>Cross-account events as students and faculty work</p>
            </div>
            <span className="admd-synced"><Activity size={13} /> Synced</span>
          </div>
          <div className="admd-feed__list">
            {feedItems.map((item) => {
              const Icon = activityIcon(item.type)
              return (
                <div className="admd-feed__item" key={item.id}>
                  <span className={`admd-feed__icon is-${item.type}`}><Icon size={14} /></span>
                  <div>
                    <strong>{item.title}</strong>
                    {item.detail && <p>{item.detail}</p>}
                    <small>{item.actor} · {item.role}</small>
                  </div>
                  <span className="admd-feed__time">{timeAgo(item.createdAt)}</span>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <LevelRequestsPanel compact limit={4} />

      <section className="admd-panel admd-results">
        <div className="admd-panel__head">
          <div>
            <h2>Recent submissions</h2>
            <p>Latest evaluated results across active assessments</p>
          </div>
          <Link to="/admin/reports" className="admd-text-link">View all <ChevronRight size={14} /></Link>
        </div>
        <div className="admd-results__tools">
          <label className="admd-search">
            <Search size={15} />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search student or test…" aria-label="Search recent submissions" />
          </label>
          <div className="admd-filter-chips" role="group" aria-label="Filter submissions">
            {[{ id: 'all', label: 'All' }, { id: 'evaluated', label: 'Evaluated' }, { id: 'review', label: 'Needs review' }].map((item) => (
              <button key={item.id} type="button" className={statusFilter === item.id ? 'is-active' : ''} onClick={() => setStatusFilter(item.id)}>{item.label}</button>
            ))}
          </div>
        </div>
        <Table tableClassName="mobile-stack-table">
          <thead>
            <tr>
              <th>Student</th><th>Test</th><th>Score</th><th>Submitted</th><th>Status</th><th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {recent.map((item) => (
              <tr key={item.id}>
                <td className="mobile-stack-table__primary">
                  <div className="admd-person">
                    <Avatar name={item.student} initials={item.initials} color={item.percent >= 80 ? '#013F48' : '#7B908F'} size="sm" />
                    <div><strong>{item.student}</strong><small>{item.batch}</small></div>
                  </div>
                </td>
                <td data-label="Test"><strong className="admd-cell-title">{item.test}</strong><small className="admd-cell-sub">Attempt {item.attempt} · {item.submissionType}</small></td>
                <td data-label="Score"><span className="admd-score">{item.percent}% <small>{item.score}/{item.total}</small></span></td>
                <td data-label="Submitted"><strong className="admd-cell-title">{item.submittedAt.split(',')[0]}</strong><small className="admd-cell-sub">{item.duration}</small></td>
                <td data-label="Status"><Badge tone={item.status === 'Flagged' ? 'warning' : 'success'} dot>{item.status}</Badge></td>
                <td className="mobile-stack-table__actions"><Link to="/admin/reports" className="admd-row-link" aria-label={`View ${item.student}'s result`}><ChevronRight size={15} /></Link></td>
              </tr>
            ))}
            {!recent.length && (
              <tr><td colSpan={6}><div className="admd-empty"><Search size={18} /><strong>No submissions match that search</strong><span>Try a different student, test or status filter.</span></div></td></tr>
            )}
          </tbody>
        </Table>
      </section>
    </div>
  )
}
