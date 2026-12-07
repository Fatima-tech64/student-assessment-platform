import { useMemo, useState } from 'react'
import {
  Archive,
  Check,
  CheckCircle2,
  CircleDot,
  Clock3,
  Copy,
  Download,
  Eye,
  FileQuestion,
  Layers3,
  ListChecks,
  PenLine,
  Plus,
  SearchX,
  Sparkles,
  Tag,
  ToggleLeft,
  Upload,
  X,
} from 'lucide-react'
import {
  Drawer,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SearchInput,
  StatusBadge,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { buildProgramLevelOptions, programLevelLabel, programLevelNumber } from '../../lib/levels'
import { downloadCSV } from '../../lib/utils'

const typeMeta = {
  'Single choice': { icon: CircleDot, tone: 'blue' },
  'Multiple select': { icon: ListChecks, tone: 'purple' },
  'True / false': { icon: ToggleLeft, tone: 'teal' },
  'Short answer': { icon: PenLine, tone: 'amber' },
}

const emptyQuestion = {
  type: 'Single choice',
  text: '',
  course: 'CEH v13',
  subject: 'Network Security',
  topic: '',
  level: 'Level 2',
  difficulty: 'Medium',
  marks: 4,
  negative: 1,
  options: ['', '', '', ''],
  correct: [0],
  explanation: '',
  tags: '',
  status: 'Published',
  media: [],
  version: 1,
  versionHistory: [],
}

const defaultLevels = [
  { name: 'Level 1', label: 'Foundation', description: 'Definitions, tool basics and recall', count: 46, color: '#2C6971' },
  { name: 'Level 2', label: 'Intermediate', description: 'Applied scanning, enumeration and exploitation', count: 63, color: '#013F48' },
  { name: 'Level 3', label: 'Advanced', description: 'Chained attacks, reporting and edge cases', count: 33, color: '#7B908F' },
]

const difficultyFor = (question) => {
  const raw = String(question.difficulty || '').trim()
  if (/^(easy|medium|hard)$/i.test(raw)) {
    return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase()
  }
  const band = Number(String(question.level || '').trim().match(/^(?:level|band)\s*([1-3])$/i)?.[1] || 0)
  if (band === 1) return 'Easy'
  if (band === 2) return 'Medium'
  if (band === 3) return 'Hard'
  return 'Not set'
}

const cleanText = (value) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim()

const stripOptionAnswer = (value) =>
  cleanText(value)
    .replace(
      /^(?:correct\s*)?(?:answers?|ans|key)\s*[:\-]\s*(?:option\s*)?[A-F](?:\s*[,/&]\s*[A-F])*\s*[.)]?\s*/i,
      '',
    )
    .replace(
      /\s+(?:correct\s*)?(?:answers?|ans|key)\s*[:\-]\s*(?:option\s*)?[A-F](?:\s*[,/&]\s*[A-F])*\s*[.)]?\s+/gi,
      ' ',
    )
    .replace(/\s{2,}/g, ' ')
    .trim()

const stripQuestionAnswer = (value) => {
  const text = cleanText(value)
  const stripped = text
    .replace(
      /\s*(?:correct\s*)?(?:answers?|ans|key)\s*[:\-]\s*(?:option\s*)?[A-F](?:\s*[,/&]\s*[A-F])*[.)]?\s*.*$/i,
      '',
    )
    .replace(/\s{2,}/g, ' ')
    .trim()
  return stripped || text
}

