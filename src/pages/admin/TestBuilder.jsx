import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleDot,
  ClipboardList,
  Clock3,
  Eye,
  FileText,
  FileUp,
  Info,
  ListChecks,
  Loader2,
  Lock,
  Maximize2,
  MonitorCheck,
  PenLine,
  Search,
  Settings2,
  ShieldCheck,
  Shuffle,
  Sparkles,
  ToggleLeft,
  Unlock,
  Users,
  Wand2,
} from 'lucide-react'
import {
  Avatar,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  ProgressBar,
  StatusBadge,
  Tabs,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { downloadCSV } from '../../lib/utils'
import { formatLevelSubject, sortByLevel } from '../../lib/levels'
import { extractDocumentText, parseQuestionsFromText } from '../../lib/documentQuestions'

const steps = [
  { id: 1, label: 'Basics', hint: 'Name, duration & marks' },
  { id: 2, label: 'Questions', hint: 'Pick from the bank' },
  { id: 3, label: 'Rules & security', hint: 'Navigation & integrity' },
  { id: 4, label: 'Assign', hint: 'Audience & schedule' },
  { id: 5, label: 'Review & publish', hint: 'Confirm everything' },
]

const typeMeta = {
  'Single choice': { icon: CircleDot, tone: 'blue' },
  'Multiple select': { icon: ListChecks, tone: 'purple' },
  'True / false': { icon: ToggleLeft, tone: 'teal' },
  'Short answer': { icon: PenLine, tone: 'amber' },
}

const initialDetails = {
  title: '',
  mode: 'mcq',
  subject: 'CEH v13 - EC Council',
  level: 'Level 01',
  description: '',
  instructions:
    'Read each question carefully. Answers save automatically. Do not refresh, close the tab, or leave fullscreen during the test.',
  duration: 30,
  passPercent: 40,
  attemptsAllowed: 1,
}

const initialRules = {
  shuffleQuestions: true,
  shuffleOptions: true,
  navigation: 'Free navigation',
  negativeMarking: true,
  releaseResults: 'Immediately after submission',
  showLeaderboard: true,
  leaderboardRelease: 'After test window closes',
  fullscreenLimit: 1,
  tabLimit: 2,
  thresholdAction: 'Auto-submit after exceeding limit',
  warnBeforeSubmit: true,
}

const toInputDate = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const defaultStartDate = new Date()
const defaultEndDate = new Date(defaultStartDate)
defaultEndDate.setDate(defaultEndDate.getDate() + 1)

const initialAssignment = {
  audience: 'batch',
  batchIds: ['B-101'],
  studentIds: [],
  startDate: toInputDate(defaultStartDate),
  startTime: '10:00',
  endDate: toInputDate(defaultEndDate),
  endTime: '18:00',
  latePolicy: 'Not allowed',
}

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

const formatTime = (value) => {
  if (!value) return '—'
  const [hours, minutes] = value.split(':').map(Number)
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).format(date)
}

const monthNumbers = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
}

const parseDisplayDate = (value) => {
  if (!value || value === '—') return ''
  const match = /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/.exec(value.trim())
  if (!match) return ''
  const month = monthNumbers[match[2].toLowerCase()]
  if (!month) return ''
  return `${match[3]}-${month}-${match[1].padStart(2, '0')}`
}

const parseDisplayTime = (value) => {
  if (!value || value === '—') return ''
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value.trim())
  if (!match) return ''
  let hours = Number(match[1])
  const meridiem = match[3].toUpperCase()
  if (meridiem === 'PM' && hours < 12) hours += 12
  if (meridiem === 'AM' && hours === 12) hours = 0
  return `${String(hours).padStart(2, '0')}:${match[2]}`
}

const buildableThreshold = (value) => {
  if (!value) return initialRules.thresholdAction
  if (/warn/i.test(value) && /auto-submit/i.test(value)) return 'Auto-submit after exceeding limit'
  if (/warn/i.test(value)) return 'Warn only, require admin review'
  if (/reaching/i.test(value)) return 'Auto-submit on reaching limit'
  return 'Auto-submit after exceeding limit'
}

const detailsFromTest = (test) => ({
  title: test.title || '',
  mode: test.mode || 'mcq',
  subject: test.subject || initialDetails.subject,
  level: test.level || initialDetails.level,
  description: test.description || '',
  instructions: test.instructions || initialDetails.instructions,
  duration: test.duration ?? initialDetails.duration,
  passPercent: test.passPercent ?? initialDetails.passPercent,
  attemptsAllowed: test.attemptsAllowed ?? initialDetails.attemptsAllowed,
})

const rulesFromTest = (test) => ({
  shuffleQuestions: test.shuffleQuestions ?? initialRules.shuffleQuestions,
  shuffleOptions: test.shuffleOptions ?? initialRules.shuffleOptions,
  navigation: test.navigation || initialRules.navigation,
  negativeMarking: test.negativeMarking ?? initialRules.negativeMarking,
  releaseResults: test.releaseResults || initialRules.releaseResults,
  showLeaderboard: test.showLeaderboard ?? initialRules.showLeaderboard,
  leaderboardRelease:
    test.leaderboardRelease && test.leaderboardRelease !== 'Disabled'
      ? test.leaderboardRelease
      : initialRules.leaderboardRelease,
  fullscreenLimit: test.fullscreenLimit ?? initialRules.fullscreenLimit,
  tabLimit: test.tabLimit ?? initialRules.tabLimit,
  thresholdAction: buildableThreshold(test.integrityAction),
  warnBeforeSubmit: true,
})

const assignmentFromTest = (test, batches) => {
  const batchIds = batches
    .filter((batch) => (test.batches || []).includes(batch.name))
    .map((batch) => batch.id)
  return {
    audience: test.studentIds?.length ? 'students' : 'batch',
    batchIds: batchIds.length ? batchIds : test.status === 'Draft' ? initialAssignment.batchIds : [],
    studentIds: test.studentIds || [],
    startDate: parseDisplayDate(test.startDate) || initialAssignment.startDate,
    startTime: parseDisplayTime(test.startTime) || initialAssignment.startTime,
    endDate: parseDisplayDate(test.endDate) || initialAssignment.endDate,
    endTime: parseDisplayTime(test.endTime) || initialAssignment.endTime,
    latePolicy: test.latePolicy || initialAssignment.latePolicy,
  }
}

const questionIdsFromTest = (test, questions) => {
  if (test.questionIds?.length) {
    return test.questionIds.filter((id) => questions.some((question) => question.id === id))
  }
  return questions
    .filter((question) => test.subject === 'Mixed' || question.subject === test.subject)
    .slice(0, Math.max(1, Number(test.questions) || 1))
    .map((question) => question.id)
}

const initialSelectedIds = []

