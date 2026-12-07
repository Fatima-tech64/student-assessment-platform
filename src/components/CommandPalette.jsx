import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookOpenCheck,
  ClipboardList,
  FileBarChart,
  GraduationCap,
  LayoutDashboard,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserRound,
  Users,
  CalendarClock,
  CornerDownLeft,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { Avatar } from './ui'

export default function CommandPalette({ open, onClose }) {
  const { students, tests } = useApp()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
      window.setTimeout(() => inputRef.current?.focus(), 40)
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActive((value) => value + 1)
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActive((value) => Math.max(0, value - 1))
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const commands = useMemo(
    () => [
      { label: 'Dashboard', hint: 'Overview & activity', icon: LayoutDashboard, to: '/admin', group: 'Go to' },
      { label: 'Students', hint: 'Accounts & profiles', icon: Users, to: '/admin/students', group: 'Go to' },
      { label: 'Levels', hint: 'Numbers, names & mentors', icon: GraduationCap, to: '/admin/levels', group: 'Go to' },
      { label: 'Question bank', hint: 'Level-wise questions', icon: BookOpenCheck, to: '/admin/questions', group: 'Go to' },
      { label: 'Tests', hint: 'Build & publish', icon: ClipboardList, to: '/admin/tests', group: 'Go to' },
      { label: 'Assignments & schedule', hint: 'Windows & attempts', icon: CalendarClock, to: '/admin/assignments', group: 'Go to' },
      { label: 'Reports & analytics', hint: 'Performance & exports', icon: FileBarChart, to: '/admin/reports', group: 'Go to' },
      { label: 'Leaderboard', hint: 'Rankings & tie-breakers', icon: Trophy, to: '/admin/leaderboard', group: 'Go to' },
      { label: 'Security & audit', hint: 'Policies & event trail', icon: ShieldCheck, to: '/admin/security', group: 'Go to' },
      { label: 'Settings', hint: 'Institute & defaults', icon: Settings, to: '/admin/settings', group: 'Go to' },
      { label: 'Project blueprint', hint: 'Flows & build roadmap', icon: Sparkles, to: '/admin/blueprint', group: 'Go to' },
      { label: 'Create a test', hint: 'Open the guided builder', icon: Plus, to: '/admin/tests/new', group: 'Actions' },
    ],
    [],
  )

  const filteredCommands = commands.filter(
    (command) =>
      command.label.toLowerCase().includes(query.toLowerCase()) || command.hint.toLowerCase().includes(query.toLowerCase()),
  )
  const filteredStudents = students
    .filter(
      (student) =>
        student.name.toLowerCase().includes(query.toLowerCase()) || student.id.toLowerCase().includes(query.toLowerCase()),
    )
    .slice(0, 4)
  const filteredTests = tests
    .filter((test) => test.title.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 3)

  const rows = [
    ...filteredCommands.map((command) => ({ kind: 'command', ...command })),
    ...filteredStudents.map((student) => ({ kind: 'student', ...student, label: student.name, hint: `${student.id} · ${student.course}`, icon: UserRound, to: '/admin/students' })),
    ...filteredTests.map((test) => ({ kind: 'test', ...test, label: test.title, hint: `${test.id} · ${test.status}`, icon: ClipboardList, to: '/admin/tests' })),
  ]

  const go = (row) => {
    if (!row) return
    navigate(row.to)
    onClose()
  }

  if (!open) return null

  return (
    <div className="overlay command-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="command-palette" role="dialog" aria-modal="true" aria-label="Search and commands">
        <div className="command-palette__search">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') go(rows[active])
            }}
            placeholder="Search students, tests, pages or actions…"
            aria-label="Search"
          />
          <kbd>ESC</kbd>
        </div>
        <div className="command-palette__results">
          {rows.length === 0 && <p className="command-palette__empty">No matches. Try “students”, “test” or “security”.</p>}
          {rows.map((row, index) => {
            const Icon = row.icon
            const showGroup = index === 0 || rows[index - 1]?.kind !== row.kind
            return (
              <div key={`${row.kind}-${row.label}-${index}`}>
                {showGroup && (
                  <p className="command-palette__group">
                    {row.kind === 'command' ? 'Navigate & actions' : row.kind === 'student' ? 'Students' : 'Tests'}
                  </p>
                )}
                <button
                  type="button"
                  className={`command-row ${active === index ? 'is-active' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => go(row)}
                >
                  {row.kind === 'student' ? (
                    <Avatar name={row.name} initials={row.initials} color={row.color} size="xs" />
                  ) : (
                    <span className="command-row__icon">
                      <Icon size={16} />
                    </span>
                  )}
                  <span className="command-row__copy">
                    <strong>{row.label}</strong>
                    <small>{row.hint}</small>
                  </span>
                  <CornerDownLeft size={14} className="command-row__enter" />
                </button>
              </div>
            )
          })}
        </div>
        <div className="command-palette__footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  )
}
