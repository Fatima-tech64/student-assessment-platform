import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { api } from '../lib/api'
import { getDemoStudentProgression, syncDemoProgressionFromSubmissions } from '../lib/levelProgressionDemo'

/**
 * Loads the signed-in student's current authorised level and progression
 * history from the API, or from the shared demo store in demo mode.
 */
export function useStudentProgression() {
  const { session, submissions, tests } = useApp()
  const isDemo = Boolean(session?.demo)
  const mounted = useRef(true)
  const hasData = useRef(false)
  const hasSession = Boolean(session)
  const [progression, setProgression] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (!hasSession) {
      hasData.current = false
      setProgression(null)
      setLoading(false)
      setError('')
      return
    }
    setError('')
    setLoading(!hasData.current)
    try {
      if (isDemo) {
        syncDemoProgressionFromSubmissions({
          submissions,
          tests,
          studentId: session?.id || undefined,
        })
      }
      const data = isDemo ? getDemoStudentProgression() : await api.studentProgression()
      if (!mounted.current) return
      hasData.current = true
      setProgression(data)
      setError('')
    } catch (loadError) {
      if (!mounted.current) return
      setError(loadError?.message || 'Your level information could not be loaded.')
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [hasSession, isDemo, session?.id, submissions, tests])

  useEffect(() => {
    mounted.current = true
    reload()
    return () => {
      mounted.current = false
    }
  }, [reload])

  useEffect(() => {
    if (!isDemo) return undefined
    const onUpdate = () => reload()
    window.addEventListener('sunrise-progression-updated', onUpdate)
    return () => window.removeEventListener('sunrise-progression-updated', onUpdate)
  }, [isDemo, reload])

  return {
    progression,
    currentLevel: progression?.currentLevel || null,
    loading,
    error,
    reload,
    isDemo,
  }
}
