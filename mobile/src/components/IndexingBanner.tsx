import { useState, useEffect, useCallback, useRef } from 'react'
import { Clock, RefreshCw } from 'lucide-react'
import { api } from '../services/api'

// Poll every 5 minutes for real index status
const POLL_INTERVAL_MS = 5 * 60 * 1000

interface IndexingBannerProps {
  qrId: string
  activatedAt: Date
  indexingComplete?: boolean
  onComplete?: () => void
}

export default function IndexingBanner({ qrId, activatedAt, indexingComplete, onComplete }: IndexingBannerProps) {
  const [isChecking, setIsChecking] = useState(false)
  const [isComplete, setIsComplete] = useState(indexingComplete === true)
  const [hasCheckedOnce, setHasCheckedOnce] = useState(indexingComplete === true) // Don't show until first check
  const [minutesSinceCreation, setMinutesSinceCreation] = useState(0)
  const [reindexTriggered, setReindexTriggered] = useState(false)

  // Use ref for onComplete to avoid recreating checkIndexStatus callback
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  // Track if we've already called onComplete to prevent duplicate calls
  const hasCalledComplete = useRef(false)

  // Use ref for isChecking to avoid recreating callback on state changes
  const isCheckingRef = useRef(false)

  // Don't render if already complete
  useEffect(() => {
    if (indexingComplete === true) {
      setIsComplete(true)
      setHasCheckedOnce(true)
    }
  }, [indexingComplete])

  // Update minutes since creation
  useEffect(() => {
    const updateMinutes = () => {
      const now = Date.now()
      const activatedTime = new Date(activatedAt).getTime()
      const elapsed = now - activatedTime
      setMinutesSinceCreation(Math.floor(elapsed / 60000))
    }

    updateMinutes()
    const interval = setInterval(updateMinutes, 60000) // Update every minute

    return () => clearInterval(interval)
  }, [activatedAt])

  // Check API for real index status
  const checkIndexStatus = useCallback(async () => {
    // Use ref for isChecking to avoid dependency loop
    if (isCheckingRef.current || isComplete || hasCalledComplete.current) return

    isCheckingRef.current = true
    setIsChecking(true)

    try {
      const result = await api.checkIndexStatus(qrId)

      if (result.success && result.data) {
        const { indexed, minutesSinceCreation: apiMinutes, reindexTriggered: apiReindex } = result.data

        if (indexed) {
          setIsComplete(true)
          // Only call onComplete once
          if (!hasCalledComplete.current) {
            hasCalledComplete.current = true
            onCompleteRef.current?.()
          }
        } else {
          if (apiMinutes !== undefined) {
            setMinutesSinceCreation(apiMinutes)
          }
          if (apiReindex) {
            setReindexTriggered(true)
          }
        }
      }
    } catch {
      // Silently fail - will retry
    }

    isCheckingRef.current = false
    setIsChecking(false)
    setHasCheckedOnce(true)
  }, [qrId, isComplete]) // Removed isChecking - using ref to avoid infinite loop

  // Check immediately on mount and then periodically
  useEffect(() => {
    if (isComplete) return

    // Check immediately
    checkIndexStatus()

    // Then poll periodically
    const interval = setInterval(checkIndexStatus, POLL_INTERVAL_MS)

    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrId, isComplete]) // Removed checkIndexStatus to prevent infinite re-renders

  // Don't show if complete OR if we haven't checked yet (prevents flash)
  if (isComplete || !hasCheckedOnce) return null

  return (
    <div className="bg-primary-50 border border-primary-200 rounded-2xl p-4 mb-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 bg-primary-100 rounded-xl flex items-center justify-center flex-shrink-0">
          {isChecking ? (
            <div className="w-5 h-5 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
          ) : reindexTriggered ? (
            <RefreshCw className="w-5 h-5 text-primary-600" />
          ) : (
            <Clock className="w-5 h-5 text-primary-600" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <h4 className="font-semibold text-primary-800 text-sm">
              {reindexTriggered ? 'Re-indexing Object' : 'MemryBox AI is Learning to Recognize Your Gift'}
            </h4>
            <span className="text-xs text-primary-600 font-medium">
              {isChecking ? 'Checking...' : `${minutesSinceCreation} min`}
            </span>
          </div>

          {/* Animated progress bar (indeterminate) */}
          <div className="w-full bg-primary-200 rounded-full h-2 mb-2 overflow-hidden relative">
            <div className="absolute inset-0 bg-gradient-to-r from-primary-400 via-primary-500 to-primary-400 animate-pulse" />
            <div
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              style={{
                animation: 'shimmer 2s infinite',
                backgroundSize: '200% 100%'
              }}
            />
          </div>

          <p className="text-xs text-primary-700">
            {reindexTriggered
              ? "Re-indexing triggered. You can add memrys while waiting."
              : minutesSinceCreation > 60
                ? "Taking longer than usual. You can add memrys while waiting."
                : "You can add memrys now. Scanning will work once complete."}
          </p>
        </div>
      </div>
    </div>
  )
}
