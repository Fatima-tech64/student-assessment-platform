import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../context/AppContext'
import { api } from '../lib/api'
import { listDemoLevelRequests, syncDemoProgressionFromSubmissions } from '../lib/levelProgressionDemo'

/**
 * Pending level-access requests for the admin shell. The demo store is
 * reconciled with finished attempts first, so a completed paper never sits
 * outside the review queue.
 */
export function useLevelRequestQueue(limit = 4) {
  const { session, submissions, tests } = useApp()
  const isDemo = Boolean(session?.demo)
  const [requests, setRequests] = useState([])
  const [counts, setCounts] = useState({ pending: 0, all: 0 })
  const [loading, setLoading] = useState(false)

  const reload = useCallback(async () => {
    if (session?.role !== 'admin') {
      setRequests([])
      setCounts({ pending: 0, all: 0 })
      return
    }
    setLoading(true)
    try {
      if (isDemo) {
        syncDemoProgressionFromSubmissions({ submissions, tests })
        const data = listDemoLevelRequests({ status: 'pending', limit })
        setRequests(data.requests || [])
        setCounts(data.counts || { pending: 0, all: 0 })
      } else {
        const data = await api.adminLevelRequests(`status=pending&limit=${limit}`)
        setRequests(data.requests || [])
        setCounts(data.counts || { pending: 0, all: 0 })
      }
    } catch {
      setRequests([])
      setCounts({ pending: 0, all: 0 })
    } finally {
      setLoading(false)
    }
  }, [isDemo, limit, session?.role, submissions, tests])

  useEffect(() => {
    reload()
  }, [reload])

  useEffect(() => {
    if (!isDemo) return undefined
    const onUpdate = () => reload()
    window.addEventListener('sunrise-progression-updated', onUpdate)
    return () => window.removeEventListener('sunrise-progression-updated', onUpdate)
  }, [isDemo, reload])

  return { requests, counts, pending: requests, loading, reload }
}
