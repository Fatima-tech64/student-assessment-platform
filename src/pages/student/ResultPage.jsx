import { useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Eye,
  FileCheck2,
  Info,
  ListChecks,
  MinusCircle,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { isResultReleased } from '../../lib/resultRelease'
import { attemptQuestions, studentAssignments, studentResults } from '../../data/mockData'

const fallbackTopics = {
  'T-203': [
    { topic: 'Enumeration', score: 82 },
    { topic: 'Vulnerability analysis', score: 74 },
    { topic: 'Scanning', score: 71 },
  ],
  'T-205': [
    { topic: 'Exploitation', score: 78 },
    { topic: 'Privilege escalation', score: 70 },
    { topic: 'Reporting', score: 66 },
  ],
  'T-199': [
    { topic: 'Footprinting', score: 94 },
    { topic: 'OSINT', score: 88 },
    { topic: 'Reconnaissance', score: 87 },
  ],
}

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '—'
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${minutes}m ${String(rest).padStart(2, '0')}s`
}

function buildFallback(testId) {
  const released = studentResults.find((item) => item.testId === testId)
  if (released) {
    return {
      testId,
      title: released.title,
      subject: released.subject,
      date: released.date,
      score: released.score,
      total: released.total,
      percent: released.percent,
      rank: released.rank,
      status: released.status,
      integrity: released.integrity,
      auto: false,
      reason: 'Submitted by student',
      submittedAt: released.date,
      durationUsed: null,
      answered: null,
      correct: null,
      totalQuestions: null,
      breakdown: null,
    }
  }

  const assignment = studentAssignments.find((item) => item.testId === testId) || studentAssignments[0]
  const breakdown = attemptQuestions.map((question) => {
    const wrong = question.id === 'Q-1043'
    return {
      id: question.id,
      number: question.number,
      type: question.type,
      text: question.text,
      topic: question.topic,
      marks: question.marks,
      earned: wrong ? -1 : question.marks,
      answered: true,
      correct: !wrong,
      given: null,
      correctAnswer: question.correct,
      options: question.options,
    }
  })
  const score = breakdown.reduce((sum, item) => sum + item.earned, 0)
  const total = breakdown.reduce((sum, item) => sum + item.marks, 0)
  return {
    testId: assignment.testId,
    title: assignment.title,
    subject: assignment.subject,
    date: '27 Nov 2026',
    score,
    total,
    percent: Math.round((score / total) * 100),
    rank: null,
    status: 'Passed',
    integrity: 'Clean',
    auto: false,
    reason: 'Submitted by student',
    submittedAt: '27 Nov 2026, 10:42 AM',
    durationUsed: 1450,
    answered: 8,
    correct: 7,
    totalQuestions: 8,
    breakdown,
  }
}

function readStoredResult(key) {
  try {
    const raw = window.sessionStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function ScoreRing({ percent, passed }) {
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference
  return (
    <div className={`result-ring ${passed ? 'is-passed' : 'is-review'}`}>
      <svg viewBox="0 0 132 132" aria-hidden="true">
        <circle cx="66" cy="66" r={radius} className="result-ring__track" />
        <circle
          cx="66"
          cy="66"
          r={radius}
          className="result-ring__fill"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 66 66)"
        />
      </svg>
      <div className="result-ring__center">
        <strong>{percent}<small>%</small></strong>
        <span>{passed ? 'Passed' : 'Below pass'}</span>
      </div>
    </div>
  )
}

export default function ResultPage() {
  const { testId } = useParams()
  const location = useLocation()
  const { session, submissions, tests } = useApp()
  const [reviewOpen, setReviewOpen] = useState(false)

  const result = useMemo(() => {
    const fromState = location.state?.result
    if (fromState) return fromState
    const stored = readStoredResult(`sunrise-result-${testId}`)
    if (stored) return stored
    const shared = submissions.find(
      (item) =>
        item.testId === testId &&
        item.result &&
        (!session?.id || item.studentId === session.id),
    )
    if (shared) return shared.result
    return buildFallback(testId)
  }, [location.state, testId, submissions, session])

  const hasBreakdown = Array.isArray(result.breakdown) && result.breakdown.length > 0
  const passPercent = Number(result.passPercent) || 40
  const passed = result.percent >= passPercent
  const testDefinition = tests.find((item) => item.id === testId)
  const releasePolicy = result.releaseResults
  const resultLocked =
    Boolean(releasePolicy) &&
    !isResultReleased(
      { id: testId, releaseResults: releasePolicy, status: testDefinition?.status },
      testId,
    )

  const topics = useMemo(() => {
    if (hasBreakdown) {
      const grouped = new Map()
      result.breakdown.forEach((item) => {
        const current = grouped.get(item.topic) || { topic: item.topic, earned: 0, total: 0 }
        current.earned += Math.max(0, item.earned)
        current.total += item.marks
        grouped.set(item.topic, current)
      })
      return Array.from(grouped.values()).map((item) => ({
        topic: item.topic,
        score: item.total ? Math.round((item.earned / item.total) * 100) : 0,
      }))
    }
    return fallbackTopics[result.testId] || []
  }, [hasBreakdown, result.breakdown, result.testId])

  const integrityClean = result.integrity === 'Clean'
  const recommendation =
    result.percent >= 85
      ? 'Excellent control. Keep the same revision rhythm and attempt the advanced set next.'
      : result.percent >= 70
        ? 'A solid result. Review the questions you skipped and revisit the weakest topic before the next checkpoint.'
        : result.percent >= 40
          ? 'You passed, but accuracy has room to grow. Book a faculty review of the incorrect responses.'
          : 'The pass mark was not reached. Review the topic breakdown, then speak with faculty about a supported retake.'

  return (
    <div className="student-page student-result-page result-simple">
      {resultLocked ? (
        <>
          <div className="student-result-topline">
            <Link to="/student/results" className="student-back-link">
              <ArrowLeft size={14} /> All results
            </Link>
            <span className="student-result-released"><Clock3 size={12} /> Awaiting release</span>
          </div>
          <section className="student-panel student-panel--empty">
            <span className="student-panel__empty-icon"><Clock3 size={22} /></span>
            <h1>Result not released yet</h1>
            <p>
              Your submission is saved and scored. Faculty will release this result{' '}
              {releasePolicy === 'After test window closes'
                ? 'after the test window closes.'
                : 'when they are ready.'}
            </p>
            <Link to="/student/tests" className="btn btn--primary">Back to my tests</Link>
          </section>
        </>
      ) : (
        <>
      <div className="result-print-brand">
        <img src={`${import.meta.env.BASE_URL}brand/sunrise-mark.png`} alt="Sunrise Cyber Security" />
        <div>
          <strong>sunrise<span>.</span></strong>
          <small>CYBER SECURITY</small>
        </div>
        <span>Assessment result · {result.testId}</span>
      </div>
      <div className="student-result-topline">
        <Link to="/student/results" className="student-back-link">
          <ArrowLeft size={14} /> All results
        </Link>
        <span className="student-result-released"><FileCheck2 size={12} /> Result released by faculty</span>
      </div>

      <section className="result-hero">
        <div className="result-hero__copy">
          <span className="eyebrow eyebrow--light">{result.subject} · {result.date || 'Released result'}</span>
          <h1>{result.title}</h1>
          <p>
            {result.auto
              ? 'This attempt was submitted automatically at the end of its window. Saved answers were evaluated.'
              : 'Released by faculty. This result is final unless a review is opened.'}
          </p>
          <div className="result-hero__chips">
            <span className={passed ? 'is-pass' : 'is-fail'}>
              {passed ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {result.status}
            </span>
            {result.rank && <span><Trophy size={12} /> Rank #{result.rank}</span>}
            <span className={integrityClean ? 'is-clean' : 'is-warn'}>
              <ShieldCheck size={12} /> {result.integrity}
            </span>
            {result.auto && <span className="is-warn"><RotateCcw size={12} /> Auto-submitted</span>}
          </div>
          <div className="result-hero__facts">
            <span><Target size={12} /> {hasBreakdown ? `${result.correct} of ${result.totalQuestions} correct` : 'Faculty summary'}</span>
            <span><Clock3 size={12} /> {formatDuration(result.durationUsed)}</span>
            <span><ShieldCheck size={12} /> {integrityClean ? 'No integrity signals' : `${result.violations || 1} signals reviewed`}</span>
            <span><ListChecks size={12} /> Attempt 1 of 2</span>
          </div>
          <div className="result-hero__actions">
            <Link to="/student" className="btn btn--accent">
              <BookOpen size={14} /> Back to dashboard
            </Link>
            <Link to="/student/results" className="btn btn--ghost-light">
              <ListChecks size={14} /> All results
            </Link>
            <button type="button" className="btn btn--ghost-light" onClick={() => window.print()}>
              <Printer size={14} /> Print
            </button>
          </div>
        </div>
        <div className="result-hero__score">
          <ScoreRing percent={result.percent} passed={passed} />
          <div className="result-hero__marks">
            <strong>{result.score}<span> / {result.total}</span></strong>
            <span>marks awarded</span>
          </div>
          <span className={`result-hero__stamp ${passed ? '' : 'is-fail'}`}>
            {passed ? <Award size={13} /> : <ShieldAlert size={13} />}
            {passed ? 'Assessment passed' : 'Faculty review recommended'}
          </span>
        </div>
      </section>

      {topics.length > 0 && (
        <section className="student-panel result-topics">
          <div className="student-panel__head">
            <div>
              <span className="eyebrow">Performance</span>
              <h2>Score by topic</h2>
            </div>
            <span className="chip chip--lime"><Sparkles size={12} /> Released result</span>
          </div>
          <div className="result-topic-list">
            {topics.map((topic) => {
              const tone = topic.score >= 80 ? 'strong' : topic.score >= 60 ? 'developing' : 'support'
              const toneLabel = tone === 'strong' ? 'Strong' : tone === 'developing' ? 'Developing' : 'Needs support'
              return (
                <div className={`result-topic result-topic--${tone}`} key={topic.topic}>
                  <div className="result-topic__label">
                    <strong>{topic.topic}</strong>
                    <small>{toneLabel}</small>
                  </div>
                  <div className="result-topic__bar">
                    <span style={{ width: `${topic.score}%` }} />
                  </div>
                  <span className="result-topic__score">{topic.score}%</span>
                </div>
              )
            })}
          </div>
          <div className="result-topics__note">
            <Sparkles size={13} />
            <p>{recommendation}</p>
          </div>
        </section>
      )}

      <section className="student-panel result-review result-review--simple">
        <div className="student-panel__head">
          <div>
            <span className="eyebrow">Question review</span>
            <h2>Review your answers</h2>
            <p className="result-review__lead">
              {hasBreakdown ? 'Open the question list to see your outcome on each question.' : 'Faculty released the overall score only.'}
            </p>
          </div>
          {hasBreakdown && (
            <button
              type="button"
              className={`btn btn--outline btn--sm result-review__toggle ${reviewOpen ? 'is-open' : ''}`}
              onClick={() => setReviewOpen((open) => !open)}
              aria-expanded={reviewOpen}
            >
              {reviewOpen ? 'Hide answers' : 'Show answers'} <ChevronDown size={14} />
            </button>
          )}
        </div>

        {hasBreakdown ? (
          <>
            <div className={`result-review__body ${reviewOpen ? 'is-open' : ''}`}>
              <div className="result-question-list">
                {result.breakdown.map((item) => (
                  <article className={`result-question ${item.correct ? 'is-correct' : item.answered ? 'is-wrong' : 'is-skipped'}`} key={item.id}>
                    <span className="result-question__status">
                      {item.correct ? <CheckCircle2 size={16} /> : item.answered ? <XCircle size={16} /> : <MinusCircle size={16} />}
                    </span>
                    <div className="result-question__number">Q{item.number}</div>
                    <div className="result-question__copy">
                      <div className="result-question__meta">
                        <span>{item.type}</span>
                        <span>{item.topic}</span>
                        {item.timeSpent !== undefined && <span>{formatDuration(item.timeSpent)}</span>}
                        {item.answerChanges > 0 && <span>{item.answerChanges} change{item.answerChanges === 1 ? '' : 's'}</span>}
                      </div>
                      <h3>{item.text}</h3>
                    </div>
                    <div className="result-question__marks">
                      <strong className={item.earned < 0 ? 'is-negative' : item.earned === 0 ? 'is-zero' : ''}>
                        {item.earned > 0 ? '+' : ''}{item.earned}
                      </strong>
                      <span>/ {item.marks}</span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
            <div className="result-review__foot">
              <Info size={13} />
              <p>Answer keys remain hidden after release. This review shows your outcome, not the correct option.</p>
            </div>
          </>
        ) : (
          <div className="result-review-empty">
            <span><Eye size={20} /></span>
            <h3>Question-level detail isn’t published for this result</h3>
            <p>Faculty chose to release the overall score only. You can request a review session to go through the paper and marking scheme together.</p>
            <Link to="/student/results" className="btn btn--outline btn--sm">
              Back to results <ArrowRight size={13} />
            </Link>
          </div>
        )}
      </section>

      <section className="result-attempt-line">
        <div><span>Assessment</span><strong>{result.testId}</strong></div>
        <div><span>Questions</span><strong>{result.totalQuestions || '—'}</strong></div>
        <div><span>Marks</span><strong>{result.total}</strong></div>
        <div><span>Pass mark</span><strong>{passPercent}%</strong></div>
        <div><span>Submitted</span><strong>{result.submittedAt || result.date}</strong></div>
      </section>

      {!integrityClean && (
        <div className="result-integrity-alert">
          <span><ShieldAlert size={17} /></span>
          <div>
            <strong>{result.violations || 1} integrity signal{(result.violations || 1) === 1 ? '' : 's'} reviewed</strong>
            <p>{result.reason || 'Integrity review completed'} · Signals provide context and are not automatic proof of misconduct.</p>
            <Link to="/student/help" state={{ topic: 'integrity' }}>How integrity review works <ArrowRight size={11} /></Link>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}
