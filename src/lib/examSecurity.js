export const EXAM_SECURITY_DEFAULTS = {
  mcq: {
    fullscreen: true,
    tabSwitch: true,
    pageExit: true,
    clipboard: true,
    rightClick: true,
    violationTracking: true,
  },
  practical: {
    fullscreen: false,
    tabSwitch: false,
    pageExit: false,
    clipboard: false,
    rightClick: false,
    violationTracking: false,
  },
}

export const normaliseExamSecurity = (value = {}) => ({
  mcq: {
    ...EXAM_SECURITY_DEFAULTS.mcq,
    ...(value?.mcq || {}),
    fullscreen: true,
  },
  practical: {
    ...EXAM_SECURITY_DEFAULTS.practical,
    ...(value?.practical || {}),
    fullscreen: false,
    tabSwitch: false,
    pageExit: false,
    clipboard: false,
    rightClick: false,
    violationTracking: false,
  },
})

export const examModeFor = (test) => (test?.mode === 'practical' ? 'practical' : 'mcq')

export const EXAM_SECURITY_FEATURES = [
  {
    key: 'fullscreen',
    label: 'Mandatory full-screen',
    hint: 'MCQ attempts cannot begin until the browser enters full-screen. Practical attempts always stay windowed.',
    locked: true,
  },
  {
    key: 'tabSwitch',
    label: 'Tab switching detection',
    hint: 'Records visibility and focus changes. Always off for practical attempts.',
  },
  {
    key: 'pageExit',
    label: 'Page exit detection',
    hint: 'Warns and records page exits. Always off for practical attempts.',
  },
  {
    key: 'clipboard',
    label: 'Copy / paste restrictions',
    hint: 'Blocks clipboard shortcuts when enabled. Always allowed for practical attempts.',
  },
  {
    key: 'rightClick',
    label: 'Right-click restrictions',
    hint: 'Blocks the context menu when enabled. Always allowed for practical attempts.',
  },
  {
    key: 'violationTracking',
    label: 'Violation tracking',
    hint: 'Counts and stores signals when enabled. Always off for practical attempts.',
  },
]

export const EXAM_SECURITY_COPY = {
  mcq: {
    label: 'MCQ examination',
    short: 'MCQ',
    description: 'Objective paper · mandatory full-screen',
  },
  practical: {
    label: 'Practical examination',
    short: 'Practical',
    description: 'Hands-on paper · windowed · own environment',
  },
}
