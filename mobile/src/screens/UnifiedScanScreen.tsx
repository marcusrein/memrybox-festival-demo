import { useState, useEffect, useRef, useCallback } from 'react'
import Webcam from 'react-webcam'
import { X, Camera, Loader2, SwitchCamera, ImageIcon, Check, RotateCcw, RefreshCw, Bug, Square, Play, MessageCircle, ChevronLeft } from 'lucide-react'
import { Sparkle } from '@phosphor-icons/react'
import type { Screen } from '../types'
import Layout from '../components/Layout'
import GiftReceivedModal from '../components/GiftReceivedModal'
import ConfidenceBar from '../components/ConfidenceBar'
import { detectObjects, verifyObjectDetection, ObjectMatch, DebugMatch, captureWebcamImage } from '../utils/objectDetection'
import { useAppStore } from '../services/store'
import { api } from '../services/api'
import { logger } from '../services/logger'
import { analytics } from '../config/posthog'

// LocalStorage key for debug mode persistence
// DISABLED FOR PRODUCTION - uncomment to re-enable debug mode
// const DEBUG_MODE_KEY = 'memrybox-vision-debug'

// Captured scan image with optional background removal
interface CapturedScanImage {
  original: string; // data URL
  cleaned?: string; // data URL (background removed)
  bgRemovalApplied: boolean;
  isProcessing: boolean;
}

// Progressive tips based on verification attempt number
function getVerificationTips(attempt: number, _confidence?: number): string[] {
  if (attempt === 1) {
    return [
      'Try better lighting (natural light works best)',
      'Scan from a similar angle as your reference photos'
    ]
  } else if (attempt === 2) {
    return [
      'Hold the camera steady for 2 seconds',
      'Make sure the whole object is visible',
      'Move closer to fill more of the frame'
    ]
  } else {
    return [
      'The object may look too different from your reference photos',
      'Consider taking new reference photos with better angles'
    ]
  }
}

interface UnifiedScanScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
  // Test mode props - for verifying object detection before sharing
  testMode?: boolean
  testQrId?: string
  testObjectName?: string
  testObjectPhoto?: string
  // Context-aware scanning - when set, only look for this specific MemryBox
  targetQrId?: string
  // Demo mode - skip access filtering and unlock API (no auth required)
  demoMode?: boolean
}

