export const RESULT_RELEASE_STORAGE_KEY = 'sunrise-shared-result-release'

const readStore = () => {
  try {
    const raw = window.localStorage.getItem(RESULT_RELEASE_STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const writeStore = (value) => {
  try {
    window.localStorage.setItem(RESULT_RELEASE_STORAGE_KEY, JSON.stringify(value))
  } catch {
    /* storage can be unavailable in private browsing */
  }
}

export function readResultReleaseStore() {
  return readStore()
}

export function getResultRelease(testId) {
  if (!testId) return null
  return readStore()[testId] || null
}

export function isResultReleased(test, testId) {
  const policy = test?.releaseResults || 'Immediately after submission'
  if (policy === 'Immediately after submission') return true
  const record = getResultRelease(test?.id || testId)
  if (record?.released) return true
  if (policy === 'After test window closes') {
    return test?.status === 'Completed' || test?.status === 'Archived'
  }
  return false
}

export function releaseResultsForTest(testId, { actor = 'Administrator', reason = '' } = {}) {
  if (!testId) return null
  const store = readStore()
  const record = {
    released: true,
    at: new Date().toISOString(),
    actor,
    reason,
  }
  store[testId] = record
  writeStore(store)
  return record
}
