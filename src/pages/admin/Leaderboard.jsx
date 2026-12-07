import { useMemo, useState } from 'react'
import {
  Award,
  CheckCircle2,
  Clock3,
  Crown,
  Download,
  Eye,
  EyeOff,
  Flag,
  Lock,
  Medal,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react'
import {
  Avatar,
  Field,
  Modal,
  PageHeader,
  ProgressBar,
  Tabs,
} from '../../components/ui'
import { studentLeaderboard } from '../../data/mockData'
import { useApp } from '../../context/AppContext'
import { buildProgramLevelOptions, levelOrder } from '../../lib/levels'
import { downloadCSV } from '../../lib/utils'
import { readLeaderboardConfig, writeLeaderboardConfig } from '../../lib/leaderboard'

const parseTime = (value = '00m 00s') => {
  const match = value.match(/(\d+)m\s*(\d+)s/)
  if (!match) return 9999
  return Number(match[1]) * 60 + Number(match[2])
}

const maskName = (name, privacy) => {
  if (privacy === 'full') return name
  const parts = name.split(' ')
  if (privacy === 'partial') return `${parts[0]} ${parts[1]?.[0] || ''}.`
  return `Student ${String(name.length).padStart(2, '0')}`
}

const buildBatchBoard = (batches) =>
  batches
    .filter((batch) => batch.status !== 'Archived')
    .map((batch, index) => ({
      rank: index + 1,
      name: batch.name,
      code: batch.code,
      initials: batch.code,
      batch: batch.course,
      score: batch.avgScore,
      time: `${batch.students} students`,
      students: Number(batch.students) || 0,
      color: batch.color,
      attendance: batch.attendance,
    }))
    .sort((a, b) => b.score - a.score)
    .map((batch, index) => ({ ...batch, rank: index + 1 }))

export default function Leaderboard() {
  const { session, batches, toast } = useApp()
  const studentViewer = session?.role === 'student'
  const batchBoard = useMemo(() => buildBatchBoard(batches), [batches])
  const [scope, setScope] = useState('students')
  const [testName] = useState('CEH v13 · Recon & Scanning Diagnostic')
  const [levelFilter, setLevelFilter] = useState('all')
  const initialConfig = readLeaderboardConfig()
  const [privacy, setPrivacy] = useState(initialConfig.privacy)
  const [tieBreaker, setTieBreaker] = useState(initialConfig.tieBreaker)
  const [showBatch, setShowBatch] = useState(initialConfig.showBatch)
  const [released, setReleased] = useState(initialConfig.released)
  const [configOpen, setConfigOpen] = useState(false)
  const [configDraft, setConfigDraft] = useState(initialConfig)

  const levelOptions = useMemo(() => buildProgramLevelOptions(batches), [batches])
  const activeLevel = scope === 'students'
    ? levelOptions.find((level) => String(level.number) === String(levelFilter))
    : null
  const levelLabelFor = (row) => {
    const number = levelOrder(row.batch)
    const level = levelOptions.find((item) => item.number === number)
    return level?.label || row.batch
  }

  const board = useMemo(() => {
    const source = scope === 'students' ? studentLeaderboard : batchBoard
    const filtered = scope === 'students' && levelFilter !== 'all'
      ? source.filter((row) => levelOrder(row.batch) === Number(levelFilter))
      : source
    return [...filtered]
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score
        return tieBreaker === 'Shared rank' ? 0 : parseTime(a.time) - parseTime(b.time)
      })
      .map((row, index) => ({ ...row, rank: index + 1 }))
  }, [scope, levelFilter, tieBreaker, batchBoard])

  const metrics = useMemo(() => {
    const scores = board.map((row) => Number(row.score) || 0)
    const average = scores.length
      ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length)
      : 0
    const highest = board[0]
    const participants = scope === 'students'
      ? board.length
      : board.reduce((total, row) => total + (Number(row.students) || 0), 0)
    return {
      average,
      highest,
      participants,
      topName: highest?.name || '—',
      topScore: highest?.score || 0,
      activeLabel: activeLevel?.label || 'All levels',
    }
  }, [board, scope, activeLevel])

  const openConfig = () => {
    setConfigDraft({ privacy, tieBreaker, showBatch, released, releaseTiming: 'After test window closes' })
    setConfigOpen(true)
  }

  const saveConfig = () => {
    setPrivacy(configDraft.privacy)
    setTieBreaker(configDraft.tieBreaker)
    setShowBatch(configDraft.showBatch)
    setReleased(configDraft.released)
    writeLeaderboardConfig(configDraft)
    setConfigOpen(false)
    toast('Leaderboard settings saved', 'success', 'Visibility and tie-break rules now apply to the student leaderboard.')
  }

  const exportBoard = () => {
    downloadCSV('sunrise-leaderboard.csv', [
      ['Rank', scope === 'students' ? 'Student' : 'Level', 'Level / Course', 'Score', scope === 'students' ? 'Completion time' : 'Students', scope === 'students' ? 'Integrity' : 'Attendance'],
      ...board.map((row) => [
        row.rank,
        scope === 'students' ? maskName(row.name, privacy) : row.name,
        scope === 'students' ? levelLabelFor(row) : row.batch,
        `${row.score}%`,
        row.time,
        scope === 'students' ? (row.integrity || 'Clean') : `${row.attendance}%`,
      ]),
    ])
    toast('Leaderboard exported', 'success', 'Export respects the current privacy setting.')
  }

  const podiumOrder = [board[1], board[0], board[2]].filter(Boolean)

  return (
    <div className="page leaderboard-page">
      <PageHeader
        eyebrow="Insights · Recognition"
        title="Leaderboard"
        subtitle="Celebrate progress without exposing private details. Rankings use score first, then the configured tie-break rule."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={exportBoard}>
              <Download size={15} /> Export
            </button>
            <button type="button" className="btn btn--primary" onClick={openConfig}>
              <Settings2 size={15} /> Configure leaderboard
            </button>
          </>
        }
      />

      <section className="leaderboard-hero">
        <div className="leaderboard-hero__bg" aria-hidden="true" />
        <div className="leaderboard-hero__copy">
          <span className="leaderboard-hero__eyebrow"><Trophy size={13} /> Test-wise leaderboard</span>
          <h2>{testName}</h2>
          <p>
            {activeLevel
              ? `Showing ${activeLevel.label} · released after the test window closed`
              : 'Released after the test window closed · 01 Dec 2026, 11:59 PM'}
          </p>
          <div className="leaderboard-hero__chips">
            <span><Users size={12} /> {metrics.participants} participants</span>
            <span><Award size={12} /> Average {metrics.average}%</span>
            <span><ShieldCheck size={12} /> Clean scores only</span>
          </div>
          <div className="leaderboard-hero__privacy">
            {privacy === 'full' ? <Eye size={13} /> : <EyeOff size={13} />}
            Privacy: {privacy === 'full' ? 'Full names' : privacy === 'partial' ? 'Partial identifiers' : 'Anonymous'}
            <button type="button" onClick={openConfig}>Change</button>
          </div>
          {!released && (
            <div className="leaderboard-unreleased"><Lock size={13} /> Hidden from students until released</div>
          )}
        </div>

        <div className="podium">
          {podiumOrder.map((person) => (
            <div className={`podium-person podium-person--${person.rank}`} key={person.name}>
              {person.rank === 1 && <span className="podium-crown"><Crown size={17} /></span>}
              <span className={`podium-medal podium-medal--${person.rank}`}>{person.rank}</span>
              <Avatar name={person.name} initials={person.initials} color={person.color} size="lg" ring />
              <strong>{maskName(person.name, privacy)}</strong>
              {showBatch && (
                <span className="podium-person__batch">
                  {scope === 'students' ? levelLabelFor(person) : person.batch}
                </span>
              )}
              <span className="podium-person__score">{person.score}%</span>
              <span className="podium-person__time"><Clock3 size={10} /> {person.time}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="leaderboard-metrics">
        <div>
          <span>Participants</span>
          <strong>{metrics.participants}</strong>
          <small>{scope === 'students' ? metrics.activeLabel : `All ${levelOptions.length} levels`}</small>
        </div>
        <div>
          <span>Average score</span>
          <strong>{metrics.average}%</strong>
          <small>{scope === 'students' ? `${board.length} ranked students` : 'Across all levels'}</small>
        </div>
        <div>
          <span>Highest score</span>
          <strong>{metrics.topScore}%</strong>
          <small>{scope === 'students' ? maskName(metrics.topName, privacy) : metrics.topName}</small>
        </div>
        <div><span>Ranking rule</span><strong className="leaderboard-metrics__rule">{tieBreaker}</strong><small>Ties resolved consistently</small></div>
      </div>

      <section className="card card--flush leaderboard-card">
        <div className="filter-bar">
          <div className="filter-bar__left">
            <Tabs
              value={scope}
              onChange={setScope}
              items={[
                { id: 'students', label: 'Student ranking' },
                { id: 'batches', label: 'Level ranking' },
              ]}
            />
            {scope === 'students' && (
              <select className="select select--compact" value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} aria-label="Filter by level">
                <option value="all">All levels</option>
                {levelOptions.map((level) => (
                  <option key={level.code} value={level.number}>{level.label}</option>
                ))}
              </select>
            )}
          </div>
          <div className="filter-bar__right">
            <span className="filter-count"><Sparkles size={12} /> {released ? 'Released to students' : 'Preview only'}</span>
            <button type="button" className="btn btn--outline btn--sm" onClick={openConfig}><Settings2 size={13} /> Rules</button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table leaderboard-table mobile-stack-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>{scope === 'students' ? 'Student' : 'Level'}</th>
                <th>{scope === 'students' ? 'Level' : 'Course'}</th>
                <th>Score</th>
                <th>{scope === 'students' ? 'Completion time' : 'Students'}</th>
                <th>{scope === 'students' ? 'Integrity' : 'Attendance'}</th>
              </tr>
            </thead>
            <tbody>
              {board.map((row) => (
                <tr key={`${row.name}-${row.rank}`} className={studentViewer && row.you ? 'is-you' : ''}>
                  <td className="mobile-stack-table__rank">
                    <span className={`leaderboard-rank leaderboard-rank--${row.rank}`}>
                      {row.rank <= 3 ? <Medal size={14} /> : row.rank}
                    </span>
                  </td>
                  <td className="mobile-stack-table__primary">
                    <div className="cell-identity">
                      {scope === 'students' ? (
                        <Avatar name={row.name} initials={row.initials} color={row.color} size="sm" />
                      ) : (
                        <span className="batch-table-mark" style={{ background: row.color }}>{row.initials}</span>
                      )}
                      <div>
                        <span className="cell-title">{scope === 'students' ? maskName(row.name, privacy) : row.name}{studentViewer && row.you && <span className="you-badge">You</span>}</span>
                        <span className="cell-sub">{scope === 'students' ? 'Verified student' : row.code}</span>
                      </div>
                    </div>
                  </td>
                  <td data-label={scope === 'students' ? 'Level' : 'Course'}>{showBatch || scope === 'batches' ? (scope === 'students' ? levelLabelFor(row) : row.batch) : '—'}</td>
                  <td className="mobile-stack-table__primary" data-label="Score">
                    <div className="leaderboard-score">
                      <strong>{row.score}%</strong>
                      <ProgressBar value={row.score} color={row.rank === 1 ? '#C9A227' : row.rank === 2 ? '#7B908F' : '#013F48'} height={4} />
                    </div>
                  </td>
                  <td data-label={scope === 'students' ? 'Completion time' : 'Students'}>{scope === 'students' ? row.time : `${row.students} students`}</td>
                  <td data-label={scope === 'students' ? 'Integrity' : 'Attendance'}>{scope === 'students' ? <span className="chip chip--lime"><CheckCircle2 size={10} /> Clean</span> : `${row.attendance}% attendance`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          <span>{board.length} ranked {scope === 'students' ? 'students' : 'levels'} · ties broken by {tieBreaker.toLowerCase()}</span>
          <span><Flag size={11} /> Scores only; never another student’s answer report</span>
        </div>
      </section>

      <Modal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Leaderboard configuration"
        subtitle="Set visibility, privacy and tie-break rules. These apply to students immediately after saving."
        width="620px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setConfigOpen(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={saveConfig}><CheckCircle2 size={15} /> Save settings</button>
          </>
        }
      >
        <div className="toggle-row">
          <span className="toggle-row__copy"><strong>Publish leaderboard to students</strong><p>Only released scores are included. Answer reports are never exposed.</p></span>
          <label className="toggle"><input type="checkbox" checked={configDraft.released} onChange={(event) => setConfigDraft({ ...configDraft, released: event.target.checked })} /><span className="toggle__track" /></label>
        </div>
        <div className="field-grid" style={{ marginTop: 12 }}>
          <Field label="Tie-break rule" htmlFor="tie-breaker">
            <select id="tie-breaker" className="select" value={configDraft.tieBreaker} onChange={(event) => setConfigDraft({ ...configDraft, tieBreaker: event.target.value })}>
              <option>Shorter completion time</option>
              <option>Earlier submission</option>
              <option>Shared rank</option>
            </select>
          </Field>
          <Field label="Release timing" htmlFor="release-timing">
            <select id="release-timing" className="select" value={configDraft.releaseTiming} onChange={(event) => setConfigDraft({ ...configDraft, releaseTiming: event.target.value })}>
              <option>After test window closes</option>
              <option>After results release</option>
              <option>Manual release</option>
            </select>
          </Field>
          <Field label="Student identity" htmlFor="privacy">
            <select id="privacy" className="select" value={configDraft.privacy} onChange={(event) => setConfigDraft({ ...configDraft, privacy: event.target.value })}>
              <option value="full">Show full names</option>
              <option value="partial">Show partial identifiers</option>
              <option value="anonymous">Show anonymous identifiers</option>
            </select>
          </Field>
          <Field label="Hide level names" htmlFor="hide-batch" hint="Keep only the student and score visible.">
            <select
              id="hide-batch"
              className="select"
              value={configDraft.showBatch ? 'show' : 'hide'}
              onChange={(event) => setConfigDraft({ ...configDraft, showBatch: event.target.value === 'show' })}
            >
              <option value="show">Show level names</option>
              <option value="hide">Hide level names</option>
            </select>
          </Field>
        </div>
        <div className="info-note">
          <ShieldCheck size={14} />
          <p>Leaderboard visibility is independent of the detailed result report. Students never see another student’s answers or private identity fields.</p>
        </div>
      </Modal>
    </div>
  )
}
