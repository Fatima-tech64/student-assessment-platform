export const LEADERBOARD_STORAGE_KEY = 'sunrise-shared-leaderboard'

export const LEADERBOARD_DEFAULTS = {
  privacy: 'full',
  tieBreaker: 'Shorter completion time',
  showBatch: true,
  released: true,
  releaseTiming: 'After test window closes',
  updatedAt: null,
}

export function readLeaderboardConfig() {
  try {
    const raw = window.localStorage.getItem(LEADERBOARD_STORAGE_KEY)
    return raw ? { ...LEADERBOARD_DEFAULTS, ...JSON.parse(raw) } : LEADERBOARD_DEFAULTS
  } catch {
    return LEADERBOARD_DEFAULTS
  }
}

export function writeLeaderboardConfig(config) {
  const next = { ...LEADERBOARD_DEFAULTS, ...config, updatedAt: new Date().toISOString() }
  try {
    window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* storage can be unavailable in private browsing */
  }
  return next
}