export default function UnifiedScanScreen({
  onNavigate,
  testMode = false,
  testQrId,
  testObjectName,
  testObjectPhoto,
  targetQrId,
  demoMode = false
}: UnifiedScanScreenProps) {
  const webcamRef = useRef<Webcam>(null)
  const [hasPermission, setHasPermission] = useState<boolean | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [matches, setMatches] = useState<ObjectMatch[]>([])
  const [showResults, setShowResults] = useState(false)
  const [expandedThumbnail, setExpandedThumbnail] = useState<{
    qrId: string
    objectName?: string
    objectPhoto?: string
    isShared?: boolean
    sharedBy?: string
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sharedWithMe, setSharedWithMe] = useState<any[]>([])
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false)

  // Gift modal state
  const [showGiftModal, setShowGiftModal] = useState(false)
  const [giftInfo, setGiftInfo] = useState<{
    objectId: string
    objectName: string
    objectPhoto?: string
    giftFromName?: string
    giftMessage?: string
    expiresAt?: string
  } | null>(null)

  // Image confirmation state (with background removal)
  const [capturedImage, setCapturedImage] = useState<CapturedScanImage | null>(null)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [showCleanedPreview, setShowCleanedPreview] = useState(true) // Default to showing cleaned

  // Test mode state - for verifying object detection works before sharing
  const [testVerifying, setTestVerifying] = useState(false)
  const [testResult, setTestResult] = useState<{
    success: boolean
    message: string
    confidence?: number
    threshold?: number
    percentageOfThreshold?: number
  } | null>(null)
  const [verifyAttempts, setVerifyAttempts] = useState(0)
  const MAX_ATTEMPTS_BEFORE_REREGISTER = 3

  // Regular scan result state - for showing confidence bar on successful single-match scans
  const [scanResult, setScanResult] = useState<{
    success: boolean
    message: string
    confidence?: number
    threshold?: number
    objectId: string
    objectName: string
  } | null>(null)

  // Debug mode state - activated by triple-tapping the instruction area
  // DISABLED FOR PRODUCTION - uncomment to re-enable debug mode
  // const [debugMode, setDebugMode] = useState(() => {
  //   try {
  //     return localStorage.getItem(DEBUG_MODE_KEY) === 'true'
  //   } catch {
  //     return false
  //   }
  // })
  const [debugMode] = useState(false) // Always disabled in production
  const [debugScanning, setDebugScanning] = useState(false)
  const [threshold, setThreshold] = useState(0.30)
  const [debugResults, setDebugResults] = useState<DebugMatch[]>([])
  const [scanCount, setScanCount] = useState(0)
  const [lastScanTime, setLastScanTime] = useState<number | null>(null)
  const [lastScanDuration, setLastScanDuration] = useState<number | null>(null)

  // Triple-tap detection refs
  // DISABLED FOR PRODUCTION - uncomment to re-enable debug mode
  // const tapCountRef = useRef(0)
  // const lastTapTimeRef = useRef(0)

  // Scan failure reporting state
  const [reportingFailure, setReportingFailure] = useState(false)
  const [failureReported, setFailureReported] = useState(false)

  const { getOwnedAssociations, updateQRAssociation, showToast, user, isGiverMode } = useAppStore()

  // Get only MemryBoxes owned by current user
  const ownedAssociations = getOwnedAssociations()

  // Fetch shared MemryBoxes
  useEffect(() => {
    const fetchShared = async () => {
      if (!user?.address) return
      try {
        const result = await api.getSharedWithMe()
        if (result.success && result.data) {
          setSharedWithMe(result.data)
        }
      } catch (err) {
        console.error('Failed to fetch shared MemryBoxes:', err)
      }
    }
    fetchShared()
  }, [user])

  // Combine owned + shared for display (deduplicate by qrId - owned takes priority)
  const ownedQrIds = new Set(ownedAssociations.map(a => a.qrId))
  const allAccessibleMemryBoxes = [
    ...ownedAssociations.map(a => ({ ...a, isShared: false })),
    ...sharedWithMe
      .filter(s => !ownedQrIds.has(s.qrId)) // Don't include if user already owns it
      .map(s => ({
        qrId: s.qrId,
        objectName: s.memryBoxName,
        objectPhoto: s.objectPhoto || null,
        isShared: true,
        sharedBy: s.ownerName,
        role: s.role
      }))
  ]

  // Context-aware: Get target MemryBox info when scanning for a specific box
  const targetMemryBox = targetQrId
    ? allAccessibleMemryBoxes.find(a => a.qrId === targetQrId)
    : null

  // Request camera permission on mount
  useEffect(() => {
    const requestCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode }
        })
        stream.getTracks().forEach(track => {
          track.stop()
        })
        setHasPermission(true)
      } catch (err) {
        console.error('[UnifiedScanScreen] Camera permission denied:', err)
        setHasPermission(false)
      }
    }
    requestCamera()
  }, [facingMode])

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (webcamRef.current?.stream) {
        webcamRef.current.stream.getTracks().forEach(track => {
          track.stop()
        })
      }
    }
  }, [])

  // Toggle camera between front and back
  const toggleCamera = useCallback(() => {
    setIsSwitchingCamera(true)
    setFacingMode(prev => prev === 'environment' ? 'user' : 'environment')
    // Brief delay to show switching state, then clear
    setTimeout(() => setIsSwitchingCamera(false), 500)
  }, [])

  // Handle triple-tap to toggle debug mode
  // DISABLED FOR PRODUCTION - uncomment to re-enable debug mode
  // const handleTripleTap = useCallback(() => {
  //   const now = Date.now()
  //   const timeSinceLastTap = now - lastTapTimeRef.current
  //
  //   if (timeSinceLastTap < 400) {
  //     tapCountRef.current++
  //     if (tapCountRef.current >= 3) {
  //       // Triple tap detected - toggle debug mode
  //       const newDebugMode = !debugMode
  //       setDebugMode(newDebugMode)
  //       try {
  //         localStorage.setItem(DEBUG_MODE_KEY, String(newDebugMode))
  //       } catch {}
  //       tapCountRef.current = 0
  //       console.log(`[DEBUG] Debug mode ${newDebugMode ? 'ENABLED' : 'DISABLED'}`)
  //     }
  //   } else {
  //     tapCountRef.current = 1
  //   }
  //   lastTapTimeRef.current = now
  // }, [debugMode])

  // Perform debug scan - captures and analyzes without BG removal
  const performDebugScan = useCallback(async () => {
    if (!webcamRef.current || debugScanning) return

    setDebugScanning(true)
    const startTime = Date.now()

    try {
      const imageBase64 = captureWebcamImage(webcamRef)
      if (!imageBase64) throw new Error('Failed to capture image')

      const result = await detectObjects(imageBase64, threshold, { debug: true })
      setDebugResults(result.allMatches || [])
      setScanCount(prev => prev + 1)
      setLastScanTime(Date.now())
      setLastScanDuration(Date.now() - startTime)
    } catch (err) {
      console.error('[DEBUG] Scan error:', err)
    } finally {
      setDebugScanning(false)
    }
  }, [debugScanning, threshold])

  // Real-time scanning in debug mode (every 2 seconds)
  useEffect(() => {
    if (!debugMode) return

    const interval = setInterval(() => {
      performDebugScan()
    }, 2000)

    return () => clearInterval(interval)
  }, [debugMode, performDebugScan])

  // Manual scan function - captures image and processes for BG removal
  const handleScan = async () => {
    if (isScanning) return

    setIsScanning(true)
    setError(null)

    try {
      const screenshot = webcamRef.current?.getScreenshot()
      if (!screenshot) {
        throw new Error('Failed to capture image')
      }

      // Store original as data URL
      const originalDataUrl = screenshot
      const imageBase64 = screenshot.split(',')[1]

      // Initialize captured image state (show immediately)
      setCapturedImage({
        original: originalDataUrl,
        cleaned: undefined,
        bgRemovalApplied: false,
        isProcessing: true
      })
      setShowConfirmation(true)
      setShowCleanedPreview(true)

      logger.info('Processing image for background removal')

      // Call processImage API for background removal
      const processResult = await api.processImage(imageBase64)

      if (processResult.success && processResult.data) {
        setCapturedImage({
          original: processResult.data.original,
          cleaned: processResult.data.bgRemovalApplied ? processResult.data.cleaned : undefined,
          bgRemovalApplied: processResult.data.bgRemovalApplied,
          isProcessing: false
        })
        logger.info('Background removal complete', {
          bgRemovalApplied: processResult.data.bgRemovalApplied,
          processingTimeMs: processResult.data.processingTimeMs
        })
      } else {
        // BG removal failed or disabled - use original
        setCapturedImage({
          original: originalDataUrl,
          cleaned: undefined,
          bgRemovalApplied: false,
          isProcessing: false
        })
        logger.warn('Background removal skipped or failed', { error: processResult.error })
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to capture image'
      logger.error('Image capture failed', { error: errorMessage })
      setError(errorMessage)
      setCapturedImage(null)
      setShowConfirmation(false)
    } finally {
      setIsScanning(false)
    }
  }

  // Confirm captured image and proceed with detection
  const handleConfirmScan = async () => {
    if (!capturedImage) return

    setIsScanning(true)
    setShowConfirmation(false)
    setError(null)

    try {
      // Use cleaned image if available, otherwise original
      const imageToDetect = capturedImage.bgRemovalApplied && capturedImage.cleaned
        ? capturedImage.cleaned
        : capturedImage.original

      // Extract base64 from data URL
      const imageBase64 = imageToDetect.includes(',')
        ? imageToDetect.split(',')[1]
        : imageToDetect

      logger.info('Object scan started', { usingCleanedImage: capturedImage.bgRemovalApplied })
      analytics.scanStarted()

      let filteredMatches: ObjectMatch[]

      if (demoMode) {
        // Demo mode: skip real Vision API, simulate a successful scan
        // Brief delay to feel realistic
        await new Promise(r => setTimeout(r, 1200))
        filteredMatches = [{
          objectId: 'demo-tomorrowland-bracelet',
          objectName: 'Tomorrowland Bracelet',
          confidence: 0.87,
          confidencePercent: 87,
          confidenceRange: 'high',
          isTopMatch: true,
        }]
        logger.info('Demo mode: simulated scan match', { matches: filteredMatches })
      } else {
        const result = await detectObjects(imageBase64, 0.30)
        logger.info('Object scan complete', {
          matchCount: result.matches.length,
          matches: result.matches.map(m => ({ id: m.objectId, name: m.objectName, confidence: m.confidence }))
        })

        // Filter matches to only show MemryBoxes the user has access to
        const accessibleQrIds = new Set(allAccessibleMemryBoxes.map(a => a.qrId))
        filteredMatches = result.matches.filter(m => accessibleQrIds.has(m.objectId))
      }

      // Context-aware: If targetQrId is set, only look for that specific MemryBox
      if (targetQrId) {
        filteredMatches = filteredMatches.filter(m => m.objectId === targetQrId)
        logger.info('Context-aware scan', {
          targetQrId,
          targetFound: filteredMatches.length > 0,
          allMatches: filteredMatches.length
        })
      }

      logger.info('Filtered matches', {
        total: filteredMatches.length,
        accessible: filteredMatches.length,
        contextAware: !!targetQrId
      })

      setMatches(filteredMatches)
      setCapturedImage(null)

      // TEST MODE: Use dedicated verification endpoint for better feedback
      if (testMode && testQrId) {
        // Increment attempt counter
        const currentAttempt = verifyAttempts + 1
        setVerifyAttempts(currentAttempt)

        setTestVerifying(true)

        try {
          // Use the new verify-detection endpoint that returns confidence even below threshold
          const verifyResponse = await verifyObjectDetection(imageBase64, testQrId)

          if (verifyResponse.detected) {
            // Success! Record the verification on the server
            const recordResult = await api.verifyTestScan(testQrId, verifyResponse.confidence, testQrId)

            if (recordResult.success) {
              // Update store immediately with verification timestamp
              updateQRAssociation(testQrId, {
                testVerifiedAt: recordResult.data?.testVerifiedAt || new Date().toISOString()
              })

              // Show success toast
              showToast('Your MemryBox works! Ready to share.', 'success')

              setTestResult({
                success: true,
                message: 'Test successful! Your MemryBox works.',
                confidence: verifyResponse.confidence,
                threshold: verifyResponse.threshold
              })

              // Navigate back to gallery after brief success display
              setTimeout(() => {
                onNavigate('memory-gallery', {
                  qrId: testQrId,
                  testVerified: true,
                  openShareModal: true  // Auto-open share modal after test
                })
              }, 1500)
            } else {
              setTestResult({
                success: false,
                message: recordResult.error || 'Verification recording failed. Try again.',
                confidence: verifyResponse.confidence,
                threshold: verifyResponse.threshold
              })
            }
          } else {
            // Detection failed but we have confidence info to show
            setTestResult({
              success: false,
              message: verifyResponse.message,
              confidence: verifyResponse.confidence,
              threshold: verifyResponse.threshold,
              percentageOfThreshold: verifyResponse.percentageOfThreshold
            })
          }
        } catch (err) {
          console.error('[TEST MODE] Verification error:', err)
          setTestResult({
            success: false,
            message: 'Verification error. Please try again.'
          })
        } finally {
          setTestVerifying(false)
        }

        setCapturedImage(null)
        return // Don't continue with normal flow in test mode
      }

      if (filteredMatches.length === 1) {
        // Single match - show success overlay with confidence bar, then navigate
        const match = filteredMatches[0]
        analytics.scanSuccess('object', match.confidence)

        // Show success overlay with confidence bar
        setScanResult({
          success: true,
          message: 'Match found!',
          confidence: match.confidence,
          threshold: threshold,
          objectId: match.objectId,
          objectName: match.objectName
        })

        // Call unlock API in background (skip in demo mode — no auth)
        if (!demoMode) {
          try {
            const unlockResult = await api.unlockMemryBox(match.objectId)
            if (unlockResult.success) {
              // Check if this is a first-time recipient opening a gift
              if (unlockResult.data?.isFirstOpen) {
                // Gift modal takes priority - hide success overlay
                setScanResult(null)
                const association = unlockResult.data.association
                setGiftInfo({
                  objectId: match.objectId,
                  objectName: association?.objectName || match.objectName,
                  objectPhoto: association?.objectPhoto,
                  giftFromName: association?.giftFromName,
                  giftMessage: association?.giftMessage,
                  expiresAt: unlockResult.data.expiresAt
                })
                setShowGiftModal(true)
                return // Don't navigate yet - wait for user to dismiss modal
              }
            }
          } catch (err) {
            console.warn('[SCAN] ⚠️ Failed to call unlock API:', err)
          }
        }

        // Auto-navigate after delay (unless gift modal was shown)
        setTimeout(() => {
          setScanResult(null)
          setCapturedImage(null)
          onNavigate('memory-gallery', {
            qrId: match.objectId,
            objectId: match.objectId,
            objectName: match.objectName
          })
        }, 1500)
      } else if (filteredMatches.length > 1) {
        // Multiple matches - show selection
        analytics.scanSuccess('object', filteredMatches[0]?.confidence)
        setShowResults(true)
      } else {
        // No matches (or no accessible matches)
        analytics.scanFailed('no_matches')
        setShowResults(true)
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Scan failed'
      logger.error('Object scan failed', { error: errorMessage })
      analytics.scanFailed(errorMessage)
      setError(errorMessage)
    } finally {
      setIsScanning(false)
    }
  }

  // Cancel/retake the captured image
  const handleRetake = () => {
    setCapturedImage(null)
    setShowConfirmation(false)
    setScanResult(null)
  }

  // Handle reporting scan failure to owner
  const handleReportScanFailure = async () => {
    if (!targetMemryBox) return
    setReportingFailure(true)
    try {
      const result = await api.reportScanFailure(targetMemryBox.qrId)
      if (result.success) {
        setFailureReported(true)
        showToast('Owner has been notified', 'success')
      } else {
        showToast(result.error || 'Failed to notify owner', 'error')
      }
    } catch {
      showToast('Failed to notify owner', 'error')
    } finally {
      setReportingFailure(false)
    }
  }

  // Handle selecting a match from results
  // Unlocks the MemryBox first, then navigates to gallery
  const handleSelectMatch = async (match: ObjectMatch) => {
    setShowResults(false)

    // Call unlock API to record the 24-hour access window
    try {
      const unlockResult = await api.unlockMemryBox(match.objectId)
      if (unlockResult.success) {
        // Check if this is a first-time recipient opening a gift
        if (unlockResult.data?.isFirstOpen) {
          const association = unlockResult.data.association
          setGiftInfo({
            objectId: match.objectId,
            objectName: association?.objectName || match.objectName,
            objectPhoto: association?.objectPhoto,
            giftFromName: association?.giftFromName,
            giftMessage: association?.giftMessage,
            expiresAt: unlockResult.data.expiresAt
          })
          setShowGiftModal(true)
          return // Don't navigate yet - wait for user to dismiss modal
        }
      } else {
        console.warn(`[SCAN] ⚠️ Unlock failed: ${unlockResult.error}`)
        // Continue anyway - the gallery will show locked modal if needed
      }
    } catch (err) {
      console.warn('[SCAN] ⚠️ Failed to call unlock API:', err)
      // Continue anyway
    }

    onNavigate('memory-gallery', {
      qrId: match.objectId,
      objectId: match.objectId,
      objectName: match.objectName
    })
  }

  // Handle opening gift after viewing modal
  const handleOpenGift = () => {
    if (!giftInfo) return
    setShowGiftModal(false)
    onNavigate('memory-gallery', {
      qrId: giftInfo.objectId,
      objectId: giftInfo.objectId,
      objectName: giftInfo.objectName
    })
  }

  // Loading state
  if (hasPermission === null) {
    return (
      <Layout showHeader={true} showNavigation={false} onTitleClick={() => onNavigate('home', { mode: 'create' })} onNavigate={onNavigate}>
        <div className="flex-1 flex items-center justify-center bg-gray-900">
          <div className="text-center text-white">
            <div className="animate-spin w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full mx-auto mb-4"></div>
            <p>Requesting camera access...</p>
          </div>
        </div>
      </Layout>
    )
  }

  // Permission denied
  if (hasPermission === false) {
    return (
      <Layout showHeader={true} showNavigation={false} onTitleClick={() => onNavigate('home', { mode: 'create' })} onNavigate={onNavigate}>
        <div className="flex-1 flex items-center justify-center bg-gray-900 p-6">
          <div className="text-center text-white max-w-sm">
            <div className="text-6xl mb-4">📸</div>
            <h2 className="text-xl font-semibold mb-2">Camera Access Required</h2>
            <p className="text-gray-400 mb-6">Please allow camera access to scan MemryBoxes</p>
            <button
              onClick={() => window.location.reload()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-medium"
            >
              Try Again
            </button>
          </div>
        </div>
      </Layout>
    )
  }

  return (
    <Layout showHeader={true} showNavigation={false} onTitleClick={() => onNavigate('home', { mode: 'create' })} onNavigate={onNavigate}>
      <div className="flex-1 relative bg-black">
        {/* Camera Preview - fills entire available space */}
        <div className="absolute inset-0 overflow-hidden">
          <Webcam
            ref={webcamRef}
            audio={false}
            screenshotFormat="image/jpeg"
            videoConstraints={{
              facingMode,
              width: { ideal: 1280 },
              height: { ideal: 720 }
            }}
            className="absolute inset-0 w-full h-full object-cover"
            style={facingMode === 'user' ? { transform: 'scaleX(-1)' } : undefined}
            mirrored={facingMode === 'user'}
            onUserMediaError={() => setHasPermission(false)}
          />

        {/* Back button - returns to previous screen */}
        <button
          onClick={() => onNavigate('home', { mode: isGiverMode ? 'create' : 'explore' })}
          className="absolute top-2 left-2 z-20 w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center hover:bg-black/60 active:scale-95 transition-all"
          aria-label="Go back"
        >
          <ChevronLeft size={22} className="text-white" />
        </button>

        {/* Instruction text + Thumbnail Carousel - Compact for small screens */}
        <div className="absolute top-2 left-12 right-3 z-10">
          <div
            // DISABLED FOR PRODUCTION - Triple tap debug mode
            // onClick={testMode ? undefined : handleTripleTap}
            className={`backdrop-blur-sm rounded-xl px-3 py-2 ${
              testMode
                ? isGiverMode
                  ? 'bg-violet-900/70 border border-violet-500/50'
                  : 'bg-orange-900/70 border border-orange-500/50'
                : 'bg-black/50'
            }`}
          >
            {/* Test Mode Header - Compact inline layout */}
            {testMode ? (
              <div className="flex items-center gap-3">
                {testObjectPhoto && (
                  <div className={`w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden border-2 ${isGiverMode ? 'border-violet-400/50' : 'border-orange-400/50'}`}>
                    <img src={testObjectPhoto} alt={testObjectName} className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className={`${isGiverMode ? 'text-violet-200' : 'text-orange-200'} text-xs font-semibold`}>Test Scan</p>
                  <p className="text-white text-sm truncate">
                    Scan <span className={`${isGiverMode ? 'text-violet-300' : 'text-orange-300'} font-medium`}>"{testObjectName || 'your MemryBox'}"</span>
                  </p>
                </div>
              </div>
            ) : targetMemryBox ? (
              /* Context-aware mode: Compact inline layout */
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden border-2 ${
                  targetMemryBox.isShared ? 'border-orange-400/50' : 'border-primary-400/50'
                }`}>
                  {targetMemryBox.objectPhoto ? (
                    <img src={targetMemryBox.objectPhoto} alt={targetMemryBox.objectName || 'MemryBox'} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary-500 to-primary-600">
                      <span className="text-base">🎁</span>
                    </div>
                  )}
                </div>
                <p className="text-white text-sm">
                  Scan <span className="text-primary-300 font-medium">"{targetMemryBox.objectName || 'your MemryBox'}"</span> to unlock
                </p>
              </div>
            ) : debugMode ? (
              <p className="text-red-400 text-sm font-medium text-center flex items-center justify-center gap-2">
                <Bug size={16} />
                DEBUG MODE - Triple-tap to exit
              </p>
            ) : (
              <p className="text-white text-xs font-medium text-center">
                Scan any of these MemryBoxes to unlock them
              </p>
            )}

            {/* Horizontal Thumbnail Carousel - Compact, hidden in test/context/debug modes */}
            {!debugMode && !testMode && !targetQrId && allAccessibleMemryBoxes.length > 0 && (
              <div
                className="mt-2 -mx-1 px-1 overflow-x-auto scrollbar-hide"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex gap-1.5 pb-0.5">
                  {allAccessibleMemryBoxes.map((assoc) => (
                    <button
                      key={assoc.qrId}
                      onClick={() => setExpandedThumbnail({
                        qrId: assoc.qrId,
                        objectName: ('userObjectName' in assoc && assoc.userObjectName) || assoc.objectName,
                        objectPhoto: assoc.objectPhoto,
                        isShared: assoc.isShared,
                        sharedBy: 'sharedBy' in assoc ? assoc.sharedBy : undefined
                      })}
                      className="flex-shrink-0 group"
                    >
                      <div className="relative w-11 h-11 rounded-lg overflow-hidden border-2 group-hover:border-emerald-400 transition-all group-active:scale-95"
                        style={{ borderColor: assoc.isShared ? 'rgba(251, 146, 60, 0.5)' : 'rgba(167, 139, 250, 0.5)' }}
                      >
                        {assoc.objectPhoto ? (
                          <img
                            src={assoc.objectPhoto}
                            alt={assoc.objectName || 'MemryBox'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className={`w-full h-full flex items-center justify-center ${
                            isGiverMode
                              ? 'bg-gradient-to-br from-violet-500 to-violet-600'
                              : 'bg-gradient-to-br from-primary-500 to-primary-600'
                          }`}>
                            <span className="text-sm">🎁</span>
                          </div>
                        )}
                        {/* Ownership badge - smaller */}
                        <div className={`absolute bottom-0 left-0 right-0 text-center py-px text-[7px] font-medium ${
                          assoc.isShared
                            ? 'bg-orange-500/90 text-white'
                            : 'bg-violet-500/90 text-white'
                        }`}>
                          {assoc.isShared ? 'Gift' : 'Mine'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Expanded Thumbnail Overlay */}
        {expandedThumbnail && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/40"
            onClick={() => setExpandedThumbnail(null)}
          >
            <div
              className="relative z-40 animate-scale-up bg-gray-900 rounded-3xl p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-64 h-64 rounded-2xl overflow-hidden border-4 border-white bg-gray-800">
                {expandedThumbnail.objectPhoto ? (
                  <img
                    src={expandedThumbnail.objectPhoto}
                    alt={expandedThumbnail.objectName || 'MemryBox'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className={`w-full h-full flex items-center justify-center ${
                    isGiverMode
                      ? 'bg-gradient-to-br from-violet-500 to-violet-600'
                      : 'bg-gradient-to-br from-primary-500 to-primary-600'
                  }`}>
                    <span className="text-6xl">🎁</span>
                  </div>
                )}
              </div>
              <div className="mt-3 text-center">
                <p className="text-white font-medium text-lg">
                  {expandedThumbnail.objectName || 'MemryBox'}
                </p>
                {/* Ownership context */}
                <p className={`text-sm mt-1 ${
                  expandedThumbnail.isShared ? 'text-orange-400' : 'text-violet-400'
                }`}>
                  {expandedThumbnail.isShared
                    ? `Gift from ${expandedThumbnail.sharedBy || 'someone'}`
                    : 'Your creation'}
                </p>
                <p className="text-gray-500 text-xs mt-2">Tap anywhere to close</p>
              </div>
            </div>
          </div>
        )}

        {/* Error toast */}
        {error && (
          <div className="absolute top-20 left-4 right-4 z-30">
            <div className="bg-red-500/90 backdrop-blur text-white px-4 py-3 rounded-xl flex items-center justify-between">
              <span className="text-sm">{error}</span>
              <button onClick={() => setError(null)} className="ml-2">
                <X size={18} />
              </button>
            </div>
          </div>
        )}

        </div>
        {/* End of camera preview container */}

        {/* Scan Button Controls - Positioned above Safari toolbar */}
        <div
          className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black via-black/60 to-transparent pt-6 pb-20"
        >
          <div className="flex justify-center items-center gap-5">
            {/* Camera Flip Button */}
            <button
              onClick={toggleCamera}
              disabled={isSwitchingCamera}
              className={`w-11 h-11 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center hover:bg-white/20 active:scale-95 transition-all border border-white/30 ${
                isSwitchingCamera ? 'opacity-60' : ''
              }`}
              title={facingMode === 'environment' ? 'Switch to front camera' : 'Switch to back camera'}
              aria-label={facingMode === 'environment' ? 'Switch to front camera' : 'Switch to back camera'}
            >
              <SwitchCamera size={20} className={`text-white ${isSwitchingCamera ? 'animate-spin' : ''}`} />
            </button>

            {/* Scan Button */}
            <button
              onClick={handleScan}
              disabled={isScanning}
              className={`
                w-16 h-16 rounded-full flex items-center justify-center
                ${isScanning
                  ? 'bg-gray-500 cursor-not-allowed'
                  : isGiverMode
                    ? 'bg-violet-500 hover:bg-violet-600 active:scale-95'
                    : 'bg-primary-500 hover:bg-primary-600 active:scale-95'
                }
                transition-all shadow-lg border-[3px] border-white
              `}
            >
              {isScanning ? (
                <Loader2 size={26} className="text-white animate-spin" />
              ) : (
                <Camera size={26} className="text-white" />
              )}
            </button>

            {/* Spacer to center the scan button */}
            <div className="w-11 h-11" />
          </div>
        </div>

        {/* Image Confirmation Modal - Compact for small screens */}
        {showConfirmation && capturedImage && (
          <div className="absolute inset-0 bg-black/95 z-30 flex flex-col">
            <div className="flex items-center justify-between p-3 border-b border-white/10">
              <h2 className="text-white text-base font-semibold">Confirm Scan</h2>
              <button
                onClick={handleRetake}
                className="text-white p-1.5 hover:bg-white/10 rounded-full"
              >
                <X size={22} />
              </button>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center p-4 overflow-hidden">
              {/* Image preview - constrained height for small screens */}
              <div className="relative w-full max-w-[240px] aspect-square rounded-xl overflow-hidden bg-gray-800 mb-3">
                {capturedImage.isProcessing ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <img
                      src={capturedImage.original}
                      alt="Captured"
                      className="absolute inset-0 w-full h-full object-cover opacity-50"
                    />
                    <div className="relative z-10 text-center">
                      <Loader2 size={32} className="text-primary-400 animate-spin mx-auto mb-2" />
                      <p className="text-white text-xs">Removing background...</p>
                    </div>
                  </div>
                ) : (
                  <img
                    src={
                      showCleanedPreview && capturedImage.cleaned
                        ? capturedImage.cleaned
                        : capturedImage.original
                    }
                    alt="Captured"
                    className={`w-full h-full object-contain ${
                      showCleanedPreview && capturedImage.cleaned ? 'bg-gray-900' : ''
                    }`}
                  />
                )}
              </div>

              {/* Original/Cleaned toggle - compact */}
              {!capturedImage.isProcessing && capturedImage.bgRemovalApplied && capturedImage.cleaned && (
                <div className="flex items-center gap-2 mb-2">
                  <button
                    onClick={() => setShowCleanedPreview(false)}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      !showCleanedPreview
                        ? 'bg-white text-gray-900'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    <ImageIcon size={14} />
                    Original
                  </button>
                  <button
                    onClick={() => setShowCleanedPreview(true)}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      showCleanedPreview
                        ? isGiverMode ? 'bg-violet-500 text-white' : 'bg-primary-500 text-white'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    <Sparkle size={14} weight="duotone" />
                    Cleaned
                  </button>
                </div>
              )}

              {/* Status text - compact */}
              <p className="text-gray-400 text-xs text-center">
                {capturedImage.isProcessing
                  ? 'Processing...'
                  : capturedImage.bgRemovalApplied
                    ? 'Background removed for better accuracy'
                    : 'Ready to scan'
                }
              </p>
            </div>

            {/* Action buttons - extra bottom padding for Safari toolbar */}
            <div className="p-4 pb-24 border-t border-white/10 space-y-3">
              <button
                onClick={handleConfirmScan}
                disabled={capturedImage.isProcessing || isScanning}
                className={`w-full py-3 rounded-xl font-medium flex items-center justify-center gap-2 ${
                  capturedImage.isProcessing || isScanning
                    ? 'bg-gray-600 text-gray-400 cursor-not-allowed'
                    : isGiverMode
                      ? 'bg-violet-500 hover:bg-violet-600 text-white'
                      : 'bg-primary-500 hover:bg-primary-600 text-white'
                }`}
              >
                {isScanning ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    Scanning...
                  </>
                ) : (
                  <>
                    <Check size={20} />
                    Scan for Matches
                  </>
                )}
              </button>
              <button
                onClick={handleRetake}
                disabled={isScanning}
                className="w-full bg-white/10 hover:bg-white/20 text-white py-3 rounded-xl font-medium flex items-center justify-center gap-2"
              >
                <RotateCcw size={20} />
                Retake Photo
              </button>
            </div>
          </div>
        )}

        {/* Results Modal */}
        {showResults && (
          <div className="absolute inset-0 bg-black/85 z-30 flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <h2 className="text-white text-lg font-semibold">
                {matches.length > 0 ? `Found ${matches.length} matches` : 'No matches found'}
              </h2>
              <button
                onClick={() => setShowResults(false)}
                className="text-white p-2 hover:bg-white/10 rounded-full"
              >
                <X size={24} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {matches.length > 0 ? (
                <div className="space-y-3">
                  {matches.map((match) => {
                    // Look up ownership context from allAccessibleMemryBoxes
                    const accessInfo = allAccessibleMemryBoxes.find(a => a.qrId === match.objectId)
                    const isShared = accessInfo?.isShared ?? false
                    const sharedBy = accessInfo && 'sharedBy' in accessInfo ? accessInfo.sharedBy : undefined

                    return (
                      <button
                        key={match.objectId}
                        onClick={() => handleSelectMatch(match)}
                        className={`w-full rounded-xl p-4 flex items-center gap-4 transition-colors ${
                          isShared
                            ? 'bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30'
                            : 'bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/30'
                        }`}
                      >
                        {(match.objectPhoto || match.matchedImage) ? (
                          <img
                            src={match.objectPhoto || match.matchedImage}
                            alt={match.objectName}
                            className="w-16 h-16 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-lg bg-white/5 flex items-center justify-center text-2xl">
                            🎁
                          </div>
                        )}
                        <div className="flex-1 text-left">
                          <p className="text-white font-medium">{match.objectName}</p>
                          {/* Ownership context */}
                          <p className={`text-xs mt-0.5 ${isShared ? 'text-orange-400' : 'text-violet-400'}`}>
                            {isShared ? `Gift from ${sharedBy || 'someone'}` : 'Your creation'}
                          </p>
                          {/* Compact ConfidenceBar - consistent with Test Mode */}
                          <div className="mt-2">
                            <ConfidenceBar
                              confidence={match.confidencePercent / 100}
                              threshold={0.30}
                              compact={true}
                            />
                          </div>
                        </div>
                        <div className="text-emerald-400">→</div>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="text-center text-white py-8 px-4">
                  {/* Context-aware: Show target MemryBox thumbnail prominently */}
                  {targetMemryBox ? (
                    <>
                      {/* Large thumbnail of what they're looking for */}
                      <div className="mb-4">
                        <div className={`w-24 h-24 mx-auto rounded-2xl overflow-hidden border-3 ${
                          targetMemryBox.isShared ? 'border-orange-400/60' : 'border-primary-400/60'
                        } shadow-lg`}>
                          {targetMemryBox.objectPhoto ? (
                            <img
                              src={targetMemryBox.objectPhoto}
                              alt={targetMemryBox.objectName || 'MemryBox'}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary-500 to-primary-600">
                              <span className="text-3xl">🎁</span>
                            </div>
                          )}
                        </div>
                        <p className={`mt-2 text-sm font-medium ${
                          targetMemryBox.isShared ? 'text-orange-300' : 'text-primary-300'
                        }`}>
                          {targetMemryBox.objectName || 'Your MemryBox'}
                        </p>
                      </div>

                      <p className="text-white font-medium mb-1">Not detected</p>
                      <p className="text-gray-400 text-sm mb-6">
                        Point your camera at this MemryBox and try again
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="text-5xl mb-4">🔍</div>
                      <p className="text-gray-400 mb-4">No matching MemryBox found</p>
                      <p className="text-gray-500 text-sm mb-6">
                        Try moving closer or adjusting the angle
                      </p>
                    </>
                  )}

                  <button
                    onClick={() => setShowResults(false)}
                    className={`text-white px-8 py-3 rounded-xl font-medium flex items-center gap-2 mx-auto ${
                      isGiverMode
                        ? 'bg-violet-500 hover:bg-violet-600'
                        : 'bg-primary-500 hover:bg-primary-600'
                    }`}
                  >
                    <RotateCcw size={18} />
                    Try Again
                  </button>

                  {/* Recovery options - only when targeting specific MemryBox */}
                  {targetMemryBox && (
                    <div className="mt-6 pt-4 border-t border-white/10">
                      {!targetMemryBox.isShared ? (
                        // Owner scanning their own - show explainer + subtle retake option
                        <div className="text-center">
                          <p className="text-gray-500 text-xs mb-3">
                            Still not working? Your object may look different than your original photos.
                          </p>
                          <button
                            onClick={() => onNavigate('object-photo-capture', {
                              reregisterQrId: targetMemryBox.qrId,
                              objectName: targetMemryBox.objectName
                            })}
                            className="text-violet-400 hover:text-violet-300 text-sm font-medium flex items-center justify-center gap-1.5 mx-auto"
                          >
                            <RefreshCw size={14} />
                            Retake MemryBox Photos
                          </button>
                        </div>
                      ) : (
                        // Recipient scanning shared - report to owner
                        failureReported ? (
                          <div className="text-green-400 text-sm flex items-center justify-center gap-2 py-3">
                            <Check size={16} />
                            Owner notified
                          </div>
                        ) : (
                          <button
                            onClick={handleReportScanFailure}
                            disabled={reportingFailure}
                            className="w-full bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-xl font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <MessageCircle size={18} />
                            {reportingFailure ? 'Sending...' : 'Let Owner Know'}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {matches.length > 0 && (
              <div className="p-4 pb-24 border-t border-white/10">
                <button
                  onClick={() => setShowResults(false)}
                  className="w-full bg-white/10 hover:bg-white/20 text-white py-3 rounded-xl font-medium"
                >
                  Scan Again
                </button>
              </div>
            )}
          </div>
        )}

        {/* Scan Result Overlay - for test mode AND regular single-match scans */}
        {((testMode && (testResult || testVerifying)) || scanResult) && (
          <div
            className="absolute inset-0 bg-black/90 z-40 flex items-center justify-center p-6"
            onClick={() => {
              // Tap to skip and navigate immediately (only for regular scan result)
              if (scanResult) {
                const { objectId, objectName } = scanResult
                setScanResult(null)
                setCapturedImage(null)
                onNavigate('memory-gallery', { qrId: objectId, objectId, objectName })
              }
            }}
          >
            <div className="bg-gray-900 rounded-2xl max-w-sm w-full p-6 text-center border border-gray-700" onClick={e => e.stopPropagation()}>
              {/* Regular scan success (single match) */}
              {scanResult?.success ? (
                <>
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-500/20 flex items-center justify-center">
                    <Check className="w-8 h-8 text-green-400" />
                  </div>
                  <p className="text-white text-lg font-medium mb-2">{scanResult.message}</p>
                  <p className="text-gray-300 text-sm mb-4">"{scanResult.objectName}"</p>
                  {scanResult.confidence !== undefined && scanResult.threshold !== undefined && (
                    <div className="mb-4">
                      <ConfidenceBar
                        confidence={scanResult.confidence}
                        threshold={scanResult.threshold}
                      />
                    </div>
                  )}
                  <p className="text-gray-400 text-sm mt-4">Opening MemryBox...</p>
                  <p className="text-gray-500 text-xs mt-2">Tap anywhere to skip</p>
                </>
              ) : testVerifying ? (
                <>
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-orange-500/20 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-orange-400 animate-spin" />
                  </div>
                  <p className="text-white text-lg font-medium">Verifying detection...</p>
                </>
              ) : testResult?.success ? (
                <>
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-500/20 flex items-center justify-center">
                    <Check className="w-8 h-8 text-green-400" />
                  </div>
                  <p className="text-white text-lg font-medium mb-2">{testResult.message}</p>
                  {testResult.confidence !== undefined && testResult.threshold !== undefined && (
                    <div className="mb-4">
                      <ConfidenceBar
                        confidence={testResult.confidence}
                        threshold={testResult.threshold}
                      />
                    </div>
                  )}
                  <p className="text-gray-400 text-sm mt-4">Returning to MemryBox...</p>
                </>
              ) : (
                <>
                  {/* Header based on how close they were */}
                  <div className={`w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center ${
                    testResult?.percentageOfThreshold && testResult.percentageOfThreshold >= 80
                      ? 'bg-amber-500/20'
                      : 'bg-red-500/20'
                  }`}>
                    {testResult?.percentageOfThreshold && testResult.percentageOfThreshold >= 80 ? (
                      <span className="text-3xl">🎯</span>
                    ) : (
                      <X className="w-8 h-8 text-red-400" />
                    )}
                  </div>

                  <p className="text-white text-lg font-medium mb-2">
                    {verifyAttempts >= MAX_ATTEMPTS_BEFORE_REREGISTER
                      ? 'Having trouble?'
                      : testResult?.percentageOfThreshold && testResult.percentageOfThreshold >= 80
                        ? 'Almost there!'
                        : 'Not quite'
                    }
                  </p>

                  {/* Confidence Bar - show if we have confidence data */}
                  {testResult?.confidence !== undefined && testResult?.threshold !== undefined && (
                    <div className="mb-4">
                      <ConfidenceBar
                        confidence={testResult.confidence}
                        threshold={testResult.threshold}
                      />
                    </div>
                  )}

                  {/* Progressive tips based on attempt number */}
                  {verifyAttempts < MAX_ATTEMPTS_BEFORE_REREGISTER ? (
                    <div className="bg-gray-800/50 rounded-xl p-4 mb-4 text-left">
                      <p className="text-gray-400 text-xs font-medium mb-2 flex items-center gap-1">
                        <span>💡</span> Tips to improve:
                      </p>
                      <ul className="space-y-1.5">
                        {getVerificationTips(verifyAttempts, testResult?.confidence).map((tip, i) => (
                          <li key={i} className="text-gray-300 text-sm flex items-start gap-2">
                            <span className="text-gray-500">•</span>
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="bg-amber-900/30 border border-amber-500/30 rounded-xl p-4 mb-4 text-left">
                      <p className="text-amber-200 text-sm mb-2">
                        Your object may be difficult to recognize. This can happen when:
                      </p>
                      <ul className="space-y-1 text-amber-300/80 text-sm">
                        <li>• The object looks different than your photos</li>
                        <li>• Lighting has changed significantly</li>
                        <li>• The object is too plain or reflective</li>
                      </ul>
                    </div>
                  )}

                  {/* Attempt counter */}
                  <p className="text-gray-500 text-xs mb-4">
                    Attempt {verifyAttempts} of {MAX_ATTEMPTS_BEFORE_REREGISTER}
                  </p>

                  {/* Action buttons */}
                  <div className="space-y-2">
                    {verifyAttempts >= MAX_ATTEMPTS_BEFORE_REREGISTER && (
                      <button
                        onClick={() => {
                          // Navigate to re-registration flow
                          onNavigate('object-photo-capture', {
                            reregisterQrId: testQrId,
                            objectName: testObjectName
                          })
                        }}
                        className="w-full bg-amber-600 hover:bg-amber-700 text-white py-3 rounded-xl font-medium flex items-center justify-center gap-2"
                      >
                        <RefreshCw size={18} />
                        Take New Reference Photos
                      </button>
                    )}
                    <div className="flex gap-3">
                      <button
                        onClick={() => {
                          setTestResult(null)
                          setShowResults(false)
                        }}
                        className="flex-1 bg-orange-600 hover:bg-orange-700 text-white py-3 rounded-xl font-medium flex items-center justify-center gap-2"
                      >
                        <RotateCcw size={18} />
                        {verifyAttempts >= MAX_ATTEMPTS_BEFORE_REREGISTER ? 'Try One More Time' : 'Try Again'}
                      </button>
                      <button
                        onClick={() => onNavigate('memory-gallery', { qrId: testQrId })}
                        className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-xl font-medium"
                      >
                        Go Back
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Debug Panel - Real-time object detection results */}
        {debugMode && (
          <div className="absolute bottom-28 left-4 right-4 z-20 bg-black/80 backdrop-blur rounded-xl p-4 border border-red-500/50">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Bug className="text-red-400" size={18} />
                <span className="text-red-400 font-medium text-sm">Vision Debug</span>
              </div>
              <div className="flex items-center gap-2">
                {debugScanning && (
                  <div className="flex items-center gap-1 text-yellow-400 text-xs">
                    <Loader2 size={12} className="animate-spin" />
                    Scanning...
                  </div>
                )}
                <button
                  onClick={performDebugScan}
                  disabled={debugScanning}
                  className="bg-red-500/20 hover:bg-red-500/30 text-red-400 p-1.5 rounded-lg disabled:opacity-50"
                >
                  <Play size={14} />
                </button>
              </div>
            </div>

            {/* Threshold slider */}
            <div className="mb-3">
              <div className="flex justify-between text-xs text-gray-400 mb-1">
                <span>Threshold</span>
                <span>{Math.round(threshold * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={threshold * 100}
                onChange={(e) => setThreshold(Number(e.target.value) / 100)}
                className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-red-500"
              />
            </div>

            {/* Stats row */}
            <div className="flex gap-4 text-xs text-gray-400 mb-3">
              <span>Scans: {scanCount}</span>
              {lastScanDuration && <span>Last: {lastScanDuration}ms</span>}
              {lastScanTime && <span>At: {new Date(lastScanTime).toLocaleTimeString()}</span>}
            </div>

            {/* Results */}
            <div className="space-y-2 max-h-32 overflow-y-auto">
              {debugResults.length > 0 ? (
                debugResults.map((result, i) => (
                  <div
                    key={i}
                    className={`flex items-center justify-between p-2 rounded-lg text-sm ${
                      result.passedThreshold
                        ? 'bg-green-500/20 border border-green-500/30'
                        : 'bg-gray-700/50 border border-gray-600/30'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Square
                        size={12}
                        className={result.passedThreshold ? 'text-green-400' : 'text-gray-500'}
                        fill={result.passedThreshold ? 'currentColor' : 'none'}
                      />
                      <span className={result.passedThreshold ? 'text-green-300' : 'text-gray-400'}>
                        {result.objectName || result.objectId}
                      </span>
                    </div>
                    <span className={`font-mono ${
                      result.passedThreshold ? 'text-green-400' : 'text-gray-500'
                    }`}>
                      {(result.confidence * 100).toFixed(1)}%
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-gray-500 text-sm text-center py-2">
                  No objects detected yet
                </div>
              )}
            </div>
          </div>
        )}

        {/* Gift Received Modal - shown when recipient first opens a gift */}
        <GiftReceivedModal
          isOpen={showGiftModal}
          objectName={giftInfo?.objectName || ''}
          objectPhoto={giftInfo?.objectPhoto}
          giftFromName={giftInfo?.giftFromName}
          giftMessage={giftInfo?.giftMessage}
          expiresAt={giftInfo?.expiresAt}
          onOpen={handleOpenGift}
          onClose={() => setShowGiftModal(false)}
        />
      </div>
    </Layout>
  )
}
