export const formatLevelSubject = (level, subject) => {
  const parts = [level, subject].filter(Boolean)
  return parts.length ? parts.join(' · ') : '—'
}

export const levelRank = (value) => {
  const match = String(value || '').match(/(\d+)/)
  return match ? Number(match[1]) : 99
}

export const levelOrder = (value) => {
  const match = String(value || '').match(/(\d+)/)
  return match ? Number(match[1]) : null
}

const LEGACY_LEVEL_MAP = [
  [/cyber\s*forensics/i, 'Level 07'],
  [/ai\s*security/i, 'Level 06'],
  [/network\s*vapt|\bvapt\b/i, 'Level 05'],
  [/\bapi\b/i, 'Level 04'],
  [/android/i, 'Level 03'],
  [/web\s*&?\s*network|penetration\s*testing|pentest/i, 'Level 02'],
  [/ceh/i, 'Level 01'],
]

/**
 * Converts legacy batch-style labels (for example "CEH v13 · Batch 04")
 * into the level label used throughout the current UI.
 */
export const normalizeLevelName = (value) => {
  const text = String(value || '').trim()
  if (!text) return text
  if (/^level\s*\d+/i.test(text)) {
    const number = Number(text.match(/(\d+)/)?.[1] || 0)
    return number ? `Level ${String(number).padStart(2, '0')}` : text
  }
  for (const [pattern, level] of LEGACY_LEVEL_MAP) {
    if (pattern.test(text)) return level
  }
  return text
}

const LEGACY_COURSE_MAP = [
  [/\bvapt\b.*weekend|weekend.*\bvapt\b/i, 'Network VAPT'],
  [/web\s*&?\s*network\s*pentest/i, 'Penetration Testing'],
  [/ai\s*security\s*&\s*forensics/i, 'AI Security'],
  [/\bceh\b.*\bbatch\b/i, 'CEH v13 - EC Council'],
]

/**
 * Cleans legacy course labels such as "Network VAPT · Weekend" or
 * "CEH v13 · Batch 04" while leaving normal course names untouched.
 */
export const normalizeLevelCourse = (value) => {
  const text = String(value || '').trim()
  if (!text) return text
  for (const [pattern, course] of LEGACY_COURSE_MAP) {
    if (pattern.test(text)) return course
  }
  return text.replace(/\s*[·•|-]\s*batch\s*\d+/i, '').trim()
}

export const levelNumberLabel = (value) => {
  const number = levelOrder(value)
  return number ? String(number).padStart(2, '0') : '—'
}

export const sortByLevel = (items = []) =>
  [...items].sort((left, right) => levelRank(left.level) - levelRank(right.level))

/**
 * The seven programme levels used across the admin workspace. Batch records
 * can override the display name, but these defaults guarantee that every
 * level is available even before the level directory has loaded.
 */
export const PROGRAM_LEVELS = [
  { number: 1, code: 'Level 01', name: 'CEH v13 - EC Council', color: '#013F48' },
  { number: 2, code: 'Level 02', name: 'Penetration Testing', color: '#C9A227' },
  { number: 3, code: 'Level 03', name: 'Android Penetration Testing', color: '#2F6E75' },
  { number: 4, code: 'Level 04', name: 'API Penetration Testing', color: '#58757A' },
  { number: 5, code: 'Level 05', name: 'Network VAPT', color: '#58757A' },
  { number: 6, code: 'Level 06', name: 'AI Security', color: '#8C6F35' },
  { number: 7, code: 'Level 07', name: 'Cyber Forensics', color: '#8C6F35' },
]

const TRACK_LEVELS = {
  ceh: 1,
  pt: 2,
  android: 3,
  api: 4,
  vapt: 5,
  ai: 6,
  forensics: 7,
}

const QUESTION_LEVEL_PATTERNS = [
  [/cyber\s*forensics|digital\s*forensics/i, 7],
  [/ai\s*security|artificial\s*intelligence/i, 6],
  [/network\s*vapt|\bvapt\b/i, 5],
  [/android/i, 3],
  [/\bapi\b/i, 4],
  [/web\s*(application\s*)?security|web\s*&?\s*network|penetration\s*testing|pentest/i, 2],
  [/\bceh\b/i, 1],
]

/**
 * Resolves a question to one of the seven programme levels. Questions can
 * carry an explicit programme level, a demo track key, or only the legacy
 * course/subject labels.
 */
export const programLevelNumber = (question = {}) => {
  const explicitText = String(question.programLevel || question.levelCode || '').trim()
  const paddedLegacy = /^level\s*0[1-9]$/i.test(String(question.level || '').trim()) ? question.level : ''
  const explicit = levelOrder(explicitText || paddedLegacy)
  if (explicit && explicit > 0) return explicit

  const track = String(question.trackKey || '').toLowerCase()
  if (TRACK_LEVELS[track]) return TRACK_LEVELS[track]

  const haystack = [question.course, question.track, question.programme, question.subject]
    .filter(Boolean)
    .join(' ')
  if (!haystack.trim()) return 1
  if (/all\s*programmes|mixed/i.test(haystack)) return null

  for (const [pattern, number] of QUESTION_LEVEL_PATTERNS) {
    if (pattern.test(haystack)) return number
  }
  return 1
}

/**
 * Builds the canonical `Level 01 - <name>` options for filters, tables and
 * exports. Existing level records override names and colours; any of the
 * seven core levels missing from storage are filled from the defaults.
 */
export const buildProgramLevelOptions = (levels = []) => {
  const byNumber = new Map(PROGRAM_LEVELS.map((level) => [level.number, { ...level }]))

  ;(levels || []).forEach((level) => {
    const number = Number(
      level?.levelNumber || levelOrder(level?.level || level?.name || level?.code),
    )
    if (!Number.isInteger(number) || number < 1) return
    const base = byNumber.get(number) || {}
    const name = String(level.course || level.track || level.name || base.name || '').trim()
    byNumber.set(number, {
      ...base,
      number,
      code: `Level ${String(number).padStart(2, '0')}`,
      name: name || base.name || `Level ${String(number).padStart(2, '0')}`,
      color: level.color || base.color || '#013F48',
    })
  })

  return [...byNumber.values()]
    .sort((left, right) => left.number - right.number)
    .map((level) => ({ ...level, label: `${level.code} - ${level.name}` }))
}

export const programLevelLabel = (number, levels = []) => {
  if (!number) return 'Unassigned'
  const options =
    levels.length && levels.every((level) => level.label && level.number != null)
      ? levels
      : buildProgramLevelOptions(levels)
  const match = options.find((level) => Number(level.number) === Number(number))
  return match?.label || `Level ${String(number).padStart(2, '0')}`
}
