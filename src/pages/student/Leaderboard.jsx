import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Award,
  BadgeCheck,
  Crown,
  EyeOff,
  Flame,
  Medal,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Timer,
  Trophy,
  Users,
} from 'lucide-react'
import { Avatar, PageHeader, ProgressBar, Toggle } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { studentLeaderboard, studentStats } from '../../data/mockData'
import { readLeaderboardConfig } from '../../lib/leaderboard'

const podiumOrder = [2, 1, 3]

export default function StudentLeaderboard() {
  const { session, toast } = useApp()
  const [scope, setScope] = useState('all')
  const [publicProfile, setPublicProfile] = useState(true)
  const config = readLeaderboardConfig()
  const displayName = (entry) => {
    if (config.privacy === 'full') return entry.name
    if (config.privacy === 'partial') {
      return entry.name
        .split(' ')
        .map((part, index) => (index === 0 ? part : `${part[0].toUpperCase()}.`))
        .join(' ')
    }
    return `Student ${entry.initials || entry.rank}`
  }

  const rows = useMemo(() => {
    if (scope === 'batch') {
      return studentLeaderboard
        .filter((entry) => entry.batch === 'Level 01 · CEH v13')
        .map((entry, index) => ({ ...entry, rank: index + 1 }))
    }
    return studentLeaderboard
  }, [scope])

  const top = rows.slice(0, 3)
  const you = rows.find((entry) => entry.you)
  const rest = rows.slice(3)
  const name = session?.name || 'Aarav Mehta'

  if (!config.released) {
    return (
      <div className="student-page student-leaderboard-page">
        <PageHeader
          eyebrow="Cohort · Recognition"
          title="Leaderboard"
          subtitle="Rankings are published only after faculty release them."
        />
        <section className="student-panel student-panel--empty">
          <span className="student-panel__empty-icon"><EyeOff size={22} /></span>
          <h2>Leaderboard not released</h2>
          <p>The standings for this assessment will appear here after the configured release time.</p>
        </section>
      </div>
    )
  }

  return (
    <div className="student-page student-leaderboard-page">
      <PageHeader
        eyebrow="Cohort · Recognition"
        title="Leaderboard"
        subtitle="A little friendly competition. Rankings use released scores only — never in-progress attempts or flagged results."
        actions={
          <div className="student-scope-switch" role="group" aria-label="Leaderboard scope">
            <button type="button" className={scope === 'all' ? 'is-active' : ''} onClick={() => setScope('all')}>
              <Users size={13} /> All cohorts
            </button>
            <button type="button" className={scope === 'batch' ? 'is-active' : ''} onClick={() => setScope('batch')}>
              <Target size={13} /> CEH v13
            </button>
          </div>
        }
      />

      <section className="student-leaderboard-hero">
        <div className="student-leaderboard-hero__bg" aria-hidden="true">
          <span /><span /><span />
        </div>
        <div className="student-leaderboard-hero__copy">
          <span className="eyebrow eyebrow--light"><Sparkles size={12} /> December standings</span>
          <h2>
            You’re <em>#{studentStats.rank}</em> in your cohort.
          </h2>
          <p>
            {scope === 'all'
              ? 'Across all Sunrise Institute cohorts, you sit in the top 9% with an 84% average. Two assessments remain before the term closes.'
              : 'You’re third in Level 01 · CEH v13. Diya leads with 94% — 10 points ahead with two assessments still open.'}
          </p>
          <div className="student-leaderboard-hero__chips">
            <span><Trophy size={12} /> Top 9%</span>
            <span><Flame size={12} /> 6-day streak</span>
            <span><ShieldCheck size={12} /> All results clean</span>
          </div>
        </div>
        <div className="student-rank-card">
          <span className="student-rank-card__eyebrow">Your standing</span>
          <div className="student-rank-card__main">
            <strong>#{studentStats.rank}</strong>
            <div>
              <span>of {scope === 'all' ? '114 students' : '32 students'}</span>
              <small><ArrowUpRight size={11} /> Up 2 places</small>
            </div>
          </div>
          <div className="student-rank-card__row">
            <span>Average score</span>
            <b>{studentStats.average}%</b>
          </div>
          <div className="student-rank-card__row">
            <span>Best score</span>
            <b>90%</b>
          </div>
          <ProgressBar value={studentStats.average} color="#013F48" height={5} />
          <span className="student-rank-card__note">Next: 87% to overtake #2</span>
        </div>
      </section>

      <section className="student-podium-section">
        <div className="student-podium">
          {podiumOrder.map((rank) => {
            const person = top.find((entry) => entry.rank === rank)
            if (!person) return null
            return (
              <article className={`student-podium__place student-podium__place--${rank} ${person.you ? 'is-you' : ''}`} key={person.rank}>
                <div className="student-podium__crown">
                  {rank === 1 ? <Crown size={20} /> : rank === 2 ? <Medal size={18} /> : <Award size={18} />}
                </div>
                <Avatar name={person.name} initials={person.initials} color={person.color} size="lg" ring />
                <span className="student-podium__rank">{rank}</span>
                <strong>{person.you ? `${name} (you)` : displayName(person)}</strong>
                {config.showBatch && <small>{person.batch}</small>}
                <div className="student-podium__score">{person.score}%</div>
                <span className="student-podium__time"><Timer size={11} /> {person.time}</span>
                <div className={`student-podium__base student-podium__base--${rank}`} />
              </article>
            )
          })}
        </div>
        <div className="student-podium-meta">
          <span><ShieldCheck size={13} /> Released scores only</span>
          <span><BadgeCheck size={13} /> Optimised for accuracy, then time</span>
          <span><EyeOff size={13} /> Opted-out students are hidden</span>
        </div>
      </section>

      <div className="student-leaderboard-grid">
        <section className="card card--flush student-leaderboard-table">
          <div className="student-panel__head">
            <div>
              <span className="eyebrow">Full standings</span>
              <h2>{scope === 'all' ? 'All cohorts' : 'Level 01 · CEH v13'}</h2>
            </div>
            <span className="chip chip--lime"><Star size={12} /> Updated 2h ago</span>
          </div>
          <div className="table-wrap">
            <table className="data-table student-rank-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  {config.showBatch && <th>Level</th>}
                  <th>Time</th>
                  <th>Score</th>
                  <th>Trend</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((entry) => (
                  <tr key={entry.name} className={entry.you ? 'is-you' : ''}>
                    <td>
                      <span className={`student-table-rank ${entry.rank <= 3 ? `is-${entry.rank}` : ''}`}>{entry.rank}</span>
                    </td>
                    <td>
                      <div className="cell-identity">
                        <Avatar name={entry.name} initials={entry.initials} color={entry.color} size="sm" />
                        <div className="cell-identity__copy">
                          <span className="cell-title">{entry.you ? `${name} (you)` : displayName(entry)}</span>
                          <span className="cell-sub">{entry.you ? 'STU-2026-041' : 'Sunrise Institute'}</span>
                        </div>
                      </div>
                    </td>
                    {config.showBatch && <td>{entry.batch}</td>}
                    <td className="mono">{entry.time}</td>
                    <td>
                      <div className="student-table-score">
                        <strong>{entry.score}%</strong>
                        <ProgressBar value={entry.score} color={entry.you ? '#013F48' : '#7B908F'} height={4} />
                      </div>
                    </td>
                    <td>
                      <span className="student-trend-up"><ArrowUpRight size={12} /> {entry.rank === 1 ? '—' : `+${(entry.rank % 3) + 1}`}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <span><Trophy size={12} /> {rows.length} ranked students</span>
            <span>Ties are broken by accuracy, then completion time</span>
          </div>
        </section>

        <aside className="student-leaderboard-rail">
          <section className="student-panel student-leaderboard-your-card">
            <div className="student-panel__head">
              <div>
                <span className="eyebrow">Your profile</span>
                <h2>You in the standings</h2>
              </div>
              <BadgeCheck size={18} className="student-panel__muted-icon" />
            </div>
            <div className="student-you-card">
              <Avatar name={name} initials="AM" color="#013F48" size="lg" />
              <div>
                <strong>{name}</strong>
                <span>CEH v13 · STU-2026-041</span>
                <small><ShieldCheck size={11} /> Verified student</small>
              </div>
            </div>
            <div className="student-you-stats">
              <div><strong>#{you?.rank || 3}</strong><span>Rank</span></div>
              <div><strong>{you?.score || 84}%</strong><span>Score</span></div>
              <div><strong>{you?.time || '24m 10s'}</strong><span>Time</span></div>
            </div>
            <Toggle
              checked={publicProfile}
              onChange={(value) => {
                setPublicProfile(value)
                toast(value ? 'Leaderboard profile visible' : 'Leaderboard profile hidden', 'info', value ? 'Your released scores can appear in cohort standings.' : 'Your name will be hidden from public standings.')
              }}
              label="Show me on the leaderboard"
              hint="Faculty can always view your results. Opting out hides your name from peers."
            />
          </section>

          <section className="student-panel student-achievements">
            <div className="student-panel__head">
              <div>
                <span className="eyebrow">Milestones</span>
                <h2>This term</h2>
              </div>
              <Award size={18} className="student-panel__muted-icon" />
            </div>
            <div className="student-achievement-list">
              <div className="student-achievement is-earned">
                <span><Flame size={15} /></span>
                <div><strong>Streak keeper</strong><small>6 consecutive study days</small></div>
              </div>
              <div className="student-achievement is-earned">
                <span><ShieldCheck size={15} /></span>
                <div><strong>Clean record</strong><small>No integrity flags this term</small></div>
              </div>
              <div className="student-achievement">
                <span><Trophy size={15} /></span>
                <div><strong>Top five finish</strong><small>Finish top 5 to unlock</small></div>
              </div>
            </div>
          </section>

          <div className="student-leaderboard-note">
            <EyeOff size={15} />
            <p><strong>Privacy by design.</strong> Only released scores appear. Answer keys, rankings during a live test and integrity flags are never shown to peers.</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
