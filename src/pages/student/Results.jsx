import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BookOpen,
  ChevronRight,
  ClipboardList,
  Download,
  Search,
  ShieldCheck,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import { EmptyState, PageHeader, SearchInput, StatusBadge, Tabs } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { studentResults } from '../../data/mockData'
import { downloadCSV } from '../../lib/utils'
import { isResultReleased } from '../../lib/resultRelease'

export default function StudentResults() {
  const { session, submissions, tests, toast } = useApp()
  const [tab, setTab] = useState('all')
  const [query, setQuery] = useState('')

  const allResults = useMemo(() => {
    const shared = submissions
      .filter((item) => item.studentId === (session?.id || 'STU-2026-041') && item.studentView && item.status !== 'Awaiting evaluation')
      .filter((item) => {
        const policy = item.releaseResults || item.studentView.releaseResults
        if (!policy) return true
        const definition = tests.find((test) => test.id === item.testId)
        return isResultReleased(
          { id: item.testId, releaseResults: policy, status: definition?.status },
          item.testId,
        )
      })
      .map((item) => item.studentView)
    const seen = new Set(shared.map((item) => item.id))
    return [...shared, ...studentResults.filter((item) => !seen.has(item.id))]
  }, [submissions, session, tests])

  const filtered = useMemo(
    () =>
      allResults.filter((result) => {
        const matchesTab = tab === 'all' || result.subject.toLowerCase() === tab
        const matchesQuery = `${result.title} ${result.subject}`.toLowerCase().includes(query.toLowerCase())
        return matchesTab && matchesQuery
      }),
    [allResults, tab, query],
  )

  const best = allResults.length ? Math.max(...allResults.map((result) => result.percent)) : 0
  const average = allResults.length
    ? Math.round(allResults.reduce((sum, result) => sum + result.percent, 0) / allResults.length)
    : 0

  const exportResults = () => {
    downloadCSV(
      'aarav-mehta-results.csv',
      ['Test', 'Subject', 'Date', 'Score', 'Total', 'Percent', 'Rank', 'Integrity'],
      allResults.map((result) => [
        result.title,
        result.subject,
        result.date,
        result.score,
        result.total,
        result.percent,
        result.rank || '',
        result.integrity,
      ]),
    )
    toast('Results exported', 'success', 'A CSV copy of your released results has been downloaded.')
  }

  return (
    <div className="student-page student-results-page">
      <PageHeader
        eyebrow="My learning · Results"
        title="My results"
        subtitle="Open any released result to see your score, topic breakdown and question review."
        actions={
          <button type="button" className="btn btn--outline" onClick={exportResults}>
            <Download size={15} /> Export CSV
          </button>
        }
      />

      <div className="student-results-stats student-results-stats--simple">
        <article>
          <span className="student-results-stats__icon student-results-stats__icon--lime"><TrendingUp size={16} /></span>
          <div><strong>{average}%</strong><span>Average score</span></div>
          <small>Across released tests</small>
        </article>
        <article>
          <span className="student-results-stats__icon student-results-stats__icon--blue"><Trophy size={16} /></span>
          <div><strong>{best}%</strong><span>Best result</span></div>
          <small>Recon &amp; Footprinting checkpoint</small>
        </article>
        <article>
          <span className="student-results-stats__icon student-results-stats__icon--purple"><ClipboardList size={16} /></span>
          <div><strong>{allResults.length}</strong><span>Released results</span></div>
          <small>This academic year</small>
        </article>
      </div>

      <section className="card card--flush student-results-list-card">
        <div className="filter-bar">
          <div className="filter-bar__left">
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { id: 'all', label: 'All results', count: allResults.length },
                { id: 'vapt', label: 'VAPT', count: allResults.filter((result) => result.subject.toLowerCase() === 'vapt').length },
                { id: 'network security', label: 'Network Security', count: allResults.filter((result) => result.subject.toLowerCase() === 'network security').length },
              ]}
            />
          </div>
          <div className="filter-bar__right">
            <SearchInput value={query} onChange={setQuery} placeholder="Search results…" />
            <span className="filter-count">{filtered.length} shown</span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No results match"
            description="Try a different subject or clear your search."
            action={<button type="button" className="btn btn--outline btn--sm" onClick={() => { setTab('all'); setQuery('') }}>Clear filters</button>}
          />
        ) : (
          <div className="student-full-results">
            {filtered.map((result) => (
              <article className="student-full-result" key={result.id}>
                <div className={`student-full-result__score ${result.percent >= 80 ? 'is-high' : 'is-mid'}`}>
                  <strong>{result.percent}%</strong>
                  <small>{result.score} / {result.total} marks</small>
                </div>
                <div className="student-full-result__copy">
                  <div className="student-full-result__top">
                    <span className="student-full-result__subject">{result.subject}</span>
                    <StatusBadge status={result.status} />
                    <span className={`student-integrity-chip ${result.integrity === 'Clean' ? 'is-clean' : 'is-warn'}`}>
                      <ShieldCheck size={11} /> {result.integrity}
                    </span>
                  </div>
                  <h3>{result.title}</h3>
                  <div className="student-full-result__meta">
                    <span>{result.date}</span>
                    {result.rank && <span>Rank #{result.rank}</span>}
                    <span>{result.total} marks</span>
                  </div>
                  <div className="student-full-result__bar">
                    <span style={{ width: `${result.percent}%` }} />
                  </div>
                </div>
                <div className="student-full-result__actions">
                  <Link to={`/student/result/${result.testId}`} className="btn btn--outline btn--sm">
                    View breakdown <ChevronRight size={13} />
                  </Link>
                  <span>Released by faculty</span>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="table-footer">
          <span><BookOpen size={12} /> Only released results appear here</span>
          <span>Open a result for the topic breakdown and review.</span>
        </div>
      </section>
    </div>
  )
}
