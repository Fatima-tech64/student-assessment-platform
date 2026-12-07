import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  adminUser,
  questions as seedQuestions,
  students as seedStudents,
  tests as seedTests,
  notifications as seedNotifications,
  studentUser,
} from '../data/mockData'
import { demoBatches, demoTrackQuestions, demoTrackStudents, demoTrackTests, demoTestWindow } from '../data/demoTracks'
import { api } from '../lib/api'
import { normaliseExamSecurity } from '../lib/examSecurity'
import { normalizeLevelCourse, normalizeLevelName, levelOrder } from '../lib/levels'
import { findAssignmentOverride } from '../lib/assignmentOverrides'
import { refreshDemoLiveTest } from '../lib/testSchedule'

const AppContext = createContext(null)

const AUTH_MODE = import.meta.env.VITE_AUTH_MODE || 'auto'

const SHARED_KEYS = {
  activity: 'sunrise-shared-activity',
  liveAttempts: 'sunrise-shared-live-attempts',
  submissions: 'sunrise-shared-submissions',
  profilePhotos: 'sunrise-profile-photos',
  examSecurity: 'sunrise-exam-security',
  tests: 'sunrise-shared-tests',
  students: 'sunrise-shared-students',
  questions: 'sunrise-shared-questions',
  batches: 'sunrise-shared-batches',
  studentNotifications: 'sunrise-shared-student-notifications',
}

const seedFacultyNotifications = () => {
  const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
  return [
    {
      id: 'SN-DEMO-01',
      title: 'New assessment assigned',
      body: 'CEH v13 · Ethical Hacking Foundations is scheduled for Level 01. Open My tests for the window and instructions.',
      type: 'assignment',
      studentIds: ['STU-2026-041'],
      batches: ['Level 01'],
      level: 'Level 01',
      testId: 'T-301',
      testTitle: 'CEH v13 · Ethical Hacking Foundations',
      actor: 'Priya Nair',
      createdAt: hoursAgo(2),
      unread: true,
    },
    {
      id: 'SN-DEMO-02',
      title: 'Level 01 completion recorded',
      body: 'Your Level 01 assessment is complete. Faculty review controls when Level 02 unlocks.',
      type: 'level',
      studentIds: ['STU-2026-041'],
      level: 'Level 01',
      actor: 'Priya Nair',
      createdAt: hoursAgo(5),
      unread: true,
    },
    {
      id: 'SN-DEMO-03',
      title: 'Faculty note',
      body: 'Review the assessment instructions and integrity rules before your next attempt.',
      type: 'info',
      studentIds: ['STU-2026-041'],
      level: 'Level 01',
      actor: 'Priya Nair',
      createdAt: hoursAgo(26),
      unread: false,
    },
  ]
}

const readSharedStore = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

const writeSharedStore = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage can be unavailable in private browsing */
  }
}

const createSharedId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

const profileKeyFor = (user) => String(user?.email || user?.id || '').trim().toLowerCase()

const withStoredPhoto = (user) => {
  const key = profileKeyFor(user)
  if (!key) return user
  const photos = readSharedStore(SHARED_KEYS.profilePhotos, {})
  return photos[key] ? { ...user, avatar: photos[key] } : user
}

const readDemoSession = () => {
  try {
    const raw = window.localStorage.getItem('sunrise-session')
    const parsed = raw ? JSON.parse(raw) : null
    return parsed ? withStoredPhoto({ ...parsed, demo: true, title: normalizeLevelName(parsed.title) }) : null
  } catch {
    return null
  }
}

const toUiUser = (user) => withStoredPhoto({
  ...user,
  title: normalizeLevelName(user.title),
  id: user.studentId || user.id,
  authId: user.id,
  initials:
    user.initials ||
    user.name
      .split(' ')
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  demo: false,
})

const demoSessionFor = (role) => withStoredPhoto({
  ...(role === 'student' ? studentUser : adminUser),
  id: role === 'student' ? studentUser.id : adminUser.id,
  demo: true,
})

const isApiUnavailable = (error) =>
  error?.code === 'NETWORK_ERROR' ||
  error?.code === 'INVALID_RESPONSE' ||
  error?.status === 404 ||
  !error?.status ||
  error.status >= 500