export default function TestBuilder() {
  const { questions, students, tests, batches, addQuestion, addTest, updateTest, logActivity, addStudentNotification, toast } = useApp()
  const { testId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const editing = Boolean(testId)
  const existingTest = useMemo(
    () => (testId ? tests.find((test) => test.id === testId) : null),
    [tests, testId],
  )
  const presetBatchId = searchParams.get('level') || searchParams.get('batch')
  const [step, setStep] = useState(1)
  const [maxVisited, setMaxVisited] = useState(editing ? 5 : 1)
  const [details, setDetails] = useState(() => (existingTest ? detailsFromTest(existingTest) : initialDetails))
  const [rules, setRules] = useState(() => (existingTest ? rulesFromTest(existingTest) : initialRules))
  const [assignment, setAssignment] = useState(() => {
    if (existingTest) return assignmentFromTest(existingTest, batches)
    if (presetBatchId && batches.some((batch) => batch.id === presetBatchId)) {
      return { ...initialAssignment, batchIds: [presetBatchId] }
    }
    return initialAssignment
  })
  const [selectedIds, setSelectedIds] = useState(() =>
    existingTest ? questionIdsFromTest(existingTest, questions) : initialSelectedIds,
  )
  const [questionTarget, setQuestionTarget] = useState(() =>
    existingTest ? questionIdsFromTest(existingTest, questions).length : 0,
  )
  const [questionQuery, setQuestionQuery] = useState('')
  const [questionLevel, setQuestionLevel] = useState('all')
  const [questionType, setQuestionType] = useState('all')
  const [randomCount, setRandomCount] = useState(3)
  const [errors, setErrors] = useState({})
  const [studentQuery, setStudentQuery] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [docImportOpen, setDocImportOpen] = useState(false)
  const [docImportFile, setDocImportFile] = useState(null)
  const [docImportBusy, setDocImportBusy] = useState(false)
  const [docImportStatus, setDocImportStatus] = useState('')
  const [docImportError, setDocImportError] = useState('')
  const [docImportResult, setDocImportResult] = useState(null)
  const [docImportText, setDocImportText] = useState('')

  const sourceQuestions = useMemo(
    () => questions.filter((question) => details.subject === 'Mixed' || question.subject === details.subject),
    [questions, details.subject],
  )

  const filteredQuestions = useMemo(
    () =>
      sourceQuestions.filter((question) => {
        const matchesQuery = `${question.text} ${question.topic} ${question.id}`.toLowerCase().includes(questionQuery.toLowerCase())
        const matchesLevel = questionLevel === 'all' || question.level === questionLevel
        const matchesType = questionType === 'all' || question.type === questionType
        return matchesQuery && matchesLevel && matchesType
      }),
    [sourceQuestions, questionQuery, questionLevel, questionType],
  )

  const selectedQuestions = useMemo(
    () => selectedIds.map((id) => questions.find((question) => question.id === id)).filter(Boolean),
    [selectedIds, questions],
  )
  const totalMarks = selectedQuestions.reduce((sum, question) => sum + Number(question.marks || 0), 0)
  const totalNegative = selectedQuestions.reduce((sum, question) => sum + Number(question.negative || 0), 0)
  const passMarks = Math.ceil((totalMarks * details.passPercent) / 100)
  const selectedBatchList = batches.filter((batch) => assignment.batchIds.includes(batch.id))
  const availableBatches = useMemo(() => batches.filter((batch) => batch.status !== 'Archived'), [batches])
  const trackOptions = useMemo(() => {
    const seen = new Map()
    availableBatches.forEach((batch) => {
      if (!seen.has(batch.course)) seen.set(batch.course, batch)
    })
    return sortByLevel([...seen.values()])
  }, [availableBatches])
  const assignedCount =
    assignment.audience === 'batch'
      ? selectedBatchList.reduce((sum, batch) => sum + batch.students, 0)
      : assignment.studentIds.length

  const studentLevelLabel = (student) => {
    const level = batches.find((batch) => batch.id === student.batchId)
    return level?.level || level?.name || ''
  }

  const filteredStudents = students.filter((student) =>
    `${student.name} ${student.id} ${student.batchId}`.toLowerCase().includes(studentQuery.toLowerCase()),
  )

  const applyQuestionTarget = (value) => {
    const available = sourceQuestions.length
    const maxSelectable = Math.max(available, selectedIds.length, 1)
    if (!available && !selectedIds.length) {
      setQuestionTarget(0)
      setSelectedIds([])
      toast('No questions available', 'warning', `Add ${details.subject} questions to the bank, or choose another subject.`)
      return
    }
    const requested = Math.max(0, Math.min(Number(value) || 0, maxSelectable))
    if (Number(value) > maxSelectable) {
      toast('Question limit reached', 'warning', `This paper can hold up to ${maxSelectable} questions with the current source. Use the full bank to add more.`)
    }
    const kept = selectedIds.slice(0, requested)
    const pool = sourceQuestions.map((question) => question.id)
    const additions = pool
      .filter((id) => !kept.includes(id))
      .slice(0, Math.max(0, requested - kept.length))
    setQuestionTarget(requested)
    setSelectedIds([...kept, ...additions])
  }

  const useFullQuestionBank = () => {
    setDetails((current) => ({ ...current, subject: 'Mixed' }))
    toast('Full question bank enabled', 'info', `You can now choose up to ${questions.length} questions across every subject.`)
  }

  const changeSubject = (value) => {
    const track = trackOptions.find((batch) => batch.course === value)
    setDetails((current) => ({
      ...current,
      subject: value,
      level: value === 'Mixed' ? current.level : track?.level || current.level,
    }))
    const nextSelected = selectedIds.filter((id) => {
      const question = questions.find((item) => item.id === id)
      return question && (value === 'Mixed' || question.subject === value)
    })
    setSelectedIds(nextSelected)
    setQuestionTarget(nextSelected.length)
  }

  const toggleQuestion = (id) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((value) => value !== id)
      : [...selectedIds, id]
    setSelectedIds(next)
    setQuestionTarget(next.length)
  }

  const addRandomQuestions = () => {
    const pool = filteredQuestions.filter((question) => !selectedIds.includes(question.id))
    const shuffled = [...pool].sort(() => Math.random() - 0.5)
    const picked = shuffled.slice(0, Math.max(0, Number(randomCount) || 0))
    if (!picked.length) {
      toast('No questions available', 'warning', 'Adjust the source filters or add more questions to the bank.')
      return
    }
    const next = [...new Set([...selectedIds, ...picked.map((question) => question.id)])]
    setSelectedIds(next)
    setQuestionTarget(next.length)
    toast('Random questions added', 'success', `${picked.length} questions selected from ${details.subject} · ${details.level}/all levels.`)
  }

  const selectAllFiltered = () => {
    const next = [...new Set([...selectedIds, ...filteredQuestions.map((question) => question.id)])]
    setSelectedIds(next)
    setQuestionTarget(next.length)
  }

  const clearSelected = () => {
    setSelectedIds([])
    setQuestionTarget(0)
  }

  const openDocumentPicker = () => document.getElementById('test-document-import')?.click()

  const closeDocumentImport = () => {
    if (docImportBusy) return
    setDocImportOpen(false)
    setDocImportResult(null)
    setDocImportError('')
    setDocImportFile(null)
    setDocImportText('')
  }

  const handleDocumentImport = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setDocImportFile(file)
    setDocImportOpen(true)
    setDocImportBusy(true)
    setDocImportError('')
    setDocImportResult(null)
    setDocImportText('')
    setDocImportStatus('Preparing document…')
    try {
      const text = await extractDocumentText(file, setDocImportStatus)
      setDocImportText(text || '')
      const result = parseQuestionsFromText(text)
      if (!result.questions.length) {
        throw new Error(
          'No questions could be read from this file. You can edit the extracted text below and read it again, or paste the questions in the same box. Number each question and list options as A–D or 1–4, followed by an Answer line.',
        )
      }
      setDocImportResult(result)
    } catch (error) {
      setDocImportError(error?.message || 'This document could not be read.')
    } finally {
      setDocImportBusy(false)
      setDocImportStatus('')
    }
  }

  const retryDocumentText = () => {
    const result = parseQuestionsFromText(docImportText)
    if (!result.questions.length) {
      setDocImportError(
        'Still no questions found. Keep one question per block, list at least two options, and add an Answer or Correct answer line.',
      )
      setDocImportResult(null)
      return
    }
    setDocImportError('')
    setDocImportResult(result)
  }

  const confirmDocumentImport = () => {
    if (!docImportResult?.questions?.length) return
    const questionSubject = details.subject === 'Mixed' ? 'Imported Questions' : details.subject
    const extension = String(docImportFile?.name || '').split('.').pop()?.toLowerCase() || 'document'
    const existing = [...questions]
    const importedIds = []
    let addedCount = 0
    docImportResult.questions.forEach((item) => {
      const duplicate = existing.find(
        (question) => question.text.trim().toLowerCase() === item.text.trim().toLowerCase(),
      )
      if (duplicate) {
        importedIds.push(duplicate.id)
        return
      }
      const record = addQuestion(
        {
          text: item.text,
          type: item.type,
          course: details.subject === 'Mixed' ? 'Mixed' : details.subject,
          subject: questionSubject,
          topic: 'Document import',
          level: 'Level 2',
          testLevel: details.level,
          difficulty: item.needsReview ? 'Easy' : 'Medium',
          marks: 4,
          negative: 1,
          options: item.options,
          correct: item.correct,
          explanation: item.hasAnswer
            ? ''
            : 'Imported without an answer key. Review the correct option before publishing this test.',
          tags: ['document import', extension],
          status: item.hasAnswer ? 'Published' : 'Draft',
          sourceFile: docImportFile?.name || '',
          importedAt: new Date().toISOString(),
        },
        { silent: true },
      )
      existing.push(record)
      importedIds.push(record.id)
      addedCount += 1
    })
    const nextSelected = [...new Set([...selectedIds, ...importedIds])]
    setSelectedIds(nextSelected)
    setQuestionTarget(nextSelected.length)
    const count = docImportResult.questions.length
    toast(
      'Questions imported',
      'success',
      `${count} question${count === 1 ? '' : 's'} selected · ${addedCount ? `${addedCount} new added to the bank` : 'already in the bank'}.`,
    )
    setDocImportOpen(false)
    setDocImportResult(null)
    setDocImportFile(null)
    setDocImportText('')
    setQuestionQuery('')
  }

  const selectMode = (mode) => {
    setDetails((current) => ({
      ...current,
      mode,
      instructions:
        current.instructions === initialDetails.instructions
          ? mode === 'practical'
            ? 'Use your own tools and environment to complete the tasks, then record your findings here. Full-screen and browser security checks are off; this page does not provide a lab.'
            : initialDetails.instructions
          : current.instructions,
    }))
  }

  const validateBasics = () => {
    const next = {}
    if (!details.title.trim()) next.title = 'Give the test a clear title.'
    if (Number(details.duration) < 5 || Number(details.duration) > 300) next.duration = 'Duration must be between 5 and 300 minutes.'
    if (Number(details.passPercent) < 1 || Number(details.passPercent) > 100) next.passPercent = 'Pass percentage must be between 1 and 100.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const validateAssignment = () => {
    const next = {}
    if (assignment.audience === 'batch' && assignment.batchIds.length === 0) next.batches = 'Select at least one level.'
    if (assignment.audience === 'students' && assignment.studentIds.length === 0) next.students = 'Select at least one student.'
    if (!assignment.startDate || !assignment.endDate) next.schedule = 'Choose a start and end date.'
    else if (`${assignment.endDate}T${assignment.endTime}` <= `${assignment.startDate}T${assignment.startTime}`)
      next.schedule = 'The end of the window must be after the start.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const goNext = () => {
    if (step === 1 && !validateBasics()) return
    if (step === 2 && selectedIds.length === 0) {
      setErrors({ questions: 'Select at least one question to continue.' })
      return
    }
    if (step === 4 && !validateAssignment()) return
    setErrors({})
    const next = Math.min(5, step + 1)
    setStep(next)
    setMaxVisited((current) => Math.max(current, next))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goBack = () => {
    setErrors({})
    setStep((current) => Math.max(1, current - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goToStep = (value) => {
    if (value <= maxVisited) {
      setErrors({})
      setStep(value)
    }
  }

  const integritySummary = `${rules.thresholdAction.replace('Auto-submit', 'auto-submit')} after ${rules.tabLimit} tab changes / ${rules.fullscreenLimit} fullscreen exits`

  const buildPayload = (statusValue) => ({
    title: details.title || 'Untitled test',
    mode: details.mode,
    subject: details.subject,
    course: existingTest?.course || details.subject,
    level: details.level,
    status: statusValue,
    questions: selectedQuestions.length,
    totalMarks,
    duration: Number(details.duration),
    passPercent: Number(details.passPercent),
    startDate: formatDate(assignment.startDate),
    startTime: formatTime(assignment.startTime),
    endDate: formatDate(assignment.endDate),
    endTime: formatTime(assignment.endTime),
    batches: assignment.audience === 'batch' ? selectedBatchList.map((batch) => batch.name) : [],
    studentIds: assignment.audience === 'students' ? assignment.studentIds : [],
    assigned: assignedCount || existingTest?.assigned || 0,
    attempted: existingTest?.attempted ?? 0,
    avgScore: existingTest?.avgScore ?? 0,
    passRate: existingTest?.passRate ?? 0,
    negativeMarking: rules.negativeMarking,
    shuffleQuestions: rules.shuffleQuestions,
    shuffleOptions: rules.shuffleOptions,
    navigation: rules.navigation,
    attemptsAllowed: Number(details.attemptsAllowed),
    releaseResults: rules.releaseResults,
    showLeaderboard: rules.showLeaderboard,
    leaderboardRelease: rules.leaderboardRelease,
    fullscreenLimit: Number(rules.fullscreenLimit),
    tabLimit: Number(rules.tabLimit),
    integrityAction: rules.thresholdAction,
    latePolicy: assignment.latePolicy,
    createdBy: existingTest?.createdBy || 'Priya Nair',
    updated: 'Just now',
    accent: existingTest?.accent || '#013F48',
    questionIds: selectedQuestions.map((question) => question.id),
  })

  const saveChanges = () => {
    if (!existingTest) return
    if (!validateBasics()) {
      setStep(1)
      return
    }
    if (!selectedIds.length) {
      setErrors({ questions: 'Select at least one question before saving.' })
      setStep(2)
      return
    }
    if (!validateAssignment()) {
      setStep(4)
      return
    }
    const payload = buildPayload(existingTest.status)
    updateTest(existingTest.id, payload)
    if (existingTest.status !== 'Draft') {
      addStudentNotification({
        title: 'Assessment updated',
        body: `${details.title} was updated. Review the latest instructions and assessment window on My tests.`,
        type: 'assignment',
        batches: payload.batches,
        studentIds: payload.studentIds,
        level: payload.level,
        testId: existingTest.id,
        testTitle: details.title,
      })
    }
    logActivity({
      type: 'update',
      title: `Test updated · ${details.title}`,
      detail: 'Configuration changed from the admin workspace. In-flight attempts keep their fixed snapshot.',
      audience: 'admin',
      role: 'admin',
      testId: existingTest.id,
    })
    toast('Test updated', 'success', `${details.title} has been updated. Attempts already in progress keep their original snapshot.`)
    navigate(`/admin/tests/${existingTest.id}`)
  }

  const saveDraft = () => {
    if (editing) {
      saveChanges()
      return
    }
    if (!details.title.trim()) {
      toast('Add a test title first', 'warning', 'A title is required even for a draft.')
      setStep(1)
      return
    }
    const record = addTest(buildPayload('Draft'))
    toast('Draft saved', 'success', 'Only administrators can see this draft.')
    navigate(`/admin/tests/${record.id}`)
  }

  const publish = () => {
    if (editing) {
      saveChanges()
      return
    }
    if (!validateBasics()) {
      setStep(1)
      return
    }
    if (!selectedIds.length) {
      setStep(2)
      return
    }
    if (!validateAssignment()) {
      setStep(4)
      return
    }
    setPublishing(true)
    window.setTimeout(() => {
      const payload = buildPayload('Scheduled')
      const record = addTest(payload)
      addStudentNotification({
        title: 'New assessment assigned',
        body: `${details.title} is scheduled for ${assignment.audience === 'batch' ? selectedBatchList.map((batch) => batch.name).join(', ') : `${assignment.studentIds.length} selected student${assignment.studentIds.length === 1 ? '' : 's'}`}. Open My tests for the window and instructions.`,
        type: 'assignment',
        batches: payload.batches,
        studentIds: payload.studentIds,
        level: payload.level,
        testId: record.id,
        testTitle: details.title,
      })
      setPublishing(false)
      toast('Test published & assigned', 'success', `${details.title} is scheduled for ${assignedCount} students.`)
      navigate(`/admin/tests/${record.id}`)
    }, 550)
  }

  const downloadPlan = () => {
    downloadCSV(`${details.title || 'test'}-plan.csv`, [
      ['Field', 'Value'],
      ['Title', details.title],
      ['Examination mode', details.mode === 'practical' ? 'Practical · own environment' : 'MCQ · mandatory full-screen'],
      ['Subject', details.subject],
      ['Level', details.level],
      ['Questions', selectedQuestions.length],
      ['Total marks', totalMarks],
      ['Duration (minutes)', details.duration],
      ['Pass percentage', details.passPercent],
      ['Attempts allowed', details.attemptsAllowed],
      ['Audience', assignment.audience === 'batch' ? selectedBatchList.map((batch) => batch.name).join(' | ') : `${assignment.studentIds.length} students`],
      ['Window', `${formatDate(assignment.startDate)} ${formatTime(assignment.startTime)} → ${formatDate(assignment.endDate)} ${formatTime(assignment.endTime)}`],
      ['Navigation', rules.navigation],
      ['Integrity action', rules.thresholdAction],
      ['Fullscreen exits allowed', rules.fullscreenLimit],
      ['Tab changes allowed', rules.tabLimit],
      ['Result release', rules.releaseResults],
      ['Leaderboard', rules.showLeaderboard ? rules.leaderboardRelease : 'Disabled'],
    ])
    toast('Test plan exported', 'info', 'Share this plan with the academic team for review.')
  }

  if (editing && !existingTest) {
    return (
      <div className="page">
        <EmptyState
          icon={FileText}
          title="Test not found"
          description="This test may have been archived or the edit link is out of date."
          action={<button type="button" className="btn btn--primary btn--sm" onClick={() => navigate('/admin/tests')}>Back to tests</button>}
        />
      </div>
    )
  }

  return (
    <div className="page builder-page">
      <PageHeader
        eyebrow={editing ? `Assessments · ${existingTest.id} · Editing` : 'Assessments · Guided test builder'}
        title={editing ? 'Edit test' : 'Create a test'}
        subtitle={
          editing
            ? 'Update the published test without losing attempt history. Attempts already in progress keep their fixed snapshot.'
            : 'Follow five clear steps. Nothing is visible to students until you publish.'
        }
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={downloadPlan}>
              <FileText size={15} /> Export plan
            </button>
            <button type="button" className="btn btn--outline" onClick={saveDraft}>
              {editing ? 'Save changes' : 'Save draft'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setPreviewOpen(true)}>
              <Eye size={15} /> Preview
            </button>
          </>
        }
      />

      <div className="builder-layout">
        <aside className="builder-rail">
          <div className="builder-stepper">
            {steps.map((item, index) => {
              const state = step === item.id ? 'active' : step > item.id ? 'done' : 'upcoming'
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`builder-step builder-step--${state}`}
                  onClick={() => goToStep(item.id)}
                  disabled={item.id > maxVisited}
                >
                  <span className="builder-step__marker">
                    {state === 'done' ? <Check size={13} /> : item.id}
                  </span>
                  <span className="builder-step__copy">
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                  {index < steps.length - 1 && <span className="builder-step__line" />}
                </button>
              )
            })}
          </div>
          <div className="builder-help">
            <span><Sparkles size={14} /></span>
            <div>
              <strong>Guided by design</strong>
              <p>Defaults are chosen for fairness. Every behaviour that affects students is explained before publishing.</p>
            </div>
          </div>
        </aside>

        <main className="builder-main">
          <section className="card builder-card">
            <div className="builder-card__head">
              <div>
                <span className="builder-kicker">Step {step} of 5</span>
                <h2>{steps[step - 1].label}</h2>
                <p>{steps[step - 1].hint}</p>
              </div>
              <span className="builder-progress-label">{Math.round((step / 5) * 100)}% complete</span>
            </div>
            <ProgressBar value={(step / 5) * 100} color="#013F48" height={4} />

            <div className="builder-card__body">
              {step === 1 && (
                <div className="builder-section">
                  <div className="builder-section__head">
                    <h3>Test identity</h3>
                    <p>Use plain language so students know exactly what they are opening.</p>
                  </div>
                  <div className="field-grid">
                    <Field
                      label="Test title"
                      required
                      error={errors.title}
                      className="field-span-2"
                      htmlFor="test-title"
                      hint="Example: CEH v13 · Recon & Scanning Diagnostic"
                    >
                      <input
                        id="test-title"
                        className="input input--lg"
                        value={details.title}
                        onChange={(event) => setDetails({ ...details, title: event.target.value })}
                        placeholder="Enter a clear, student-facing title"
                      />
                    </Field>
                    <Field label="Level / subject" htmlFor="test-subject">
                      <select id="test-subject" className="select" value={details.subject} onChange={(event) => changeSubject(event.target.value)}>
                        {trackOptions.map((batch) => (
                          <option key={batch.course} value={batch.course}>{formatLevelSubject(batch.level, batch.course)}</option>
                        ))}
                        <option value="Mixed">Mixed · all subjects</option>
                      </select>
                    </Field>
                    <Field label="Level" htmlFor="test-level" hint="Set automatically from the selected level / subject.">
                      <input id="test-level" className="input" value={details.level} readOnly />
                    </Field>
                    <Field
                      label="Examination mode"
                      className="field-span-2"
                      htmlFor="test-mode"
                      hint="MCQ enforces full-screen before answering. Practical stays windowed with all browser checks off; students use their own environment."
                    >
                      <select
                        id="test-mode"
                        className="select"
                        value={details.mode}
                        onChange={(event) => selectMode(event.target.value)}
                      >
                        <option value="mcq">MCQ · proctored full-screen</option>
                        <option value="practical">Practical · own environment</option>
                      </select>
                    </Field>
                    <Field label="Short description" className="field-span-2" htmlFor="test-description">
                      <input
                        id="test-description"
                        className="input"
                        value={details.description}
                        onChange={(event) => setDetails({ ...details, description: event.target.value })}
                        placeholder="One sentence shown on the student dashboard"
                      />
                    </Field>
                    <Field label="Instructions for students" className="field-span-2" htmlFor="test-instructions" hint="Shown before the student acknowledges the rules.">
                      <textarea
                        id="test-instructions"
                        className="textarea"
                        rows="3"
                        value={details.instructions}
                        onChange={(event) => setDetails({ ...details, instructions: event.target.value })}
                      />
                    </Field>
                  </div>

                  <div className="builder-divider" />
                  <div className="builder-section__head">
                    <h3>Timing &amp; pass criteria</h3>
                    <p>Marks are calculated from the questions you select. Attempts are limited for fairness.</p>
                  </div>
                  <div className="field-grid field-grid--three">
                    <Field label="Duration (minutes)" required error={errors.duration} htmlFor="test-duration">
                      <input id="test-duration" type="number" min="5" max="300" className="input" value={details.duration} onChange={(event) => setDetails({ ...details, duration: event.target.value })} />
                    </Field>
                    <Field label="Pass percentage" required error={errors.passPercent} htmlFor="test-pass">
                      <input id="test-pass" type="number" min="1" max="100" className="input" value={details.passPercent} onChange={(event) => setDetails({ ...details, passPercent: event.target.value })} />
                    </Field>
                    <Field label="Attempts allowed" htmlFor="test-attempts">
                      <select id="test-attempts" className="select" value={details.attemptsAllowed} onChange={(event) => setDetails({ ...details, attemptsAllowed: event.target.value })}>
                        <option value={1}>1 attempt</option>
                        <option value={2}>2 attempts</option>
                        <option value={3}>3 attempts</option>
                      </select>
                    </Field>
                  </div>
                  <div className="builder-question-target">
                    <span className="builder-question-target__icon"><ClipboardList size={18} /></span>
                    <div className="builder-question-target__copy">
                      <strong>Questions in this test</strong>
                      <p>
                        Set the paper length. We preselect that many from the {sourceQuestions.length} available{' '}
                        {details.subject === 'Mixed' ? 'bank' : details.subject} questions; fine-tune the exact set in step 2.
                      </p>
                      {details.subject !== 'Mixed' && sourceQuestions.length < questions.length && (
                        <button type="button" className="builder-question-target__link" onClick={useFullQuestionBank}>
                          Need more? Use the full {questions.length}-question bank
                        </button>
                      )}
                    </div>
                    <div className="builder-question-target__control">
                      <button
                        type="button"
                        onClick={() => applyQuestionTarget(questionTarget - 1)}
                        disabled={questionTarget <= 0}
                        aria-label="Remove one question"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min="0"
                        max={Math.max(0, sourceQuestions.length, selectedIds.length)}
                        value={questionTarget}
                        onChange={(event) => applyQuestionTarget(event.target.value)}
                        aria-label="Number of questions in this test"
                      />
                      <button
                        type="button"
                        onClick={() => applyQuestionTarget(questionTarget + 1)}
                        disabled={questionTarget >= Math.max(0, sourceQuestions.length, selectedIds.length)}
                        aria-label="Add one question"
                      >
                        +
                      </button>
                      <small>{selectedIds.length} selected</small>
                    </div>
                  </div>
                  <div className="builder-metrics">
                    <div><span>Questions</span><strong>{selectedIds.length}</strong></div>
                    <div><span>Total marks</span><strong>{totalMarks || '—'}</strong></div>
                    <div><span>Pass mark</span><strong>{totalMarks ? `${passMarks} marks` : '—'}</strong></div>
                    <div><span>Negative marking</span><strong>{rules.negativeMarking ? 'On' : 'Off'}</strong></div>
                  </div>
                  <div className="info-note">
                    <Info size={14} />
                    <p>Total marks and pass mark update automatically as you select questions. Short-answer questions require manual evaluation.</p>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="builder-section">
                  <div className="builder-section__head">
                    <h3>Choose questions</h3>
                    <p>
                      Source: <strong>{details.subject === 'Mixed' ? 'All subjects' : details.subject}</strong> · Level filter is available below.
                    </p>
                  </div>

                  <div className="document-import-card">
                    <div className="document-import-card__copy">
                      <span className="document-import-card__icon"><FileUp size={18} /></span>
                      <div>
                        <strong>Import questions from a document</strong>
                        <p>Upload a PDF, DOCX or image. Numbered questions with A–D options and an answer key are extracted, added to the question bank and selected here.</p>
                      </div>
                    </div>
                    <input
                      id="test-document-import"
                      type="file"
                      accept=".pdf,.docx,.txt,image/png,image/jpeg,image/webp"
                      hidden
                      onChange={handleDocumentImport}
                    />
                    <button type="button" className="btn btn--outline btn--sm" onClick={openDocumentPicker}>
                      <FileUp size={14} /> Upload PDF / DOCX / image
                    </button>
                  </div>

                  <div className="question-source-bar">
                    <div className="search-field" style={{ flex: 1 }}>
                      <Search size={15} />
                      <input value={questionQuery} onChange={(event) => setQuestionQuery(event.target.value)} placeholder="Search the question bank…" aria-label="Search question bank" />
                    </div>
                    <select className="select select--compact" value={questionLevel} onChange={(event) => setQuestionLevel(event.target.value)} aria-label="Filter level">
                      <option value="all">All levels</option>
                      <option>Level 1</option>
                      <option>Level 2</option>
                      <option>Level 3</option>
                    </select>
                    <select className="select select--compact" value={questionType} onChange={(event) => setQuestionType(event.target.value)} aria-label="Filter question type">
                      <option value="all">All types</option>
                      <option>Single choice</option>
                      <option>Multiple select</option>
                      <option>True / false</option>
                      <option>Short answer</option>
                    </select>
                  </div>

                  <div className="question-pick-toolbar">
                    <span><strong>{filteredQuestions.length}</strong> available · <strong>{selectedIds.length}</strong> selected</span>
                    <div>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={selectAllFiltered}>Select all filtered</button>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={clearSelected}>Clear</button>
                    </div>
                  </div>

                  <div className="question-picker">
                    {filteredQuestions.length === 0 && (
                      <div className="inline-empty">No questions match these filters. Try another level or subject.</div>
                    )}
                    {filteredQuestions.map((question) => {
                      const meta = typeMeta[question.type] || typeMeta['Single choice']
                      const Icon = meta.icon
                      const selected = selectedIds.includes(question.id)
                      return (
                        <label key={question.id} className={`question-pick ${selected ? 'is-selected' : ''}`}>
                          <input type="checkbox" checked={selected} onChange={() => toggleQuestion(question.id)} />
                          <span className={`type-icon type-icon--${meta.tone}`}><Icon size={14} /></span>
                          <span className="question-pick__copy">
                            <strong>{question.text}</strong>
                            <small>{question.id} · {question.topic} · {question.level} · {question.difficulty}</small>
                          </span>
                          <span className="question-pick__marks">+{question.marks}<small>{question.negative ? `−${question.negative}` : 'no neg.'}</small></span>
                        </label>
                      )
                    })}
                  </div>

                  <div className="random-pick">
                    <span className="random-pick__icon"><Wand2 size={16} /></span>
                    <div>
                      <strong>Random selection</strong>
                      <p>Pick questions automatically from the filtered set. The selected set stays fixed for every attempt.</p>
                    </div>
                    <input type="number" min="1" max="20" className="input" value={randomCount} onChange={(event) => setRandomCount(event.target.value)} aria-label="Number of random questions" />
                    <button type="button" className="btn btn--outline btn--sm" onClick={addRandomQuestions}>Add random</button>
                  </div>

                  {errors.questions && <p className="field__error">{errors.questions}</p>}

                  <div className="selected-summary">
                    <div><span>Selected</span><strong>{selectedQuestions.length} questions</strong></div>
                    <div><span>Total marks</span><strong>{totalMarks} marks</strong></div>
                    <div><span>Negative total</span><strong>−{totalNegative} max</strong></div>
                    <div><span>Est. time / question</span><strong>~{Math.round(details.duration / Math.max(1, selectedQuestions.length))} min</strong></div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="builder-section">
                  <div className="builder-section__head">
                    <h3>Examination type</h3>
                    <p>Choose how this assessment is run. Security controls update automatically for the selected mode.</p>
                  </div>
                  <div className="builder-mode-picker">
                    <button
                      type="button"
                      className={`builder-mode-option ${details.mode === 'mcq' ? 'is-active' : ''}`}
                      onClick={() => selectMode('mcq')}
                    >
                      <span className="builder-mode-option__icon"><Maximize2 size={18} /></span>
                      <strong>MCQ examination</strong>
                      <p>Objective questions in a proctored paper. Full-screen is mandatory before the first question.</p>
                      <span className="builder-mode-option__tag"><Lock size={11} /> Full-screen locked on</span>
                    </button>
                    <button
                      type="button"
                      className={`builder-mode-option ${details.mode === 'practical' ? 'is-active' : ''}`}
                      onClick={() => selectMode('practical')}
                    >
                      <span className="builder-mode-option__icon"><MonitorCheck size={18} /></span>
                      <strong>Practical examination</strong>
                      <p>Hands-on lab work in a windowed workspace. Students can use terminals and switch tools freely.</p>
                      <span className="builder-mode-option__tag"><Unlock size={11} /> Full-screen never required</span>
                    </button>
                  </div>

                  <div className="builder-divider" />
                  <div className="builder-section__head">
                    <h3>Navigation &amp; behaviour</h3>
                    <p>These rules apply to every new attempt and are shown to students before they start.</p>
                  </div>
                  <div className="rules-layout">
                    <div className="rules-panel">
                      <p className="rules-label">Question navigation</p>
                      <div className="nav-policy">
                        {[
                          { id: 'Free navigation', title: 'Free navigation', desc: 'Students can move between any questions and change answers.' },
                          { id: 'Sequential', title: 'Sequential', desc: 'Questions must be answered in order, but answers can be changed.' },
                          { id: 'Lock previous answers', title: 'Lock previous answers', desc: 'Once a student moves on, earlier answers cannot be edited.' },
                        ].map((policy) => (
                          <label key={policy.id} className={`radio radio--card nav-policy__item ${rules.navigation === policy.id ? 'is-active' : ''}`}>
                            <input
                              type="radio"
                              name="navigation-policy"
                              checked={rules.navigation === policy.id}
                              onChange={() => setRules({ ...rules, navigation: policy.id })}
                            />
                            <span><strong>{policy.title}</strong><small>{policy.desc}</small></span>
                          </label>
                        ))}
                      </div>
                      <div className="builder-toggle-list">
                        <div className="toggle-row">
                          <span className="toggle-row__copy"><strong>Shuffle question order</strong><p>A unique order is generated per attempt.</p></span>
                          <label className="toggle">
                            <input type="checkbox" checked={rules.shuffleQuestions} onChange={(event) => setRules({ ...rules, shuffleQuestions: event.target.checked })} />
                            <span className="toggle__track" />
                          </label>
                        </div>
                        <div className="toggle-row">
                          <span className="toggle-row__copy"><strong>Shuffle answer options</strong><p>Reduces answer sharing between adjacent students.</p></span>
                          <label className="toggle">
                            <input type="checkbox" checked={rules.shuffleOptions} onChange={(event) => setRules({ ...rules, shuffleOptions: event.target.checked })} />
                            <span className="toggle__track" />
                          </label>
                        </div>
                        <div className="toggle-row">
                          <span className="toggle-row__copy"><strong>Negative marking</strong><p>Deduct configured negative marks for incorrect objective answers.</p></span>
                          <label className="toggle">
                            <input type="checkbox" checked={rules.negativeMarking} onChange={(event) => setRules({ ...rules, negativeMarking: event.target.checked })} />
                            <span className="toggle__track" />
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="rules-panel rules-panel--security">
                      <div className="rules-security-head">
                        <span><ShieldCheck size={16} /></span>
                        <div><strong>Security &amp; integrity</strong><p>Applied server-side and logged for review.</p></div>
                      </div>
                      <div className={`builder-mode-banner builder-mode-banner--${details.mode}`}>
                        {details.mode === 'mcq' ? <Maximize2 size={16} /> : <MonitorCheck size={16} />}
                        <div>
                          <strong>{details.mode === 'mcq' ? 'MCQ · mandatory full-screen' : 'Practical · own environment'}</strong>
                          <p>
                            {details.mode === 'mcq'
                              ? 'Students must enter full-screen before the first question. It cannot be disabled for MCQ papers.'
                              : 'Full-screen is never requested. All browser security checks are off, and students use their own tools and environment.'}
                          </p>
                        </div>
                      </div>
                      {details.mode === 'mcq' ? (
                        <>
                          <div className="threshold-grid">
                            <Field label="Fullscreen exits allowed" htmlFor="fullscreen-limit" hint="A separate numeric limit per test.">
                              <input id="fullscreen-limit" type="number" min="0" max="20" className="input" value={rules.fullscreenLimit} onChange={(event) => setRules({ ...rules, fullscreenLimit: event.target.value })} />
                            </Field>
                            <Field label="Tab / window changes allowed" htmlFor="tab-limit" hint="Visibility and focus-loss events.">
                              <input id="tab-limit" type="number" min="0" max="20" className="input" value={rules.tabLimit} onChange={(event) => setRules({ ...rules, tabLimit: event.target.value })} />
                            </Field>
                          </div>
                          <Field label="When a limit is crossed" htmlFor="threshold-action">
                            <select id="threshold-action" className="select" value={rules.thresholdAction} onChange={(event) => setRules({ ...rules, thresholdAction: event.target.value })}>
                              <option>Auto-submit after exceeding limit</option>
                              <option>Auto-submit on reaching limit</option>
                              <option>Warn only, require admin review</option>
                            </select>
                          </Field>
                          <div className="toggle-row">
                            <span className="toggle-row__copy"><strong>Warn before auto-submit</strong><p>Show a clear warning and save the latest answers first.</p></span>
                            <label className="toggle">
                              <input type="checkbox" checked={rules.warnBeforeSubmit} onChange={(event) => setRules({ ...rules, warnBeforeSubmit: event.target.checked })} />
                              <span className="toggle__track" />
                            </label>
                          </div>
                          <div className="student-rule-preview">
                            <span><Eye size={13} /> Student-facing rule</span>
                            <p>
                              You may leave fullscreen <strong>{rules.fullscreenLimit}</strong> time{rules.fullscreenLimit === 1 ? '' : 's'} and switch tabs <strong>{rules.tabLimit}</strong> time{rules.tabLimit === 1 ? '' : 's'}. If you exceed these limits, your attempt will be <strong>{rules.thresholdAction === 'Warn only, require admin review' ? 'flagged for review' : 'automatically submitted'}</strong>.
                            </p>
                          </div>
                        </>
                      ) : (
                        <div className="student-rule-preview">
                          <span><MonitorCheck size={13} /> Practical monitoring</span>
                          <p>
                            Practical attempts are fully unmonitored. Full-screen, tab switching, page exits, clipboard and right-click checks are permanently off; students use their own environment and this page only collects their answers.
                          </p>
                        </div>
                      )}
                      <div className="rules-note">
                        <AlertTriangle size={13} />
                        <p>Browser controls detect and deter common behaviour, but cannot prove cheating or block a second device. Flagged attempts always allow authorised review.</p>
                      </div>
                    </div>
                  </div>

                  <div className="builder-divider" />
                  <div className="builder-section__head">
                    <h3>Results &amp; leaderboard</h3>
                    <p>Control what students see and when.</p>
                  </div>
                  <div className="field-grid">
                    <Field label="Result release" htmlFor="release-results">
                      <select id="release-results" className="select" value={rules.releaseResults} onChange={(event) => setRules({ ...rules, releaseResults: event.target.value })}>
                        <option>Immediately after submission</option>
                        <option>After test window closes</option>
                        <option>When admin releases</option>
                      </select>
                    </Field>
                    <Field label="Leaderboard release" htmlFor="release-leaderboard" hint="Ranking uses score, then shorter completion time.">
                      <select
                        id="release-leaderboard"
                        className="select"
                        value={rules.leaderboardRelease}
                        onChange={(event) => setRules({ ...rules, leaderboardRelease: event.target.value })}
                        disabled={!rules.showLeaderboard}
                      >
                        <option>After test window closes</option>
                        <option>After results release</option>
                        <option>Immediately</option>
                      </select>
                    </Field>
                  </div>
                  <div className="toggle-row leaderboard-toggle">
                    <span className="toggle-row__copy"><strong>Enable leaderboard for this test</strong><p>Show scores only, never private details or another student’s answer report.</p></span>
                    <label className="toggle">
                      <input type="checkbox" checked={rules.showLeaderboard} onChange={(event) => setRules({ ...rules, showLeaderboard: event.target.checked })} />
                      <span className="toggle__track" />
                    </label>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="builder-section">
                  <div className="builder-section__head">
                    <h3>Who should take this test?</h3>
                    <p>Assign to whole levels or pick individual students. Students see it on their dashboard immediately after publishing.</p>
                  </div>
                  <div className="builder-mode-inline">
                    <div>
                      <span>Examination type</span>
                      <strong>{details.mode === 'practical' ? 'Practical · own environment' : 'MCQ · proctored full-screen'}</strong>
                    </div>
                    <div className="builder-mode-inline__actions">
                      <button type="button" className={details.mode === 'mcq' ? 'is-active' : ''} onClick={() => selectMode('mcq')}>
                        <Maximize2 size={12} /> MCQ
                      </button>
                      <button type="button" className={details.mode === 'practical' ? 'is-active' : ''} onClick={() => selectMode('practical')}>
                        <MonitorCheck size={12} /> Practical
                      </button>
                    </div>
                    <small>Security rules follow the selected type.</small>
                  </div>
                  <Tabs
                    value={assignment.audience}
                    onChange={(value) => setAssignment({ ...assignment, audience: value })}
                    items={[
                      { id: 'batch', label: 'Entire levels' },
                      { id: 'students', label: 'Specific students' },
                    ]}
                  />

                  {assignment.audience === 'batch' ? (
                    <div className="batch-picker">
                      {availableBatches.map((batch) => {
                        const active = assignment.batchIds.includes(batch.id)
                        return (
                          <label key={batch.id} className={`batch-pick ${active ? 'is-active' : ''}`}>
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() =>
                                setAssignment({
                                  ...assignment,
                                  batchIds: active
                                    ? assignment.batchIds.filter((id) => id !== batch.id)
                                    : [...assignment.batchIds, batch.id],
                                })
                              }
                            />
                            <span className="batch-pick__mark" style={{ background: batch.color }}><Users size={15} /></span>
                            <span className="batch-pick__copy">
                              <strong>{formatLevelSubject(batch.level, batch.course)}</strong>
                              <small>{batch.students} students · {batch.mentor}</small>
                            </span>
                            <span className="batch-pick__count">{batch.students}</span>
                          </label>
                        )
                      })}
                      {errors.batches && <p className="field__error">{errors.batches}</p>}
                    </div>
                  ) : (
                    <div className="student-picker">
                      <div className="search-field">
                        <Search size={15} />
                        <input value={studentQuery} onChange={(event) => setStudentQuery(event.target.value)} placeholder="Search students by name, ID or level…" aria-label="Search students" />
                      </div>
                      <div className="student-picker__list">
                        {filteredStudents.map((student) => {
                          const active = assignment.studentIds.includes(student.id)
                          return (
                            <label key={student.id} className={`student-pick ${active ? 'is-active' : ''}`}>
                              <input
                                type="checkbox"
                                checked={active}
                                onChange={() =>
                                  setAssignment({
                                    ...assignment,
                                    studentIds: active
                                      ? assignment.studentIds.filter((id) => id !== student.id)
                                      : [...assignment.studentIds, student.id],
                                  })
                                }
                              />
                              <Avatar name={student.name} initials={student.initials} color={student.color} size="xs" />
                              <span className="student-pick__copy"><strong>{student.name}</strong><small>{student.id} · {studentLevelLabel(student)}</small></span>
                            </label>
                          )
                        })}
                      </div>
                      {errors.students && <p className="field__error">{errors.students}</p>}
                    </div>
                  )}

                  <div className="assignment-total">
                    <span><Users size={15} /> <strong>{assignedCount}</strong> students assigned</span>
                    <span>{assignment.audience === 'batch' ? `${selectedBatchList.length} level${selectedBatchList.length === 1 ? '' : 's'} selected` : `${assignment.studentIds.length} individual selections`}</span>
                  </div>

                  <div className="builder-divider" />
                  <div className="builder-section__head">
                    <h3>Availability &amp; due date</h3>
                    <p>All timestamps use server time (Asia/Kolkata). The browser clock is never trusted.</p>
                  </div>
                  <div className="field-grid">
                    <Field label="Available from — date" htmlFor="start-date">
                      <input id="start-date" type="date" className="input" value={assignment.startDate} onChange={(event) => setAssignment({ ...assignment, startDate: event.target.value })} />
                    </Field>
                    <Field label="Available from — time" htmlFor="start-time">
                      <input id="start-time" type="time" className="input" value={assignment.startTime} onChange={(event) => setAssignment({ ...assignment, startTime: event.target.value })} />
                    </Field>
                    <Field label="Due / closes — date" htmlFor="end-date">
                      <input id="end-date" type="date" className="input" value={assignment.endDate} onChange={(event) => setAssignment({ ...assignment, endDate: event.target.value })} />
                    </Field>
                    <Field label="Due / closes — time" htmlFor="end-time">
                      <input id="end-time" type="time" className="input" value={assignment.endTime} onChange={(event) => setAssignment({ ...assignment, endTime: event.target.value })} />
                    </Field>
                    <Field label="Late submission" htmlFor="late-policy" className="field-span-2" hint="Late attempts are clearly marked in reports.">
                      <select id="late-policy" className="select" value={assignment.latePolicy} onChange={(event) => setAssignment({ ...assignment, latePolicy: event.target.value })}>
                        <option>Not allowed</option>
                        <option>Allow with 10% penalty</option>
                        <option>Allow with admin approval</option>
                      </select>
                    </Field>
                  </div>
                  {errors.schedule && <p className="field__error">{errors.schedule}</p>}
                  <div className="schedule-preview">
                    <CalendarClock size={15} />
                    <div>
                      <strong>{formatDate(assignment.startDate)} · {formatTime(assignment.startTime)}</strong>
                      <span>to {formatDate(assignment.endDate)} · {formatTime(assignment.endTime)}</span>
                    </div>
                    <StatusBadge status="Scheduled" />
                  </div>
                </div>
              )}

              {step === 5 && (
                <div className="builder-section review-step">
                  <div className="review-hero">
                    <span className="review-hero__icon"><CheckCircle2 size={22} /></span>
                    <div>
                      <span className="builder-kicker">{editing ? 'Ready to update' : 'Ready to publish'}</span>
                      <h3>{details.title || 'Untitled test'}</h3>
                      <p>{details.description || 'No description added.'}</p>
                      <div className="chip-row">
                        <span className={`chip ${details.mode === 'practical' ? 'chip--navy' : 'chip--lime'}`}>
                          {details.mode === 'practical' ? <MonitorCheck size={11} /> : <Maximize2 size={11} />}
                          {details.mode === 'practical' ? 'Practical · own environment' : 'MCQ · full-screen'}
                        </span>
                        <span className="chip chip--navy">{details.subject}</span>
                        <span className="chip">{details.level}</span>
                        <span className="chip">{details.duration} min</span>
                        <span className="chip">{selectedQuestions.length} questions</span>
                        <span className="chip chip--lime">{totalMarks} marks</span>
                      </div>
                    </div>
                  </div>

                  <div className="review-grid">
                    <div className="review-block">
                      <div className="review-block__head">
                        <h4><Settings2 size={14} /> Basics</h4>
                        <button type="button" onClick={() => setStep(1)}>Edit</button>
                      </div>
                      <dl>
                        <div><dt>Pass mark</dt><dd>{passMarks} / {totalMarks} ({details.passPercent}%)</dd></div>
                        <div><dt>Attempts</dt><dd>{details.attemptsAllowed}</dd></div>
                        <div><dt>Negative marking</dt><dd>{rules.negativeMarking ? 'Enabled' : 'Disabled'}</dd></div>
                        <div><dt>Release</dt><dd>{rules.releaseResults}</dd></div>
                      </dl>
                    </div>
                    <div className="review-block">
                      <div className="review-block__head">
                        <h4><ShieldCheck size={14} /> Integrity policy</h4>
                        <button type="button" onClick={() => setStep(3)}>Edit</button>
                      </div>
                      <dl>
                        <div><dt>Navigation</dt><dd>{rules.navigation}</dd></div>
                        <div><dt>Fullscreen exits</dt><dd>{rules.fullscreenLimit} allowed</dd></div>
                        <div><dt>Tab changes</dt><dd>{rules.tabLimit} allowed</dd></div>
                        <div><dt>Then</dt><dd>{rules.thresholdAction}</dd></div>
                      </dl>
                    </div>
                    <div className="review-block">
                      <div className="review-block__head">
                        <h4><CalendarClock size={14} /> Schedule</h4>
                        <button type="button" onClick={() => setStep(4)}>Edit</button>
                      </div>
                      <dl>
                        <div><dt>Opens</dt><dd>{formatDate(assignment.startDate)} · {formatTime(assignment.startTime)}</dd></div>
                        <div><dt>Closes</dt><dd>{formatDate(assignment.endDate)} · {formatTime(assignment.endTime)}</dd></div>
                        <div><dt>Late policy</dt><dd>{assignment.latePolicy}</dd></div>
                        <div><dt>Leaderboard</dt><dd>{rules.showLeaderboard ? rules.leaderboardRelease : 'Disabled'}</dd></div>
                      </dl>
                    </div>
                    <div className="review-block">
                      <div className="review-block__head">
                        <h4><Users size={14} /> Audience</h4>
                        <button type="button" onClick={() => setStep(4)}>Edit</button>
                      </div>
                      <dl>
                        <div><dt>Student count</dt><dd>{assignedCount}</dd></div>
                        <div><dt>Levels</dt><dd>{selectedBatchList.length ? selectedBatchList.map((batch) => batch.name).join(', ') : 'Individual students'}</dd></div>
                        <div><dt>Shuffle</dt><dd>{rules.shuffleQuestions ? 'Questions + options' : 'Off'}</dd></div>
                        <div><dt>Leaderboard</dt><dd>{rules.showLeaderboard ? 'Visible' : 'Hidden'}</dd></div>
                      </dl>
                    </div>
                  </div>

                  <div className="review-questions">
                    <div className="review-block__head">
                      <h4><ClipboardList size={14} /> Question set <span>{selectedQuestions.length}</span></h4>
                      <button type="button" onClick={() => setStep(2)}>Manage</button>
                    </div>
                    {selectedQuestions.slice(0, 5).map((question, index) => (
                      <div className="review-question-row" key={question.id}>
                        <span className="review-question-row__number">{index + 1}</span>
                        <div><strong>{question.text}</strong><small>{question.topic} · {question.level} · {question.type}</small></div>
                        <span className="review-question-row__marks">+{question.marks}</span>
                      </div>
                    ))}
                    {selectedQuestions.length > 5 && (
                      <p className="review-more">+ {selectedQuestions.length - 5} more questions</p>
                    )}
                  </div>

                  <div className="publish-checklist">
                    <h4>Pre-publish checklist</h4>
                    {[
                      ['Test title and description added', Boolean(details.title.trim())],
                      ['At least one question selected', selectedQuestions.length > 0],
                      ['Pass mark and duration configured', Number(details.duration) > 0 && Number(details.passPercent) > 0],
                      ['Integrity rules shown to students', true],
                      ['Audience and schedule confirmed', assignedCount > 0 && Boolean(assignment.startDate)],
                      ['Server-authoritative timing enabled', true],
                    ].map(([label, done]) => (
                      <div className={`check-row ${done ? 'is-done' : ''}`} key={label}>
                        {done ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>

                  <div className="publish-actions">
                    <button type="button" className="btn btn--outline" onClick={() => setPreviewOpen(true)}>
                      <Eye size={15} /> Preview as student
                    </button>
                    <button type="button" className="btn btn--primary btn--lg" onClick={editing ? saveChanges : publish} disabled={publishing}>
                      {editing ? 'Save changes' : publishing ? 'Publishing…' : 'Publish & assign test'}
                      {!publishing && (editing ? <Check size={15} /> : <ArrowRight size={15} />)}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="builder-card__footer">
              <div className="builder-footer-left">
                <button type="button" className="btn btn--ghost" onClick={() => navigate('/admin/tests')}>
                  <ArrowLeft size={14} /> Exit builder
                </button>
                {step > 1 && (
                  <button type="button" className="btn btn--outline" onClick={goBack}>
                    <ChevronLeft size={15} /> Back
                  </button>
                )}
              </div>
              <div className="builder-footer-right">
                <span className="builder-autosave"><CheckCircle2 size={13} /> Changes saved locally</span>
                {step < 5 ? (
                  <button type="button" className="btn btn--primary" onClick={goNext}>
                    Continue <ArrowRight size={15} />
                  </button>
                ) : (
                  <button type="button" className="btn btn--accent" onClick={editing ? saveChanges : publish} disabled={publishing}>
                    {editing ? 'Save changes' : publishing ? 'Publishing…' : 'Publish test'} <Check size={15} />
                  </button>
                )}
              </div>
            </div>
          </section>
        </main>

        <aside className="builder-summary">
          <div className="card builder-summary__card">
            <div className="builder-summary__head">
              <span>{editing ? 'Test summary' : 'Live summary'}</span>
              <StatusBadge status={editing ? existingTest.status : step === 5 ? 'Ready' : 'Draft'} />
            </div>
            <h3>{details.title || 'Untitled assessment'}</h3>
            <p>{details.subject} · {details.level}</p>
            <div className="summary-metrics">
              <div><span>Questions</span><strong>{selectedQuestions.length}</strong></div>
              <div><span>Marks</span><strong>{totalMarks || '—'}</strong></div>
              <div><span>Duration</span><strong>{details.duration}m</strong></div>
              <div><span>Pass</span><strong>{details.passPercent}%</strong></div>
            </div>
            <div className="summary-progress">
              <div className="row-between"><span>Builder progress</span><strong>{step} / 5</strong></div>
              <ProgressBar value={(step / 5) * 100} color="#013F48" height={5} />
            </div>
            <div className="summary-list">
              <div><span><Clock3 size={12} /> Window</span><strong>{formatDate(assignment.startDate)}</strong></div>
              <div><span><Users size={12} /> Audience</span><strong>{assignedCount} students</strong></div>
              <div><span><Shuffle size={12} /> Shuffle</span><strong>{rules.shuffleQuestions ? 'Yes' : 'No'}</strong></div>
              <div><span><ShieldCheck size={12} /> Integrity</span><strong>{rules.fullscreenLimit}F / {rules.tabLimit}T</strong></div>
            </div>
            <div className="summary-rule">
              <Lock size={12} />
              <span>Answer keys remain server-side until release.</span>
            </div>
          </div>
          <div className="builder-summary__tip">
            <Sparkles size={14} />
            <p>
              {editing
                ? 'Attempts already in progress keep their original snapshot. Your changes apply to future attempts.'
                : 'Tip: preview the test as a student before publishing. You can still make changes until the first attempt begins.'}
            </p>
          </div>
        </aside>
      </div>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Student preview"
        subtitle={`This is how the instructions and all ${selectedQuestions.length} selected questions will appear. No answers are exposed.`}
        width="760px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setPreviewOpen(false)}>Close preview</button>
            <button type="button" className="btn btn--primary" onClick={() => setPreviewOpen(false)}>Looks good</button>
          </>
        }
      >
        <div className="test-preview">
          <div className="test-preview__header">
            <div>
              <span className="chip chip--lime">{details.subject}</span>
              <h3>{details.title || 'Untitled assessment'}</h3>
              <p>{details.description || 'Test instructions will be shown here before starting.'}</p>
            </div>
            <div className="test-preview__timer"><Clock3 size={14} /> {details.duration}:00</div>
          </div>
          <div className="test-preview__meta">
            <span>{selectedQuestions.length} questions</span>
            <span>{totalMarks} marks</span>
            <span>{details.passPercent}% to pass</span>
            <span>{rules.navigation}</span>
          </div>
          <div className="test-preview__rules">
            <ShieldCheck size={14} />
            <p>
              Fullscreen: {rules.fullscreenLimit} exit{rules.fullscreenLimit === 1 ? '' : 's'} · Tab changes: {rules.tabLimit} · {rules.thresholdAction}
            </p>
          </div>
          <div className="test-preview__questions">
            {selectedQuestions.map((question, questionIndex) => (
              <div className="test-preview__question" key={question.id}>
                <div className="test-preview__qhead">
                  <span>Question {questionIndex + 1} of {selectedQuestions.length}</span>
                  <span>+{question.marks} marks</span>
                </div>
                <h4>{question.text}</h4>
                <div className="test-preview__options">
                  {question.options.map((option, index) => (
                    <div key={option} className="test-preview__option">
                      <span>{String.fromCharCode(65 + index)}</span>
                      <p>{option}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="test-preview__footer">
            <span><CheckCircle2 size={13} /> Answers autosave as students type</span>
            <span className="btn btn--outline btn--sm" style={{ pointerEvents: 'none' }}>Submit test</span>
          </div>
        </div>
      </Modal>

      <Modal
        open={docImportOpen}
        onClose={closeDocumentImport}
        title="Import questions from document"
        subtitle={docImportFile ? `${docImportFile.name} · ${Math.max(1, Math.round(docImportFile.size / 1024))} KB` : ''}
        width="760px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={closeDocumentImport} disabled={docImportBusy}>Cancel</button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={confirmDocumentImport}
              disabled={docImportBusy || !docImportResult?.questions?.length}
            >
              <Check size={15} /> Add {docImportResult?.questions.length || 0} questions &amp; select
            </button>
          </>
        }
      >
        {docImportBusy && (
          <div className="document-import-status">
            <Loader2 size={24} className="spin" />
            <strong>{docImportStatus || 'Reading document…'}</strong>
            <p>PDF and DOCX files are parsed locally. Image import uses OCR and can take a little longer.</p>
          </div>
        )}

        {!docImportBusy && docImportError && (
          <>
            <div className="test-manage-note is-danger">
              <span className="test-manage-note__icon"><AlertTriangle size={18} /></span>
              <div>
                <strong>Could not import this file</strong>
                <p>{docImportError}</p>
              </div>
            </div>
            <div className="document-import-manual">
              <div className="document-import-manual__head">
                <strong>Extracted text</strong>
                <span>Fix the text below or paste a question paper, then read it again.</span>
              </div>
              <textarea
                className="textarea"
                rows={8}
                value={docImportText}
                onChange={(event) => setDocImportText(event.target.value)}
                placeholder={'1. Which option is correct?\nA) First option\nB) Second option\nC) Third option\nD) Fourth option\nAnswer: B'}
                aria-label="Extracted question text"
              />
              <div className="document-import-manual__actions">
                <span>Numbered options (1–4) and A–D options are both accepted.</span>
                <button type="button" className="btn btn--outline btn--sm" onClick={retryDocumentText}>
                  Read this text
                </button>
              </div>
            </div>
          </>
        )}

        {!docImportBusy && docImportResult && (
          <>
            <div className="document-import-summary">
              <span><CheckCircle2 size={14} /> {docImportResult.questions.length} question{docImportResult.questions.length === 1 ? '' : 's'} found</span>
              <span><FileText size={14} /> {docImportResult.skipped} skipped</span>
              <span><AlertTriangle size={14} /> {docImportResult.missingAnswers} without answer key</span>
            </div>

            {docImportResult.warnings.length > 0 && (
              <div className="info-note">
                <Info size={14} />
                <div>
                  {docImportResult.warnings.map((warning) => <p key={warning}>{warning}</p>)}
                </div>
              </div>
            )}

            <div className="document-import-list">
              {docImportResult.questions.map((question, index) => {
                const answerLetters = question.optionLetters
                  .filter((_, optionIndex) => question.correct.includes(optionIndex))
                  .join(', ')
                return (
                  <div className="document-import-question" key={`${index}-${question.text.slice(0, 24)}`}>
                    <span className="document-import-question__number">{index + 1}</span>
                    <div className="document-import-question__copy">
                      <strong>{question.text}</strong>
                      <small>
                        {question.options.length} options · {question.type} ·{' '}
                        {question.hasAnswer ? `Answer ${answerLetters}` : 'Answer key missing — saved as Draft'}
                      </small>
                    </div>
                    <StatusBadge status={question.hasAnswer ? 'Published' : 'Draft'} />
                  </div>
                )
              })}
            </div>

            <div className="info-note">
              <Info size={14} />
              <p>
                These questions will be added to the bank under{' '}
                <strong>{details.subject === 'Mixed' ? 'Imported Questions' : details.subject}</strong> and selected for this test.
              </p>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
