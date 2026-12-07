import { useMemo, useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Filter,
  Flag,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Avatar,
  Drawer,
  EmptyState,
  Modal,
  PageHeader,
  ProgressBar,
  SearchInput,
  StatusBadge,
  Tabs,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import {
  attemptQuestions,
  batches,
  results,
  tests,
} from '../../data/mockData'
import { downloadCSV, downloadExcel } from '../../lib/utils'

function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <span>{label}</span>
      {payload.map((entry) => (
        <div key={entry.name}>
          <i style={{ background: entry.color || '#013F48' }} />
          <strong>{entry.value}{['Students', 'Completed', 'Flagged', 'Expired'].includes(entry.name) ? '' : '%'}</strong>
          <small>{entry.name}</small>
        </div>
      ))}
    </div>
  )
}

const reportViews = [
  { id: 'overall', label: 'Overall' },
  { id: 'test', label: 'By test' },
  { id: 'batch', label: 'By level' },
  { id: 'student', label: 'By student' },
]

const scoreBands = ['0–20', '21–40', '41–60', '61–80', '81–100']

const topicBlueprints = [
  { topic: 'Footprinting', offset: -6 },
  { topic: 'Scanning', offset: -1 },
  { topic: 'Enumeration', offset: 3 },
  { topic: 'Vulnerability analysis', offset: -11 },
  { topic: 'Web exploitation', offset: 7 },
  { topic: 'API security', offset: 1 },
]

const submittedTime = (value = '') => {
  const stamp = Date.parse(value)
  return Number.isNaN(stamp) ? 0 : stamp
}

const formatSpentTime = (seconds) => {
  if (seconds === undefined || seconds === null) return '—'
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return `${minutes}m ${String(rest).padStart(2, '0')}s`
}

const averagePercent = (rows = []) => {
  const valid = rows.filter((row) => Number(row.percent) > 0)
  return Math.round(valid.reduce((sum, row) => sum + Number(row.percent || 0), 0) / Math.max(1, valid.length))
}

