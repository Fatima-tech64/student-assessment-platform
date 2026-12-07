import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Atom,
  BookOpen,
  CalendarClock,
  Check,
  Clock3,
  FileText,
  Fingerprint,
  Info,
  Layers3,
  ListChecks,
  Orbit,
  Play,
  RotateCcw,
  ShieldCheck,
  Target,
  Timer,
} from 'lucide-react'
import { StatusBadge } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useLevelAssignments } from '../../hooks/useLevelAssignments'

const icons = { atom: Atom, orbit: Orbit, layers: Layers3 }

export default function Instructions() {
  const { testId } = useParams()
  const navigate = useNavigate()
  const { session, toast, tests } = useApp()
  const { assignments, currentLevel, loading } = useLevelAssignments()
  const [accepted, setAccepted] = useState(false)

  const assignment = assignments.find((item) => item.testId === testId)

  if (loading) {
    return (
      <div className="student-page student-instructions">
        <div className="level-access-unavailable">
          <ShieldCheck size={22} />
          <h1>Loading your assessment…</h1>
        </div>
      </div>
    )
  }

  if (!assignment) {
    return (
      <div className="student-page student-instructions">
        <Link to="/student/tests" className="student-back-link">
          <ArrowLeft size={14} /> Back to my tests
        </Link>
        <div className="level-access-unavailable">
          <ShieldCheck size={24} />
          <h1>This assessment is not assigned to you</h1>
          <p>
            It may have been removed or assigned to another batch. Ask your faculty if you
            expected to open it on {currentLevel?.name || 'your current level'}.
          </p>
          <Link to="/student/tests" className="btn btn--primary">My tests</Link>
        </div>
      </div>
    )
  }

  const testDefinition = tests.find((item) => item.id === assignment.testId)
  const practical = testDefinition?.mode === 'practical' || assignment.mode === 'practical'
  const Icon = icons[assignment.icon] || Atom
  const resuming = assignment.status === 'In progress'
  const startLabel = practical
    ? resuming ? 'Resume practical attempt' : 'Start practical attempt'
    : resuming ? 'Resume timed attempt' : 'Start timed attempt'

  const start = async () => {
    if (!accepted) {
      toast('Acknowledge the rules first', 'warning', 'Tick the acknowledgement to confirm you understand the assessment conditions.')
      return
    }
    if (!practical && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen?.()
      } catch {
        toast('Full-screen is required', 'warning', 'Allow full-screen access to begin this MCQ paper. The attempt screen will ask again if needed.')
      }
    }
    navigate(`/student/attempt/${assignment.testId}`)
  }

  const openAttemptStep = () => {
    if (!accepted) {
      document.querySelector('.student-acknowledge')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      toast('Acknowledge the rules first', 'warning', 'Tick the acknowledgement below, then start or resume the timed attempt.')
      return
    }
    start()
  }

  const explainCompletion = () => {
    toast(
      'Completion',
      'info',
      practical
        ? 'Completion appears after you submit. Faculty then evaluate your practical evidence.'
        : 'Completion appears after you submit. Faculty review the attempt and decide level progression.',
    )
  }

  return (
    <div className="student-page student-instructions">
      <Link to="/student" className="student-back-link">
        <ArrowLeft size={14} /> Back to dashboard
      </Link>

      <div className="student-stepbar" aria-label="Assessment steps">
        <button
          type="button"
          className={`student-stepbar__step is-active ${resuming ? 'is-done' : ''}`}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <span>{resuming ? <Check size={12} /> : '1'}</span>
          <div><strong>Instructions</strong><small>Read &amp; acknowledge</small></div>
        </button>
        <span className={`student-stepbar__line ${resuming ? 'is-done' : ''}`} />
        <button
          type="button"
          className={`student-stepbar__step ${resuming ? 'is-active' : 'is-next'}`}
          onClick={openAttemptStep}
        >
          <span>2</span>
          <div><strong>Attempt</strong><small>Timed · autosaved</small></div>
        </button>
        <span className="student-stepbar__line" />
        <button type="button" className="student-stepbar__step is-next" onClick={explainCompletion}>
          <span>3</span>
          <div><strong>Completion</strong><small>Faculty review follows</small></div>
        </button>
      </div>

      <section className="student-instructions-hero">
        <div className="student-instructions-hero__icon" style={{ '--subject-color': assignment.accent }}>
          <Icon size={26} />
        </div>
        <div className="student-instructions-hero__copy">
          <div className="student-instructions-hero__tags">
            <span className="student-level-tag">{assignment.level}</span>
            <span className="student-subject-tag">{assignment.subject}</span>
            <span className={`chip ${practical ? 'chip--navy' : 'chip--lime'}`}>
              {practical ? 'Practical · own environment' : 'MCQ · full-screen'}
            </span>
            <StatusBadge status={assignment.status} />
          </div>
          <h1>{assignment.title}</h1>
          <p>
            {practical
              ? 'This is a timed practical assessment. Use your own tools and environment to complete the tasks, then record your findings here. No lab environment is provided.'
              : 'This is a timed, individual assessment. Answers save automatically, the server owns the clock, and your attempt can be resumed if your connection drops.'}
          </p>
          <div className="student-instructions-hero__meta">
            <span><ListChecks size={13} /> {assignment.questions} questions</span>
            <span><Timer size={13} /> {assignment.duration} minutes</span>
            <span><Target size={13} /> {assignment.marks} marks</span>
            <span><CalendarClock size={13} /> Due {assignment.due}</span>
          </div>
        </div>
      </section>

      <div className="student-instructions-grid">
        <div className="student-instructions-main">
          <section className="student-panel student-rules">
            <div className="student-panel__head">
              <div>
                <span className="eyebrow">Before you begin</span>
                <h2>Assessment rules</h2>
              </div>
              <span className="chip chip--navy"><FileText size={12} /> AISSCE · Unit 2</span>
            </div>

            <div className="student-rules-grid">
              <article className="student-rule">
                <span><Clock3 size={16} /></span>
                <div>
                  <h3>One timed sitting</h3>
                  <p>The {assignment.duration}-minute timer starts immediately and keeps running if you refresh or leave the page.</p>
                </div>
              </article>
              <article className="student-rule">
                <span><RotateCcw size={16} /></span>
                <div>
                  <h3>Answers save as you go</h3>
                  <p>Each answer is saved automatically. Reopen this test to resume from your last saved response.</p>
                </div>
              </article>
              <article className="student-rule">
                <span>{practical ? <Layers3 size={16} /> : <ShieldCheck size={16} />}</span>
                <div>
                  <h3>{practical ? 'Your own workspace' : 'Full-screen focus'}</h3>
                  <p>
                    {practical
                      ? 'Full-screen, tab-switch, page-exit, clipboard and right-click checks are all off. Use your own tools and environment; this page only collects your answers.'
                      : 'The paper starts in mandatory full-screen. Leaving full-screen or switching tabs is logged as a signal and reviewed by a person.'}
                  </p>
                </div>
              </article>
              <article className="student-rule">
                <span><Activity size={16} /></span>
                <div>
                  <h3>Learning analytics</h3>
                  <p>Question timing, navigation sequence and interaction counts are recorded to improve the assessment. Typed answer content and passwords are never captured.</p>
                </div>
              </article>
              <article className="student-rule">
                <span><Target size={16} /></span>
                <div>
                  <h3>Marks &amp; completion</h3>
                  <p>Negative marking applies where shown. Complete the paper and submit before the timer ends; faculty review your level completion afterwards.</p>
                </div>
              </article>
            </div>

            <div className="student-rules-note">
              <ShieldCheck size={14} />
              <p>Signals are context, not proof of misconduct. Every flagged attempt gets human review.</p>
            </div>
          </section>

          <section className={`student-acknowledge ${accepted ? 'is-checked' : ''}`}>
            <label className="student-acknowledge__check">
              <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
              <span className="student-acknowledge__box"><Check size={13} /></span>
              <div>
                <strong>I understand and accept the assessment conditions.</strong>
                <p>I will complete this attempt independently, I understand the timer and autosave behaviour, and I know that integrity signals are reviewed by a person.</p>
              </div>
            </label>
            <div className="student-acknowledge__actions">
              <span><Fingerprint size={12} /> Identity confirmed as {session?.name || 'Aarav Mehta'}</span>
              <button type="button" className="btn btn--primary btn--lg" onClick={start} disabled={!accepted}>
                <Play size={15} /> {startLabel} <ArrowRight size={15} />
              </button>
            </div>
          </section>
        </div>

        <aside className="student-instructions-rail">
          <section className="student-exam-summary">
            <div className="student-exam-summary__head">
              <span className="eyebrow">Test summary</span>
              <StatusBadge status={assignment.status} />
            </div>
            <dl>
              <div><dt><BookOpen size={13} /> Subject</dt><dd>{assignment.subject}</dd></div>
              <div><dt><ListChecks size={13} /> Questions</dt><dd>{assignment.questions}</dd></div>
              <div><dt><Target size={13} /> Total marks</dt><dd>{assignment.marks}</dd></div>
              <div><dt><Timer size={13} /> Duration</dt><dd>{assignment.duration} minutes</dd></div>
              <div><dt><CalendarClock size={13} /> Due</dt><dd>{assignment.due}</dd></div>
            </dl>
            <div className="student-exam-summary__policy">
              <div><span>Attempts allowed</span><strong>1 of 2</strong></div>
              <div><span>Completion</span><strong>Faculty review</strong></div>
            </div>
            <div className="student-exam-summary__seal">
              <ShieldCheck size={15} />
              <p><strong>Secure session</strong><span>Audited · answer keys hidden</span></p>
            </div>
          </section>

          <section className="student-support-card">
            <h3>Need help?</h3>
            <p>If something looks wrong before you start, contact the assessment desk so it can be checked without using your attempt time.</p>
            <a href="mailto:sunrisecybersec@gmail.com" className="btn btn--outline btn--sm btn--block">
              <BookOpen size={13} /> sunrisecybersec@gmail.com
            </a>
            <span><Info size={11} /> Response within 30 minutes on test days</span>
          </section>
        </aside>
      </div>
    </div>
  )
}