export function AppProvider({ children }) {
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [authSource, setAuthSource] = useState(null)
  const [students, setStudents] = useState(() => readSharedStore(SHARED_KEYS.students, seedStudents))
  const [questions, setQuestions] = useState(() => readSharedStore(SHARED_KEYS.questions, seedQuestions))
  const [batches, setBatches] = useState(() => readSharedStore(SHARED_KEYS.batches, demoBatches))
  const [tests, setTests] = useState(() => {
    const stored = readSharedStore(SHARED_KEYS.tests, seedTests)
    const { tests: refreshed, changed } = refreshDemoLiveTest(stored)
    let windowChanged = false
    const withWindows = refreshed.map((test) => {
      if (!test.demo) return test
      if (
        test.startDate === demoTestWindow.startDate &&
        test.startTime === demoTestWindow.startTime &&
        test.endDate === demoTestWindow.endDate &&
        test.endTime === demoTestWindow.endTime
      ) {
        return test
      }
      windowChanged = true
      return { ...test, ...demoTestWindow }
    })
    if (changed || windowChanged) writeSharedStore(SHARED_KEYS.tests, withWindows)
    return withWindows
  })
  const [notifications, setNotifications] = useState(seedNotifications)
  const [studentNotifications, setStudentNotifications] = useState(() =>
    readSharedStore(SHARED_KEYS.studentNotifications, seedFacultyNotifications()),
  )
  const [toasts, setToasts] = useState([])
  const [activity, setActivity] = useState(() => readSharedStore(SHARED_KEYS.activity, []))
  const [liveAttempts, setLiveAttempts] = useState(() => readSharedStore(SHARED_KEYS.liveAttempts, []))
  const [submissions, setSubmissions] = useState(() => readSharedStore(SHARED_KEYS.submissions, []))
  const [examSecurity, setExamSecurity] = useState(() =>
    normaliseExamSecurity(readSharedStore(SHARED_KEYS.examSecurity, {})),
  )
  const questionSequence = useRef(3000)

  useEffect(() => {
    const onStorage = (event) => {
      if (!event.key) return
      if (event.key === SHARED_KEYS.activity) setActivity(readSharedStore(SHARED_KEYS.activity, []))
      if (event.key === SHARED_KEYS.liveAttempts) setLiveAttempts(readSharedStore(SHARED_KEYS.liveAttempts, []))
      if (event.key === SHARED_KEYS.submissions) setSubmissions(readSharedStore(SHARED_KEYS.submissions, []))
      if (event.key === SHARED_KEYS.students) setStudents(readSharedStore(SHARED_KEYS.students, seedStudents))
      if (event.key === SHARED_KEYS.questions) setQuestions(readSharedStore(SHARED_KEYS.questions, seedQuestions))
      if (event.key === SHARED_KEYS.batches) setBatches(readSharedStore(SHARED_KEYS.batches, demoBatches))
      if (event.key === SHARED_KEYS.studentNotifications) {
        setStudentNotifications(
          readSharedStore(SHARED_KEYS.studentNotifications, seedFacultyNotifications()),
        )
      }
      if (event.key === SHARED_KEYS.examSecurity) {
        setExamSecurity(normaliseExamSecurity(readSharedStore(SHARED_KEYS.examSecurity, {})))
      }
      if (event.key === SHARED_KEYS.tests) {
        const stored = readSharedStore(SHARED_KEYS.tests, seedTests)
        const { tests: refreshed, changed } = refreshDemoLiveTest(stored)
        if (changed) writeSharedStore(SHARED_KEYS.tests, refreshed)
        setTests(refreshed)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    writeSharedStore(SHARED_KEYS.students, students)
  }, [students])

  useEffect(() => {
    writeSharedStore(SHARED_KEYS.questions, questions)
  }, [questions])

  useEffect(() => {
    writeSharedStore(SHARED_KEYS.batches, batches)
  }, [batches])

  useEffect(() => {
    writeSharedStore(SHARED_KEYS.studentNotifications, studentNotifications)
  }, [studentNotifications])

  useEffect(() => {
    const marker = 'sunrise-demo-tracks-v1'
    try {
      if (window.localStorage.getItem(marker)) return
      setQuestions((current) => {
        const existing = new Set(current.map((question) => question.id))
        const additions = demoTrackQuestions.filter((question) => !existing.has(question.id))
        return additions.length ? [...additions, ...current] : current
      })
      setTests((current) => {
        const existing = new Set(current.map((test) => test.id))
        const additions = demoTrackTests.filter((test) => !existing.has(test.id))
        return additions.length ? [...additions, ...current] : current
      })
      window.localStorage.setItem(marker, new Date().toISOString())
    } catch {
      /* storage can be unavailable in private browsing */
    }
  }, [])

  useEffect(() => {
    const marker = 'sunrise-rename-pt-batch-v2'
    try {
      if (window.localStorage.getItem(marker)) return
      setTests((current) =>
        current.map((test) => ({
          ...test,
          batches: (test.batches || []).map((name) =>
            name === 'Web & Network Pentesting · Batch 02' ? 'Penetration Testing · Batch 02' : name,
          ),
        })),
      )
      setBatches((current) =>
        current.map((batch) =>
          batch.id === 'B-102'
            ? {
                ...batch,
                name: 'Penetration Testing · Batch 02',
                code: 'PT-02',
                course: 'Penetration Testing',
                track: 'Penetration Testing',
              }
            : batch,
        ),
      )
      window.localStorage.setItem(marker, new Date().toISOString())
    } catch {
      /* storage can be unavailable in private browsing */
    }
  }, [])

  useEffect(() => {
    const marker = 'sunrise-level-subject-map-v1'
    try {
      if (window.localStorage.getItem(marker)) return
      const batchMap = {
        'B-101': { level: 'Level 01', levelNumber: 1, course: 'CEH v13 - EC Council', track: 'CEH v13 - EC Council' },
        'B-102': { level: 'Level 02', levelNumber: 2, course: 'Penetration Testing', track: 'Penetration Testing' },
        'B-103': { level: 'Level 03', levelNumber: 3, course: 'Android Penetration Testing', track: 'Android Penetration Testing' },
        'B-104': { level: 'Level 04', levelNumber: 4, course: 'API Penetration Testing', track: 'API Penetration Testing' },
        'B-201': { level: 'Level 05', levelNumber: 5, course: 'Network VAPT', track: 'Network VAPT' },
        'B-301': { level: 'Level 06', levelNumber: 6, course: 'AI Security', track: 'AI Security' },
        'B-401': { level: 'Level 07', levelNumber: 7, course: 'Cyber Forensics', track: 'Cyber Forensics' },
      }
      const testMap = {
        'T-201': { level: 'Level 01', levelNumber: 1, subject: 'CEH v13 - EC Council', course: 'CEH v13 - EC Council' },
        'T-202': { level: 'Level 02', levelNumber: 2, subject: 'Penetration Testing', course: 'Penetration Testing' },
        'T-203': { level: 'Level 05', levelNumber: 5, subject: 'Network VAPT', course: 'Network VAPT' },
        'T-204': { level: 'Level 04', levelNumber: 4, subject: 'API Penetration Testing', course: 'API Penetration Testing' },
        'T-205': { level: 'Level 05', levelNumber: 5, subject: 'Network VAPT', course: 'Network VAPT' },
        'T-206': { level: 'Level 02', levelNumber: 2, subject: 'Penetration Testing', course: 'Penetration Testing' },
        'T-301': { level: 'Level 01', levelNumber: 1, subject: 'CEH v13 - EC Council', course: 'CEH v13 - EC Council' },
        'T-302': { level: 'Level 02', levelNumber: 2, subject: 'Penetration Testing', course: 'Penetration Testing' },
        'T-303': { level: 'Level 03', levelNumber: 3, subject: 'Android Penetration Testing', course: 'Android Penetration Testing' },
        'T-304': { level: 'Level 04', levelNumber: 4, subject: 'API Penetration Testing', course: 'API Penetration Testing' },
        'T-305': { level: 'Level 05', levelNumber: 5, subject: 'Network VAPT', course: 'Network VAPT' },
        'T-306': { level: 'Level 06', levelNumber: 6, subject: 'AI Security', course: 'AI Security' },
        'T-307': { level: 'Level 07', levelNumber: 7, subject: 'Cyber Forensics', course: 'Cyber Forensics' },
      }
      setBatches((current) => current.map((batch) => (batchMap[batch.id] ? { ...batch, ...batchMap[batch.id] } : batch)))
      setTests((current) => current.map((test) => (testMap[test.id] ? { ...test, ...testMap[test.id] } : test)))
      window.localStorage.setItem(marker, new Date().toISOString())
    } catch {
      /* storage can be unavailable in private browsing */
    }
  }, [])

  useEffect(() => {
    const marker = 'sunrise-level-language-v3'
    const seededCourses = {
      'AND-01': 'Android Penetration Testing',
      'API-01': 'API Penetration Testing',
    }
    try {
      if (window.localStorage.getItem(marker)) return
      setBatches((current) =>
        current.map((level) => {
          const label = normalizeLevelName(
            [level.level, level.name, level.course, level.track].filter(Boolean).join(' '),
          )
          let course = normalizeLevelCourse(level.course || level.track || level.name)
          if (course === 'Penetration Testing' && seededCourses[level.code]) {
            course = seededCourses[level.code]
          }
          return {
            ...level,
            level: label,
            name: label,
            course,
            track: course,
            levelNumber: levelOrder(label) || level.levelNumber,
          }
        }),
      )
      setStudents((current) =>
        current.map((student) => ({
          ...student,
          course: student.course ? normalizeLevelCourse(student.course) : student.course,
        })),
      )
      setTests((current) =>
        current.map((test) => ({
          ...test,
          batches: (test.batches || []).map((name) => normalizeLevelName(name)),
        })),
      )
      setSubmissions((current) =>
        current.map((item) => ({
          ...item,
          batch: item.batch ? normalizeLevelName(item.batch) : item.batch,
        })),
      )
      setLiveAttempts((current) =>
        current.map((item) => ({
          ...item,
          batch: item.batch ? normalizeLevelName(item.batch) : item.batch,
        })),
      )
      const rawSession = window.localStorage.getItem('sunrise-session')
      if (rawSession) {
        const parsed = JSON.parse(rawSession)
        parsed.title = normalizeLevelName(parsed.title)
        window.localStorage.setItem('sunrise-session', JSON.stringify(parsed))
      }
      window.localStorage.setItem(marker, new Date().toISOString())
    } catch {
      /* storage can be unavailable in private browsing */
    }
  }, [])

  useEffect(() => {
    const marker = 'sunrise-demo-track-students-v1'
    try {
      if (window.localStorage.getItem(marker)) return
      setStudents((current) => {
        const existing = new Set(current.map((student) => student.id))
        const additions = demoTrackStudents.filter((student) => !existing.has(student.id))
        return additions.length ? [...additions, ...current] : current
      })
      window.localStorage.setItem(marker, new Date().toISOString())
    } catch {
      /* storage can be unavailable in private browsing */
    }
  }, [])

  useEffect(() => {
    const marker = 'sunrise-mcq-student-queue-v1'
    try {
      if (window.localStorage.getItem(marker)) return
      setTests((current) =>
        current.map((test) => {
          if (test.mode !== 'practical' || !['T-202', 'T-206'].includes(test.id)) return test
          return {
            ...test,
            batches: (test.batches || []).filter((name) => name !== 'CEH v13 · Batch 04'),
          }
        }),
      )
      window.localStorage.setItem(marker, new Date().toISOString())
    } catch {
      /* storage can be unavailable in private browsing */
    }
  }, [])

  useEffect(() => {
    const refresh = () => {
      setTests((current) => {
        const { tests: next, changed } = refreshDemoLiveTest(current)
        if (changed) writeSharedStore(SHARED_KEYS.tests, next)
        return changed ? next : current
      })
    }
    const timer = window.setInterval(refresh, 5 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let cancelled = false

    async function bootstrapSession() {
      if (AUTH_MODE === 'demo') {
        const demo = readDemoSession()
        if (!cancelled) {
          setSession(demo)
          setAuthSource(demo ? 'demo' : null)
          setAuthReady(true)
        }
        return
      }

      try {
        const data = await api.me()
        if (!cancelled) {
          setSession(toUiUser(data.user))
          setAuthSource('api')
        }
      } catch (error) {
        if (AUTH_MODE !== 'api' && isApiUnavailable(error)) {
          const demo = readDemoSession()
          if (!cancelled) {
            setSession(demo)
            setAuthSource(demo ? 'demo' : null)
          }
        } else if (!cancelled) {
          setSession(null)
          setAuthSource(null)
        }
      } finally {
        if (!cancelled) setAuthReady(true)
      }
    }

    bootstrapSession()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!authReady) return
    try {
      if (session?.demo) window.localStorage.setItem('sunrise-session', JSON.stringify(session))
      else window.localStorage.removeItem('sunrise-session')
    } catch {
      /* storage can be unavailable in private browsing */
    }
  }, [session, authReady])

  useEffect(() => {
    writeSharedStore(SHARED_KEYS.tests, tests)
  }, [tests])

  const toast = useCallback((message, type = 'success', description = '') => {
    const id = `toast-${Date.now()}-${Math.random().toString(16).slice(2)}`
    setToasts((current) => [...current, { id, message, type, description }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id))
    }, 4200)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const applyDemoSession = useCallback((role) => {
    const demo = demoSessionFor(role)
    setSession(demo)
    setAuthSource('demo')
    return demo
  }, [])

  const applyApiUser = useCallback((user) => {
    const mapped = toUiUser(user)
    setSession(mapped)
    setAuthSource('api')
    return mapped
  }, [])

  const signIn = useCallback(
    async (email, password, fallbackRole = 'admin') => {
      if (AUTH_MODE === 'demo') {
        const demo = applyDemoSession(fallbackRole)
        return { user: demo, demo: true, offline: true }
      }

      try {
        const data = await api.login(email, password)
        if (data.mfaRequired || data.mfaSetupRequired) return data
        const user = applyApiUser(data.user)
        return { ...data, user }
      } catch (error) {
        if (AUTH_MODE !== 'api' && isApiUnavailable(error)) {
          const demo = applyDemoSession(fallbackRole)
          return { user: demo, demo: true, offline: true }
        }
        throw error
      }
    },
    [applyApiUser, applyDemoSession],
  )

  const verifyMfa = useCallback(
    async (code) => {
      const data = await api.verifyMfa(code)
      const user = applyApiUser(data.user)
      return { ...data, user }
    },
    [applyApiUser],
  )

  const verifyMfaSetup = useCallback(
    async (code) => {
      const data = await api.verifyMfaSetup(code)
      const user = applyApiUser(data.user)
      return { ...data, user }
    },
    [applyApiUser],
  )

  const logout = useCallback(async () => {
    if (authSource === 'api') {
      try {
        await api.logout()
      } catch {
        /* Clear the local session even if the network is unavailable. */
      }
    }
    setSession(null)
    setAuthSource(null)
  }, [authSource])

  const requestPasswordReset = useCallback(async (email) => api.forgotPassword(email), [])
  const resetPassword = useCallback(async (token, password) => api.resetPassword(token, password), [])

  const addStudent = useCallback(
    (student, options = {}) => {
      const record = {
        id: student.id || `STU-2026-${Math.floor(100 + Math.random() * 899)}`,
        initials: student.name
          .split(' ')
          .map((part) => part[0])
          .slice(0, 2)
          .join('')
          .toUpperCase(),
        status: student.status || 'Invited',
        lastActive: 'Never',
        avgScore: 0,
        attempts: 0,
        joined: '01 Dec 2026',
        color: student.color || '#013F48',
        ...student,
      }
      setStudents((current) => [record, ...current])
      if (!options.silent) toast('Student added', 'success', `${record.name} has been invited to the platform.`)
      return record
    },
    [toast],
  )

  const updateStudent = useCallback((id, patch) => {
    setStudents((current) => current.map((student) => (student.id === id ? { ...student, ...patch } : student)))
  }, [])

  const updateProfile = useCallback(
    (patch = {}) => {
      if (!session) return
      if (Object.prototype.hasOwnProperty.call(patch, 'avatar')) {
        const key = profileKeyFor(session)
        if (key) {
          const photos = readSharedStore(SHARED_KEYS.profilePhotos, {})
          if (patch.avatar) photos[key] = patch.avatar
          else delete photos[key]
          writeSharedStore(SHARED_KEYS.profilePhotos, photos)
        }
      }
      setSession((current) => (current ? { ...current, ...patch } : current))
    },
    [session],
  )

  const updateExamSecurity = useCallback((mode, key, value) => {
    if (!['mcq', 'practical'].includes(mode) || !key) return
    setExamSecurity((current) => {
      const nextMode = { ...current[mode], [key]: value }
      if (key === 'fullscreen') nextMode.fullscreen = mode === 'mcq'
      const next = normaliseExamSecurity({ ...current, [mode]: nextMode })
      writeSharedStore(SHARED_KEYS.examSecurity, next)
      return next
    })
  }, [])

  const addQuestion = useCallback(
    (question, options = {}) => {
      let id = question.id
      if (!id) {
        let candidate
        do {
          candidate = `Q-${questionSequence.current++}`
        } while (questions.some((item) => item.id === candidate))
        id = candidate
      }
      const record = {
        id,
        usage: 0,
        updated: 'Just now',
        status: 'Published',
        author: 'Priya Nair',
        ...question,
      }
      setQuestions((current) => [record, ...current])
      if (!options.silent) toast('Question saved', 'success', 'The question is now available in the question bank.')
      return record
    },
    [questions, toast],
  )

  const updateQuestion = useCallback((id, patch) => {
    setQuestions((current) => current.map((question) => (question.id === id ? { ...question, ...patch } : question)))
  }, [])

  const duplicateQuestion = useCallback(
    (id) => {
      const question = questions.find((item) => item.id === id)
      if (!question) return
      const copy = {
        ...question,
        id: `Q-${Math.floor(1100 + Math.random() * 800)}`,
        text: `${question.text} (copy)`,
        status: 'Draft',
        usage: 0,
        updated: 'Just now',
      }
      setQuestions((current) => [copy, ...current])
      toast('Question duplicated', 'success', 'A draft copy has been created.')
    },
    [questions, toast],
  )

  const archiveQuestion = useCallback(
    (id) => {
      setQuestions((current) =>
        current.map((question) =>
          question.id === id
            ? { ...question, status: question.status === 'Archived' ? 'Published' : 'Archived' }
            : question,
        ),
      )
      toast('Question updated', 'success', 'Archive status has been changed.')
    },
    [toast],
  )

  const addTest = useCallback(
    (test) => {
      const used = new Set(tests.map((test) => test.id))
      let nextNumber = 207
      while (used.has(`T-${nextNumber}`)) nextNumber += 1
      const record = {
        id: test.id && !used.has(test.id) ? test.id : `T-${nextNumber}`,
        status: 'Scheduled',
        attempted: 0,
        avgScore: 0,
        passRate: 0,
        updated: 'Just now',
        accent: '#013F48',
        ...test,
        mode: test.mode || 'mcq',
      }
      setTests((current) => [record, ...current])
      return record
    },
    [tests],
  )

  const updateTest = useCallback((id, patch) => {
    setTests((current) => current.map((test) => (test.id === id ? { ...test, ...patch } : test)))
  }, [])

  const archiveTest = useCallback(
    (id, archived = true) => {
      updateTest(id, {
        archived,
        archivedAt: archived ? new Date().toISOString() : null,
      })
    },
    [updateTest],
  )

  const deleteTest = useCallback((id) => {
    setTests((current) => current.filter((test) => test.id !== id))
  }, [])

  const addBatch = useCallback(
    (batch) => {
      const used = new Set(batches.map((item) => item.id))
      let nextNumber = 402
      while (used.has(`B-${nextNumber}`)) nextNumber += 1
      const record = {
        id: batch.id && !used.has(batch.id) ? batch.id : `B-${nextNumber}`,
        code: '',
        name: '',
        course: 'CEH v13 - EC Council',
        track: 'CEH v13 - EC Council',
        level: 'Foundation',
        mentor: 'Priya Nair',
        students: 0,
        capacity: 36,
        activeTests: 0,
        avgScore: 0,
        attendance: 0,
        schedule: 'Mon · Wed · Fri · 9:00 AM',
        room: 'Cyber Lab 1, Thane',
        status: 'Active',
        color: '#013F48',
        icon: 'shield',
        description: '',
        ...batch,
      }
      setBatches((current) => [record, ...current])
      return record
    },
    [batches],
  )

  const updateBatch = useCallback((id, patch) => {
    setBatches((current) => current.map((batch) => (batch.id === id ? { ...batch, ...patch } : batch)))
  }, [])

  const logActivity = useCallback(
    (entry = {}) => {
      const now = new Date()
      const record = {
        id: createSharedId('ACT'),
        type: entry.type || 'info',
        title: entry.title || 'Platform activity',
        detail: entry.detail || '',
        actor: entry.actor || session?.name || 'System',
        role: entry.role || session?.role || 'system',
        audience: entry.audience || 'all',
        testId: entry.testId || null,
        studentId: entry.studentId || null,
        createdAt: now.toISOString(),
        timeLabel: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
      setActivity((current) => {
        const next = [record, ...current].slice(0, 100)
        writeSharedStore(SHARED_KEYS.activity, next)
        return next
      })
      return record
    },
    [session],
  )

  const startLiveAttempt = useCallback(
    (attempt = {}) => {
      const now = Date.now()
      const id = attempt.id || `${attempt.studentId || 'student'}-${attempt.testId || 'test'}`
      const existing = readSharedStore(SHARED_KEYS.liveAttempts, []).find((item) => item.id === id)
      const record = {
        status: 'writing',
        answeredCount: 0,
        violations: 0,
        currentQuestion: 1,
        startedAt: now,
        ...attempt,
        id,
        lastActive: now,
      }
      setLiveAttempts((current) => {
        const next = current.some((item) => item.id === id)
          ? current.map((item) => (item.id === id ? { ...item, ...record } : item))
          : [record, ...current]
        writeSharedStore(SHARED_KEYS.liveAttempts, next)
        return next
      })
      if (!existing) {
        logActivity({
          type: 'start',
          title: `${record.student || 'A student'} started ${record.testTitle || 'an assessment'}`,
          detail: `Live attempt · 0 of ${record.totalQuestions || 0} answered`,
          audience: 'admin',
          role: 'student',
          actor: record.student || 'Student',
          testId: record.testId,
          studentId: record.studentId,
        })
      }
      return record
    },
    [logActivity],
  )

  const updateLiveAttempt = useCallback((id, patch = {}) => {
    setLiveAttempts((current) => {
      if (!current.some((item) => item.id === id)) return current
      const next = current.map((item) =>
        item.id === id ? { ...item, ...patch, lastActive: Date.now() } : item,
      )
      writeSharedStore(SHARED_KEYS.liveAttempts, next)
      return next
    })
  }, [])

  const completeLiveAttempt = useCallback(
    (id, payload = {}) => {
      const { adminResult, studentView, result } = payload
      setLiveAttempts((current) => {
        const next = current.filter((item) => item.id !== id)
        writeSharedStore(SHARED_KEYS.liveAttempts, next)
        return next
      })
      if (adminResult) {
        const submission = { ...adminResult, studentView, result, live: true }
        setSubmissions((current) => {
          const next = [submission, ...current.filter((item) => item.id !== submission.id)].slice(0, 100)
          writeSharedStore(SHARED_KEYS.submissions, next)
          return next
        })
        logActivity({
          type: submission.status === 'Flagged' ? 'integrity' : 'submit',
          title: `${submission.student} submitted ${submission.test}`,
          detail: `${submission.percent}% · ${submission.score}/${submission.total} marks · ${submission.submissionType}`,
          audience: 'admin',
          role: 'student',
          actor: submission.student,
          testId: submission.testId,
          studentId: submission.studentId,
        })
      }
      return adminResult
    },
    [logActivity],
  )

  const markNotificationsRead = useCallback(() => {
    setNotifications((current) => current.map((item) => ({ ...item, unread: false })))
  }, [])

  const addStudentNotification = useCallback(
    (payload = {}) => {
      const record = {
        id: createSharedId('SN'),
        title: payload.title || 'Faculty update',
        body: payload.body || '',
        type: payload.type || 'info',
        studentIds: Array.isArray(payload.studentIds) ? payload.studentIds.filter(Boolean) : [],
        batches: Array.isArray(payload.batches)
          ? payload.batches.filter(Boolean)
          : payload.batch
            ? [payload.batch]
            : [],
        batch: payload.batch || '',
        level: payload.level || '',
        testId: payload.testId || '',
        testTitle: payload.testTitle || '',
        actor: payload.actor || session?.name || 'Faculty',
        createdAt: new Date().toISOString(),
        unread: true,
      }
      setStudentNotifications((current) => [record, ...current].slice(0, 100))
      return record
    },
    [session],
  )

  const markStudentNotificationsRead = useCallback((ids) => {
    const target = Array.isArray(ids) ? new Set(ids) : null
    setStudentNotifications((current) =>
      current.map((item) =>
        !target || target.has(item.id) ? { ...item, unread: false } : item,
      ),
    )
  }, [])

  const markStudentNotificationRead = useCallback((id) => {
    setStudentNotifications((current) =>
      current.map((item) => (item.id === id ? { ...item, unread: false } : item)),
    )
  }, [])

  const studentAssignments = useMemo(() => {
    if (!session) return []
    const currentGroup =
      batches.find((item) => item.id === session.batchId) ||
      batches.find((item) => item.name === session.title) ||
      batches.find((item) => item.level === session.title) ||
      null
    const batchName = currentGroup?.name || currentGroup?.level || session.title || session.batch || ''
    const iconFor = (subject = '') => {
      if (/web|api/i.test(subject)) return 'terminal'
      if (/network|vapt/i.test(subject)) return 'radar'
      return 'layers'
    }
    // Tests can be addressed by batch name, batch id, level label or an
    // individual student id. Admin-created tests sometimes carry a level that
    // differs from the batch they were assigned to, so every explicit audience
    // signal is checked instead of relying on one label alone.
    const aliasValues = [
      session.batchId,
      session.batch,
      session.title,
      session.course,
      currentGroup?.id,
      currentGroup?.name,
      currentGroup?.level,
      currentGroup?.course,
      currentGroup?.track,
      currentGroup?.code,
    ]
      .filter(Boolean)
      .flatMap((value) => {
        const text = String(value).trim()
        const number = text.match(/(\d+)/)?.[1]
        return [
          text,
          text.toLowerCase(),
          number,
          number ? `Level ${number}` : '',
          number ? `Level ${String(number).padStart(2, '0')}` : '',
          number ? `Band ${number}` : '',
        ]
      })
      .filter(Boolean)
    const aliases = new Set(aliasValues)
    const matchesAudience = (values) =>
      (Array.isArray(values) ? values : values ? [values] : []).some((value) => {
        const text = String(value ?? '').trim()
        if (!text) return false
        return aliases.has(text) || aliases.has(text.toLowerCase())
      })
    return tests
      .filter((test) => !test.archived && test.status !== 'Draft' && test.status !== 'Archived')
      .filter((test) => {
        const batchMatch = matchesAudience(test.batches) || matchesAudience(test.batchIds)
        const studentMatch =
          (Array.isArray(test.studentIds) && test.studentIds.includes(session.id)) ||
          (Array.isArray(test.assignedStudentIds) && test.assignedStudentIds.includes(session.id))
        const everyLevel =
          (Array.isArray(test.batches) ? test.batches : []).some((value) =>
            /all\s*levels|all\s*students|everyone|mixed/i.test(String(value)),
          ) || /all\s*levels|all\s*students|everyone|mixed/i.test(String(test.level || ''))
        return batchMatch || studentMatch || everyLevel
      })
      .map((test) => {
        const override = findAssignmentOverride(test.id, batchName)
        const extendedMinutes = Number(override?.minutes) || 0
        return {
          id: `SA-${test.id}`,
          testId: test.id,
          mode: test.mode || 'mcq',
          title: test.title,
          subject: test.subject,
          level: test.level,
          questions: test.questions,
          marks: test.totalMarks ?? test.marks ?? 0,
          duration: (Number(test.duration) || 0) + extendedMinutes,
          baseDuration: Number(test.duration) || 0,
          extendedMinutes,
          extraAttempts: Number(override?.extraAttempts) || 0,
          extensionReason: override?.reason || '',
          due: extendedMinutes ? `${test.endDate || '—'} + ${extendedMinutes}m` : test.endDate || '—',
          starts: test.status === 'Live' ? 'Available now' : `Opens ${test.startDate || '—'}${test.startTime ? `, ${test.startTime}` : ''}`,
          status:
            test.status === 'Live'
              ? 'In progress'
              : test.status === 'Completed'
                ? 'Completed'
                : 'Not started',
          urgent: test.status === 'Live',
          accent: test.accent || '#013F48',
          icon: iconFor(test.subject),
        }
      })
  }, [batches, tests, session])

  const value = useMemo(
    () => ({
      session,
      authReady,
      authMode: AUTH_MODE,
      authSource,
      signIn,
      verifyMfa,
      verifyMfaSetup,
      requestPasswordReset,
      resetPassword,
      logout,
      students,
      addStudent,
      updateStudent,
      updateProfile,
      examSecurity,
      updateExamSecurity,
      questions,
      addQuestion,
      updateQuestion,
      duplicateQuestion,
      archiveQuestion,
      tests,
      addTest,
      updateTest,
      archiveTest,
      deleteTest,
      batches,
      addBatch,
      updateBatch,
      activity,
      liveAttempts,
      submissions,
      logActivity,
      startLiveAttempt,
      updateLiveAttempt,
      completeLiveAttempt,
      notifications,
      markNotificationsRead,
      studentNotifications,
      addStudentNotification,
      markStudentNotificationsRead,
      markStudentNotificationRead,
      studentAssignments,
      toasts,
      toast,
      dismissToast,
    }),
    [
      session,
      authReady,
      authSource,
      signIn,
      verifyMfa,
      verifyMfaSetup,
      requestPasswordReset,
      resetPassword,
      logout,
      students,
      addStudent,
      updateStudent,
      updateProfile,
      examSecurity,
      updateExamSecurity,
      questions,
      addQuestion,
      updateQuestion,
      duplicateQuestion,
      archiveQuestion,
      tests,
      addTest,
      updateTest,
      archiveTest,
      deleteTest,
      batches,
      addBatch,
      updateBatch,
      activity,
      liveAttempts,
      submissions,
      logActivity,
      startLiveAttempt,
      updateLiveAttempt,
      completeLiveAttempt,
      notifications,
      markNotificationsRead,
      studentNotifications,
      addStudentNotification,
      markStudentNotificationsRead,
      markStudentNotificationRead,
      studentAssignments,
      toasts,
      toast,
      dismissToast,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
