import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Flag,
  Info,
  ListChecks,
  LockKeyhole,
  Maximize2,
  MonitorCheck,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import Logo from '../../components/Logo'
import { Modal, ProgressBar } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { attemptQuestions, practicalTasks } from '../../data/mockData'
import { EXAM_SECURITY_DEFAULTS, examModeFor } from '../../lib/examSecurity'
import { recordDemoLevelCompletion } from '../../lib/levelProgressionDemo'
import { useLevelAssignments } from '../../hooks/useLevelAssignments'

const MAX_VIOLATIONS = 4

const violationCopy = {
  visibility: {
    title: 'Tab switch detected',
    body: 'You left the assessment window. This signal has been recorded with a server timestamp.',
  },
  fullscreen: {
    title: 'Fullscreen exited',
    body: 'The attempt is designed to stay in focus mode. Leaving fullscreen has been logged.',
  },
  focusLoss: {
    title: 'Window focus lost',
    body: 'The assessment window lost focus. This signal has been recorded.',
  },
  clipboard: {
    title: 'Clipboard blocked',
    body: 'Copy, cut and paste are disabled during this attempt. The attempt was logged.',
  },
  contextmenu: {
    title: 'Context menu blocked',
    body: 'Right-click actions are unavailable during the assessment. This has been recorded.',
  },
  pageExit: {
    title: 'Page exit detected',
    body: 'You attempted to leave the assessment page. This signal has been recorded with a server timestamp.',
  },
}

