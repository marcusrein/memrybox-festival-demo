import { useState, useEffect, useRef, useCallback } from 'react'
import Webcam from 'react-webcam'
import { detectObjects, captureWebcamImage, ObjectMatch } from '../utils/objectDetection'

// Match with metadata for persistence tracking
interface MatchWithMeta extends ObjectMatch {
  lastSeenAt: number
  seenCount: number
  isStale: boolean
}

interface UseContinuousScanOptions {
  threshold?: number
  enabled?: boolean
  enableQR?: boolean // Keep code but disabled by default
  onMatchesUpdate?: (matches: ObjectMatch[]) => void
  onError?: (error: string) => void
}

interface UseContinuousScanReturn {
  matches: MatchWithMeta[]
  isScanning: boolean
  isPaused: boolean
  lastScanDuration: number
  scanCount: number
  pause: () => void
  resume: () => void
  scanNow: () => Promise<void>
  webcamRef: React.RefObject<Webcam>
}

// Constants
const DEFAULT_INTERVAL = 2000 // 2 seconds
const SEARCHING_INTERVAL = 1500 // 1.5 seconds when no matches
const CONFIDENT_INTERVAL = 3000 // 3 seconds when high confidence match
const STALE_THRESHOLD = 3000 // Mark stale after 3s not seen
const REMOVE_THRESHOLD = 6000 // Remove after 6s not seen

export function useContinuousScan({
  threshold = 0.45,
  enabled = true,
  enableQR = false, // Disabled by default
  onMatchesUpdate,
  onError
}: UseContinuousScanOptions = {}): UseContinuousScanReturn {
  const webcamRef = useRef<Webcam>(null)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const scanLockRef = useRef(false)

  const [matches, setMatches] = useState<MatchWithMeta[]>([])
  const [isScanning, setIsScanning] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [lastScanDuration, setLastScanDuration] = useState(0)
  const [scanCount, setScanCount] = useState(0)

  // Calculate next scan interval based on current matches
  const getNextInterval = useCallback(() => {
    if (matches.length === 0) return SEARCHING_INTERVAL
    const topMatch = matches[0]
    if (topMatch && topMatch.confidence >= 0.8 && !topMatch.isStale) {
      return CONFIDENT_INTERVAL
    }
    return DEFAULT_INTERVAL
  }, [matches])

  // Update matches with persistence logic
  const updateMatches = useCallback((newMatches: ObjectMatch[]) => {
    const now = Date.now()

    setMatches(currentMatches => {
      // Update existing matches or mark as stale
      const updated = currentMatches.map(existing => {
        const newMatch = newMatches.find(m => m.objectId === existing.objectId)
        if (newMatch) {
          return {
            ...newMatch,
            lastSeenAt: now,
            seenCount: existing.seenCount + 1,
            isStale: false
          }
        }
        return {
          ...existing,
          isStale: now - existing.lastSeenAt > STALE_THRESHOLD
        }
      })

      // Add new matches
      const existingIds = new Set(currentMatches.map(m => m.objectId))
      const toAdd = newMatches
        .filter(m => !existingIds.has(m.objectId))
        .map(m => ({
          ...m,
          lastSeenAt: now,
          seenCount: 1,
          isStale: false
        }))

      // Remove old matches that haven't been seen
      const filtered = updated.filter(m => now - m.lastSeenAt < REMOVE_THRESHOLD)

      // Sort: non-stale first, then by confidence
      const sorted = [...filtered, ...toAdd].sort((a, b) => {
        if (a.isStale !== b.isStale) return a.isStale ? 1 : -1
        return b.confidence - a.confidence
      })

      // Match diff calculation (logging removed for production)
      const _added = toAdd.length
      void _added // Prevent unused variable warning

      return sorted
    })
  }, [])

  // Perform a single scan
  const performScan = useCallback(async () => {
    if (scanLockRef.current || isPaused || !enabled) {
      return
    }

    scanLockRef.current = true
    setIsScanning(true)
    const startTime = Date.now()
    const cycleNum = scanCount + 1
    void cycleNum // Used for debugging

    try {
      // Capture frame from webcam
      const imageBase64 = captureWebcamImage(webcamRef)

      if (!imageBase64) {
        // Debug log removed for production
        return
      }

      // QR detection placeholder (disabled by default)
      // if (enableQR) {
      //   // TODO: Add QR detection logic here when enabled
      // }

      // Object detection via CLIP + Pinecone
      const result = await detectObjects(imageBase64, threshold)
      const duration = Date.now() - startTime

      setLastScanDuration(duration)
      setScanCount(cycleNum)

      // Debug log removed for production
      // console.log(`[SCAN] API returned ${result.matches.length} matches in ${duration}ms`)

      // Update matches with persistence
      updateMatches(result.matches)

      // Notify parent if callback provided
      if (onMatchesUpdate && result.matches.length > 0) {
        onMatchesUpdate(result.matches)
      }

    } catch (error: any) {
      console.error('[SCAN] Error:', error.message)
      if (onError) {
        onError(error.message || 'Scan failed')
      }
    } finally {
      scanLockRef.current = false
      setIsScanning(false)
    }
  }, [isPaused, enabled, scanCount, threshold, enableQR, getNextInterval, updateMatches, onMatchesUpdate, onError])

  // Set up interval for continuous scanning
  useEffect(() => {
    if (!enabled || isPaused) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
      return
    }

    // Clear existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
    }

    const interval = getNextInterval()

    // Start new interval
    intervalRef.current = setInterval(() => {
      performScan()
    }, interval)

    // Initial scan after short delay
    const initialScanTimeout = setTimeout(() => {
      performScan()
    }, 500)

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
      clearTimeout(initialScanTimeout)
    }
  }, [enabled, isPaused, performScan, getNextInterval])

  // Pause scanning
  const pause = useCallback(() => {
    setIsPaused(true)
  }, [])

  // Resume scanning
  const resume = useCallback(() => {
    setIsPaused(false)
  }, [])

  // Manual scan trigger
  const scanNow = useCallback(async () => {
    await performScan()
  }, [performScan])

  return {
    matches,
    isScanning,
    isPaused,
    lastScanDuration,
    scanCount,
    pause,
    resume,
    scanNow,
    webcamRef
  }
}

export type { MatchWithMeta, UseContinuousScanOptions, UseContinuousScanReturn }
