import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronRight,
  Download,
  GraduationCap,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react'
import {
  Avatar,
  Drawer,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { downloadCSV } from '../../lib/utils'

const levelNumber = (level) => Number(level?.levelNumber || String(level?.level || '').match(/(\d+)/)?.[1] || 0)

const emptyForm = {
  levelNumber: '',
  name: '',
  description: '',
}

export default function Levels() {
  const { students, batches, addBatch, updateBatch, toast } = useApp()
  const navigate = useNavigate()
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [query, setQuery] = useState('')
  const [detailId, setDetailId] = useState(null)
  const [rosterQuery, setRosterQuery] = useState('')

  const orderedLevels = useMemo(
    () =>
      [...batches]
        .filter((level) => level.status !== 'Archived')
        .sort((left, right) => levelNumber(left) - levelNumber(right)),
    [batches],
  )

  const visibleLevels = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return orderedLevels
    return orderedLevels.filter((level) =>
      [level.level, level.levelNumber, level.course, level.name, level.description]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    )
  }, [orderedLevels, query])

  const activeLevel = orderedLevels.find((level) => level.id === detailId) || null
  const roster = useMemo(() => {
    if (!activeLevel) return []
    const term = rosterQuery.trim().toLowerCase()
    return students
      .filter((student) => student.batchId === activeLevel.id)
      .filter((student) =>
        !term ||
        [student.name, student.id, student.email]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term)),
      )
  }, [activeLevel, rosterQuery, students])

  const nextNumber = Math.max(0, ...batches.map(levelNumber)) + 1

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, levelNumber: String(nextNumber).padStart(2, '0') })
    setErrors({})
    setFormOpen(true)
  }

  const openEdit = (level) => {
    setEditingId(level.id)
    setForm({
      levelNumber: String(levelNumber(level) || '').padStart(2, '0'),
      name: level.course || level.name || '',
      description: level.description || '',
    })
    setErrors({})
    setFormOpen(true)
  }

  const closeForm = () => {
    setFormOpen(false)
    setEditingId(null)
    setForm(emptyForm)
    setErrors({})
  }

  const submit = () => {
    const nextErrors = {}
    const number = Number(form.levelNumber)
    if (!Number.isInteger(number) || number < 1 || number > 99) {
      nextErrors.levelNumber = 'Enter a level number between 1 and 99.'
    }
    if (!form.name.trim()) nextErrors.name = 'Enter a level name.'
    if (!form.description.trim()) nextErrors.description = 'Add a short description for this level.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    const duplicate = orderedLevels.find(
      (level) => levelNumber(level) === number && level.id !== editingId,
    )
    if (duplicate) {
      setErrors({ levelNumber: `Level ${String(number).padStart(2, '0')} already exists.` })
      return
    }

    const existing = editingId ? batches.find((level) => level.id === editingId) : null
    const padded = String(number).padStart(2, '0')
    const label = `Level ${padded}`
    const payload = {
      ...(existing || {}),
      level: label,
      levelNumber: number,
      course: form.name.trim(),
      track: form.name.trim(),
      name: label,
      description: form.description.trim(),
      status: 'Active',
      students: existing?.students || 0,
      capacity: existing?.capacity || 36,
      activeTests: existing?.activeTests || 0,
      avgScore: existing?.avgScore || 0,
      attendance: existing?.attendance || 0,
      color: existing?.color || '#013F48',
      icon: existing?.icon || 'shield',
    }

    if (editingId) {
      updateBatch(editingId, payload)
      toast('Level updated', 'success', `${label} now uses ${form.name.trim()}.`)
    } else {
      addBatch(payload)
      toast('Level created', 'success', `${label} is ready for student access.`)
    }
    closeForm()
  }

  const exportLevels = () => {
    downloadCSV('sunrise-levels.csv', [
      ['Level number', 'Level name', 'Short description'],
      ...orderedLevels.map((level) => [
        String(levelNumber(level)).padStart(2, '0'),
        level.course || level.name || '',
        level.description || '',
      ]),
    ])
    toast('Level export ready', 'success', 'Level numbers, names and descriptions were exported.')
  }

  return (
    <div className="page levels-page">
      <PageHeader
        eyebrow="People · Access structure"
        title="Levels"
        subtitle="Manage the level number, level name and short description for each stage of the programme."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={exportLevels}>
              <Download size={15} /> Export
            </button>
            <button type="button" className="btn btn--primary" onClick={openCreate}>
              <Plus size={16} /> New level
            </button>
          </>
        }
      />

      <section className="levels-panel">
        <div className="levels-toolbar">
          <div>
            <span className="levels-toolbar__label">Level directory</span>
            <p>{orderedLevels.length} level{orderedLevels.length === 1 ? '' : 's'} configured</p>
          </div>
          <label className="levels-search">
            <Search size={15} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search level or description…"
              aria-label="Search levels"
            />
          </label>
        </div>

        <div className="levels-list" role="table" aria-label="Levels">
          <div className="levels-row levels-row--head" role="row">
            <span role="columnheader">Level</span>
            <span role="columnheader">Level name</span>
            <span role="columnheader">Short description</span>
            <span role="columnheader">Actions</span>
          </div>

          {visibleLevels.map((level) => {
            const number = String(levelNumber(level)).padStart(2, '0')
            const name = level.course || level.name || 'Level name not set'
            return (
              <div className="levels-row" role="row" key={level.id}>
                <div className="level-index" role="cell">
                  <strong>{number}</strong>
                  <span>Level</span>
                </div>
                <div className="level-identity" role="cell">
                  <span className="level-identity__mark"><GraduationCap size={17} /></span>
                  <strong>{name}</strong>
                </div>
                <p className="level-description" role="cell">
                  {level.description || 'No description added yet.'}
                </p>
                <div className="level-actions" role="cell">
                  <button type="button" className="level-action" onClick={() => openEdit(level)}>
                    <Pencil size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    className="level-action level-action--primary"
                    onClick={() => {
                      setRosterQuery('')
                      setDetailId(level.id)
                    }}
                  >
                    <Users size={13} /> Students <ChevronRight size={12} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {!visibleLevels.length && (
          <EmptyState
            icon={GraduationCap}
            title="No levels match this search"
            description="Try a different level number, level name or description."
            action={<button type="button" className="btn btn--outline btn--sm" onClick={() => setQuery('')}>Clear search</button>}
          />
        )}
      </section>

      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editingId ? 'Edit level' : 'Create a level'}
        subtitle="Only the level number, level name and short description are required."
        width="540px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={closeForm}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={submit}>
              {editingId ? <><Pencil size={15} /> Save changes</> : <><Plus size={15} /> Create level</>}
            </button>
          </>
        }
      >
        <div className="field-grid">
          <Field
            label="Level number"
            required
            error={errors.levelNumber}
            htmlFor="level-number"
            hint={editingId ? 'Level numbers are fixed after creation.' : 'The number shown to students and staff.'}
          >
            <input
              id="level-number"
              className="input"
              type="number"
              min="1"
              max="99"
              value={form.levelNumber}
              onChange={(event) => setForm({ ...form, levelNumber: event.target.value })}
              readOnly={Boolean(editingId)}
              placeholder="e.g. 08"
            />
          </Field>
          <Field label="Level name" required error={errors.name} htmlFor="level-name">
            <input
              id="level-name"
              className="input"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="e.g. Cloud Security"
            />
          </Field>
          <Field
            label="Short description"
            required
            error={errors.description}
            htmlFor="level-description"
            className="field-span-2"
            hint="One clear line about what this level covers."
          >
            <textarea
              id="level-description"
              className="textarea"
              rows="3"
              maxLength="180"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="e.g. Hands-on offensive testing across web, network and privilege boundaries."
            />
          </Field>
        </div>
        <div className="info-note">
          <GraduationCap size={14} />
          <p>Students are attached to a level from the student directory. Level details can be changed here at any time.</p>
        </div>
      </Modal>

      <Drawer
        open={Boolean(activeLevel)}
        onClose={() => setDetailId(null)}
        title="Level details"
        subtitle={activeLevel ? `Level ${String(levelNumber(activeLevel)).padStart(2, '0')} · ${activeLevel.course || activeLevel.name}` : ''}
        width="520px"
        footer={
          activeLevel && (
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => navigate(`/admin/students?level=${activeLevel.id}`)}
            >
              <Users size={14} /> Open student directory
            </button>
          )
        }
      >
        {activeLevel && (
          <>
            <div className="level-detail-head">
              <span className="level-detail-head__number">{String(levelNumber(activeLevel)).padStart(2, '0')}</span>
              <div>
                <span className="level-detail-head__label">Level</span>
                <h3>{activeLevel.course || activeLevel.name}</h3>
                <p className="level-detail-head__description">
                  {activeLevel.description || 'No description added yet.'}
                </p>
              </div>
              <StatusBadge status="Active" />
            </div>

            <div className="level-roster-head">
              <div>
                <h4>Students</h4>
                <p>{students.filter((student) => student.batchId === activeLevel.id).length} enrolled at this level</p>
              </div>
              <label className="level-roster-search">
                <Search size={14} />
                <input
                  type="search"
                  value={rosterQuery}
                  onChange={(event) => setRosterQuery(event.target.value)}
                  placeholder="Search students"
                  aria-label="Search students at this level"
                />
              </label>
            </div>

            <div className="roster-list">
              {roster.length ? roster.map((student) => (
                <div className="roster-row" key={student.id}>
                  <Avatar name={student.name} initials={student.initials} color={student.color} size="sm" />
                  <div>
                    <strong>{student.name}</strong>
                    <small>{student.id} · {student.email}</small>
                  </div>
                  <StatusBadge status={student.status} />
                </div>
              )) : (
                <EmptyState
                  icon={Users}
                  title={rosterQuery ? 'No matching students' : 'No students at this level'}
                  description={rosterQuery ? 'Try a different name, student ID or email.' : 'Set a student’s level from the student directory.'}
                />
              )}
            </div>
          </>
        )}
      </Drawer>
    </div>
  )
}