function formatClock(seconds) {
  const safe = Math.max(0, seconds)
  const minutes = Math.floor(safe / 60)
  const rest = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

function formatDurationLabel(seconds) {
  const safe = Math.max(0, seconds)
  const minutes = Math.floor(safe / 60)
  const rest = safe % 60
  return `${minutes}m ${String(rest).padStart(2, '0')}s`
}

function readDraft(key) {
  try {
    const raw = window.sessionStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function isAnswered(question, value) {
  if (question.type === 'Short answer') return typeof value === 'string' && value.trim().length > 0
  if (question.type === 'Multiple select') return Array.isArray(value) && value.length > 0
  return typeof value === 'number'
}

export default function TestRunner() {
  const { testId } = useParams()
  const { assignments, currentLevel, loading } = useLevelAssignments()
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
        <div className="level-access-unavailable">
          <ShieldCheck size={24} />
          <h1>This assessment is not assigned to you</h1>
          <p>
            It may have been removed or assigned to another batch. Ask your faculty if you
            expected to see it on {currentLevel?.name || 'your current level'}.
          </p>
          <Link to="/student/tests" className="btn btn--primary">My tests</Link>
        </div>
      </div>
    )
  }

  return <TestRunnerContent assignment={assignment} />
}

function TestRunnerContent({ assignment }) {
  const navigate = useNavigate()
  const {
    session,
    tests,
    questions: questionBank,
    examSecurity,
    toast,
    startLiveAttempt,
    updateLiveAttempt,
    completeLiveAttempt,
    logActivity,
  } = useApp()

  const testDefinition = tests.find((item) => item.id === assignment.testId)
  const examMode = examModeFor(testDefinition || assignment)
  const practical = examMode === 'practical'
  // Snapshot the policy so an in-progress attempt keeps the rules it started with.
  const security = useRef(examSecurity?.[examMode] || EXAM_SECURITY_DEFAULTS[examMode]).current
  const configuredPracticalTasks = (testDefinition?.questionIds || [])
    .map((id) => questionBank.find((item) => item.id === id))
    .filter(Boolean)
    .map((item, position) => ({
      id: item.id,
      title: item.topic || `Task ${position + 1}`,
      brief: item.text,
      deliverable: item.explanation || 'Written findings and evidence',
      marks: item.marks,
    }))

  const practicalBrief = practicalTasks[assignment.testId] || {
    scenario: assignment.title,
    briefing:
      testDefinition?.instructions ||
      'Use your own tools and environment for this practical. This page presents the tasks and collects your findings; no lab workspace is provided.',
    tasks: configuredPracticalTasks.length
      ? configuredPracticalTasks
      : [
          {
            id: `${assignment.testId}-task-1`,
            title: 'Complete the practical brief',
            brief: 'Follow the faculty instructions for this practical, record your working and submit the required evidence.',
            deliverable: 'Findings and evidence log',
            marks: assignment.marks,
          },
        ],
    criteria: [
      'Evidence is reproducible and clearly linked to the task.',
      'Scope and safety rules are respected.',
      'Findings and remediation notes are specific and practical.',
    ],
  }
  const durationSeconds = assignment.duration * 60
  const storageKey = `sunrise-attempt-${assignment.testId}`
  const resultKey = `sunrise-result-${assignment.testId}`
  const liveAttemptId = `${session?.id || 'STU-2026-041'}-${assignment.testId}`

  const draft = useRef(readDraft(storageKey)).current
  const startedAtRef = useRef(draft?.startedAt || null)
  const submittedRef = useRef(false)
  const firstSave = useRef(true)
  const liveStarted = useRef(false)
  const attemptSeed = useRef(draft?.seed || `${assignment.testId}-${Date.now()}`).current
  const questionStatsRef = useRef(draft?.questionStats || {})
  const navigationRef = useRef(draft?.navigationSequence || [])
  const keyboardCountRef = useRef(draft?.keyboardCount || 0)
  const signalCountsRef = useRef(draft?.signalCounts || { fullscreen: 0, tab: 0, other: 0 })
  const lastFullscreenSignalRef = useRef(0)

  const questions = useMemo(() => {
    const configuredIds = Array.isArray(testDefinition?.questionIds) ? testDefinition.questionIds : []
    let source = configuredIds
      .map((id) => questionBank.find((item) => item.id === id))
      .filter(Boolean)
    if (!source.length && configuredIds.length === 0) {
      source = questionBank
        .filter((item) => testDefinition?.subject === 'Mixed' || item.subject === (testDefinition?.subject || assignment.subject))
        .slice(0, Math.max(1, Number(assignment.questions) || 1))
    }
    if (!source.length && configuredIds.length === 0) {
      source = attemptQuestions.slice(0, Math.min(attemptQuestions.length, assignment.questions))
    }
    if (testDefinition?.shuffleQuestions) source = seededShuffle(source, attemptSeed)
    return source.map((item, position) => {
      let options = [...(item.options || [])]
      let correct = [...(item.correct || [])]
      if (testDefinition?.shuffleOptions && options.length > 1) {
        const order = seededShuffle(options.map((_, optionIndex) => optionIndex), `${attemptSeed}-${item.id}`)
        options = order.map((optionIndex) => item.options[optionIndex])
        correct = item.correct.map((optionIndex) => order.indexOf(optionIndex)).sort((left, right) => left - right)
      }
      return { ...item, options, correct, number: position + 1 }
    })
  }, [assignment.questions, assignment.subject, attemptSeed, questionBank, testDefinition])

  const totalMarks = useMemo(() => questions.reduce((sum, item) => sum + Number(item.marks || 0), 0), [questions])

  const [examStarted, setExamStarted] = useState(() => practical || Boolean(draft?.startedAt))
  const [fullscreenGate, setFullscreenGate] = useState(() => !practical && !document.fullscreenElement)
  const [answers, setAnswers] = useState(() => draft?.answers || {})
  const [flagged, setFlagged] = useState(() => new Set(draft?.flagged || []))
  const [practicalNotes, setPracticalNotes] = useState(() => draft?.practicalNotes || '')
  const [commandLog, setCommandLog] = useState(() => draft?.commandLog || '')
  const [completedTasks, setCompletedTasks] = useState(() => new Set(draft?.completedTasks || []))
  const [index, setIndex] = useState(() => {
    const saved = Number(draft?.index)
    return Number.isInteger(saved) && saved >= 0 && saved < questions.length ? saved : 0
  })
  const [remaining, setRemaining] = useState(() => {
    if (!draft?.startedAt) return durationSeconds
    const elapsed = Math.floor((Date.now() - draft.startedAt) / 1000)
    return Math.max(0, durationSeconds - elapsed)
  })
  const [violations, setViolations] = useState(draft?.violations || 0)
  const violationsRef = useRef(draft?.violations || 0)
  const [events, setEvents] = useState(draft?.events || [])
  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState(() => (draft ? Date.now() : null))
  const [warning, setWarning] = useState(null)
  const [submitOpen, setSubmitOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  function seededShuffle(items, seed) {
    let state = 0
    for (let index = 0; index < String(seed).length; index += 1) {
      state = (state * 31 + String(seed).charCodeAt(index)) >>> 0
    }
    const next = [...items]
    for (let index = next.length - 1; index > 0; index -= 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const swap = state % (index + 1)
      const value = next[index]
      next[index] = next[swap]
      next[swap] = value
    }
    return next
  }

  const question = questions[index]
  const passPercent = Number(testDefinition?.passPercent) || 40
  const negativeMarking = testDefinition?.negativeMarking !== false
  const navigationPolicy = testDefinition?.navigation || 'Free navigation'
  const fullscreenLimit = Math.max(0, Number(testDefinition?.fullscreenLimit ?? 1))
  const tabLimit = Math.max(0, Number(testDefinition?.tabLimit ?? 2))
  const integrityAction = testDefinition?.integrityAction || 'Auto-submit after exceeding limit'
  const autoSubmitRef = useRef(null)
  const policyFlagRef = useRef(false)
  const integritySummary = `Fullscreen limit ${fullscreenLimit} · tab limit ${tabLimit} · ${integrityAction}`
  const currentValue = question ? answers[question.id] : undefined
  const mcqAnsweredCount = questions.filter((item) => isAnswered(item, answers[item.id])).length
  const practicalTotalTasks = practicalBrief.tasks.length
  const answeredCount = practical ? completedTasks.size : mcqAnsweredCount
  const totalUnits = practical ? practicalTotalTasks : questions.length
  const flaggedCount = flagged.size
  const progress = Math.round((answeredCount / Math.max(1, totalUnits)) * 100)
  const urgent = remaining <= 300

  const persist = useCallback(
    (patch = {}) => {
      try {
        window.sessionStorage.setItem(
          storageKey,
          JSON.stringify({
            startedAt: startedAtRef.current,
            seed: attemptSeed,
            answers,
            flagged: Array.from(flagged),
            practicalNotes,
            commandLog,
            completedTasks: Array.from(completedTasks),
            index,
            violations,
            events,
            questionStats: questionStatsRef.current,
            navigationSequence: navigationRef.current,
            keyboardCount: keyboardCountRef.current,
            signalCounts: signalCountsRef.current,
            updatedAt: Date.now(),
            ...patch,
          }),
        )
      } catch {
        /* session storage can be unavailable in private browsing */
      }
    },
    [answers, flagged, practicalNotes, commandLog, completedTasks, index, violations, events, storageKey],
  )

  useEffect(() => {
    if (!examStarted || !startedAtRef.current) return undefined
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000)
      setRemaining(Math.max(0, durationSeconds - elapsed))
    }, 1000)
    return () => window.clearInterval(interval)
  }, [durationSeconds, examStarted])

  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false
      return undefined
    }
    setSaving(true)
    const timeout = window.setTimeout(() => {
      persist()
      updateLiveAttempt(liveAttemptId, {
        answeredCount,
        currentQuestion: index + 1,
        totalQuestions: questions.length,
        violations,
      })
      setSaving(false)
      setLastSaved(Date.now())
    }, 520)
    return () => window.clearTimeout(timeout)
  }, [answers, flagged, practicalNotes, commandLog, completedTasks, index, violations, events, persist, updateLiveAttempt, liveAttemptId, answeredCount, questions.length])

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          startedAt: startedAtRef.current,
          seed: attemptSeed,
          answers,
          flagged: Array.from(flagged),
          practicalNotes,
          commandLog,
          completedTasks: Array.from(completedTasks),
          index,
          violations,
          events,
          questionStats: questionStatsRef.current,
          navigationSequence: navigationRef.current,
          keyboardCount: keyboardCountRef.current,
          signalCounts: signalCountsRef.current,
          updatedAt: Date.now(),
        }),
      )
    } catch {
      /* noop */
    }
    // Only snapshot the first render so a stale draft is not overwritten before the user answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!practical && document.fullscreenElement && !examStarted) {
      setFullscreenGate(false)
      setExamStarted(true)
    }
  }, [practical, examStarted])

  useEffect(() => {
    if (practical || document.fullscreenElement) return
    // Try the browser request immediately. The instructions screen already asks
    // inside the start-button gesture; this covers direct or resumed attempts.
    document.documentElement.requestFullscreen?.().catch(() => {})
  }, [practical])

  useEffect(
    () => () => {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    },
    [],
  )

  useEffect(() => {
    if (!examStarted || startedAtRef.current) return
    startedAtRef.current = Date.now()
    setLastSaved(startedAtRef.current)
    persist({ startedAt: startedAtRef.current })
    // Practical attempts start immediately; MCQ starts only after full-screen is confirmed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examStarted])

  useEffect(() => {
    if (!examStarted || liveStarted.current) return
    liveStarted.current = true
    startLiveAttempt({
      id: liveAttemptId,
      studentId: session?.id || 'STU-2026-041',
      student: session?.name || 'Aarav Mehta',
      initials: session?.initials || 'AM',
      batch: session?.title || 'Level 01',
      testId: assignment.testId,
      testTitle: assignment.title,
      mode: examMode,
      totalQuestions: practical ? practicalBrief.tasks.length : questions.length,
      answeredCount,
      currentQuestion: index + 1,
      violations,
    })
    // Start once per mounted attempt. Progress updates are published by the autosave effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examStarted])

  const registerSignal = useCallback(
    (type) => {
      if (submittedRef.current) return
      if (type === 'fullscreen') lastFullscreenSignalRef.current = Date.now()
      const copy = violationCopy[type] || violationCopy.visibility
      if (!security.violationTracking) {
        toast(copy.title, 'info', 'Detected in this session, but violation tracking is disabled for this assessment.')
        return
      }
      const group = type === 'fullscreen' ? 'fullscreen' : type === 'visibility' ? 'tab' : 'other'
      const groupLimit = group === 'fullscreen' ? fullscreenLimit : group === 'tab' ? tabLimit : MAX_VIOLATIONS
      const counts = signalCountsRef.current
      counts[group] = (counts[group] || 0) + 1
      const reached = counts[group] >= groupLimit
      const exceeded = counts[group] > groupLimit
      const shouldSubmit =
        integrityAction === 'Auto-submit on reaching limit'
          ? reached
          : integrityAction === 'Auto-submit after exceeding limit'
            ? exceeded
            : false
      if (integrityAction === 'Warn only, require admin review' && reached) {
        policyFlagRef.current = true
      }
      const timestamp = new Date()
      const next = violationsRef.current + 1
      violationsRef.current = next
      setViolations(next)
      setEvents((list) => [
        ...list,
        {
          id: `${type}-${timestamp.getTime()}`,
          type,
          label: copy.title,
          mode: examMode,
          time: timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        },
      ])
      logActivity({
        type: 'integrity',
        title: copy.title,
        detail: `${session?.name || 'Student'} · ${assignment.title} · ${examMode === 'practical' ? 'practical' : 'MCQ'} · ${group} signal ${counts[group]} of ${groupLimit} · ${integrityAction}`,
        audience: 'admin',
        role: 'student',
        actor: session?.name || 'Student',
        testId: assignment.testId,
        studentId: session?.id,
      })
      if (shouldSubmit) {
        setWarning(null)
        autoSubmitRef.current?.(true, 'Integrity threshold exceeded')
        return
      }
      if (reached || next === 1) {
        setWarning({ ...copy, count: counts[group], limit: groupLimit, policy: integrityAction })
        if (next === 1) toast(copy.title, 'warning', 'Logged as an integrity signal. This is reviewed by a person, not auto-penalised.')
      }
    },
    [
      assignment.testId,
      assignment.title,
      examMode,
      fullscreenLimit,
      integrityAction,
      logActivity,
      security.violationTracking,
      session?.id,
      session?.name,
      tabLimit,
      toast,
    ],
  )

  useEffect(() => {
    if (!examStarted) return undefined
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') registerSignal('visibility')
    }
    const onBlur = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastFullscreenSignalRef.current < 1500) return
      registerSignal('focusLoss')
    }
    const onContext = (event) => {
      event.preventDefault()
      registerSignal('contextmenu')
    }
    const onCopy = (event) => {
      event.preventDefault()
      registerSignal('clipboard')
    }
    const onPaste = (event) => {
      event.preventDefault()
      registerSignal('clipboard')
    }
    const onSelectStart = (event) => {
      const target = event.target
      const tag = String(target?.tagName || '').toUpperCase()
      if (target?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      event.preventDefault()
    }
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && ['c', 'x', 'v'].includes(event.key.toLowerCase())) {
        event.preventDefault()
        registerSignal('clipboard')
      }
    }
    if (security.tabSwitch) {
      document.addEventListener('visibilitychange', onVisibility)
      window.addEventListener('blur', onBlur)
    }
    if (security.rightClick) document.addEventListener('contextmenu', onContext)
    if (security.clipboard) {
      document.addEventListener('copy', onCopy)
      document.addEventListener('cut', onCopy)
      document.addEventListener('paste', onPaste)
      document.addEventListener('selectstart', onSelectStart)
      document.addEventListener('keydown', onKey)
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('contextmenu', onContext)
      document.removeEventListener('copy', onCopy)
      document.removeEventListener('cut', onCopy)
      document.removeEventListener('paste', onPaste)
      document.removeEventListener('selectstart', onSelectStart)
      document.removeEventListener('keydown', onKey)
    }
  }, [examStarted, registerSignal, security.tabSwitch, security.rightClick, security.clipboard])

  useEffect(() => {
    if (!examStarted || !security.pageExit) return undefined
    const onPageExit = (event) => {
      if (submittedRef.current) return
      registerSignal('pageExit')
      if (security.violationTracking) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onPageExit)
    return () => window.removeEventListener('beforeunload', onPageExit)
  }, [examStarted, registerSignal, security.pageExit, security.violationTracking])

  useEffect(() => {
    if (practical) return undefined
    const onFullscreenChange = () => {
      if (submittedRef.current) return
      if (!document.fullscreenElement) {
        if (!examStarted) return
        setFullscreenGate(true)
        registerSignal('fullscreen')
      } else {
        setFullscreenGate(false)
        setExamStarted(true)
      }
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [practical, registerSignal, examStarted])

  const buildResult = useCallback(
    (auto, reason) => {
      if (practical) {
        return {
          testId: assignment.testId,
          title: assignment.title,
          subject: assignment.subject,
          mode: 'practical',
          score: 0,
          total: assignment.marks,
          percent: 0,
          status: 'Awaiting evaluation',
          auto,
          reason,
          answered: completedTasks.size,
          correct: 0,
          totalQuestions: practicalBrief.tasks.length,
          durationUsed: Math.max(0, durationSeconds - remaining),
          submittedAt: new Date().toLocaleString([], {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          violations,
          integrity: violations === 0 ? 'Clean' : 'Review advisory',
          breakdown: [],
          events,
          practical: {
            notes: practicalNotes,
            commandLog,
            completedTasks: Array.from(completedTasks),
            scenario: practicalBrief.scenario,
          },
          analytics: {
            keyboardCount: keyboardCountRef.current,
            navigationSequence: navigationRef.current,
            questionStats: questionStatsRef.current,
          },
        }
      }
      let score = 0
      let correctCount = 0
      const breakdown = questions.map((item) => {
        const value = answers[item.id]
        const answered = isAnswered(item, value)
        let correct = false
        if (item.type === 'Short answer') {
          correct = answered
        } else if (item.type === 'Multiple select') {
          const expected = [...item.correct].sort((a, b) => a - b)
          const actual = Array.isArray(value) ? [...value].sort((a, b) => a - b) : []
          correct = expected.length === actual.length && expected.every((entry, position) => entry === actual[position])
        } else {
          correct = typeof value === 'number' && item.correct.includes(value)
        }
        let earned = 0
        if (correct) {
          earned = item.marks
          correctCount += 1
        } else if (answered && item.negative && negativeMarking) {
          earned = -item.negative
        }
        score += earned
        const stats = questionStatsRef.current[item.id] || {}
        const firstAt = stats.firstInteractionAt || stats.openedAt
        const lastAt = stats.lastInteractionAt || stats.lastViewedAt || stats.openedAt
        return {
          id: item.id,
          number: item.number,
          type: item.type,
          text: item.text,
          topic: item.topic,
          marks: item.marks,
          earned,
          answered,
          correct,
          given: value,
          correctAnswer: item.correct,
          options: item.options,
          timeSpent: firstAt && lastAt ? Math.max(0, Math.round((lastAt - firstAt) / 1000)) : 0,
          firstInteractionAt: stats.firstInteractionAt || null,
          lastInteractionAt: stats.lastInteractionAt || null,
          answerChanges: stats.answerChanges || 0,
          views: stats.views || 0,
        }
      })
      const finalScore = Math.max(0, score)
      const percent = Math.round((finalScore / totalMarks) * 100)
      return {
        testId: assignment.testId,
        title: assignment.title,
        subject: assignment.subject,
        score: finalScore,
        total: totalMarks,
        percent,
        passPercent,
        status: percent >= passPercent ? 'Passed' : 'Needs improvement',
        auto,
        reason,
        releaseResults: testDefinition?.releaseResults || 'Immediately after submission',
        answered: answeredCount,
        correct: correctCount,
        totalQuestions: questions.length,
        durationUsed: Math.max(0, durationSeconds - remaining),
        submittedAt: new Date().toLocaleString([], {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        violations,
        integrity: policyFlagRef.current ? 'Flagged' : violations === 0 ? 'Clean' : violations < 3 ? 'Review advisory' : 'Flagged',
        breakdown,
        events,
        analytics: {
          keyboardCount: keyboardCountRef.current,
          navigationSequence: navigationRef.current,
          questionStats: questionStatsRef.current,
        },
      }
    },
    [
      answers,
      assignment,
      answeredCount,
      commandLog,
      completedTasks,
      durationSeconds,
      events,
      practical,
      practicalBrief,
      practicalNotes,
      passPercent,
      questions,
      remaining,
      totalMarks,
      violations,
      negativeMarking,
    ],
  )

  const submitAttempt = useCallback(
    (auto = false, reason = 'Submitted by student') => {
      if (submittedRef.current) return
      submittedRef.current = true
      setSubmitting(true)
      const result = buildResult(auto, reason)
      const eventList = result.events || []
      const integrity = {
        tabSwitches: eventList.filter((event) => event.type === 'visibility').length,
        fullscreenExits: eventList.filter((event) => event.type === 'fullscreen').length,
        pasteAttempts: eventList.filter((event) => event.type === 'clipboard').length,
        warnings: result.violations,
      }
      const submittedAt = new Date().toISOString()
      const adminResult = {
        id: `ATT-LIVE-${Date.now()}`,
        studentId: session?.id || 'STU-2026-041',
        student: session?.name || 'Aarav Mehta',
        initials: session?.initials || 'AM',
        test: assignment.title,
        testId: assignment.testId,
        batch: session?.title || assignment.level || 'Level 01',
        attempt: 1,
        score: result.score,
        total: result.total,
        percent: result.percent,
        correct: result.correct,
        incorrect: Math.max(0, result.answered - result.correct),
        unanswered: Math.max(0, result.totalQuestions - result.answered),
        passPercent,
        pass: practical ? false : result.percent >= passPercent,
        status: practical ? 'Awaiting evaluation' : result.integrity === 'Flagged' || result.violations >= 3 ? 'Flagged' : 'Evaluated',
        releaseResults: result.releaseResults,
        submittedAt: result.submittedAt,
        duration: formatDurationLabel(result.durationUsed),
        submissionType: practical ? 'Practical submission' : auto ? 'Auto-submitted' : 'Manual',
        timeTaken: Math.max(1, Math.round(result.durationUsed / 60)),
        integrity,
        mode: examMode,
        practical: result.practical,
        color: practical ? '#7B908F' : '#013F48',
        submittedAtIso: submittedAt,
      }
      const studentView = {
        id: `SR-LIVE-${Date.now()}`,
        testId: assignment.testId,
        title: assignment.title,
        subject: assignment.subject,
        date: result.submittedAt.split(',')[0],
        score: result.score,
        total: result.total,
        percent: result.percent,
        rank: null,
        status: practical ? 'Submitted for evaluation' : result.percent >= passPercent ? 'Passed' : 'Needs improvement',
        releaseResults: result.releaseResults,
        integrity: result.integrity,
        submittedAt: result.submittedAt,
        mode: examMode,
      }
      completeLiveAttempt(liveAttemptId, { adminResult, studentView, result })
      if (session?.demo) {
        recordDemoLevelCompletion({
          level: assignment.level,
          testId: assignment.testId,
          title: assignment.title,
          score: result.score,
          totalMarks: result.total,
          percentage: result.percent,
          passed: practical ? false : result.percent >= passPercent,
          correctCount: result.correct,
          wrongCount: Math.max(0, result.answered - result.correct),
          unansweredCount: Math.max(0, result.totalQuestions - result.answered),
          totalQuestions: questions.length,
          completedAt: submittedAt,
        })
      }
      try {
        window.sessionStorage.setItem(resultKey, JSON.stringify(result))
        window.sessionStorage.removeItem(storageKey)
      } catch {
        /* noop */
      }
      if (!practical && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {})
      }
      if (practical) {
        toast('Practical submitted', 'success', 'Your notes and evidence are now queued for faculty evaluation.')
        window.setTimeout(() => navigate('/student', { replace: true }), auto ? 700 : 500)
      } else {
        toast('Assessment submitted', 'success', 'Your responses are stored. Faculty will review them.')
        window.setTimeout(() => {
          navigate('/student/tests', { replace: true })
        }, auto ? 700 : 380)
      }
    },
    [
      assignment.testId,
      assignment.title,
      assignment.subject,
      buildResult,
      completeLiveAttempt,
      examMode,
      liveAttemptId,
      navigate,
      passPercent,
      practical,
      resultKey,
      session,
      storageKey,
      toast,
    ],
  )

  autoSubmitRef.current = submitAttempt

  useEffect(() => {
    if (remaining === 0 && !submittedRef.current) {
      submitAttempt(true, 'Time expired')
    }
  }, [remaining, submitAttempt])

  useEffect(() => {
    const item = questions[index]
    if (!item) return
    const now = Date.now()
    const stats = questionStatsRef.current[item.id] || {
      openedAt: now,
      firstInteractionAt: null,
      lastInteractionAt: null,
      answerChanges: 0,
      views: 0,
    }
    stats.openedAt = stats.openedAt || now
    stats.lastViewedAt = now
    stats.views = (stats.views || 0) + 1
    questionStatsRef.current[item.id] = stats
    navigationRef.current.push({ questionId: item.id, at: now })
  }, [index, questions])

  useEffect(() => {
    if (!examStarted || practical) return undefined
    const onKeyDown = () => {
      keyboardCountRef.current += 1
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [examStarted, practical])

  const touchQuestion = () => {
    if (!question) return
    const now = Date.now()
    const stats = questionStatsRef.current[question.id] || {
      openedAt: now,
      firstInteractionAt: null,
      lastInteractionAt: null,
      answerChanges: 0,
      views: 1,
    }
    stats.firstInteractionAt = stats.firstInteractionAt || now
    stats.lastInteractionAt = now
    stats.answerChanges = (stats.answerChanges || 0) + 1
    questionStatsRef.current[question.id] = stats
  }

  const setAnswer = (value) => {
    touchQuestion()
    setAnswers((current) => ({ ...current, [question.id]: value }))
  }

  const toggleMultiple = (optionIndex) => {
    const current = Array.isArray(currentValue) ? currentValue : []
    const next = current.includes(optionIndex)
      ? current.filter((value) => value !== optionIndex)
      : [...current, optionIndex]
    setAnswer(next)
  }

  const toggleFlag = () => {
    setFlagged((current) => {
      const next = new Set(current)
      if (next.has(question.id)) next.delete(question.id)
      else next.add(question.id)
      return next
    })
  }

  const clearAnswer = () => {
    touchQuestion()
    setAnswers((current) => {
      const next = { ...current }
      delete next[question.id]
      return next
    })
    toast('Response cleared', 'info', 'The saved answer for this question has been removed.')
  }

  const canNavigateTo = (nextIndex) => {
    if (navigationPolicy === 'Lock previous answers' && nextIndex < index) return false
    if (navigationPolicy === 'Sequential' && nextIndex > index + 1) return false
    return true
  }

  const goTo = (nextIndex) => {
    const target = Math.min(questions.length - 1, Math.max(0, nextIndex))
    if (!canNavigateTo(target)) {
      toast('Navigation locked', 'warning', navigationPolicy === 'Sequential' ? 'Answer in order; you can only move to the next question.' : 'Previous questions are locked for this test.')
      return
    }
    if (navigationPolicy === 'Sequential' && target > index && !isAnswered(question, currentValue)) {
      toast('Answer this question first', 'warning', 'Sequential navigation requires an answer before moving ahead.')
      return
    }
    setIndex(target)
    setSidebarOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const enterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen?.()
      if (document.fullscreenElement) {
        setFullscreenGate(false)
        setExamStarted(true)
      } else {
        toast('Full-screen is required', 'warning', 'Your browser did not enter full-screen. Allow full-screen access to start this MCQ paper.')
      }
    } catch {
      toast('Full-screen is required', 'warning', 'Your browser blocked the request. Allow full-screen access to start this MCQ paper.')
    }
  }

  const toggleTask = (taskId) => {
    setCompletedTasks((current) => {
      const next = new Set(current)
      if (next.has(taskId)) next.delete(taskId)
      else next.add(taskId)
      return next
    })
  }

  const unanswered = totalUnits - answeredCount
  const answerLetter = (position) => String.fromCharCode(65 + position)

  if (!questions.length) {
    return (
      <div className="attempt-gate">
        <div className="attempt-gate__card">
          <Logo variant="on-dark" subtitle={null} compact />
          <span className="attempt-gate__eyebrow"><AlertTriangle size={13} /> Assessment setup</span>
          <h1>No questions available</h1>
          <p>
            The questions selected for this test are not available in the question bank. Ask faculty to update the test before you start.
          </p>
          <button type="button" className="btn btn--primary btn--lg attempt-gate__action" onClick={() => navigate('/student/tests')}>
            Back to my tests
          </button>
          <small>No unrelated questions will be shown in place of the selected set.</small>
        </div>
      </div>
    )
  }

  if (!practical && fullscreenGate) {
    const activeSignals = [
      security.tabSwitch && 'tab switching',
      security.pageExit && 'page exits',
      security.clipboard && 'clipboard',
      security.rightClick && 'right-click',
    ].filter(Boolean)
    return (
      <div className="attempt-gate">
        <div className="attempt-gate__card">
          <Logo variant="on-dark" subtitle={null} compact />
          <span className="attempt-gate__eyebrow"><Maximize2 size={13} /> MCQ examination · secure mode</span>
          <h1>{assignment.title}</h1>
          <p>
            This objective paper runs in mandatory full-screen. Enter full-screen to unlock the questions, timer and answer controls.
          </p>
          <div className="attempt-gate__facts">
            <span><MonitorCheck size={13} /> Full-screen required</span>
            <span><Timer size={13} /> {assignment.duration} minutes</span>
            <span><ListChecks size={13} /> {questions.length} questions</span>
            <span><ShieldAlert size={13} /> {fullscreenLimit}F / {tabLimit}T allowed</span>
          </div>
          <div className="attempt-gate__rules">
            <div><ShieldCheck size={14} /><span>Answers and timer stay server-authoritative.</span></div>
            <div><Maximize2 size={14} /><span>{integritySummary}</span></div>
            <div>
              {security.violationTracking ? <ShieldAlert size={14} /> : <Info size={14} />}
              <span>
                {activeSignals.length
                  ? `Monitored signals: ${activeSignals.join(', ')}.`
                  : 'No extra browser signals are enabled for this paper.'}
                {security.violationTracking ? ' Recorded for administrator review.' : ' Tracking is off for this paper.'}
              </span>
            </div>
          </div>
          <button type="button" className="btn btn--primary btn--lg attempt-gate__action" onClick={enterFullscreen}>
            <Maximize2 size={16} /> {examStarted ? 'Re-enter full-screen & resume' : 'Enter full-screen & start'}
          </button>
          <small>
            Use the browser’s full-screen permission prompt. If full-screen is blocked, this paper cannot begin.
          </small>
        </div>
      </div>
    )
  }

  if (practical) {
    return (
      <div className="attempt-page practical-attempt">
        <header className="attempt-header">
          <div className="attempt-header__brand">
            <Logo variant="on-dark" compact subtitle={null} />
            <div>
              <span>Sunrise CyberSec Assessment · Practical</span>
              <strong>{assignment.title}</strong>
            </div>
          </div>

          <div className={`attempt-clock ${urgent ? 'is-urgent' : ''}`}>
            <Timer size={16} />
            <div>
              <strong>{formatClock(remaining)}</strong>
              <span>{urgent ? 'Less than 5 minutes' : 'Time remaining'}</span>
            </div>
          </div>

          <div className="attempt-header__actions">
            <span className="attempt-mode-chip"><MonitorCheck size={12} /> Own environment</span>
            <span className={`attempt-save-state ${saving ? 'is-saving' : ''}`}>
              {saving ? <RotateCcw size={12} className="spin" /> : <CheckCircle2 size={12} />}
              {saving ? 'Saving…' : 'Saved'}
            </span>
            {security.violationTracking ? (
              <span className={`attempt-signal-chip ${violations > 0 ? 'is-warning' : ''}`}>
                {violations > 0 ? <ShieldAlert size={12} /> : <ShieldCheck size={12} />}
                {violations} signal{violations === 1 ? '' : 's'}
              </span>
            ) : (
              <span className="attempt-signal-chip is-off"><ShieldCheck size={12} /> Tracking off</span>
            )}
            <button type="button" className="btn btn--primary btn--sm attempt-practical-submit" onClick={() => setSubmitOpen(true)}>
              <Send size={13} /> Submit practical
            </button>
          </div>
        </header>

        <main className="practical-layout">
          <section className="practical-main">
            <section className="practical-hero">
              <div className="practical-hero__copy">
                <span className="eyebrow">Practical examination · own environment</span>
                <h1>{practicalBrief.scenario}</h1>
                <p>{practicalBrief.briefing}</p>
              </div>
              <div className="practical-hero__actions">
                <span className="practical-hero__safety"><ShieldCheck size={13} /> No lab environment is provided</span>
                <span className="practical-hero__safety"><MonitorCheck size={13} /> Use your own tools and workspace</span>
              </div>
              <div className="practical-hero__meta">
                <span><ClipboardList size={12} /> {practicalBrief.tasks.length} tasks</span>
                <span><Timer size={12} /> {assignment.duration} minutes</span>
                <span><ShieldCheck size={12} /> Security checks off</span>
              </div>
            </section>

            <section className="attempt-panel practical-panel">
              <div className="practical-panel__head">
                <div>
                  <span className="eyebrow">Your tasks</span>
                  <h2>Complete each practical objective</h2>
                </div>
                <span className="chip chip--lime">{completedTasks.size}/{practicalBrief.tasks.length} done</span>
              </div>
              <div className="practical-task-list">
                {practicalBrief.tasks.map((task, position) => {
                  const done = completedTasks.has(task.id)
                  return (
                    <label className={`practical-task ${done ? 'is-done' : ''}`} key={task.id}>
                      <input type="checkbox" checked={done} onChange={() => toggleTask(task.id)} />
                      <span className="practical-task__check">{done ? <Check size={13} /> : position + 1}</span>
                      <span className="practical-task__copy">
                        <strong>{task.title}</strong>
                        <p>{task.brief}</p>
                        <span className="practical-task__meta">
                          <span>Deliverable · {task.deliverable}</span>
                          <span>{task.marks} marks</span>
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </section>

            <section className="attempt-panel practical-panel">
              <div className="practical-panel__head">
                <div>
                  <span className="eyebrow">Evaluation</span>
                  <h2>What faculty will assess</h2>
                </div>
              </div>
              <ul className="practical-criteria">
                {practicalBrief.criteria.map((criterion) => (
                  <li key={criterion}><CheckCircle2 size={13} /> {criterion}</li>
                ))}
              </ul>
            </section>
          </section>

          <aside className="practical-side">
            <section className="attempt-panel practical-progress-card">
              <div className="practical-panel__head">
                <div><span className="eyebrow">Attempt progress</span><h2>{progress}% complete</h2></div>
                <span className="practical-timer"><Timer size={13} /> {formatClock(remaining)}</span>
              </div>
              <ProgressBar value={progress} color="#7B908F" height={6} />
              <div className="practical-progress-stats">
                <div><strong>{completedTasks.size}</strong><span>Tasks done</span></div>
                <div><strong>{unanswered}</strong><span>Remaining</span></div>
                <div><strong>{violations}</strong><span>Signals</span></div>
              </div>
            </section>

            <section className="attempt-panel practical-panel practical-notes-card">
              <div className="practical-panel__head">
                <div><span className="eyebrow">Evidence</span><h2>Findings &amp; command log</h2></div>
                <span className="attempt-save-state is-compact">{saving ? 'Saving…' : 'Autosaved'}</span>
              </div>
              <label className="practical-field" htmlFor="practical-findings">
                <span>Findings and conclusions</span>
                <textarea
                  id="practical-findings"
                  className="textarea"
                  rows="6"
                  value={practicalNotes}
                  onChange={(event) => setPracticalNotes(event.target.value)}
                  placeholder="Record confirmed findings, impact, evidence references and remediation notes…"
                />
              </label>
              <label className="practical-field" htmlFor="practical-commands">
                <span>Command / evidence log</span>
                <textarea
                  id="practical-commands"
                  className="textarea"
                  rows="5"
                  value={commandLog}
                  onChange={(event) => setCommandLog(event.target.value)}
                  placeholder="Paste the key commands, requests or observations that support your findings…"
                />
              </label>
            </section>

            <section className="attempt-panel practical-panel practical-monitor-card">
              <div className="practical-panel__head"><div><span className="eyebrow">Session</span><h2>Monitoring status</h2></div></div>
              <ul className="practical-monitor-list">
                <li><span>Mode</span><strong>Practical · own environment</strong></li>
                <li><span>Full-screen</span><strong>Never required</strong></li>
                <li><span>Tab / page exits</span><strong>Allowed</strong></li>
                <li><span>Clipboard &amp; right-click</span><strong>Unrestricted</strong></li>
                <li><span>Violation tracking</span><strong>Off</strong></li>
              </ul>
              <button type="button" className="btn btn--primary btn--block" onClick={() => setSubmitOpen(true)}>
                <Send size={15} /> Submit for evaluation
              </button>
              <p className="practical-side__hint">Notes save automatically. Faculty evaluate practical evidence after submission.</p>
            </section>
          </aside>
        </main>

        <Modal
          open={submitOpen}
          onClose={() => !submitting && setSubmitOpen(false)}
          title="Submit this practical?"
          subtitle="Your task progress, findings and evidence log will be queued for faculty evaluation."
          width="520px"
          footer={
            <>
              <button type="button" className="btn btn--outline" onClick={() => setSubmitOpen(false)} disabled={submitting}>
                Keep working
              </button>
              <button type="button" className="btn btn--primary" onClick={() => submitAttempt(false)} disabled={submitting}>
                {submitting ? <RotateCcw size={14} className="spin" /> : <Send size={14} />}
                {submitting ? 'Submitting securely…' : 'Submit practical'}
              </button>
            </>
          }
        >
          <div className="attempt-submit-summary">
            <div><span>Tasks completed</span><strong>{completedTasks.size} / {practicalBrief.tasks.length}</strong></div>
            <div><span>Findings written</span><strong>{practicalNotes.trim() ? 'Yes' : 'No'}</strong></div>
            <div><span>Command log</span><strong>{commandLog.trim() ? 'Added' : 'Empty'}</strong></div>
            <div><span>Time remaining</span><strong>{formatClock(remaining)}</strong></div>
          </div>
          {unanswered > 0 && (
            <div className="attempt-warning__note">
              <AlertTriangle size={14} />
              <span>{unanswered} task{unanswered === 1 ? '' : 's'} are not marked complete. You can still submit for evaluation.</span>
            </div>
          )}
          <p className="attempt-submit-note">
            <LockKeyhole size={12} /> Practical submissions are evaluated by faculty after you submit.
          </p>
        </Modal>
      </div>
    )
  }

  return (
    <div className={`attempt-page ${security.clipboard ? 'is-secure' : ''}`}>
      <header className="attempt-header">
        <div className="attempt-header__brand">
          <Logo variant="on-dark" compact subtitle={null} />
          <div>
            <span>Sunrise CyberSec Assessment</span>
            <strong>{assignment.title}</strong>
          </div>
        </div>

        <div className={`attempt-clock ${urgent ? 'is-urgent' : ''}`}>
          <Timer size={16} />
          <div>
            <strong>{formatClock(remaining)}</strong>
            <span>{urgent ? 'Less than 5 minutes' : 'Time remaining'}</span>
          </div>
        </div>

        <div className="attempt-header__actions">
          <span className="attempt-mode-chip"><Maximize2 size={12} /> Full-screen</span>
          <span className={`attempt-save-state ${saving ? 'is-saving' : ''}`}>
            {saving ? <RotateCcw size={12} className="spin" /> : <CheckCircle2 size={12} />}
            {saving ? 'Saving…' : 'Saved'}
          </span>
          {security.violationTracking ? (
            <span className={`attempt-signal-chip ${violations > 0 ? 'is-warning' : ''}`}>
              {violations > 0 ? <ShieldAlert size={12} /> : <ShieldCheck size={12} />}
              {violations} signal{violations === 1 ? '' : 's'}
            </span>
          ) : (
            <span className="attempt-signal-chip is-off"><ShieldCheck size={12} /> Tracking off</span>
          )}
          <button
            type="button"
            className="icon-btn attempt-header__questions"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open question palette"
          >
            <ListChecks size={17} />
          </button>
        </div>
      </header>

      <div className="attempt-context" aria-label="Attempt details">
        <span><UserRound size={12} /> <strong>{session?.name || 'Candidate'}</strong> · {session?.id || session?.studentId || 'Student'}</span>
        <span><ClipboardList size={12} /> {assignment.level || 'Assessment'} · {assignment.subject || 'General'}</span>
        <span><ListChecks size={12} /> {questions.length} questions · {assignment.marks} marks · {assignment.duration} min</span>
        <span className="attempt-context__secure"><ShieldCheck size={12} /> Server-timed · Autosave on</span>
      </div>

      <main className="attempt-layout">
        <section className="attempt-main">
          <div className="attempt-progress">
            <div className="attempt-progress__row">
              <span><strong>Question {index + 1}</strong> of {questions.length}</span>
              <span>{answeredCount} answered · {flaggedCount} marked</span>
            </div>
            <ProgressBar value={progress} color="#013F48" height={5} />
          </div>

          <article className="attempt-question" key={question.id}>
            <header className="attempt-question__head">
              <div className="attempt-question__identity">
                <span className="attempt-question__number">Q{question.number}</span>
                <div>
                  <span className="attempt-question__topic">{question.topic}</span>
                  <strong>{question.type}</strong>
                </div>
              </div>
              <div className="attempt-question__marks">
                <span className="chip chip--lime">{question.marks} marks</span>
                {question.negative > 0 && <span className="attempt-negative">−{question.negative} if wrong</span>}
                <button
                  type="button"
                  className={`attempt-flag ${flagged.has(question.id) ? 'is-flagged' : ''}`}
                  onClick={toggleFlag}
                >
                  <Flag size={13} /> {flagged.has(question.id) ? 'Marked' : 'Mark for review'}
                </button>
              </div>
            </header>

            <h1 className="attempt-question__text">{question.text}</h1>

            {question.type === 'Multiple select' && (
              <p className="attempt-question__hint"><Info size={13} /> Select all options that apply. Partial selections may score zero.</p>
            )}
            {question.type === 'Short answer' && (
              <p className="attempt-question__hint"><Info size={13} /> Keep your response concise. Written answers are manually reviewed against the marking scheme.</p>
            )}

            {question.type === 'Short answer' ? (
              <div className="attempt-written">
                <textarea
                  className="textarea"
                  rows={7}
                  value={typeof currentValue === 'string' ? currentValue : ''}
                  onChange={(event) => setAnswer(event.target.value)}
                  placeholder="Type your answer here…"
                  aria-label="Your answer"
                />
                <div className="attempt-written__foot">
                  <span>{(typeof currentValue === 'string' ? currentValue.length : 0)} characters</span>
                  <span><LockKeyhole size={11} /> Saved to your attempt only</span>
                </div>
              </div>
            ) : (
              <div className="attempt-options" role={question.type === 'Multiple select' ? 'group' : 'radiogroup'}>
                {question.options.map((option, optionIndex) => {
                  const selected =
                    question.type === 'Multiple select'
                      ? Array.isArray(currentValue) && currentValue.includes(optionIndex)
                      : currentValue === optionIndex
                  const multiple = question.type === 'Multiple select'
                  return (
                    <button
                      type="button"
                      key={option}
                      className={`attempt-option ${selected ? 'is-selected' : ''} ${multiple ? 'is-multiple' : ''}`}
                      onClick={() => (multiple ? toggleMultiple(optionIndex) : setAnswer(optionIndex))}
                      role={multiple ? 'checkbox' : 'radio'}
                      aria-checked={selected}
                    >
                      <span className="attempt-option__letter">{multiple ? (selected ? <Check size={13} /> : '') : answerLetter(optionIndex)}</span>
                      <span className="attempt-option__text">{option}</span>
                      {selected && <CheckCircle2 size={17} className="attempt-option__check" />}
                    </button>
                  )
                })}
              </div>
            )}

            <footer className="attempt-question__foot">
              <div className="attempt-question__tools">
                <button type="button" className="link-btn" onClick={clearAnswer}>
                  <Trash2 size={13} /> Clear response
                </button>
                <span className="attempt-question__saved">
                  {saving ? 'Autosaving…' : lastSaved ? `Saved at ${new Date(lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Autosave ready'}
                </span>
              </div>
              <div className="attempt-question__nav">
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => goTo(index - 1)}
                  disabled={index === 0 || navigationPolicy === 'Lock previous answers'}
                >
                  <ChevronLeft size={15} /> Previous
                </button>
                {index === questions.length - 1 ? (
                  <button type="button" className="btn btn--primary" onClick={() => setSubmitOpen(true)}>
                    Review &amp; submit <Send size={15} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => goTo(index + 1)}
                    disabled={navigationPolicy === 'Sequential' && !isAnswered(question, currentValue)}
                  >
                    Save &amp; next <ArrowRight size={15} />
                  </button>
                )}
              </div>
            </footer>
          </article>
        </section>

        <aside className={`attempt-side ${sidebarOpen ? 'is-open' : ''}`}>
          <button type="button" className="attempt-side__close" onClick={() => setSidebarOpen(false)} aria-label="Close palette">
            <X size={16} />
          </button>

          <section className="attempt-palette">
            <div className="attempt-palette__head">
              <div>
                <span className="eyebrow">Navigator</span>
                <h2>Questions</h2>
              </div>
              <span className="chip chip--lime">{answeredCount}/{questions.length}</span>
            </div>
            <div className="attempt-palette__grid">
              {questions.map((item, position) => {
                const answered = isAnswered(item, answers[item.id])
                const marked = flagged.has(item.id)
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={[
                      'attempt-palette__btn',
                      position === index ? 'is-current' : '',
                      answered ? 'is-answered' : '',
                      marked ? 'is-flagged' : '',
                    ].join(' ')}
                    onClick={() => goTo(position)}
                    disabled={!canNavigateTo(position)}
                    aria-label={`Question ${position + 1}${answered ? ', answered' : ''}${marked ? ', marked for review' : ''}`}
                  >
                    {position + 1}
                    {marked && <span className="attempt-palette__mark" />}
                  </button>
                )
              })}
            </div>
            <div className="attempt-palette__legend">
              <span><i className="is-answered" /> Answered</span>
              <span><i className="is-current" /> Current</span>
              <span><i className="is-flagged" /> For review</span>
              <span><i /> Not answered</span>
            </div>
            <div className="attempt-palette__summary">
              <div><strong>{unanswered}</strong><span>Not answered</span></div>
              <div><strong>{flaggedCount}</strong><span>For review</span></div>
              <div><strong>{questions.length}</strong><span>Total</span></div>
            </div>
          </section>

          <div className={`attempt-palette__signals ${violations > 0 ? 'is-warning' : ''}`}>
            {violations > 0 ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
            <div>
              <strong>Integrity {violations} signal{violations === 1 ? '' : 's'}</strong>
              <span>{events.length ? events[events.length - 1].label : 'No signals recorded'}</span>
            </div>
          </div>

          <button type="button" className="btn btn--primary btn--block attempt-side__submit" onClick={() => setSubmitOpen(true)}>
            <Send size={15} /> Submit assessment
          </button>
          <p className="attempt-side__hint">Answers save automatically as you work.</p>
        </aside>
      </main>

      <footer className="attempt-footer">
        <span><ShieldCheck size={12} /> Secure session · {session?.id || session?.studentId || 'Student'}</span>
        <span><LockKeyhole size={12} /> Autosave protected</span>
        <span><Timer size={12} /> Server time · Asia/Kolkata (IST)</span>
      </footer>

      <Modal
        open={Boolean(warning) && warning.count > 1}
        onClose={() => setWarning(null)}
        title={warning?.title || 'Integrity notice'}
        subtitle={`Signal ${warning?.count} of ${warning?.limit || MAX_VIOLATIONS} · policy: ${warning?.policy || integrityAction}`}
        width="480px"
        footer={
          <button type="button" className="btn btn--primary" onClick={() => setWarning(null)}>
            Return to the attempt
          </button>
        }
      >
        <div className="attempt-warning">
          <span className="attempt-warning__icon"><AlertTriangle size={22} /></span>
          <p>{warning?.body}</p>
          <div className="attempt-warning__note">
            <ShieldCheck size={13} />
            <span>
              Your answers are already saved. The configured policy is: {integrityAction}. Fullscreen limit{' '}
              {fullscreenLimit}, tab limit {tabLimit}.
            </span>
          </div>
        </div>
      </Modal>

      <Modal
        open={submitOpen}
        onClose={() => !submitting && setSubmitOpen(false)}
        title="Submit this assessment?"
        subtitle="Once submitted, answers cannot be changed. The attempt is evaluated against the frozen paper."
        width="520px"
        footer={
          <>
            <button type="button" className="btn btn--outline" onClick={() => setSubmitOpen(false)} disabled={submitting}>
              Keep working
            </button>
            <button type="button" className="btn btn--primary" onClick={() => submitAttempt(false)} disabled={submitting}>
              {submitting ? <RotateCcw size={14} className="spin" /> : <Send size={14} />}
              {submitting ? 'Submitting securely…' : 'Submit assessment'}
            </button>
          </>
        }
      >
        <div className="attempt-submit-summary">
          <div><span>Answered</span><strong>{answeredCount} / {questions.length}</strong></div>
          <div><span>Not answered</span><strong>{unanswered}</strong></div>
          <div><span>Marked for review</span><strong>{flaggedCount}</strong></div>
          <div><span>Time remaining</span><strong>{formatClock(remaining)}</strong></div>
        </div>
        {unanswered > 0 && (
          <div className="attempt-warning__note">
            <AlertTriangle size={14} />
            <span>You still have {unanswered} unanswered question{unanswered === 1 ? '' : 's'}. Unanswered questions score zero.</span>
          </div>
        )}
        {violations > 0 && (
          <div className="attempt-warning__note is-danger">
            <ShieldAlert size={14} />
            <span>{violations} integrity signal{violations === 1 ? '' : 's'} will be included with this submission for review.</span>
          </div>
        )}
        <p className="attempt-submit-note">
          <LockKeyhole size={12} /> Submission is idempotent — retries cannot create duplicate attempts.
        </p>
      </Modal>
    </div>
  )
}