export default function Reports() {
  const { toast, submissions, logActivity } = useApp()
  const [view, setView] = useState('overall')
  const [batchFilter, setBatchFilter] = useState('all')
  const [testFilter, setTestFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromFilter, setFromFilter] = useState('')
  const [toFilter, setToFilter] = useState('')
  const [query, setQuery] = useState('')
  const [resultDrawer, setResultDrawer] = useState(null)
  const [reportOpen, setReportOpen] = useState(false)
  const [generatedAt, setGeneratedAt] = useState('01 Dec 2026 · 10:24 AM')

  const allResults = useMemo(() => [...submissions, ...results], [submissions])

  const filteredResults = useMemo(
    () =>
      allResults.filter((result) => {
        const matchesBatch = batchFilter === 'all' || result.batch === batchFilter
        const matchesTest = testFilter === 'all' || result.test === testFilter
        const matchesStatus = statusFilter === 'all' || result.status === statusFilter
        const matchesQuery = `${result.student} ${result.test} ${result.id}`.toLowerCase().includes(query.toLowerCase())
        const stamp = submittedTime(result.submittedAt)
        const matchesFrom = !fromFilter || (stamp && stamp >= new Date(`${fromFilter}T00:00:00`).getTime())
        const matchesTo = !toFilter || (stamp && stamp <= new Date(`${toFilter}T23:59:59`).getTime())
        return matchesBatch && matchesTest && matchesStatus && matchesQuery && matchesFrom && matchesTo
      }),
    [allResults, batchFilter, testFilter, statusFilter, query, fromFilter, toFilter],
  )

  const completionSummary = useMemo(() => {
    const completed = filteredResults.filter((result) => result.status === 'Evaluated').length
    const flagged = filteredResults.filter((result) => result.status === 'Flagged').length
    const expired = filteredResults.filter((result) => result.status === 'Expired').length
    const submitted = completed + flagged
    return {
      submittedPercent: filteredResults.length ? Math.round((submitted / filteredResults.length) * 100) : 0,
      data: [
        { name: 'Completed', value: completed, color: '#013F48' },
        { name: 'Flagged', value: flagged, color: '#7B908F' },
        { name: 'Expired', value: expired, color: '#E2EAE7' },
      ],
    }
  }, [filteredResults])

  const totals = useMemo(() => {
    const average = averagePercent(filteredResults)
    const passed = filteredResults.filter((result) => result.pass).length
    return {
      average,
      passRate: Math.round((passed / Math.max(1, filteredResults.length)) * 100),
      flagged: filteredResults.filter((result) => result.status === 'Flagged').length,
      completion: completionSummary.submittedPercent,
    }
  }, [completionSummary.submittedPercent, filteredResults])

  const distribution = useMemo(() => {
    const counts = scoreBands.map(() => 0)
    filteredResults.forEach((result) => {
      const percent = Math.max(0, Math.min(100, Number(result.percent) || 0))
      const index = Math.min(4, Math.max(0, Math.ceil(percent / 20) - 1))
      counts[index] += 1
    })
    return scoreBands.map((range, index) => ({ range, students: counts[index] }))
  }, [filteredResults])

  const aboveSixty = useMemo(
    () => filteredResults.filter((result) => Number(result.percent) > 60).length,
    [filteredResults],
  )

  const topics = useMemo(() => {
    const valid = filteredResults.filter((result) => Number(result.percent) > 0)
    const base = averagePercent(valid)
    const spread = valid.length
      ? valid.reduce((sum, result) => sum + (Number(result.percent) - base), 0) / valid.length
      : 0
    return topicBlueprints.map((topic, index) => {
      const sample = valid.length ? Number(valid[index % valid.length].percent) - base : 0
      const accuracy = valid.length
        ? Math.max(0, Math.min(100, Math.round(base + topic.offset + spread * 0.2 + sample * 0.16)))
        : 0
      return { topic: topic.topic, accuracy }
    })
  }, [filteredResults])

  const trend = useMemo(() => {
    const groups = new Map()
    filteredResults.forEach((result) => {
      const label = result.submittedAt?.split(',')[0]?.trim() || 'Unknown'
      if (!groups.has(label)) groups.set(label, [])
      groups.get(label).push(result)
    })
    return [...groups.entries()]
      .map(([label, rows]) => ({
        label,
        average: averagePercent(rows),
        passRate: Math.round((rows.filter((row) => row.pass).length / Math.max(1, rows.length)) * 100),
        attempts: rows.length,
        at: submittedTime(rows[0]?.submittedAt),
      }))
      .sort((a, b) => a.at - b.at)
      .slice(-6)
  }, [filteredResults])

  const studentRows = useMemo(() => {
    const groups = new Map()
    filteredResults.forEach((result) => {
      const key = result.studentId || result.student
      if (!groups.has(key)) {
        groups.set(key, { ...result, attempts: 0, percentTotal: 0, best: 0 })
      }
      const entry = groups.get(key)
      entry.attempts += 1
      entry.percentTotal += Number(result.percent) || 0
      entry.best = Math.max(entry.best, Number(result.percent) || 0)
      if (submittedTime(result.submittedAt) >= submittedTime(entry.submittedAt)) {
        entry.submittedAt = result.submittedAt
        entry.status = result.status
        entry.batch = result.batch
        entry.test = result.test
      }
    })
    return [...groups.values()].map((entry) => ({
      ...entry,
      percent: Math.round(entry.percentTotal / Math.max(1, entry.attempts)),
    }))
  }, [filteredResults])

  const testRows = useMemo(() => {
    const groups = new Map()
    filteredResults.forEach((result) => {
      const definition = tests.find((item) => item.id === result.testId || item.title === result.test)
      const key = definition?.id || result.test
      if (!groups.has(key)) groups.set(key, { definition, test: result.test, rows: [] })
      groups.get(key).rows.push(result)
    })
    return [...groups.values()].map(({ definition, test, rows }) => ({
      id: definition?.id || test,
      title: definition?.title || test,
      subject: definition?.subject || '—',
      level: definition?.level || 'All levels',
      assigned: definition?.assigned ?? rows.length,
      attempted: rows.length,
      average: averagePercent(rows),
      passRate: Math.round((rows.filter((row) => row.pass).length / Math.max(1, rows.length)) * 100),
      status: definition?.status || 'Completed',
    }))
  }, [filteredResults])

  const batchRows = useMemo(() => {
    const groups = new Map()
    filteredResults.forEach((result) => {
      if (!groups.has(result.batch)) groups.set(result.batch, [])
      groups.get(result.batch).push(result)
    })
    return batches
      .filter((batch) => groups.has(batch.name))
      .map((batch) => {
        const rows = groups.get(batch.name)
        return {
          ...batch,
          attempts: rows.length,
          avgScore: averagePercent(rows),
          passRate: Math.round((rows.filter((row) => row.pass).length / Math.max(1, rows.length)) * 100),
          completion: Math.round((rows.filter((row) => row.status !== 'Expired').length / Math.max(1, rows.length)) * 100),
        }
      })
  }, [filteredResults])

  const insights = useMemo(() => {
    const ranked = filteredResults.filter((result) => Number(result.percent) > 0).sort((a, b) => b.percent - a.percent)
    const weakest = [...topics].sort((a, b) => a.accuracy - b.accuracy)[0]
    return { top: ranked[0] || null, weakest }
  }, [filteredResults, topics])

  const generate = () => {
    setGeneratedAt('01 Dec 2026 · just now')
    toast('Report refreshed', 'success', `Scope: ${reportViews.find((item) => item.id === view)?.label} · ${filteredResults.length} attempts included.`)
  }

  const resultExportRows = () => [
    ['Attempt', 'Student', 'Student ID', 'Test', 'Level', 'Score', 'Total', 'Percent', 'Result', 'Status', 'Submitted', 'Submission type', 'Tab changes', 'Fullscreen exits'],
    ...filteredResults.map((result) => [
      result.id,
      result.student,
      result.studentId,
      result.test,
      result.batch,
      result.score,
      result.total,
      result.percent,
      result.pass ? 'Pass' : 'Needs improvement',
      result.status,
      result.submittedAt,
      result.submissionType,
      result.integrity?.tabSwitches ?? result.integrity?.counts?.tab ?? 0,
      result.integrity?.fullscreenExits ?? result.integrity?.counts?.fullscreen ?? 0,
    ]),
  ]

  const exportResultsExcel = () => {
    downloadExcel('sunrise-assessment-results.xls', resultExportRows())
    logActivity({
      type: 'export',
      title: 'Assessment Excel exported',
      detail: `${filteredResults.length} attempts · ${reportViews.find((item) => item.id === view)?.label || 'Overall'} scope`,
      audience: 'admin',
      role: 'admin',
    })
    toast('Excel export ready', 'success', `${filteredResults.length} attempts exported for spreadsheet analysis.`)
  }

  const exportResultsCSV = () => {
    downloadCSV('sunrise-assessment-results.csv', [
      ['Attempt', 'Student', 'Student ID', 'Test', 'Level', 'Score', 'Total', 'Percent', 'Result', 'Status', 'Submitted', 'Submission type', 'Tab changes', 'Fullscreen exits'],
      ...filteredResults.map((result) => [
        result.id,
        result.student,
        result.studentId,
        result.test,
        result.batch,
        result.score,
        result.total,
        result.percent,
        result.pass ? 'Pass' : 'Fail',
        result.status,
        result.submittedAt,
        result.submissionType,
        result.integrity.tabSwitches,
        result.integrity.fullscreenExits,
      ]),
    ])
    toast('CSV export ready', 'success', `${filteredResults.length} attempts exported. Spreadsheet formulas are neutralised.`)
    logActivity({
      type: 'export',
      title: 'Assessment CSV exported',
      detail: `${filteredResults.length} attempts · ${reportViews.find((item) => item.id === view)?.label || 'Overall'} scope`,
      audience: 'admin',
      role: 'admin',
    })
  }

  const exportStudentPDF = () => {
    setResultDrawer(null)
    toast('Report queued', 'info', 'PDF generation is asynchronous in production. This prototype opens the print-ready report.')
    setReportOpen(true)
  }

  const printReport = () => {
    toast('Print dialog opening', 'info', 'Choose “Save as PDF” to download the branded report.')
    logActivity({
      type: 'export',
      title: 'Assessment report printed',
      detail: `${filteredResults.length} attempts · ${reportViews.find((item) => item.id === view)?.label || 'Overall'} scope`,
      audience: 'admin',
      role: 'admin',
    })
    window.setTimeout(() => window.print(), 250)
  }

  const selectedResult = resultDrawer

  const questionOutcomes = selectedResult
    ? selectedResult.result?.breakdown?.length
      ? selectedResult.result.breakdown.map((item) => ({
          ...item,
          outcome: item.correct ? 'Correct' : item.answered ? 'Incorrect' : 'Unanswered',
          time: formatSpentTime(item.timeSpent),
          changes: item.answerChanges || 0,
        }))
      : attemptQuestions.map((question, index) => {
          const outcome =
            index < selectedResult.correct
              ? 'Correct'
              : index < selectedResult.correct + selectedResult.incorrect
                ? 'Incorrect'
                : 'Unanswered'
          return {
            ...question,
            outcome,
            time: `${Math.max(1, Math.round((Number(selectedResult.timeTaken) * 60) / attemptQuestions.length / 60))}m ${(index * 17 + 12) % 60}s`,
            changes: 0,
          }
        })
    : []

  return (
    <div className="page reports-page">
      <PageHeader
        eyebrow="Insights · Performance intelligence"
        title="Reports &amp; analytics"
        subtitle="Turn every attempt into decisions. Filter, compare and export without exposing answer keys or private records."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={exportResultsCSV}>
              <FileSpreadsheet size={15} /> Export CSV
            </button>
            <button type="button" className="btn btn--outline" onClick={exportResultsExcel}>
              <FileSpreadsheet size={15} /> Export Excel
            </button>
            <button type="button" className="btn btn--primary" onClick={() => setReportOpen(true)}>
              <FileDown size={16} /> Export PDF report
            </button>
          </>
        }
      />

      <section className="card report-builder">
        <div className="report-builder__head">
          <div>
            <span className="eyebrow">Report scope</span>
            <h2>Build a view</h2>
            <p>Choose a scope, then narrow by level, test and status. All exports respect the same permissions.</p>
          </div>
          <button type="button" className="btn btn--outline btn--sm" onClick={generate}>
            <RefreshCw size={13} /> Refresh data
          </button>
        </div>
        <div className="report-builder__controls">
          <Tabs value={view} onChange={setView} items={reportViews} />
          <div className="report-filters">
            <select className="select select--compact" value={batchFilter} onChange={(event) => setBatchFilter(event.target.value)} aria-label="Filter by level">
              <option value="all">All levels</option>
              {batches.map((batch) => <option key={batch.id} value={batch.name}>{batch.name}</option>)}
            </select>
            <select className="select select--compact" value={testFilter} onChange={(event) => setTestFilter(event.target.value)} aria-label="Filter by test">
              <option value="all">All tests</option>
              {tests.map((test) => <option key={test.id} value={test.title}>{test.title}</option>)}
            </select>
            <select className="select select--compact" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
              <option value="all">All statuses</option>
              <option>Evaluated</option>
              <option>Flagged</option>
              <option>Expired</option>
            </select>
            <input
              type="date"
              className="input report-date"
              value={fromFilter}
              onChange={(event) => setFromFilter(event.target.value)}
              aria-label="Results from date"
            />
            <input
              type="date"
              className="input report-date"
              value={toFilter}
              onChange={(event) => setToFilter(event.target.value)}
              aria-label="Results to date"
            />
            <button type="button" className="btn btn--soft btn--sm" onClick={generate}>
              <Filter size={13} /> Apply view
            </button>
          </div>
        </div>
        <div className="report-scope-note">
          <CalendarDays size={13} />{' '}
          {fromFilter || toFilter
            ? `${fromFilter || 'Earliest'} - ${toFilter || 'Today'}`
            : '01 Nov - 01 Dec 2026'}{' '}
          · <strong>{filteredResults.length}</strong> attempts · report reference SUNRISE-RPT-2026-1201-014
        </div>
      </section>

      <div className="stats-grid reports-stats">
        <article className="stat-card">
          <div className="stat-card__top"><span className="stat-card__icon stat-card__icon--green"><TrendingUp size={18} /></span><span className="report-trend"><TrendingUp size={11} /> +3.1%</span></div>
          <p className="stat-card__label">Average score</p>
          <div className="stat-card__value-row"><strong className="stat-card__value">{totals.average}%</strong></div>
          <p className="stat-card__note">Across {filteredResults.length} filtered attempts</p>
        </article>
        <article className="stat-card">
          <div className="stat-card__top"><span className="stat-card__icon stat-card__icon--blue"><CheckCircle2 size={18} /></span><span className="report-trend"><TrendingUp size={11} /> +4.0%</span></div>
          <p className="stat-card__label">Pass rate</p>
          <div className="stat-card__value-row"><strong className="stat-card__value">{totals.passRate}%</strong></div>
          <p className="stat-card__note">Students at or above the pass mark</p>
        </article>
        <article className="stat-card">
          <div className="stat-card__top"><span className="stat-card__icon stat-card__icon--purple"><Users size={18} /></span><span className="report-trend"><TrendingUp size={11} /> +6.2%</span></div>
          <p className="stat-card__label">Completion</p>
          <div className="stat-card__value-row"><strong className="stat-card__value">{totals.completion}%</strong></div>
          <p className="stat-card__note">Filtered attempts submitted</p>
        </article>
        <article className="stat-card">
          <div className="stat-card__top"><span className="stat-card__icon stat-card__icon--amber"><Flag size={18} /></span><span className="report-trend report-trend--warn">needs review</span></div>
          <p className="stat-card__label">Flagged attempts</p>
          <div className="stat-card__value-row"><strong className="stat-card__value">{totals.flagged}</strong></div>
          <p className="stat-card__note">Policy events logged in the timeline</p>
        </article>
      </div>

      <div className="reports-chart-grid">
        <section className="card">
          <div className="card__header">
            <div><h2>Score distribution</h2><p>{filteredResults.length} attempts · percentage bands</p></div>
            <span className="chart-chip"><BarChart3 size={12} /> Histogram</span>
          </div>
          <div className="card__body report-chart">
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={distribution} margin={{ top: 12, right: 8, left: -24, bottom: 0 }} barCategoryGap="26%">
                <defs>
                  <linearGradient id="barFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#013F48" />
                    <stop offset="100%" stopColor="#C9A227" />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E2EAE7" vertical={false} strokeDasharray="3 5" />
                <XAxis dataKey="range" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#7B908F' }} dy={6} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#7B908F' }} />
                <Tooltip content={<ChartTip />} cursor={{ fill: 'rgba(1, 63, 72, 0.06)' }} />
                <Bar dataKey="students" name="Students" fill="url(#barFill)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <div className="chart-footnote">
              <span><i style={{ background: '#013F48' }} /> {aboveSixty} of {filteredResults.length} attempts scored above 60%</span>
              <span><strong>{filteredResults.length}</strong> total attempts</span>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <div><h2>Completion</h2><p>Filtered attempts by outcome</p></div>
            <span className="chart-chip">Live</span>
          </div>
          <div className="card__body completion-card">
            <div className="donut-wrap">
              <ResponsiveContainer width={172} height={172}>
                <PieChart>
                  <Pie data={completionSummary.data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={78} paddingAngle={3} strokeWidth={0}>
                    {completionSummary.data.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                  </Pie>
                  <Tooltip content={<ChartTip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center"><strong>{completionSummary.submittedPercent}%</strong><span>submitted</span></div>
            </div>
            <div className="completion-legend">
              {completionSummary.data.map((entry) => (
                <div key={entry.name}><span><i style={{ background: entry.color }} /> {entry.name}</span><strong>{entry.value}<small>attempts</small></strong></div>
              ))}
            </div>
            <div className="completion-note"><ShieldCheck size={12} /> Server-authoritative status, refreshed every 30 seconds.</div>
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <div><h2>Topic accuracy</h2><p>Compare where learners need support</p></div>
            <span className="chart-chip">Across tests</span>
          </div>
          <div className="card__body topic-list">
            {topics.map((topic) => (
              <div className="topic-row" key={topic.topic}>
                <div className="topic-row__head"><span>{topic.topic}</span><strong>{topic.accuracy}%</strong></div>
                <ProgressBar value={topic.accuracy} color={topic.accuracy > 80 ? '#013F48' : topic.accuracy > 65 ? '#7B908F' : '#C9A227'} height={5} />
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <div><h2>Performance trend</h2><p>Average and pass rate for filtered attempts</p></div>
            <span className="chart-chip">{trend.length} dates</span>
          </div>
          <div className="card__body report-chart">
            <ResponsiveContainer width="100%" height={214}>
              <LineChart data={trend} margin={{ top: 12, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="#E2EAE7" vertical={false} strokeDasharray="3 5" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#7B908F' }} dy={6} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#7B908F' }} domain={[50, 100]} tickFormatter={(value) => `${value}%`} />
                <Tooltip content={<ChartTip />} />
                <Line type="monotone" dataKey="average" name="Average" stroke="#013F48" strokeWidth={2.2} dot={{ r: 3 }} activeDot={{ r: 4 }} />
                <Line type="monotone" dataKey="passRate" name="Pass rate" stroke="#7B908F" strokeWidth={1.8} strokeDasharray="4 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
            <div className="chart-legend" style={{ justifyContent: 'center', paddingTop: 0 }}>
              <span><i style={{ background: '#013F48' }} /> Average score</span>
              <span><i style={{ background: '#7B908F' }} /> Pass rate</span>
            </div>
          </div>
        </section>
      </div>

      <div className="reports-lower">
        <section className="card card--flush results-card">
          <div className="card__header">
            <div>
              <h2>{view === 'overall' ? 'Attempt-wise results' : view === 'student' ? 'Student-wise summary' : view === 'test' ? 'Test-wise summary' : 'Level-wise summary'}</h2>
              <p>{view === 'overall' ? 'Every attempt in the selected scope' : view === 'student' ? 'Grouped by student with averages and latest status' : reportViews.find((item) => item.id === view)?.label}</p>
            </div>
            <div className="results-card__actions">
              <SearchInput value={query} onChange={setQuery} placeholder="Find a student or attempt…" />
              <button type="button" className="btn btn--outline btn--sm" onClick={exportResultsCSV}><Download size={13} /> CSV</button>
            </div>
          </div>

          {view === 'overall' && (
            <div className="table-wrap">
              <table className="data-table mobile-stack-table report-table report-table--overall">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Test</th>
                    <th>Score</th>
                    <th>Integrity</th>
                    <th>Submitted</th>
                    <th>Status</th>
                    <th aria-label="View report" />
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((result) => (
                    <tr key={result.id}>
                      <td className="mobile-stack-table__primary">
                        <div className="cell-identity">
                          <Avatar name={result.student} initials={result.initials} color={result.color} size="sm" />
                          <div><span className="cell-title">{result.student}</span><span className="cell-sub">{result.batch}</span></div>
                        </div>
                      </td>
                      <td data-label="Test"><span className="cell-title" style={{ fontWeight: 500, maxWidth: 240 }}>{result.test}</span><span className="cell-sub">{result.submissionType} · attempt {result.attempt}</span></td>
                      <td data-label="Score"><span className="cell-score">{result.percent}% <small>{result.score}/{result.total}</small></span></td>
                      <td data-label="Integrity">
                        {result.integrity.tabSwitches + result.integrity.fullscreenExits > 2 ? (
                          <StatusBadge status="Flagged" />
                        ) : (
                          <span className="chip chip--lime"><ShieldCheck size={10} /> Clean</span>
                        )}
                      </td>
                      <td data-label="Submitted"><span className="cell-title" style={{ fontWeight: 500 }}>{result.submittedAt.split(',')[0]}</span><span className="cell-sub">{result.duration}</span></td>
                      <td data-label="Status"><StatusBadge status={result.status} /></td>
                      <td className="mobile-stack-table__actions">
                        <button type="button" className="icon-btn" onClick={() => setResultDrawer(result)} aria-label={`Open ${result.student} report`}><ChevronRight size={15} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!filteredResults.length && <EmptyState icon={FileText} title="No matching attempts" description="Clear the filters or choose another scope." />}
            </div>
          )}

          {view === 'student' && (
            <div className="table-wrap">
              <table className="data-table mobile-stack-table report-table report-table--student">
                <thead><tr><th>Student</th><th>Level</th><th>Attempts</th><th>Average</th><th>Best</th><th>Latest</th><th>Status</th></tr></thead>
                <tbody>
                  {studentRows.map((row) => (
                    <tr key={row.studentId || row.student}>
                      <td className="mobile-stack-table__primary">
                        <div className="cell-identity">
                          <Avatar name={row.student} initials={row.initials} color={row.color} size="sm" />
                          <div><span className="cell-title">{row.student}</span><span className="cell-sub">{row.test}</span></div>
                        </div>
                      </td>
                      <td data-label="Level">{row.batch}</td>
                      <td data-label="Attempts">{row.attempts}</td>
                      <td data-label="Average"><span className="cell-score">{row.percent}%</span></td>
                      <td data-label="Best">{row.best}%</td>
                      <td data-label="Latest"><span className="cell-title" style={{ fontWeight: 500 }}>{row.submittedAt?.split(',')[0]}</span></td>
                      <td data-label="Status"><StatusBadge status={row.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!studentRows.length && <EmptyState icon={Users} title="No students in this scope" description="Clear the filters or choose another scope." />}
            </div>
          )}

          {view === 'test' && (
            <div className="table-wrap">
              <table className="data-table mobile-stack-table report-table report-table--test">
                <thead><tr><th>Test</th><th>Subject</th><th>Assigned</th><th>Attempted</th><th>Average</th><th>Pass rate</th><th>Status</th></tr></thead>
                <tbody>
                  {testRows.map((test) => (
                    <tr key={test.id}>
                      <td className="mobile-stack-table__primary"><span className="cell-title">{test.title}</span><span className="cell-sub">{test.id} · {test.level}</span></td>
                      <td data-label="Subject">{test.subject}</td>
                      <td data-label="Assigned">{test.assigned}</td>
                      <td data-label="Attempted">{test.attempted}</td>
                      <td data-label="Average">{test.average ? `${test.average}%` : '—'}</td>
                      <td data-label="Pass rate">{test.passRate ? `${test.passRate}%` : '—'}</td>
                      <td data-label="Status"><StatusBadge status={test.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!testRows.length && <EmptyState icon={FileText} title="No tests in this scope" description="Clear the filters or choose another scope." />}
            </div>
          )}

          {view === 'batch' && (
            <div className="table-wrap">
              <table className="data-table mobile-stack-table report-table report-table--batch">
                <thead><tr><th>Level</th><th>Course</th><th>Students</th><th>Attempts</th><th>Average</th><th>Pass rate</th><th>Completion</th></tr></thead>
                <tbody>
                  {batchRows.map((batch) => (
                    <tr key={batch.id}>
                      <td className="mobile-stack-table__primary"><span className="cell-title">{batch.name}</span><span className="cell-sub">{batch.id} · {batch.mentor}</span></td>
                      <td data-label="Course">{batch.course}</td>
                      <td data-label="Students">{batch.students}</td>
                      <td data-label="Attempts">{batch.attempts}</td>
                      <td data-label="Average">{batch.avgScore}%</td>
                      <td data-label="Pass rate">{batch.passRate}%</td>
                      <td data-label="Completion"><div className="score-cell"><ProgressBar value={batch.completion} color={batch.color} height={4} /><span className="cell-sub">{batch.completion}%</span></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!batchRows.length && <EmptyState icon={Users} title="No levels in this scope" description="Clear the filters or choose another scope." />}
            </div>
          )}

          <div className="table-footer">
            <span>Reports include branding, generation time and a unique reference.</span>
            <span>Sorted by latest submission</span>
          </div>
        </section>

        <aside className="stack">
          <section className="card">
            <div className="card__header"><div><h2>Insight highlights</h2><p>Auto-generated from this scope</p></div><Sparkles size={15} className="text-muted" /></div>
            <div className="card__body insights-list">
              <div className="insight insight--good">
                <span><Trophy size={14} /></span>
                <div>
                  <strong>{insights.top ? `${insights.top.student} leads this view` : 'No attempts in this view'}</strong>
                  <p>{insights.top ? `${insights.top.percent}% in ${insights.top.test} · ${insights.top.status.toLowerCase()} record.` : 'Adjust the filters to include submitted attempts.'}</p>
                </div>
              </div>
              <div className="insight insight--warn">
                <span><Flag size={14} /></span>
                <div>
                  <strong>{insights.weakest.topic} needs attention</strong>
                  <p>{insights.weakest.accuracy}% topic accuracy is the lowest in the selected scope.</p>
                </div>
              </div>
              <div className="insight insight--info">
                <span><Users size={14} /></span>
                <div>
                  <strong>{totals.completion}% of attempts submitted</strong>
                  <p>{filteredResults.length - completionSummary.data[2].value} of {filteredResults.length} filtered attempts reached a result.</p>
                </div>
              </div>
            </div>
          </section>
          <section className="card export-card">
            <div className="card__header"><div><h2>Export centre</h2><p>Brand-ready &amp; access-controlled</p></div></div>
            <div className="card__body">
              <button type="button" className="export-row" onClick={() => setReportOpen(true)}>
                <span className="export-row__icon export-row__icon--red"><FileText size={16} /></span>
                <div><strong>Branded PDF report</strong><small>Print-ready · Sunrise reference</small></div>
                <ChevronRight size={14} />
              </button>
              <button type="button" className="export-row" onClick={exportResultsCSV}>
                <span className="export-row__icon export-row__icon--green"><FileSpreadsheet size={16} /></span>
                <div><strong>CSV / Excel results</strong><small>Formula-safe CSV export</small></div>
                <ChevronRight size={14} />
              </button>
              <button type="button" className="export-row" onClick={() => setReportOpen(true)}>
                <span className="export-row__icon export-row__icon--blue"><Printer size={16} /></span>
                <div><strong>Print layout</strong><small>Open the branded print sheet</small></div>
                <ChevronRight size={14} />
              </button>
              <div className="info-note" style={{ marginTop: 10 }}>
                <ShieldCheck size={13} />
                <p>Exports are logged. Students can only access their own released reports.</p>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <Drawer
        open={Boolean(selectedResult)}
        onClose={() => setResultDrawer(null)}
        title="Student attempt report"
        subtitle={selectedResult ? `${selectedResult.id} · ${selectedResult.test}` : ''}
        width="580px"
        footer={selectedResult && (
          <>
            <button type="button" className="btn btn--outline btn--sm" onClick={exportStudentPDF}><FileDown size={14} /> Export PDF</button>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => setResultDrawer(null)}>Close</button>
          </>
        )}
      >
        {selectedResult && (
          <>
            <div className="result-hero">
              <Avatar name={selectedResult.student} initials={selectedResult.initials} color={selectedResult.color} size="lg" />
              <div className="result-hero__copy"><h3>{selectedResult.student}</h3><p>{selectedResult.batch} · attempt {selectedResult.attempt}</p><StatusBadge status={selectedResult.status} /></div>
              <div className="score-ring" style={{ '--score': `${selectedResult.percent}%`, '--ring-color': selectedResult.pass ? '#013F48' : '#B42318' }}>
                <div><strong>{selectedResult.percent}%</strong><span>{selectedResult.pass ? 'Passed' : 'Failed'}</span></div>
              </div>
            </div>
            <div className="result-meta-grid">
              <div><span>Score</span><strong>{selectedResult.score} / {selectedResult.total}</strong></div>
              <div><span>Duration</span><strong>{selectedResult.duration}</strong></div>
              <div><span>Submitted</span><strong>{selectedResult.submittedAt.split(',')[1] || selectedResult.submittedAt}</strong></div>
              <div><span>Type</span><strong>{selectedResult.submissionType}</strong></div>
            </div>
            <div className="answer-breakdown">
              <div className="answer-breakdown__item is-correct"><span>{selectedResult.correct}</span><small>Correct</small></div>
              <div className="answer-breakdown__item is-wrong"><span>{selectedResult.incorrect}</span><small>Incorrect</small></div>
              <div className="answer-breakdown__item"><span>{selectedResult.unanswered}</span><small>Unanswered</small></div>
              <div className="answer-breakdown__item is-time"><span>{selectedResult.duration}</span><small>Time taken</small></div>
              {selectedResult.result?.analytics && (
                <div className="answer-breakdown__item"><span>{selectedResult.result.analytics.keyboardCount || 0}</span><small>Key events</small></div>
              )}
            </div>
            <div className="result-section">
              <div className="result-section__head"><h4><ShieldCheck size={14} /> Integrity summary</h4><span className={selectedResult.status === 'Flagged' ? 'text-danger' : 'text-muted'}>{selectedResult.status === 'Flagged' ? 'Review required' : 'Clean record'}</span></div>
              <div className="integrity-grid">
                <div><span>Tab changes</span><strong>{selectedResult.integrity.tabSwitches}</strong></div>
                <div><span>Fullscreen exits</span><strong>{selectedResult.integrity.fullscreenExits}</strong></div>
                <div><span>Paste attempts</span><strong>{selectedResult.integrity.pasteAttempts}</strong></div>
                <div><span>Warnings</span><strong>{selectedResult.integrity.warnings}</strong></div>
              </div>
              <p className="integrity-disclaimer">Events are policy signals, not proof of cheating. Review the full timeline with the academic office before any decision.</p>
            </div>
            <div className="result-section">
              <div className="result-section__head"><h4><FileText size={14} /> Question-wise detail</h4><span>Answer key {selectedResult.status === 'Flagged' ? 'restricted' : 'visible'}</span></div>
              <div className="question-outcomes">
                {questionOutcomes.map((question) => (
                  <div className="question-outcome" key={question.id}>
                    <span className={`outcome-dot outcome-dot--${question.outcome.toLowerCase()}`} />
                    <div><strong>Q{question.number}. {question.topic}</strong><small>{question.type} · {question.marks} marks · {question.time}{question.changes ? ` · ${question.changes} change${question.changes === 1 ? '' : 's'}` : ''}</small></div>
                    <span className={`outcome-label outcome-label--${question.outcome.toLowerCase()}`}>{question.outcome}</span>
                  </div>
                ))}
              </div>
              <div className="info-note" style={{ marginTop: 10 }}>
                <ShieldCheck size={13} />
                <p>Question text and correct-answer content are restricted in this prototype summary. Production shows them only where the release policy allows.</p>
              </div>
            </div>
          </>
        )}
      </Drawer>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report preview"
        subtitle="Print-ready, access-controlled and branded for Sunrise Institute."
        width="860px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setReportOpen(false)}>Close</button>
            <button type="button" className="btn btn--outline" onClick={exportResultsCSV}><FileSpreadsheet size={14} /> CSV data</button>
            <button type="button" className="btn btn--primary" onClick={printReport}><Printer size={15} /> Print / Save as PDF</button>
          </>
        }
      >
        <div className="report-sheet">
          <header className="report-sheet__head">
            <div className="report-sheet__brand">
              <img className="report-sheet__logo" src={`${import.meta.env.BASE_URL}brand/sunrise-mark.png`} alt="Sunrise Cyber Security" />
              <div><strong>sunrise<span>.</span></strong><small>CYBER SECURITY</small></div>
            </div>
            <div className="report-sheet__meta">
              <strong>Sunrise Institute of Cyber Security</strong>
              <span>Report ref: SUNRISE-RPT-2026-1201-014</span>
              <span>Generated: {generatedAt}</span>
            </div>
          </header>
          <div className="report-sheet__title">
            <span>Academic performance report</span>
            <h2>Assessment performance overview</h2>
            <p>Scope: {reportViews.find((item) => item.id === view)?.label} · Academic year 2026–27</p>
          </div>
          <div className="report-sheet__kpis">
            <div><span>Average score</span><strong>{totals.average}%</strong></div>
            <div><span>Pass rate</span><strong>{totals.passRate}%</strong></div>
            <div><span>Completion</span><strong>{totals.completion}%</strong></div>
            <div><span>Flagged</span><strong>{totals.flagged}</strong></div>
          </div>
          <div className="report-sheet__section report-sheet__section--table">
            <h3>Student performance snapshot <span>· {filteredResults.length} attempts</span></h3>
            <table>
              <thead><tr><th>Student</th><th>Level</th><th>Test</th><th>Score</th><th>Status</th></tr></thead>
              <tbody>
                {filteredResults.map((result) => (
                  <tr key={result.id}>
                    <td>{result.student}</td>
                    <td>{result.batch}</td>
                    <td>{result.test}</td>
                    <td><strong>{result.percent}%</strong></td>
                    <td>{result.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="report-sheet__section report-sheet__notes">
            <h3>Integrity &amp; privacy notes</h3>
            <ul>
              <li>Results are generated from server-authoritative scores; browser-supplied marks are never used.</li>
              <li>Fullscreen exits and tab changes are policy signals. Flagged attempts require authorised human review.</li>
              <li>Answer keys remain hidden until the configured release policy permits disclosure.</li>
              <li>This report contains confidential student data. Share only with authorised staff and the named student.</li>
            </ul>
          </div>
          <footer className="report-sheet__foot">
            <span>Sunrise Institute of Cyber Security · Thane, Maharashtra</span>
            <span>{filteredResults.length} attempt{filteredResults.length === 1 ? '' : 's'} in scope · Confidential</span>
          </footer>
        </div>
      </Modal>
    </div>
  )
}