export default function QuestionBank() {
  const { questions, batches, addQuestion, updateQuestion, duplicateQuestion, archiveQuestion, toast } = useApp()
  const [query, setQuery] = useState('')
  const [programLevel, setProgramLevel] = useState('all')
  const [difficultyBand, setDifficultyBand] = useState('all')
  const [type, setType] = useState('all')
  const [status, setStatus] = useState('all')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [historyQuestion, setHistoryQuestion] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [levelsOpen, setLevelsOpen] = useState(false)
  const [preview, setPreview] = useState(null)
  const [form, setForm] = useState(emptyQuestion)
  const [errors, setErrors] = useState({})
  const [importFile, setImportFile] = useState(null)
  const [importPreview, setImportPreview] = useState(null)
  const [levels, setLevels] = useState(defaultLevels)
  const [newLevel, setNewLevel] = useState({ name: '', label: '', description: '' })
  const [selected, setSelected] = useState([])

  const subjectOptions = useMemo(
    () => [...new Set(questions.map((question) => question.subject))].filter(Boolean).sort(),
    [questions],
  )

  const levelOptions = useMemo(() => buildProgramLevelOptions(batches), [batches])
  const levelLabelFor = (question) =>
    programLevelLabel(programLevelNumber(question), levelOptions)

  const filtered = useMemo(
    () =>
      questions.filter((question) => {
        const tags = Array.isArray(question.tags) ? question.tags.join(' ') : question.tags || ''
        const haystack = `${question.text || ''} ${question.topic || ''} ${question.id || ''} ${tags}`.toLowerCase()
        const matchesQuery = haystack.includes(query.toLowerCase())
        const matchesProgramLevel =
          programLevel === 'all' || programLevelNumber(question) === Number(programLevel)
        const matchesDifficultyBand =
          difficultyBand === 'all' || question.level === difficultyBand
        const matchesType = type === 'all' || question.type === type
        const matchesStatus = status === 'all' || question.status === status
        return matchesQuery && matchesProgramLevel && matchesDifficultyBand && matchesType && matchesStatus
      }),
    [questions, query, programLevel, difficultyBand, type, status],
  )

  const openEditor = () => {
    setEditingId(null)
    setForm(emptyQuestion)
    setErrors({})
    setEditorOpen(true)
  }

  const openEdit = (question) => {
    setPreview(null)
    setEditingId(question.id)
    setForm({
      ...emptyQuestion,
      ...question,
      tags: Array.isArray(question.tags) ? question.tags.join(', ') : question.tags || '',
      media: question.media || [],
      versionHistory: question.versionHistory || [],
    })
    setErrors({})
    setEditorOpen(true)
  }

  const setQuestionType = (nextType) => {
    let options = form.options
    let correct = form.correct
    if (nextType === 'True / false') {
      options = ['True', 'False']
      correct = [0]
    } else if (nextType === 'Short answer') {
      options = []
      correct = []
    } else if (form.type === 'Short answer' || form.type === 'True / false') {
      options = ['', '', '', '']
      correct = [0]
    }
    setForm({ ...form, type: nextType, options, correct })
  }

  const updateOption = (index, value) => {
    const options = form.options.map((option, optionIndex) => (optionIndex === index ? value : option))
    setForm({ ...form, options })
  }

  const removeOption = (index) => {
    if (form.options.length <= 2) return
    const options = form.options.filter((_, optionIndex) => optionIndex !== index)
    const correct = form.correct
      .filter((value) => value !== index)
      .map((value) => (value > index ? value - 1 : value))
    setForm({ ...form, options, correct })
  }

  const addQuestionMedia = (event) => {
    const files = Array.from(event.target.files || [])
    if (!files.length) return
    files.forEach((file) => {
      if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
        toast('Unsupported image', 'warning', 'Use PNG, JPEG or WebP images.')
        return
      }
      if (file.size > 2 * 1024 * 1024) {
        toast('Image is too large', 'warning', 'Question images must be 2 MB or smaller.')
        return
      }
      const reader = new FileReader()
      reader.onload = () => {
        setForm((current) => ({
          ...current,
          media: [...(current.media || []), { name: file.name, src: String(reader.result || '') }],
        }))
      }
      reader.readAsDataURL(file)
    })
    event.target.value = ''
  }

  const removeQuestionMedia = (index) => {
    setForm((current) => ({ ...current, media: (current.media || []).filter((_, itemIndex) => itemIndex !== index) }))
  }

  const toggleCorrect = (index) => {
    if (form.type === 'Multiple select') {
      setForm({
        ...form,
        correct: form.correct.includes(index) ? form.correct.filter((value) => value !== index) : [...form.correct, index],
      })
    } else {
      setForm({ ...form, correct: [index] })
    }
  }

  const saveQuestion = (statusValue) => {
    const nextErrors = {}
    if (!form.text.trim()) nextErrors.text = 'Enter the question text.'
    if (!form.topic.trim()) nextErrors.topic = 'Add a topic so the question can be found and selected.'
    if (form.type !== 'Short answer' && form.options.some((option) => !option.trim())) {
      nextErrors.options = 'Every answer option needs text.'
    }
    if (form.type !== 'Short answer' && form.correct.length === 0) nextErrors.correct = 'Mark at least one correct answer.'
    if (!form.marks || form.marks < 1) nextErrors.marks = 'Marks must be at least 1.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    const existing = editingId ? questions.find((question) => question.id === editingId) : null
    const payload = {
      ...form,
      status: statusValue,
      tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      negative: Number(form.negative) || 0,
      marks: Number(form.marks),
      media: form.media || [],
      updated: 'Just now',
    }

    if (existing) {
      updateQuestion(existing.id, {
        ...payload,
        version: (existing.version || 1) + 1,
        versionHistory: [
          ...(existing.versionHistory || []),
          {
            version: existing.version || 1,
            text: existing.text,
            marks: existing.marks,
            status: existing.status,
            updated: existing.updated,
            savedAt: new Date().toISOString(),
          },
        ],
      })
      toast('Question updated', 'success', 'A new version was saved. Existing attempts keep their snapshot.')
    } else {
      addQuestion({
        ...payload,
        id: `Q-${Math.floor(1100 + Math.random() * 700)}`,
        version: 1,
        versionHistory: [],
      })
    }
    setEditorOpen(false)
    setEditingId(null)
    setForm(emptyQuestion)
  }

  const exportQuestions = () => {
    const rows = filtered.map((question) => {
      const optionList = Array.isArray(question.options) ? question.options : []
      const options = Array.from({ length: 6 }, (_, index) =>
        stripOptionAnswer(optionList[index]),
      )
      const correctIndexes = Array.isArray(question.correct)
        ? question.correct.filter(
            (index) => Number.isInteger(index) && index >= 0 && index < options.length,
          )
        : []
      const correctLetters = correctIndexes
        .map((index) => String.fromCharCode(65 + index))
        .join(', ')
      const correctAnswers = correctIndexes
        .map((index) => options[index])
        .filter(Boolean)
        .join(' | ')

      return [
        cleanText(question.id),
        cleanText(question.type),
        levelLabelFor(question),
        cleanText(question.subject),
        cleanText(question.topic),
        cleanText(question.difficulty),
        Number(question.marks) || 0,
        Number(question.negative) || 0,
        stripQuestionAnswer(question.text),
        ...options,
        correctLetters,
        correctAnswers,
        cleanText(question.explanation),
        cleanText(question.status),
        Number(question.usage) || 0,
      ]
    })

    downloadCSV('sunrise-question-bank.csv', [
      [
        'Question ID',
        'Type',
        'Level',
        'Subject',
        'Topic',
        'Difficulty',
        'Marks',
        'Negative',
        'Question',
        'Option A',
        'Option B',
        'Option C',
        'Option D',
        'Option E',
        'Option F',
        'Correct Option(s)',
        'Correct Answer(s)',
        'Explanation',
        'Status',
        'Usage',
      ],
      ...rows,
    ])
    toast('Question bank exported', 'success', `${filtered.length} questions exported with answer keys. Keep this file private.`)
  }

  const downloadTemplate = () => {
    downloadCSV('question-import-template.csv', [
      ['question_text', 'type', 'subject', 'topic', 'level', 'difficulty', 'marks', 'negative', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_answers', 'explanation'],
      ['Example: Which Nmap flag performs service version detection?', 'single_choice', 'Network Security', 'Scanning', 'Level 1', 'Easy', '3', '1', '-sS', '-sV', '-sn', '-O', 'B', 'The -sV flag probes open ports to identify service names and versions.'],
    ])
    toast('Question template downloaded', 'info', 'Use the documented column format and upload for validation.')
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

  const questionTypeMap = {
    single_choice: 'Single choice',
    multiple_select: 'Multiple select',
    true_false: 'True / false',
    short_answer: 'Short answer',
  }

  const validateQuestionCsv = (text) => {
    const rows = parseCsv(text)
    if (!rows.length) return { rows: [], errors: ['The CSV file is empty.'] }
    const headers = rows[0].map((header) => header.trim().toLowerCase())
    const required = ['question_text', 'type', 'subject', 'topic', 'level', 'marks']
    const missing = required.filter((header) => !headers.includes(header))
    if (missing.length) {
      return { rows: [], errors: [`Missing required column${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`] }
    }
    const nextRows = []
    const errors = []
    rows.slice(1).forEach((cells, rowIndex) => {
      const data = Object.fromEntries(headers.map((header, index) => [header, (cells[index] || '').trim()]))
      const rowErrors = []
      const type = questionTypeMap[data.type.toLowerCase()]
      if (!data.question_text) rowErrors.push('question text is required')
      if (!type) rowErrors.push('type must be single_choice, multiple_select, true_false or short_answer')
      if (!data.subject) rowErrors.push('subject is required')
      if (!data.topic) rowErrors.push('topic is required')
      if (!data.level) rowErrors.push('level is required')
      if (!Number(data.marks) || Number(data.marks) < 1) rowErrors.push('marks must be at least 1')

      let options = []
      if (type === 'True / false') {
        options = ['True', 'False']
      } else if (type !== 'Short answer') {
        options = ['option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f']
          .map((key) => data[key] || '')
          .filter(Boolean)
        if (options.length < 2) rowErrors.push('at least two options are required')
      }

      let correct = []
      if (type && type !== 'Short answer') {
        const tokens = String(data.correct_answers || '')
          .split(/[|,;]/)
          .map((token) => token.trim())
          .filter(Boolean)
        correct = tokens.map((token) => {
          const numeric = Number(token)
          if (Number.isInteger(numeric) && numeric >= 0) return numeric
          return token.toUpperCase().charCodeAt(0) - 65
        })
        if (!correct.length) rowErrors.push('correct answer is required')
        else if (correct.some((index) => index < 0 || index >= options.length)) rowErrors.push('correct answer is outside the option list')
      }

      if (rowErrors.length) {
        errors.push(`Row ${rowIndex + 2}: ${rowErrors.join(', ')}.`)
        return
      }
      nextRows.push({
        text: data.question_text,
        type,
        course: data.course || 'CEH v13',
        subject: data.subject,
        topic: data.topic,
        level: data.level,
        difficulty: data.difficulty || 'Medium',
        marks: Number(data.marks),
        negative: Number(data.negative) || 0,
        options,
        correct,
        explanation: data.explanation || '',
        tags: (data.tags || '').split(/[|,;]/).map((tag) => tag.trim()).filter(Boolean),
        status: data.status === 'Draft' ? 'Draft' : 'Published',
      })
    })
    return { rows: nextRows, errors }
  }

  const onQuestionImportFile = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setImportFile(file)
    setImportPreview(null)
    if (!/\.csv$/i.test(file.name)) {
      setImportPreview({ rows: [], errors: ['The browser demo validates CSV files. Use the API for XLSX imports.'] })
      return
    }
    const reader = new FileReader()
    reader.onload = () => setImportPreview(validateQuestionCsv(String(reader.result || '')))
    reader.onerror = () => setImportPreview({ rows: [], errors: ['The file could not be read.'] })
    reader.readAsText(file)
  }

  const importQuestions = () => {
    if (!importPreview) {
      toast('Choose a file first', 'warning', 'Upload a CSV question template.')
      return
    }
    if (importPreview.errors.length) {
      toast('Import needs attention', 'warning', 'Resolve the reported row errors before importing.')
      return
    }
    if (!importPreview.rows.length) {
      toast('No rows to import', 'warning', 'The file did not contain any question records.')
      return
    }
    importPreview.rows.forEach((question) => {
      addQuestion({ ...question, version: 1, versionHistory: [], author: 'Priya Nair' }, { silent: true })
    })
    toast('Questions imported', 'success', `${importPreview.rows.length} questions were added to the bank.`)
    setImportOpen(false)
    setImportFile(null)
    setImportPreview(null)
    return
  }



  const addLevel = () => {
    if (!newLevel.name.trim()) {
      toast('Band name required', 'warning', 'Give the new band a short name such as “Band 4”.')
      return
    }
    setLevels((current) => [
      ...current,
      {
        name: newLevel.name,
        label: newLevel.label || 'Custom',
        description: newLevel.description || 'Custom difficulty band',
        count: 0,
        color: '#002F36',
      },
    ])
    setNewLevel({ name: '', label: '', description: '' })
    toast('Band added', 'success', 'The new band is available immediately in the question editor and filters.')
  }

  const toggleSelected = (id) => {
    setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))
  }

  const resetFilters = () => {
    setQuery('')
    setProgramLevel('all')
    setDifficultyBand('all')
    setType('all')
    setStatus('all')
  }

  return (
    <div className="page questions-page">
      <PageHeader
        eyebrow="Assessments · Content library"
        title="Question bank"
        subtitle="A library of reviewed questions organised by programme level. Correct answers and explanations stay server-side until release."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={() => setLevelsOpen(true)}>
              <Layers3 size={15} /> Difficulty bands
            </button>
            <button type="button" className="btn btn--outline" onClick={() => { setImportFile(null); setImportPreview(null); setImportOpen(true) }}>
              <Upload size={15} /> Import
            </button>
            <button type="button" className="btn btn--primary" onClick={openEditor}>
              <Plus size={16} /> Add question
            </button>
          </>
        }
      />

      <div className="bank-summary" role="list" aria-label="Questions by programme level">
        {levelOptions.map((item) => (
          <div className="bank-level" role="listitem" key={item.code}>
            <div className="bank-level__top">
              <span className="bank-level__dot" style={{ background: item.color }} />
              <strong>{item.code}</strong>
              <b>{questions.filter((question) => programLevelNumber(question) === item.number).length}</b>
            </div>
            <small title={item.name}>{item.name}</small>
          </div>
        ))}
      </div>

      <section className="card card--flush">
        <div className="filter-bar">
          <div className="filter-bar__left">
            <SearchInput value={query} onChange={setQuery} placeholder="Search questions, tags or IDs…" />
            <select className="select select--compact" value={programLevel} onChange={(event) => setProgramLevel(event.target.value)} aria-label="Filter by level">
              <option value="all">All levels</option>
              {levelOptions.map((item) => (
                <option key={item.code} value={item.number}>{item.label}</option>
              ))}
            </select>
            <select className="select select--compact" value={difficultyBand} onChange={(event) => setDifficultyBand(event.target.value)} aria-label="Filter by difficulty band">
              <option value="all">All difficulty bands</option>
              {levels.map((item) => (
                <option key={item.name} value={item.name}>{item.name.replace(/^Level/i, 'Band')}</option>
              ))}
            </select>
            <select className="select select--compact" value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter by question type">
              <option value="all">All types</option>
              <option>Single choice</option>
              <option>Multiple select</option>
              <option>True / false</option>
              <option>Short answer</option>
            </select>
            <select className="select select--compact" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
              <option value="all">All statuses</option>
              <option>Published</option>
              <option>Draft</option>
              <option>Archived</option>
            </select>
            {(query || programLevel !== 'all' || difficultyBand !== 'all' || type !== 'all' || status !== 'all') && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={resetFilters}><X size={13} /> Clear</button>
            )}
          </div>
          <div className="filter-bar__right">
            <span className="filter-count">{filtered.length} match{filtered.length === 1 ? '' : 'es'}</span>
            <button type="button" className="btn btn--outline btn--sm" onClick={exportQuestions}>
              <Download size={14} /> Export
            </button>
          </div>
        </div>

        {selected.length > 0 && (
          <div className="bulk-bar">
            <span><strong>{selected.length}</strong> questions selected</span>
            <div className="bulk-bar__actions">
              <button
                type="button"
                className="btn btn--ghost-light btn--sm"
                onClick={() => {
                  selected.forEach((id) => archiveQuestion(id))
                  toast('Questions archived', 'success', `${selected.length} questions moved to the archive.`)
                  setSelected([])
                }}
              >
                <Archive size={13} /> Archive
              </button>
              <button type="button" className="icon-btn" style={{ color: '#C7D7D2' }} onClick={() => setSelected([])} aria-label="Clear selection"><X size={15} /></button>
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No questions match these filters"
            description="Try another topic, level or type. Clearing filters restores the full bank."
            action={<button type="button" className="btn btn--outline btn--sm" onClick={resetFilters}>Clear filters</button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table question-table mobile-stack-table">
              <thead>
                <tr>
                  <th className="cell-check">
                    <input
                      type="checkbox"
                      checked={filtered.length > 0 && filtered.every((question) => selected.includes(question.id))}
                      onChange={() => {
                        const allSelected = filtered.every((question) => selected.includes(question.id))
                        setSelected((current) =>
                          allSelected
                            ? current.filter((id) => !filtered.some((question) => question.id === id))
                            : [...new Set([...current, ...filtered.map((question) => question.id)])],
                        )
                      }}
                      aria-label="Select all visible questions"
                    />
                  </th>
                  <th>Question</th>
                  <th>Level · Topic</th>
                  <th>Difficulty</th>
                  <th>Marks</th>
                  <th>Used in</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((question) => {
                  const meta = typeMeta[question.type] || typeMeta['Single choice']
                  const TypeIcon = meta.icon
                  return (
                    <tr key={question.id}>
                      <td className="cell-check">
                        <input type="checkbox" checked={selected.includes(question.id)} onChange={() => toggleSelected(question.id)} aria-label={`Select question ${question.id}`} />
                      </td>
                      <td className="mobile-stack-table__primary">
                        <div className="question-cell">
                          <span className={`type-icon type-icon--${meta.tone}`}><TypeIcon size={14} /></span>
                          <div>
                            <button type="button" className="question-cell__text" onClick={() => setPreview(question)}>
                              {stripQuestionAnswer(question.text)}
                            </button>
                            <span className="cell-sub">{question.id} · {question.type} · updated {question.updated}</span>
                          </div>
                        </div>
                      </td>
                      <td className="question-level-cell mobile-stack-table__primary" data-label="Level · Topic">
                        <span className="cell-title" style={{ fontWeight: 500 }}>{levelLabelFor(question)}</span>
                        <span className="cell-sub">
                          {question.topic}
                          {question.subject && question.subject !== question.course ? ` · ${question.subject}` : ''}
                        </span>
                      </td>
                      <td className="question-difficulty-cell" data-label="Difficulty">
                        <span className="level-pill">
                          <span
                            style={{
                              background:
                                difficultyFor(question) === 'Hard'
                                  ? '#7B908F'
                                  : difficultyFor(question) === 'Medium'
                                    ? '#013F48'
                                    : '#2C6971',
                            }}
                          />
                          {difficultyFor(question)}
                        </span>
                      </td>
                      <td data-label="Marks">
                        <span className="cell-score">+{question.marks} <small>{question.negative ? `−${question.negative}` : 'no neg.'}</small></span>
                      </td>
                      <td data-label="Used in">{question.usage ? <span className="usage-count">{question.usage} {question.usage === 1 ? 'test' : 'tests'}</span> : <span className="text-muted">Unused</span>}</td>
                      <td data-label="Status"><StatusBadge status={question.status} /></td>
                      <td className="mobile-stack-table__actions">
                        <div className="row-actions">
                          <button type="button" className="icon-btn" onClick={() => setPreview(question)} aria-label="Preview question"><Eye size={15} /></button>
                          <button type="button" className="icon-btn" onClick={() => openEdit(question)} aria-label="Edit question"><PenLine size={15} /></button>
                          <button type="button" className="icon-btn" onClick={() => duplicateQuestion(question.id)} aria-label="Duplicate question"><Copy size={15} /></button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => archiveQuestion(question.id)}
                            aria-label={question.status === 'Archived' ? 'Restore question' : 'Archive question'}
                          >
                            <Archive size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-footer">
          <span>Showing {filtered.length} of {questions.length} questions · answer keys hidden from student APIs</span>
          <span>Version history retained for every edit</span>
        </div>
      </section>

      <Drawer
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title="Create a question"
        subtitle="Add it once, reuse it across tests. Validation protects the answer key."
        width="680px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setEditorOpen(false)}>Cancel</button>
            <button type="button" className="btn btn--outline" onClick={() => saveQuestion('Draft')}>Save draft</button>
            <button type="button" className="btn btn--primary" onClick={() => saveQuestion('Published')}>
              <Check size={15} /> Publish question
            </button>
          </>
        }
      >
        <div className="editor-section">
          <div className="editor-section__head"><span>1</span><div><strong>Question format</strong><p>Choose the interaction your students will see.</p></div></div>
          <div className="type-picker">
            {Object.entries(typeMeta).map(([name, meta]) => {
              const Icon = meta.icon
              return (
                <button
                  key={name}
                  type="button"
                  className={`type-choice ${form.type === name ? 'is-active' : ''}`}
                  onClick={() => setQuestionType(name)}
                >
                  <span className={`type-icon type-icon--${meta.tone}`}><Icon size={15} /></span>
                  <span>{name}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="editor-section">
          <div className="editor-section__head"><span>2</span><div><strong>Question content</strong><p>Keep questions clear and unambiguous.</p></div></div>
          <Field label="Question text" required error={errors.text} htmlFor="question-text">
            <textarea
              id="question-text"
              className="textarea"
              rows="3"
              value={form.text}
              onChange={(event) => setForm({ ...form, text: event.target.value })}
              placeholder="Write the question exactly as it should appear to the student…"
            />
          </Field>
          <Field label="Question image (optional)" hint="PNG, JPEG or WebP up to 2 MB. Images stay attached to this question." htmlFor="question-media">
            <input id="question-media" type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={addQuestionMedia} />
          </Field>
          {form.media?.length > 0 && (
            <div className="question-media-grid">
              {form.media.map((media, index) => (
                <figure className="question-media" key={`${media.name}-${index}`}>
                  <img src={media.src} alt={media.name} />
                  <button type="button" onClick={() => removeQuestionMedia(index)} aria-label={`Remove ${media.name}`}>
                    <X size={12} />
                  </button>
                </figure>
              ))}
            </div>
          )}
          <div className="field-grid" style={{ marginTop: 14 }}>
            <Field label="Course" htmlFor="question-course">
              <select id="question-course" className="select" value={form.course || 'CEH v13'} onChange={(event) => setForm({ ...form, course: event.target.value })}>
                {[...new Set(batches.map((batch) => batch.course))].map((item) => <option key={item}>{item}</option>)}
              </select>
            </Field>
            <Field label="Subject" htmlFor="question-subject">
              <select id="question-subject" className="select" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })}>
                {subjectOptions.map((item) => <option key={item}>{item}</option>)}
              </select>
            </Field>
            <Field label="Topic" required error={errors.topic} htmlFor="question-topic">
              <input id="question-topic" className="input" value={form.topic} onChange={(event) => setForm({ ...form, topic: event.target.value })} placeholder="e.g. Scanning" />
            </Field>
            <Field label="Difficulty band" htmlFor="question-level" hint="Used for question difficulty filters and test selection.">
              <select id="question-level" className="select" value={form.level} onChange={(event) => setForm({ ...form, level: event.target.value })}>
                {levels.map((item) => (
                  <option key={item.name} value={item.name}>{item.name.replace(/^Level/i, 'Band')}</option>
                ))}
              </select>
            </Field>
            <Field label="Difficulty" htmlFor="question-difficulty">
              <select id="question-difficulty" className="select" value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: event.target.value })}>
                <option>Easy</option>
                <option>Medium</option>
                <option>Hard</option>
              </select>
            </Field>
          </div>
        </div>

        <div className="editor-section">
          <div className="editor-section__head"><span>3</span><div><strong>Answer options &amp; marking</strong><p>Correct answers are only revealed when release rules permit.</p></div></div>
          {form.type === 'Short answer' ? (
            <div className="info-note">
              <PenLine size={14} />
              <p>Short answers are evaluated manually by an authorised administrator. Store a model answer in the explanation field to guide review.</p>
            </div>
          ) : (
            <div className="option-editor">
              {form.options.map((option, index) => (
                <div className={`option-row ${form.correct.includes(index) ? 'is-correct' : ''}`} key={`option-${index}`}>
                  <button
                    type="button"
                    className={`option-correct ${form.correct.includes(index) ? 'is-on' : ''}`}
                    onClick={() => toggleCorrect(index)}
                    aria-label={`Mark option ${String.fromCharCode(65 + index)} correct`}
                  >
                    {form.correct.includes(index) ? <Check size={12} /> : <span>{String.fromCharCode(65 + index)}</span>}
                  </button>
                  <input
                    className="input"
                    value={option}
                    onChange={(event) => updateOption(index, event.target.value)}
                    placeholder={`Option ${String.fromCharCode(65 + index)}`}
                    aria-label={`Option ${String.fromCharCode(65 + index)}`}
                  />
                  <button type="button" className="icon-btn" onClick={() => removeOption(index)} disabled={form.options.length <= 2} aria-label="Remove option">
                    <X size={14} />
                  </button>
                </div>
              ))}
              {form.options.length < 6 && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setForm({ ...form, options: [...form.options, ''] })}
                >
                  <Plus size={13} /> Add option
                </button>
              )}
              {errors.options && <p className="field__error">{errors.options}</p>}
              {errors.correct && <p className="field__error">{errors.correct}</p>}
              <p className="option-editor__hint">
                {form.type === 'Multiple select' ? 'Tick every correct option.' : 'Select one correct option using the letter control.'} Correct answers: {form.correct.map((index) => String.fromCharCode(65 + index)).join(', ') || 'none'}
              </p>
            </div>
          )}

          <div className="field-grid" style={{ marginTop: 14 }}>
            <Field label="Marks" required error={errors.marks} htmlFor="question-marks">
              <input id="question-marks" type="number" min="1" className="input" value={form.marks} onChange={(event) => setForm({ ...form, marks: event.target.value })} />
            </Field>
            <Field label="Negative marks" hint="Applied server-side when an answer is incorrect." htmlFor="question-negative">
              <input id="question-negative" type="number" min="0" className="input" value={form.negative} onChange={(event) => setForm({ ...form, negative: event.target.value })} />
            </Field>
          </div>
        </div>

        <div className="editor-section">
          <div className="editor-section__head"><span>4</span><div><strong>Explanation &amp; tags</strong><p>Help students learn after release and keep the bank searchable.</p></div></div>
          <Field label="Explanation / solution" htmlFor="question-explanation">
            <textarea id="question-explanation" className="textarea" rows="3" value={form.explanation} onChange={(event) => setForm({ ...form, explanation: event.target.value })} placeholder="Explain the correct reasoning. Shown only after permitted release." />
          </Field>
          <Field label="Tags" hint="Comma-separated, for search and random selection." htmlFor="question-tags" className="field" >
            <input id="question-tags" className="input" value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} placeholder="motion, acceleration, graphs" />
          </Field>
        </div>
      </Drawer>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Question preview"
        subtitle={preview ? `${preview.id} · ${preview.author} · updated ${preview.updated}` : ''}
        width="720px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setPreview(null)}>Close</button>
            <button type="button" className="btn btn--outline" onClick={() => setHistoryQuestion(preview)}>
              <Clock3 size={14} /> Version history
            </button>
            <button type="button" className="btn btn--outline" onClick={() => openEdit(preview)}>
              <PenLine size={14} /> Edit question
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => { duplicateQuestion(preview.id); setPreview(null) }}
            >
              <Copy size={14} /> Duplicate question
            </button>
          </>
        }
      >
        {preview && (
          <div className="preview-question">
            <div className="chip-row" style={{ marginBottom: 12 }}>
              <span className="chip chip--navy">{levelLabelFor(preview)}</span>
              <span className="chip">{preview.subject}</span>
              <span className="chip">{preview.topic}</span>
              <span className="chip">{preview.difficulty}</span>
              <span className="chip chip--lime">+{preview.marks} / −{preview.negative}</span>
              <span className="chip">v{preview.version || 1}</span>
              <StatusBadge status={preview.status} />
            </div>
            <h3>{stripQuestionAnswer(preview.text)}</h3>
            {preview.media?.length > 0 && (
              <div className="question-media-grid preview-media">
                {preview.media.map((media, index) => (
                  <figure className="question-media" key={`${media.name}-${index}`}>
                    <img src={media.src} alt={media.name} />
                  </figure>
                ))}
              </div>
            )}
            <span className="preview-question__type">{preview.type}</span>
            <div className="preview-options">
              {preview.options.map((option, index) => {
                const correct = preview.correct.includes(index)
                return (
                  <div className={`preview-option ${correct ? 'is-correct' : ''}`} key={option + index}>
                    <span>{String.fromCharCode(65 + index)}</span>
                    <p>{stripOptionAnswer(option)}</p>
                    {correct && <CheckCircle2 size={16} />}
                  </div>
                )
              })}
            </div>
            {preview.explanation && (
              <div className="preview-explanation">
                <span><Sparkles size={13} /> Explanation · hidden until released</span>
                <p>{preview.explanation}</p>
              </div>
            )}
            <div className="chip-row" style={{ marginTop: 12 }}>
              {(Array.isArray(preview.tags) ? preview.tags : []).map((tag) => <span className="chip" key={tag}><Tag size={10} /> {tag}</span>)}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(historyQuestion)}
        onClose={() => setHistoryQuestion(null)}
        title="Question version history"
        subtitle={historyQuestion ? `${historyQuestion.id} · current version ${historyQuestion.version || 1}` : ''}
        width="620px"
        footer={<button type="button" className="btn btn--primary" onClick={() => setHistoryQuestion(null)}>Close</button>}
      >
        {historyQuestion && (
          <div className="question-history">
            <div className="question-history__row is-current">
              <span className="question-history__version">v{historyQuestion.version || 1}</span>
              <div>
                <strong>Current version</strong>
                <p>{stripQuestionAnswer(historyQuestion.text)}</p>
                <small>{historyQuestion.status} · updated {historyQuestion.updated}</small>
              </div>
            </div>
            {[...(historyQuestion.versionHistory || [])].reverse().map((version) => (
              <div className="question-history__row" key={`${version.version}-${version.savedAt}`}>
                <span className="question-history__version">v{version.version}</span>
                <div>
                  <strong>Earlier version</strong>
                  <p>{stripQuestionAnswer(version.text)}</p>
                  <small>{version.status} · saved {version.updated || version.savedAt}</small>
                </div>
              </div>
            ))}
            {!(historyQuestion.versionHistory || []).length && (
              <div className="inline-empty">This question has not been edited since it was created.</div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => { setImportOpen(false); setImportFile(null); setImportPreview(null) }}
        title="Import questions"
        subtitle="Upload a CSV template. Validation runs before anything is written to the question bank."
        width="600px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => { setImportOpen(false); setImportFile(null); setImportPreview(null) }}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={importQuestions} disabled={!importPreview || importPreview.errors.length > 0}>
              <Check size={15} /> Validate &amp; import
            </button>
          </>
        }
      >
        <div className="template-row">
          <div>
            <strong>Question import template</strong>
            <p>Supports single choice, multiple select, true/false and short answer.</p>
          </div>
          <button type="button" className="btn btn--outline btn--sm" onClick={downloadTemplate}>
            <Download size={14} /> Template
          </button>
        </div>
        <label className="upload-zone">
          <input type="file" accept=".csv" onChange={onQuestionImportFile} />
          <span className="upload-zone__icon"><Upload size={20} /></span>
          {importFile ? (
            <>
              <strong>{importFile.name}</strong>
              <p>{importPreview ? `${importPreview.rows.length} valid · ${importPreview.errors.length} error${importPreview.errors.length === 1 ? '' : 's'}` : 'Reading and validating the file…'}</p>
            </>
          ) : (
            <><strong>Drop your CSV here, or browse</strong><p>CSV template · maximum 2,000 questions · 4 MB</p></>
          )}
        </label>
        {importPreview?.errors.length > 0 && (
          <div className="test-manage-note is-danger" style={{ marginTop: 12 }}>
            <span className="test-manage-note__icon"><FileQuestion size={18} /></span>
            <div>
              <strong>Resolve these rows first</strong>
              {importPreview.errors.slice(0, 6).map((error) => <p key={error}>{error}</p>)}
              {importPreview.errors.length > 6 && <p>+ {importPreview.errors.length - 6} more errors.</p>}
            </div>
          </div>
        )}
        <div className="info-note">
          <FileQuestion size={14} />
          <p>Rows with duplicate options, invalid correct answers or missing topics are reported with a row number and reason. Nothing imports until every error is resolved.</p>
        </div>
      </Modal>

      <Modal
        open={levelsOpen}
        onClose={() => setLevelsOpen(false)}
        title="Question difficulty bands"
        subtitle="Difficulty bands are configurable. Programme levels come from the Levels directory."
        width="620px"
        footer={<button type="button" className="btn btn--primary" onClick={() => setLevelsOpen(false)}>Done</button>}
      >
        <div className="levels-list">
          {levels.map((item) => (
            <div className="level-row" key={item.name}>
              <span className="level-row__mark" style={{ background: item.color }} />
              <div>
                <strong>{item.name.replace(/^Level/i, 'Band')} · {item.label}</strong>
                <p>{item.description}</p>
              </div>
              <span className="level-row__count">{questions.filter((question) => question.level === item.name).length} Qs</span>
            </div>
          ))}
        </div>
        <div className="level-add">
          <p className="level-add__title">Add a difficulty band</p>
          <div className="field-grid field-grid--three">
            <Field label="Name" htmlFor="new-level-name">
              <input id="new-level-name" className="input" value={newLevel.name} onChange={(event) => setNewLevel({ ...newLevel, name: event.target.value })} placeholder="Band 4" />
            </Field>
            <Field label="Label" htmlFor="new-level-label">
              <input id="new-level-label" className="input" value={newLevel.label} onChange={(event) => setNewLevel({ ...newLevel, label: event.target.value })} placeholder="Olympiad" />
            </Field>
            <Field label="Description" htmlFor="new-level-desc">
              <input id="new-level-desc" className="input" value={newLevel.description} onChange={(event) => setNewLevel({ ...newLevel, description: event.target.value })} placeholder="Higher-order" />
            </Field>
          </div>
          <button type="button" className="btn btn--outline btn--sm" onClick={addLevel}><Plus size={13} /> Add band</button>
        </div>
        <div className="info-note">
          <Layers3 size={14} />
          <p>Changing a band name does not relabel existing questions automatically. Use the filter to review and re-tag them.</p>
        </div>
      </Modal>
    </div>
  )
}
