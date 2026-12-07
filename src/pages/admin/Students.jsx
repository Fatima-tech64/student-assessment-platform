import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  Download,
  Eye,
  FileText,
  KeyRound,
  LayoutGrid,
  List,
  Mail,
  MoreHorizontal,
  PenLine,
  Plus,
  SearchX,
  Send,
  ShieldCheck,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react'
import {
  Avatar,
  Drawer,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  ProgressBar,
  SearchInput,
  StatusBadge,
  Tabs,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { results } from '../../data/mockData'
import { formatLevelSubject } from '../../lib/levels'
import { downloadCSV } from '../../lib/utils'

const emptyForm = {
  name: '',
  email: '',
  mobile: '',
  batchId: 'B-101',
  course: 'CEH v13',
  status: 'Invited',
  sendInvite: true,
}

const avatarPalette = ['#2C6971', '#57747A', '#0F6872', '#002F36', '#4D6A70', '#12805C', '#002F36']

export default function Students() {
  const { students, batches, addStudent, updateStudent, toast } = useApp()
  const [searchParams] = useSearchParams()
  const availableBatches = useMemo(() => batches.filter((batch) => batch.status !== 'Archived'), [batches])
  const batchLabel = (id) => {
    const batch = batches.find((item) => item.id === id)
    return batch ? formatLevelSubject(batch.level, batch.course) : '—'
  }
  const [query, setQuery] = useState('')
  const [batchFilter, setBatchFilter] = useState(searchParams.get('level') || searchParams.get('batch') || 'all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [view, setView] = useState('list')

  useEffect(() => {
    if (batchFilter !== 'all' && !availableBatches.some((batch) => batch.id === batchFilter)) {
      setBatchFilter('all')
    }
  }, [availableBatches, batchFilter])
  const [selected, setSelected] = useState([])
  const [addOpen, setAddOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState(null)
  const [importPreview, setImportPreview] = useState(null)
  const [profileId, setProfileId] = useState(() => searchParams.get('student') || null)
  const [profileTab, setProfileTab] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})

  const activeStudent = students.find((student) => student.id === profileId) || null
  const activeAttempts = activeStudent ? results.filter((result) => result.student === activeStudent.name) : []

  const filtered = useMemo(
    () =>
      students.filter((student) => {
        const text = `${student.name} ${student.id} ${student.email}`.toLowerCase()
        const matchesQuery = text.includes(query.toLowerCase())
        const matchesBatch = batchFilter === 'all' || student.batchId === batchFilter
        const matchesStatus = statusFilter === 'all' || student.status === statusFilter
        return matchesQuery && matchesBatch && matchesStatus
      }),
    [students, query, batchFilter, statusFilter],
  )

  const activeCount = students.filter((student) => student.status === 'Active').length
  const invitedCount = students.filter((student) => student.status === 'Invited').length
  const average = Math.round(
    students.filter((student) => student.attempts > 0).reduce((sum, student) => sum + student.avgScore, 0) /
      Math.max(1, students.filter((student) => student.attempts > 0).length),
  )

  useEffect(() => {
    const closeMenu = () => setMenuOpen(null)
    document.addEventListener('click', closeMenu)
    return () => document.removeEventListener('click', closeMenu)
  }, [])

  useEffect(() => {
    if (activeStudent) setProfileTab('overview')
  }, [profileId])

  const allVisibleSelected = filtered.length > 0 && filtered.every((student) => selected.includes(student.id))

  const toggleSelected = (id) => {
    setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))
  }

  const toggleAll = () => {
    if (allVisibleSelected) {
      setSelected((current) => current.filter((id) => !filtered.some((student) => student.id === id)))
    } else {
      setSelected((current) => [...new Set([...current, ...filtered.map((student) => student.id)])])
    }
  }

  const openAdd = () => {
    const first = availableBatches[0]
    setEditingId(null)
    setForm({
      ...emptyForm,
      batchId: first?.id || emptyForm.batchId,
      course: first?.course || emptyForm.course,
    })
    setErrors({})
    setAddOpen(true)
  }

  const openEdit = (student) => {
    setMenuOpen(null)
    setEditingId(student.id)
    setForm({
      name: student.name,
      email: student.email,
      mobile: student.mobile || '',
      batchId: student.batchId,
      course: student.course,
      status: student.status,
      sendInvite: false,
    })
    setErrors({})
    setAddOpen(true)
  }

  const handleBatchChange = (batchId) => {
    const batch = batches.find((item) => item.id === batchId)
    setForm((current) => ({ ...current, batchId, course: batch?.course || current.course }))
  }

  const submitStudent = () => {
    const nextErrors = {}
    if (!form.name.trim()) nextErrors.name = 'Enter the student’s full name.'
    if (!form.email.trim()) nextErrors.email = 'An email address is required for activation.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) nextErrors.email = 'Enter a valid email address.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    const initials = form.name
      .split(' ')
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()

    if (editingId) {
      updateStudent(editingId, {
        name: form.name,
        email: form.email,
        mobile: form.mobile,
        batchId: form.batchId,
        course: form.course,
        status: form.status,
        initials,
      })
      toast('Student updated', 'success', `${form.name}'s account details were saved.`)
    } else {
      addStudent({
        ...form,
        initials,
        id: `STU-2026-${String(55 + students.length).padStart(3, '0')}`,
        color: avatarPalette[students.length % avatarPalette.length],
        joined: '01 Dec 2026',
      })
    }
    setAddOpen(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  const exportStudents = (rows = filtered) => {
    downloadCSV('sunrise-students-export.csv', [
      ['Student ID', 'Full name', 'Email', 'Mobile', 'Level', 'Course', 'Status', 'Average score', 'Attempts'],
      ...rows.map((student) => [
        student.id,
        student.name,
        student.email,
        student.mobile,
        batchLabel(student.batchId),
        student.course,
        student.status,
        student.avgScore,
        student.attempts,
      ]),
    ])
    toast('Student export ready', 'success', `${rows.length} records exported as CSV.`)
  }

  const downloadTemplate = () => {
    downloadCSV('student-import-template.csv', [
      ['full_name', 'student_id', 'email', 'mobile', 'level_number', 'course', 'status'],
      ['Example Student', 'STU-2026-099', 'student@example.com', '+91 98000 00000', '01', 'CEH v13', 'Active'],
    ])
    toast('Template downloaded', 'info', 'Fill the CSV, then upload it here for validation.')
  }

  const parseCsv = (text) => {
    const rows = []
    let row = []
    let cell = ''
    let quoted = false
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index]
      if (quoted) {
        if (char === '"' && text[index + 1] === '"') {
          cell += '"'
          index += 1
        } else if (char === '"') {
          quoted = false
        } else {
          cell += char
        }
      } else if (char === '"') {
        quoted = true
      } else if (char === ',') {
        row.push(cell)
        cell = ''
      } else if (char === '\n') {
        row.push(cell)
        if (row.some((value) => value.trim())) rows.push(row)
        row = []
        cell = ''
      } else if (char !== '\r') {
        cell += char
      }
    }
    row.push(cell)
    if (row.some((value) => value.trim())) rows.push(row)
    return rows
  }

  const validateStudentCsv = (text) => {
    const rows = parseCsv(text)
    if (!rows.length) return { rows: [], errors: ['The CSV file is empty.'] }
    const headers = rows[0].map((header) => header.trim().toLowerCase())
    const levelHeader = ['level_number', 'level_code', 'batch_code'].find((header) => headers.includes(header)) || ''
    const required = ['full_name', 'student_id', 'email', ...(levelHeader ? [] : ['level_number'])]
    const missing = required.filter((header) => !headers.includes(header))
    if (missing.length) {
      return { rows: [], errors: [`Missing required column${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`] }
    }
    const nextRows = []
    const errors = []
    rows.slice(1).forEach((cells, rowIndex) => {
      const data = Object.fromEntries(headers.map((header, index) => [header, (cells[index] || '').trim()]))
      const rowErrors = []
      if (!data.full_name) rowErrors.push('full name is required')
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) rowErrors.push('email is invalid')
      if (!data.student_id) rowErrors.push('student ID is required')
      if (students.some((student) => student.id.toLowerCase() === data.student_id.toLowerCase())) rowErrors.push('student ID already exists')
      if (students.some((student) => student.email.toLowerCase() === data.email.toLowerCase())) rowErrors.push('email already exists')
      const levelValue = String(data[levelHeader] || '').trim().toLowerCase()
      const numericLevel = Number(levelValue)
      const level = availableBatches.find((item) =>
        String(item.levelNumber || '') === levelValue ||
        (Number.isFinite(numericLevel) && Number(item.levelNumber) === numericLevel) ||
        String(item.level || '').toLowerCase() === levelValue ||
        String(item.code || '').toLowerCase() === levelValue ||
        String(item.course || '').toLowerCase() === levelValue
      )
      if (!level) rowErrors.push('level number or name was not found')
      if (rowErrors.length) {
        errors.push(`Row ${rowIndex + 2}: ${rowErrors.join(', ')}.`)
        return
      }
      nextRows.push({
        id: data.student_id,
        name: data.full_name,
        email: data.email,
        mobile: data.mobile || '',
        batchId: level.id,
        course: data.course || level.course,
        status: data.status || 'Invited',
      })
    })
    return { rows: nextRows, errors }
  }

  const onImportFile = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setImportFile(file)
    setImportPreview(null)
    if (!/\.csv$/i.test(file.name)) {
      setImportPreview({ rows: [], errors: ['The browser demo validates CSV files. Use the API for XLSX imports.'] })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setImportPreview(validateStudentCsv(String(reader.result || '')))
    }
    reader.onerror = () => {
      setImportPreview({ rows: [], errors: ['The file could not be read.'] })
    }
    reader.readAsText(file)
  }

  const importStudents = () => {
    if (!importPreview) {
      toast('Choose a file first', 'warning', 'Upload a CSV file to continue.')
      return
    }
    if (importPreview.errors.length) {
      toast('Import needs attention', 'warning', 'Resolve the reported row errors before importing.')
      return
    }
    if (!importPreview.rows.length) {
      toast('No rows to import', 'warning', 'The file did not contain any student records.')
      return
    }
    importPreview.rows.forEach((student, index) => {
      addStudent(
        {
          ...student,
          color: avatarPalette[index % avatarPalette.length],
          joined: '01 Dec 2026',
        },
        { silent: true },
      )
    })
    toast('Students imported', 'success', `${importPreview.rows.length} students were added to the directory.`)
    setImportOpen(false)
    setImportFile(null)
    setImportPreview(null)
  }

  const resetPassword = (student) => {
    toast('Password reset requested', 'success', `A single-use reset link was queued for ${student.name}. No password is displayed.`)
  }

  const toggleStatus = (student) => {
    const nextStatus = student.status === 'Active' ? 'Inactive' : 'Active'
    updateStudent(student.id, { status: nextStatus })
    toast(`Student ${nextStatus === 'Active' ? 'reactivated' : 'deactivated'}`, nextStatus === 'Active' ? 'success' : 'warning', `${student.name} · active sessions will be revoked.`)
  }

  const resendInvite = (student) => {
    toast('Invitation resent', 'success', `A secure activation link was sent to ${student.email}.`)
  }

  const resetFilters = () => {
    setQuery('')
    setBatchFilter('all')
    setStatusFilter('all')
  }

  const exportRecord = (student) => {
    downloadCSV(`${student.id}-profile.csv`, [
      ['Field', 'Value'],
      ['Student ID', student.id],
      ['Name', student.name],
      ['Email', student.email],
      ['Mobile', student.mobile],
      ['Level', batchLabel(student.batchId)],
      ['Course', student.course],
      ['Status', student.status],
      ['Average score', `${student.avgScore}%`],
      ['Attempts', student.attempts],
    ])
    toast('Profile exported', 'success', 'The student record has been downloaded.')
  }

  return (
    <div className="page students-page">
      <PageHeader
        eyebrow="People · Student directory"
        title="Students"
        subtitle="Manage accounts, level membership and access. Every action is validated on the server."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={() => { setImportFile(null); setImportPreview(null); setImportOpen(true) }}>
              <Upload size={15} /> Import students
            </button>
            <button type="button" className="btn btn--primary" onClick={openAdd}>
              <Plus size={16} /> Add student
            </button>
          </>
        }
      />

      <div className="summary-strip">
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--navy"><Users size={16} /></span>
          <div><strong>{students.length}</strong><span>Roster records</span></div>
          <small className="summary-item__note">demo sample</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--green"><UserCheck size={16} /></span>
          <div><strong>{activeCount}</strong><span>Active accounts</span></div>
          <small className="summary-item__note">session-verified</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--amber"><Send size={16} /></span>
          <div><strong>{invitedCount}</strong><span>Pending invites</span></div>
          <small className="summary-item__note">activation sent</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--purple"><ShieldCheck size={16} /></span>
          <div><strong>{average}%</strong><span>Average score</span></div>
          <small className="summary-item__note">all assessments</small>
        </div>
      </div>

      <section className="card card--flush">
        <div className="filter-bar">
          <div className="filter-bar__left">
            <SearchInput value={query} onChange={setQuery} placeholder="Search name, ID or email…" />
            <select className="select select--compact" value={batchFilter} onChange={(event) => setBatchFilter(event.target.value)} aria-label="Filter by level">
              <option value="all">All levels</option>
              {availableBatches.map((batch) => (
                <option key={batch.id} value={batch.id}>{formatLevelSubject(batch.level, batch.course)}</option>
              ))}
            </select>
            <select className="select select--compact" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
              <option value="all">All statuses</option>
              <option value="Active">Active</option>
              <option value="Invited">Invited</option>
              <option value="Inactive">Inactive</option>
            </select>
            {(query || batchFilter !== 'all' || statusFilter !== 'all') && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={resetFilters}>
                <X size={13} /> Clear
              </button>
            )}
          </div>
          <div className="filter-bar__right">
            <span className="filter-count">{filtered.length} of {students.length}</span>
            <div className="view-switch" role="group" aria-label="View style">
              <button type="button" className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')} aria-label="List view">
                <List size={15} />
              </button>
              <button type="button" className={view === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')} aria-label="Card view">
                <LayoutGrid size={15} />
              </button>
            </div>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => exportStudents()}>
              <Download size={14} /> Export
            </button>
          </div>
        </div>

        {selected.length > 0 && (
          <div className="bulk-bar">
            <span><strong>{selected.length}</strong> selected · actions apply to all selected records</span>
            <div className="bulk-bar__actions">
              <button type="button" className="btn btn--ghost-light btn--sm" onClick={() => exportStudents(students.filter((student) => selected.includes(student.id)))}>
                <Download size={13} /> Export
              </button>
              <button
                type="button"
                className="btn btn--ghost-light btn--sm"
                onClick={() => {
                  toast('Invitations queued', 'success', `${selected.length} secure activation emails have been queued.`)
                  setSelected([])
                }}
              >
                <Send size={13} /> Send invite
              </button>
              <button
                type="button"
                className="btn btn--ghost-light btn--sm"
                onClick={() => {
                  selected.forEach((id) => updateStudent(id, { status: 'Inactive' }))
                  toast('Accounts deactivated', 'warning', `${selected.length} sessions revoked and accounts disabled.`)
                  setSelected([])
                }}
              >
                <UserX size={13} /> Deactivate
              </button>
              <button type="button" className="icon-btn" style={{ color: '#C7D7D2' }} onClick={() => setSelected([])} aria-label="Clear selection">
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No students match these filters"
            description="Try a different name, level or status. Filters only affect your current view."
            action={<button type="button" className="btn btn--outline btn--sm" onClick={resetFilters}>Reset filters</button>}
          />
        ) : view === 'list' ? (
          <div className="table-wrap">
            <table className="data-table students-table mobile-stack-table">
              <thead>
                <tr>
                  <th className="cell-check">
                    <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} aria-label="Select all students" />
                  </th>
                  <th>Student</th>
                  <th>Level</th>
                  <th>Course</th>
                  <th>Average</th>
                  <th>Last active</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((student) => (
                  <tr key={student.id}>
                    <td className="cell-check">
                      <input
                        type="checkbox"
                        checked={selected.includes(student.id)}
                        onChange={() => toggleSelected(student.id)}
                        aria-label={`Select ${student.name}`}
                      />
                    </td>
                    <td className="mobile-stack-table__primary">
                      <button type="button" className="cell-identity cell-identity--button" onClick={() => setProfileId(student.id)}>
                        <Avatar name={student.name} initials={student.initials} color={student.color} size="sm" />
                        <span className="cell-identity__copy">
                          <span className="cell-title">{student.name}</span>
                          <span className="cell-sub">{student.email}</span>
                        </span>
                      </button>
                    </td>
                    <td data-label="Level">
                      <span className="cell-title" style={{ fontWeight: 500 }}>
                        {batchLabel(student.batchId)}
                      </span>
                      <span className="cell-sub">{student.id}</span>
                    </td>
                    <td data-label="Course">{student.course}</td>
                    <td data-label="Average">
                      {student.attempts ? (
                        <div className="score-cell">
                          <span className="cell-score">{student.avgScore}%</span>
                          <ProgressBar value={student.avgScore} color={student.avgScore >= 80 ? '#013F48' : '#C9A227'} height={4} label={`${student.name} average`} />
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td data-label="Last active">{student.lastActive}</td>
                    <td data-label="Status"><StatusBadge status={student.status} /></td>
                    <td className="mobile-stack-table__actions">
                      <div className="row-actions table-menu-wrap" onClick={(event) => event.stopPropagation()}>
                        <button type="button" className="icon-btn" onClick={() => setProfileId(student.id)} aria-label={`View ${student.name}`}>
                          <Eye size={15} />
                        </button>
                        <button type="button" className="icon-btn" onClick={() => setMenuOpen(menuOpen === student.id ? null : student.id)} aria-label={`More actions for ${student.name}`}>
                          <MoreHorizontal size={16} />
                        </button>
                        {menuOpen === student.id && (
                          <div className="table-menu">
                            <button type="button" onClick={() => { setProfileId(student.id); setMenuOpen(null) }}><Eye size={14} /> View profile</button>
                            <button type="button" onClick={() => openEdit(student)}><PenLine size={14} /> Edit details</button>
                            <button type="button" onClick={() => { resetPassword(student); setMenuOpen(null) }}><KeyRound size={14} /> Reset password</button>
                            {student.status === 'Invited' ? (
                              <button type="button" onClick={() => { resendInvite(student); setMenuOpen(null) }}><Send size={14} /> Resend invite</button>
                            ) : (
                              <button type="button" onClick={() => { toggleStatus(student); setMenuOpen(null) }}>
                                {student.status === 'Active' ? <UserX size={14} /> : <UserCheck size={14} />}
                                {student.status === 'Active' ? 'Deactivate account' : 'Reactivate account'}
                              </button>
                            )}
                            <button type="button" onClick={() => { exportRecord(student); setMenuOpen(null) }}><Download size={14} /> Export record</button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="student-grid">
            {filtered.map((student) => (
              <article key={student.id} className="student-card">
                <div className="student-card__head">
                  <Avatar name={student.name} initials={student.initials} color={student.color} size="md" />
                  <StatusBadge status={student.status} />
                </div>
                <button type="button" className="student-card__name" onClick={() => setProfileId(student.id)}>
                  {student.name}
                </button>
                <p className="student-card__meta">{student.id} · {student.course}</p>
                <div className="student-card__batch">
                  <span>{batchLabel(student.batchId)}</span>
                </div>
                <div className="student-card__stats">
                  <div><strong>{student.attempts ? `${student.avgScore}%` : '—'}</strong><small>Average</small></div>
                  <div><strong>{student.attempts}</strong><small>Attempts</small></div>
                  <div><strong>{student.lastActive === 'Never' ? 'New' : 'Active'}</strong><small>Last seen</small></div>
                </div>
                <div className="student-card__foot">
                  <span>{student.lastActive}</span>
                  <button type="button" className="link-arrow" onClick={() => setProfileId(student.id)}>Profile <ArrowRight size={12} /></button>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="table-footer">
          <span>Showing {filtered.length} sample records · export includes all visible fields</span>
          <span>Active sessions are revoked immediately on deactivation.</span>
        </div>
      </section>

      <Modal
        open={addOpen}
        onClose={() => { setAddOpen(false); setEditingId(null); setForm(emptyForm); setErrors({}) }}
        title={editingId ? 'Edit student details' : 'Add a new student'}
        subtitle={editingId ? 'Update the directory record without changing the student ID or stored credentials.' : 'Create the account and send a secure activation link. No password is ever displayed.'}
        width="660px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => { setAddOpen(false); setEditingId(null); setForm(emptyForm); setErrors({}) }}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={submitStudent}>
              {editingId ? <><PenLine size={15} /> Save changes</> : <><UserPlus size={15} /> Create &amp; invite</>}
            </button>
          </>
        }
      >
        <div className="form-section">
          <div className="form-section__title">
            <span>01</span>
            <div><strong>Student details</strong><small>Use the official institute record.</small></div>
          </div>
          <div className="field-grid">
            <Field label="Full name" required error={errors.name} htmlFor="student-name">
              <input id="student-name" className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Riya Deshpande" />
            </Field>
            <Field label="Student ID" hint={editingId ? 'Student IDs are fixed after creation.' : 'Auto-generated and unique across the institute.'} htmlFor="student-id">
              <input id="student-id" className="input" value={editingId || `STU-2026-${String(55 + students.length).padStart(3, '0')}`} readOnly />
            </Field>
            <Field label="Email address" required error={errors.email} htmlFor="student-email">
              <input id="student-email" className="input" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="student@student.sunrisecybersec.in" />
            </Field>
            <Field label="Mobile number" htmlFor="student-mobile">
              <input id="student-mobile" className="input" value={form.mobile} onChange={(event) => setForm({ ...form, mobile: event.target.value })} placeholder="+91 98000 00000" />
            </Field>
          </div>
        </div>

        <div className="form-section">
          <div className="form-section__title">
            <span>02</span>
            <div><strong>Course &amp; level</strong><small>Controls which tests the student can see.</small></div>
          </div>
          <div className="field-grid">
            <Field label="Level" htmlFor="student-batch" hint="Level assignment can be changed later.">
              <select id="student-batch" className="select" value={form.batchId} onChange={(event) => handleBatchChange(event.target.value)}>
                {(availableBatches.some((batch) => batch.id === form.batchId)
                  ? availableBatches
                  : [...availableBatches, ...batches.filter((batch) => batch.id === form.batchId)]
                ).map((batch) => <option key={batch.id} value={batch.id}>{formatLevelSubject(batch.level, batch.course)}</option>)}
              </select>
            </Field>
            <Field label="Course" htmlFor="student-course">
              <input id="student-course" className="input" value={form.course} readOnly />
            </Field>
            {editingId && (
              <Field label="Account status" htmlFor="student-status">
                <select id="student-status" className="select" value={form.status || 'Active'} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  <option>Active</option>
                  <option>Inactive</option>
                  <option>Invited</option>
                </select>
              </Field>
            )}
          </div>
          {!editingId && (
            <label className="toggle-row" style={{ marginTop: 8 }}>
              <span className="toggle-row__copy">
                <strong>Send activation email now</strong>
                <p>The student gets a single-use link. They create their own password.</p>
              </span>
              <span className="toggle">
                <input type="checkbox" checked={form.sendInvite} onChange={(event) => setForm({ ...form, sendInvite: event.target.checked })} />
                <span className="toggle__track" />
              </span>
            </label>
          )}
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => { setImportOpen(false); setImportFile(null); setImportPreview(null) }}
        title="Import students in bulk"
        subtitle="Upload a CSV file. Invalid rows are reported before any account is created."
        width="580px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => { setImportOpen(false); setImportFile(null); setImportPreview(null) }}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={importStudents} disabled={!importPreview || importPreview.errors.length > 0}>
              <Check size={15} /> Validate &amp; import
            </button>
          </>
        }
      >
        <div className="
import-steps">
          <span className="
import-step is-done"><i>1</i> Download template</span>
          <span className="
import-step is-current"><i>2</i> Upload &amp; validate</span>
          <span className="
import-step"><i>3</i> Invite students</span>
        </div>
        <div className="template-row">
          <div>
            <strong>Student import template</strong>
            <p>Required columns: full_name, student_id, email, level_number.</p>
          </div>
          <button type="button" className="btn btn--outline btn--sm" onClick={downloadTemplate}>
            <Download size={14} /> Template
          </button>
        </div>
        <label className="upload-zone">
          <input
            type="file"
            accept=".csv"
            onChange={onImportFile}
          />
          <span className="upload-zone__icon"><Upload size={20} /></span>
          {importFile ? (
            <>
              <strong>{importFile.name}</strong>
              <p>{importPreview ? `${importPreview.rows.length} valid row${importPreview.rows.length === 1 ? '' : 's'} · ${importPreview.errors.length} error${importPreview.errors.length === 1 ? '' : 's'}` : 'Reading and validating the file…'}</p>
            </>
          ) : (
            <>
              <strong>Drop your CSV here, or browse</strong>
              <p>CSV template · maximum 5,000 rows · 2 MB</p>
            </>
          )}
        </label>
        {importPreview?.errors.length > 0 && (
          <div className="test-manage-note is-danger" style={{ marginTop: 12 }}>
            <span className="test-manage-note__icon"><ShieldCheck size={18} /></span>
            <div>
              <strong>Resolve these rows first</strong>
              {importPreview.errors.slice(0, 6).map((error) => (
                <p key={error}>{error}</p>
              ))}
              {importPreview.errors.length > 6 && <p>+ {importPreview.errors.length - 6} more errors.</p>}
            </div>
          </div>
        )}
        <div className="info-note">
          <ShieldCheck size={14} />
          <p>Rows are validated before import. Duplicate student IDs, invalid emails and unknown level values are rejected.</p>
        </div>
      </Modal>

      <Drawer
        open={Boolean(activeStudent)}
        onClose={() => setProfileId(null)}
        title="Student profile"
        subtitle={activeStudent ? `${activeStudent.id} · joined ${activeStudent.joined}` : ''}
        width="540px"
        footer={
          activeStudent && (
            <>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => resetPassword(activeStudent)}>
                <KeyRound size={14} /> Reset password
              </button>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => toast('Report opened', 'info', 'Student-wise report preview is available in the reports workspace.')}>
                <FileText size={14} /> View report
              </button>
            </>
          )
        }
      >
        {activeStudent && (
          <>
            <div className="profile-hero">
              <Avatar name={activeStudent.name} initials={activeStudent.initials} color={activeStudent.color} size="xl" />
              <div className="profile-hero__copy">
                <div className="profile-hero__name-row">
                  <h3>{activeStudent.name}</h3>
                  <StatusBadge status={activeStudent.status} />
                </div>
                <p>{batchLabel(activeStudent.batchId)}</p>
                <span className="profile-hero__id">{activeStudent.id} · {activeStudent.course}</span>
              </div>
            </div>

            <div className="profile-contact">
              <span><Mail size={13} /> {activeStudent.email}</span>
              <span><Users size={13} /> {activeStudent.mobile}</span>
            </div>

            <Tabs
              variant="underline"
              value={profileTab}
              onChange={setProfileTab}
              className="profile-tabs"
              items={[
                { id: 'overview', label: 'Overview' },
                { id: 'attempts', label: 'Attempts', count: activeAttempts.length },
                { id: 'integrity', label: 'Integrity' },
              ]}
            />

            {profileTab === 'overview' && (
              <div className="profile-panel">
                <div className="detail-grid">
                  {[
                    ['Student ID', activeStudent.id],
                    ['Level', batchLabel(activeStudent.batchId)],
                    ['Course', activeStudent.course],
                    ['Guardian', activeStudent.guardian || '—'],
                    ['Joined', activeStudent.joined],
                    ['Last active', activeStudent.lastActive],
                  ].map(([label, value]) => (
                    <div key={label}><span>{label}</span><strong>{value}</strong></div>
                  ))}
                </div>
                <div className="mini-performance">
                  <div className="mini-performance__head">
                    <span>Average performance</span>
                    <strong>{activeStudent.attempts ? `${activeStudent.avgScore}%` : 'No attempts'}</strong>
                  </div>
                  <ProgressBar value={activeStudent.avgScore} color="#013F48" height={6} />
                  <div className="mini-performance__stats">
                    <div><strong>{activeStudent.attempts}</strong><span>Tests taken</span></div>
                    <div><strong>{activeStudent.attempts ? `#${Math.max(1, 12 - Math.round(activeStudent.avgScore / 10))}` : '—'}</strong><span>Level rank</span></div>
                    <div><strong>{activeStudent.attempts ? '82%' : '—'}</strong><span>Accuracy</span></div>
                  </div>
                </div>
                <div className="profile-recent">
                  <div className="profile-recent__head">
                    <strong>Recent results</strong>
                    <button type="button" className="link-arrow" onClick={() => setProfileTab('attempts')}>All attempts <ArrowRight size={11} /></button>
                  </div>
                  {activeAttempts.length ? (
                    activeAttempts.slice(0, 2).map((attempt) => (
                      <div className="profile-result-row" key={attempt.id}>
                        <span className="profile-result-row__dot" style={{ background: attempt.color }} />
                        <div><strong>{attempt.test}</strong><small>{attempt.submittedAt} · {attempt.duration}</small></div>
                        <span className="profile-result-row__score">{attempt.percent}%</span>
                        <StatusBadge status={attempt.status} />
                      </div>
                    ))
                  ) : (
                    <div className="inline-empty">No evaluated attempts in the demo dataset for this student.</div>
                  )}
                </div>
                <div className="info-note">
                  <ShieldCheck size={14} />
                  <p>Personal data is visible to authorised staff only. Answer keys and passwords are never included in profile responses.</p>
                </div>
              </div>
            )}

            {profileTab === 'attempts' && (
              <div className="profile-panel">
                {activeAttempts.length ? (
                  <div className="attempt-list">
                    {activeAttempts.map((attempt) => (
                      <div className="attempt-item" key={attempt.id}>
                        <div className="attempt-item__top">
                          <div>
                            <strong>{attempt.test}</strong>
                            <small>Attempt {attempt.attempt} · {attempt.submittedAt}</small>
                          </div>
                          <StatusBadge status={attempt.status} />
                        </div>
                        <div className="attempt-item__stats">
                          <div><span>Score</span><strong>{attempt.score}/{attempt.total}</strong></div>
                          <div><span>Percentage</span><strong>{attempt.percent}%</strong></div>
                          <div><span>Duration</span><strong>{attempt.duration}</strong></div>
                          <div><span>Submission</span><strong>{attempt.submissionType}</strong></div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={FileText} title="No attempts yet" description="Attempts appear here after the student starts an assigned test." />
                )}
              </div>
            )}

            {profileTab === 'integrity' && (
              <div className="profile-panel">
                <div className={`integrity-summary ${activeAttempts.some((item) => item.integrity.tabSwitches + item.integrity.fullscreenExits > 0) ? 'integrity-summary--warn' : ''}`}>
                  <span className="integrity-summary__icon"><ShieldCheck size={20} /></span>
                  <div>
                    <strong>{activeAttempts.some((item) => item.status === 'Flagged') ? 'Attempt flagged for review' : 'No critical integrity events'}</strong>
                    <p>Browser events are treated as policy signals, not proof of misconduct. Authorised staff review the full timeline.</p>
                  </div>
                </div>
                {activeAttempts.map((attempt) => (
                  <div className="integrity-mini" key={attempt.id}>
                    <strong>{attempt.test}</strong>
                    <div className="integrity-mini__grid">
                      <div><span>Tab changes</span><b>{attempt.integrity.tabSwitches}</b></div>
                      <div><span>Fullscreen exits</span><b>{attempt.integrity.fullscreenExits}</b></div>
                      <div><span>Paste attempts</span><b>{attempt.integrity.pasteAttempts}</b></div>
                      <div><span>Warnings</span><b>{attempt.integrity.warnings}</b></div>
                    </div>
                  </div>
                ))}
                <div className="info-note">
                  <ShieldCheck size={14} />
                  <p>Event access is restricted and audited. Fullscreen and tab changes never expose private student content.</p>
                </div>
              </div>
            )}
          </>
        )}
      </Drawer>
    </div>
  )
}
