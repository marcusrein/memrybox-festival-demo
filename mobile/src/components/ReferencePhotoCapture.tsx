import { useState, useRef, useCallback, useEffect } from 'react'
import { createPortal } from 'react-dom'
import Webcam from 'react-webcam'
import { Camera, RefreshCcw, Check, Trash2, ArrowRight, AlertCircle, Sparkles, Loader2, Info } from 'lucide-react'
import type { CapturedPhoto } from '../types'
import { api } from '../services/api'
import BackButton from './BackButton'

// Photo step configuration
const PHOTO_STEPS = [
  { step: 1, title: "Front View", instruction: "Position object facing camera" },
  { step: 2, title: "Left Side", instruction: "Rotate 45° to the left" },
  { step: 3, title: "Right Side", instruction: "Rotate 45° to the right" },
  { step: 4, title: "Top Angle", instruction: "Tilt to show top features" },
  { step: 5, title: "Detail Shot", instruction: "Capture unique markings" }
]

const MIN_IMAGE_WIDTH = 100
const MIN_IMAGE_HEIGHT = 100
const MIN_PHOTOS_REQUIRED = 5
const MAX_PHOTOS = 5

interface ReferencePhotoCaptureProps {
  onComplete: (photos: CapturedPhoto[]) => void
  onCancel: () => void
  isReregistration?: boolean
  onPhotosChange?: (info: { capturedCount: number; hasMinimumPhotos: boolean; photos: CapturedPhoto[] }) => void
  hideBottomButton?: boolean
  initialPhotos?: CapturedPhoto[]
}

export default function ReferencePhotoCapture({ onComplete, onCancel, isReregistration = false, onPhotosChange, hideBottomButton = false, initialPhotos }: ReferencePhotoCaptureProps) {
  const webcamRef = useRef<Webcam>(null)
  const [currentStep, setCurrentStep] = useState(1)
  // Initialize with any photos passed in (e.g., when navigating back from confirm screen)
  const [capturedPhotos, setCapturedPhotos] = useState<Map<number, CapturedPhoto>>(() => {
    if (initialPhotos && initialPhotos.length > 0) {
      const map = new Map<number, CapturedPhoto>()
      initialPhotos.forEach(photo => map.set(photo.step, photo))
      return map
    }
    return new Map()
  })
  const [isCapturing, setIsCapturing] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment')
  const [webcamReady, setWebcamReady] = useState(false) // Delay webcam mount to avoid race condition
  const [webcamError, setWebcamError] = useState<string | null>(null)
  const [processingError, setProcessingError] = useState<string | null>(null)
  const [showPreview, setShowPreview] = useState(false)
  const [previewPhoto, setPreviewPhoto] = useState<CapturedPhoto | null>(null)
  const [showCleanedPreview, setShowCleanedPreview] = useState(true)  // Toggle between original and cleaned
  const [bgRemovalEnabled, setBgRemovalEnabled] = useState(false)
  const [bgRemovalFailed, setBgRemovalFailed] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [showQualityTip, setShowQualityTip] = useState(true)

  // Hidden camera selector (triple-tap to reveal)
  const [showCameraSelector, setShowCameraSelector] = useState(false)
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null)
  const titleTapCountRef = useRef(0)
  const titleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentStepConfig = PHOTO_STEPS[currentStep - 1]
  const capturedCount = capturedPhotos.size
  const hasMinimumPhotos = capturedCount >= MIN_PHOTOS_REQUIRED
  const currentStepHasPhoto = capturedPhotos.has(currentStep)

  // Re-initialize photos if initialPhotos changes (e.g., navigating back from confirm screen)
  useEffect(() => {
    if (initialPhotos && initialPhotos.length > 0) {
      const map = new Map<number, CapturedPhoto>()
      initialPhotos.forEach(photo => map.set(photo.step, photo))
      setCapturedPhotos(map)
      // Jump to first step that doesn't have a photo, or last step if all have photos
      const firstEmpty = PHOTO_STEPS.find(s => !initialPhotos.find(p => p.step === s.step))?.step
      setCurrentStep(firstEmpty || MAX_PHOTOS)
    }
  }, [initialPhotos])

  // Report photo changes to parent
  useEffect(() => {
    if (onPhotosChange) {
      const photos = Array.from(capturedPhotos.values()).sort((a, b) => a.step - b.step)
      onPhotosChange({ capturedCount, hasMinimumPhotos, photos })
    }
  }, [capturedPhotos, capturedCount, hasMinimumPhotos, onPhotosChange])

  // Scroll to top on mount so user sees the instruction header
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // Enumerate available cameras and prepare webcam
  useEffect(() => {
    const enumerateCameras = async () => {
      try {
        console.log('[ReferencePhotoCapture] Requesting camera for enumeration...')
        // Request permission first to get device labels, then immediately release
        const stream = await navigator.mediaDevices.getUserMedia({ video: true })
        console.log('[ReferencePhotoCapture] Got enumeration stream, stopping tracks...')
        stream.getTracks().forEach(track => {
          console.log(`[ReferencePhotoCapture] Stopping enumeration track: ${track.kind} (${track.label})`)
          track.stop()
        })
        console.log('[ReferencePhotoCapture] Enumeration stream released')

        const devices = await navigator.mediaDevices.enumerateDevices()
        const cameras = devices.filter(d => d.kind === 'videoinput')
        console.log(`[ReferencePhotoCapture] Found ${cameras.length} cameras`)
        setAvailableCameras(cameras)

        // Brief delay to ensure browser fully releases the stream before Webcam tries to acquire
        console.log('[ReferencePhotoCapture] Waiting 100ms before enabling webcam...')
        setTimeout(() => {
          console.log('[ReferencePhotoCapture] Webcam ready!')
          setWebcamReady(true)
        }, 100)
      } catch (err) {
        console.warn('[ReferencePhotoCapture] Could not enumerate cameras:', err)
        // Still enable webcam even if enumeration fails
        setWebcamReady(true)
      }
    }
    enumerateCameras()
  }, [])

  // Cleanup camera stream on unmount
  useEffect(() => {
    console.log('[ReferencePhotoCapture] Component mounted')
    return () => {
      console.log('[ReferencePhotoCapture] Component unmounting, cleaning up camera...')
      if (webcamRef.current?.stream) {
        webcamRef.current.stream.getTracks().forEach(track => {
          console.log(`[ReferencePhotoCapture] Stopping webcam track: ${track.kind} (${track.label})`)
          track.stop()
        })
        console.log('[ReferencePhotoCapture] Webcam stream released')
      } else {
        console.log('[ReferencePhotoCapture] No webcam stream to cleanup')
      }
    }
  }, [])

  // Handle quality tip modal dismiss (defined before useEffect hooks that use it)
  const handleDismissQualityTip = useCallback(() => {
    setShowQualityTip(false)
  }, [])

  // Body scroll prevention when quality tip modal is open
  useEffect(() => {
    if (showQualityTip) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [showQualityTip])

  // Escape key handling for quality tip modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showQualityTip) {
        handleDismissQualityTip()
      }
    }
    if (showQualityTip) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [showQualityTip, handleDismissQualityTip])

  // Handle triple-tap on title to show camera selector
  const handleTitleTap = useCallback(() => {
    titleTapCountRef.current += 1

    if (titleTapTimerRef.current) {
      clearTimeout(titleTapTimerRef.current)
    }

    if (titleTapCountRef.current >= 3) {
      titleTapCountRef.current = 0
      setShowCameraSelector(true)
    } else {
      titleTapTimerRef.current = setTimeout(() => {
        titleTapCountRef.current = 0
      }, 500) // Reset after 500ms of no taps
    }
  }, [])

  // Handle camera selection
  const handleSelectCamera = useCallback((deviceId: string) => {
    setSelectedDeviceId(deviceId)
    setShowCameraSelector(false)
  }, [])

  // Check image dimensions
  const checkImageDimensions = useCallback((base64String: string): Promise<boolean> => {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        resolve(img.naturalWidth >= MIN_IMAGE_WIDTH && img.naturalHeight >= MIN_IMAGE_HEIGHT)
      }
      img.onerror = () => resolve(false)
      img.src = base64String
    })
  }, [])

  // Crop image to square (center crop, no stretching)
  // This prevents aspect ratio distortion when capturing from 16:9 video
  const cropToSquare = useCallback((base64Image: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        // Calculate square crop (center crop)
        const size = Math.min(img.naturalWidth, img.naturalHeight)
        const x = (img.naturalWidth - size) / 2
        const y = (img.naturalHeight - size) / 2

        // Create canvas and crop
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Could not get canvas context'))
          return
        }

        // Draw cropped region
        ctx.drawImage(img, x, y, size, size, 0, 0, size, size)

        // Return as JPEG base64 with max quality
        resolve(canvas.toDataURL('image/jpeg', 1.0))
      }
      img.onerror = () => reject(new Error('Failed to load image'))
      img.src = base64Image
    })
  }, [])

  // Handle webcam ready
  const handleUserMedia = useCallback(() => {
    setWebcamError(null)
  }, [])

  // Handle webcam error
  const handleUserMediaError = useCallback((err: unknown) => {
    console.error('Webcam error:', err)
    const message = err instanceof Error ? err.message : 'Could not access camera.'
    setWebcamError(`Camera Error: ${message}`)
  }, [])

  // Toggle camera facing mode
  const handleCameraSwitch = useCallback(() => {
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user')
  }, [])

  // Capture photo from webcam
  const handleCapture = useCallback(async () => {
    if (isCapturing || webcamError) return

    setIsCapturing(true)
    setProcessingError(null)

    try {
      // Capture at native resolution (no stretching from aspect ratio mismatch)
      const rawImage = webcamRef.current?.getScreenshot()

      if (!rawImage) {
        throw new Error('Could not capture image from webcam')
      }

      // Crop to square (center crop, no distortion)
      const imageSrc = await cropToSquare(rawImage)

      const dimensionsOk = await checkImageDimensions(imageSrc)
      if (!dimensionsOk) {
        throw new Error(`Image is too small (min ${MIN_IMAGE_WIDTH}x${MIN_IMAGE_HEIGHT}px)`)
      }

      // Create initial CapturedPhoto object
      const photo: CapturedPhoto = {
        file: new File(
          [await fetch(imageSrc).then(r => r.blob())],
          `reference_${currentStep}.jpg`,
          { type: 'image/jpeg' }
        ),
        preview: imageSrc,
        step: currentStep,
        timestamp: Date.now()
      }

      setIsCapturing(false)
      setIsProcessing(true)
      setBgRemovalFailed(false)

      // Process image for background removal and quality analysis
      try {
        const result = await api.processImage(imageSrc)
        if (result.success && result.data) {
          photo.cleanedPreview = result.data.cleaned
          photo.quality = result.data.quality
          photo.bgRemovalApplied = result.data.bgRemovalApplied
          setBgRemovalEnabled(result.data.bgRemovalEnabled)
          // Only show tip if BG removal was enabled but couldn't isolate the object
          // (not for API errors - that's a different issue)
          if (result.data.bgRemovalEnabled && !result.data.cleaned) {
            setBgRemovalFailed(true)
          }
        }
      } catch (processError) {
        console.warn('Background processing failed, using original:', processError)
        // Don't show background tip for API errors - it won't help
      }

      setIsProcessing(false)

      // Show preview for confirmation
      setPreviewPhoto(photo)
      setShowPreview(true)

    } catch (err) {
      console.error('Capture error:', err)
      const message = err instanceof Error ? err.message : 'Failed to capture image'
      setProcessingError(message)
      setIsCapturing(false)
      setIsProcessing(false)
    }
  }, [isCapturing, webcamError, currentStep, checkImageDimensions, cropToSquare])

  // Confirm the previewed photo
  const handleConfirmPhoto = useCallback(() => {
    if (!previewPhoto) return

    setCapturedPhotos(prev => {
      const newMap = new Map(prev)
      newMap.set(previewPhoto.step, previewPhoto)
      return newMap
    })

    setShowPreview(false)
    setPreviewPhoto(null)

    // Auto-advance to next step if not at the end
    if (currentStep < MAX_PHOTOS) {
      setCurrentStep(prev => prev + 1)
    }
  }, [previewPhoto, currentStep])

  // Retake the previewed photo
  const handleRetakePhoto = useCallback(() => {
    setShowPreview(false)
    setPreviewPhoto(null)
  }, [])

  // Delete a captured photo
  const handleDeletePhoto = useCallback((step: number) => {
    setCapturedPhotos(prev => {
      const newMap = new Map(prev)
      newMap.delete(step)
      return newMap
    })
  }, [])

  // Navigate between steps
  const goToStep = useCallback((step: number) => {
    if (step >= 1 && step <= MAX_PHOTOS) {
      setCurrentStep(step)
      setShowPreview(false)
      setPreviewPhoto(null)
    }
  }, [])

  // Complete the capture flow
  const handleComplete = useCallback(() => {
    if (!hasMinimumPhotos) return

    const photos = Array.from(capturedPhotos.values()).sort((a, b) => a.step - b.step)
    onComplete(photos)
  }, [hasMinimumPhotos, capturedPhotos, onComplete])

  // Get the image to display (cleaned or original)
  const getDisplayImage = (photo: CapturedPhoto | null): string | null => {
    if (!photo) return null
    if (showCleanedPreview && photo.cleanedPreview) {
      return photo.cleanedPreview
    }
    return photo.preview
  }

  return (
    <div className="flex flex-col h-full" style={{ minHeight: '100%', height: '100%' }}>
      {/* Create Mode Banner - Consistent with previous screens */}
      {!isReregistration && (
        <div className="bg-gradient-to-r from-violet-500 to-purple-600 text-white text-center py-2 px-4 text-sm font-medium flex items-center justify-center gap-2">
          <span className="text-base">🎁</span>
          Create Mode
        </div>
      )}
      {isReregistration && (
        <div className="bg-gradient-to-r from-violet-500 to-purple-600 text-white text-center py-2 px-4 text-sm font-medium flex items-center justify-center gap-2">
          <span className="text-base">📸</span>
          Retake MemryBox Photos
        </div>
      )}

      {/* Header with back button */}
      <div className="bg-warm-50">
        <div className="px-4 pt-3 pb-1">
          <BackButton onClick={onCancel} />
        </div>

        {/* Clear instruction - matches ObjectSetupMetadataScreen px-5 and mb-4 */}
        <div className="px-5">
          <div className="text-center mb-4">
            <h1
              className="text-xl font-bold text-warm-800 cursor-default select-none"
              onClick={handleTitleTap}
            >
              {currentStepConfig.title}
            </h1>
            <p className="text-sm text-warm-600">
              {currentStepConfig.instruction}
            </p>
          </div>
        </div>
      </div>

      {/* Camera / Preview Area */}
      <div className="flex-1 relative bg-black min-h-[300px]" style={{ minHeight: '40vh' }}>
        {showPreview && previewPhoto ? (
          // Preview mode - show captured photo with original/cleaned toggle
          <div className="absolute inset-0">
            <img
              src={getDisplayImage(previewPhoto) || previewPhoto.preview}
              alt={`Preview for step ${previewPhoto.step}`}
              className="w-full h-full object-contain"
            />

            {/* Background Removal Toggle (if available) */}
            {previewPhoto.cleanedPreview && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/70 backdrop-blur-sm rounded-full px-1 py-1 flex items-center gap-1">
                <button
                  onClick={() => setShowCleanedPreview(false)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                    !showCleanedPreview ? 'bg-white text-warm-800' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Original
                </button>
                <button
                  onClick={() => setShowCleanedPreview(true)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1 ${
                    showCleanedPreview ? 'bg-violet-500 text-white' : 'text-white/70 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  Cleaned
                </button>
              </div>
            )}

            {/* Quality Warnings */}
            {previewPhoto.quality && previewPhoto.quality.warnings.length > 0 && (
              <div className="absolute top-4 right-4 bg-amber-500/90 backdrop-blur-sm rounded-lg px-3 py-2 max-w-[200px]">
                <p className="text-white text-xs font-medium flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {previewPhoto.quality.warnings[0]}
                </p>
                {previewPhoto.quality.suggestions[0] && (
                  <p className="text-amber-100 text-xs mt-1">{previewPhoto.quality.suggestions[0]}</p>
                )}
              </div>
            )}

            {/* BG Removal Failed Tip */}
            {bgRemovalFailed && !previewPhoto.cleanedPreview && (
              <div className="absolute top-4 left-4 right-4 bg-warm-800/90 backdrop-blur-sm rounded-lg px-3 py-2">
                <p className="text-white text-xs font-medium">
                  Tip: Use a plain, high-contrast background for better results
                </p>
              </div>
            )}

            {/* Preview Actions */}
            <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-4">
              <button
                onClick={handleRetakePhoto}
                className="bg-white/90 hover:bg-white text-warm-800 px-6 py-3 rounded-2xl font-medium flex items-center gap-2 shadow-lg"
              >
                <RefreshCcw className="w-5 h-5" />
                Retake
              </button>
              <button
                onClick={handleConfirmPhoto}
                className="bg-violet-500 hover:bg-violet-600 text-white px-6 py-3 rounded-2xl font-medium flex items-center gap-2 shadow-lg"
              >
                <Check className="w-5 h-5" />
                Use Photo
              </button>
            </div>
          </div>
        ) : currentStepHasPhoto ? (
          // Show existing photo for this step
          <div className="absolute inset-0">
            <img
              src={getDisplayImage(capturedPhotos.get(currentStep)!) || capturedPhotos.get(currentStep)!.preview}
              alt={`Step ${currentStep}`}
              className="w-full h-full object-contain"
            />

            {/* Show cleaned/original toggle if available */}
            {capturedPhotos.get(currentStep)?.cleanedPreview && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/70 backdrop-blur-sm rounded-full px-1 py-1 flex items-center gap-1">
                <button
                  onClick={() => setShowCleanedPreview(false)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                    !showCleanedPreview ? 'bg-white text-warm-800' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Original
                </button>
                <button
                  onClick={() => setShowCleanedPreview(true)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1 ${
                    showCleanedPreview ? 'bg-violet-500 text-white' : 'text-white/70 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  Cleaned
                </button>
              </div>
            )}

            {/* Replace/Delete Actions */}
            <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-4">
              <button
                onClick={() => handleDeletePhoto(currentStep)}
                className="bg-red-500/90 hover:bg-red-600 text-white px-4 py-3 rounded-2xl font-medium flex items-center gap-2 shadow-lg"
              >
                <Trash2 className="w-5 h-5" />
                Delete
              </button>
              <button
                onClick={() => {
                  handleDeletePhoto(currentStep)
                }}
                className="bg-white/90 hover:bg-white text-gray-800 px-4 py-3 rounded-2xl font-medium flex items-center gap-2 shadow-lg"
              >
                <RefreshCcw className="w-5 h-5" />
                Retake
              </button>
            </div>
          </div>
        ) : webcamError ? (
          // Webcam error state
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-6">
            <AlertCircle className="w-12 h-12 mb-4 text-red-400" />
            <p className="text-center text-lg font-medium mb-2">Camera Error</p>
            <p className="text-center text-sm text-gray-300 mb-4">{webcamError}</p>
            <button
              onClick={() => window.location.reload()}
              className="bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-lg"
            >
              Reload Page
            </button>
          </div>
        ) : !webcamReady ? (
          // Waiting for camera to be ready
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-6">
            <Loader2 className="w-10 h-10 mb-4 text-violet-400 animate-spin" />
            <p className="text-center text-sm text-gray-300">Preparing camera...</p>
          </div>
        ) : (
          // Live webcam view
          <div className="absolute inset-0 overflow-hidden">
            <Webcam
              ref={webcamRef}
              audio={false}
              screenshotFormat="image/jpeg"
              screenshotQuality={1}
              className="absolute inset-0 w-full h-full object-cover"
              videoConstraints={selectedDeviceId ? {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                deviceId: { exact: selectedDeviceId }
              } : {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: facingMode
              }}
              mirrored={facingMode === 'user' && !selectedDeviceId}
              onUserMedia={handleUserMedia}
              onUserMediaError={handleUserMediaError}
            />

            {/* Camera switch button */}
            <button
              onClick={handleCameraSwitch}
              className="absolute top-4 left-4 z-10 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full transition-colors"
            >
              <RefreshCcw className="w-5 h-5" />
            </button>

            {/* BG Removal indicator */}
            {bgRemovalEnabled && (
              <div className="absolute top-4 right-4 z-10 bg-violet-500/80 backdrop-blur-sm text-white text-xs px-3 py-1.5 rounded-full flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                AI Background Removal
              </div>
            )}

            {/* Capture button */}
            <div className="absolute bottom-6 left-0 right-0 z-10 flex justify-center">
              <button
                onClick={handleCapture}
                disabled={isCapturing || isProcessing}
                className="w-20 h-20 bg-white rounded-full flex items-center justify-center shadow-xl border-4 border-violet-500 active:scale-95 transition-transform disabled:opacity-50"
              >
                {isCapturing || isProcessing ? (
                  <Loader2 className="w-8 h-8 text-violet-600 animate-spin" />
                ) : (
                  <Camera className="w-8 h-8 text-violet-600" />
                )}
              </button>
            </div>

            {/* Processing indicator - text only, spinner is in capture button */}
            {isProcessing && (
              <div className="absolute bottom-28 left-0 right-0 z-10 flex justify-center">
                <div className="bg-black/70 backdrop-blur-sm text-white text-sm px-4 py-2 rounded-full">
                  Processing image...
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Processing Error */}
      {processingError && (
        <div className="px-4 py-2 bg-red-100 border-t border-red-200">
          <p className="text-red-700 text-sm text-center">{processingError}</p>
        </div>
      )}

      {/* Thumbnail Gallery - Compact */}
      <div className="bg-warm-50 px-5 py-1.5 border-t border-warm-200">
        <div className="flex gap-1 justify-center">
          {PHOTO_STEPS.map(({ step }) => {
            const photo = capturedPhotos.get(step)
            const isActive = step === currentStep
            return (
              <button
                key={step}
                onClick={() => goToStep(step)}
                className={`flex-shrink-0 w-9 h-9 rounded-md overflow-hidden border-2 transition-all relative ${
                  isActive ? 'border-violet-500 ring-1 ring-violet-200' : 'border-warm-200'
                }`}
              >
                {photo ? (
                  <>
                    <img
                      src={showCleanedPreview && photo.cleanedPreview ? photo.cleanedPreview : photo.preview}
                      alt={`Step ${step}`}
                      className="w-full h-full object-cover"
                    />
                    {photo.bgRemovalApplied && (
                      <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-violet-500 rounded-full flex items-center justify-center">
                        <Sparkles className="w-1.5 h-1.5 text-white" />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full bg-warm-100 flex items-center justify-center">
                    <span className="text-warm-400 text-[10px] font-medium">{step}</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Fixed bottom button - consistent with other screens */}
      {!hideBottomButton && (
        <div className="relative z-10 px-5 py-4 bg-white border-t border-warm-100">
          {/* Prominent help button above main button */}
          <button
            onClick={() => setShowHelp(true)}
            className="w-full mb-3 py-3.5 flex items-center justify-center gap-2.5 bg-violet-500 text-white hover:bg-violet-600 rounded-xl transition-all font-semibold shadow-md active:scale-[0.98]"
          >
            <Info className="w-5 h-5" />
            Why 5 Photos?
          </button>

          <button
            onClick={handleComplete}
            disabled={!hasMinimumPhotos}
            className={`w-full py-3.5 px-6 rounded-xl font-semibold flex items-center justify-center gap-2.5 transition-all ${
              hasMinimumPhotos
                ? 'bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 active:from-violet-700 active:to-purple-800 text-white shadow-btn active:scale-[0.98]'
                : 'bg-warm-200 text-warm-400 cursor-not-allowed'
            }`}
          >
            {hasMinimumPhotos ? 'Continue' : `Capture ${5 - capturedCount} more photo${5 - capturedCount > 1 ? 's' : ''}`}
            {hasMinimumPhotos && <ArrowRight className="w-5 h-5" />}
          </button>
        </div>
      )}

      {/* Help Modal - Using new quality tip design with Portal */}
      {showHelp && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 bg-black/60 backdrop-blur-sm"
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}
          onClick={() => setShowHelp(false)}
        >
          <div
            className="bg-warm-50 rounded-xl max-w-[340px] w-full shadow-xl overflow-hidden relative"
            onClick={e => e.stopPropagation()}
          >
            {/* Icon header - compact */}
            <div className="pt-4 pb-1 flex justify-center">
              <div className="w-12 h-12 bg-violet-100 rounded-full flex items-center justify-center">
                <Camera className="w-6 h-6 text-violet-600" />
              </div>
            </div>

            {/* Title - compact */}
            <div className="px-4 pb-2 text-center">
              <h2 className="text-lg font-bold text-warm-900 leading-tight">
                MemryBox Requires Five High Quality Photos
              </h2>
            </div>

            {/* Description - compact */}
            <div className="px-4 pb-3 text-center">
              <p className="text-warm-700 text-xs leading-snug">
                These photos turn your object into a MemryBox!
              </p>
            </div>

            {/* Checklist - compact pills */}
            <div className="px-4 pb-3">
              <div className="flex flex-wrap gap-1.5 justify-center">
                <div className="inline-flex items-center gap-1.5 bg-green-50 border border-green-200 rounded-full px-3 py-1.5">
                  <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  <span className="text-green-800 text-xs font-medium">Good lighting</span>
                </div>
                <div className="inline-flex items-center gap-1.5 bg-green-50 border border-green-200 rounded-full px-3 py-1.5">
                  <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  <span className="text-green-800 text-xs font-medium">Fill the frame</span>
                </div>
                <div className="inline-flex items-center gap-1.5 bg-green-50 border border-green-200 rounded-full px-3 py-1.5">
                  <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  <span className="text-green-800 text-xs font-medium">Plain background</span>
                </div>
              </div>
            </div>

            {/* Processing time notice - compact */}
            <div className="px-4 pb-3">
              <div className="bg-violet-50 border border-violet-100 rounded-lg p-2">
                <p className="text-violet-800 text-[11px] font-medium text-center">
                  Photos take 30-60min to process
                </p>
              </div>
            </div>

            {/* Footer with CTA - compact */}
            <div className="px-4 pt-0 pb-4">
              <button
                onClick={() => setShowHelp(false)}
                className="w-full text-white py-3 px-4 rounded-xl font-semibold flex items-center justify-center gap-2 shadow-medium transition-all duration-200 transform active:scale-98 bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700"
              >
                Got it
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Camera Selector Modal (hidden feature - triple-tap title to reveal) */}
      {showCameraSelector && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setShowCameraSelector(false)}
        >
          <div
            className="bg-white rounded-2xl p-5 max-w-sm w-full shadow-xl"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="font-bold text-lg text-warm-800 mb-3 flex items-center gap-2">
              <Camera className="w-5 h-5" />
              Select Camera
            </h3>
            {availableCameras.length === 0 ? (
              <p className="text-warm-600 text-sm mb-4">No cameras found.</p>
            ) : (
              <div className="space-y-2 mb-4">
                {availableCameras.map((camera, index) => (
                  <button
                    key={camera.deviceId}
                    onClick={() => handleSelectCamera(camera.deviceId)}
                    className={`w-full text-left px-4 py-3 rounded-xl border-2 transition-all flex items-center justify-between ${
                      selectedDeviceId === camera.deviceId
                        ? 'border-violet-500 bg-violet-50'
                        : 'border-warm-200 hover:border-warm-300 hover:bg-warm-50'
                    }`}
                  >
                    <span className="text-sm text-warm-800 truncate">
                      {camera.label || `Camera ${index + 1}`}
                    </span>
                    {selectedDeviceId === camera.deviceId && (
                      <Check className="w-4 h-4 text-violet-600 flex-shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={() => {
                setSelectedDeviceId(null)
                setShowCameraSelector(false)
              }}
              className="w-full py-2.5 bg-warm-100 hover:bg-warm-200 text-warm-700 rounded-xl font-medium transition-colors text-sm"
            >
              Use Default (Auto)
            </button>
          </div>
        </div>
      )}

      {/* Quality Tip Modal - Rendered at document root via Portal */}
      {showQualityTip && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 bg-black/60 backdrop-blur-sm"
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}
          onClick={handleDismissQualityTip}
        >
          <div
            className="bg-warm-50 rounded-xl max-w-[340px] w-full shadow-xl overflow-hidden relative"
            onClick={e => e.stopPropagation()}
          >
            {/* Icon header - compact */}
            <div className="pt-4 pb-1 flex justify-center">
              <div className="w-12 h-12 bg-violet-100 rounded-full flex items-center justify-center">
                <Camera className="w-6 h-6 text-violet-600" />
              </div>
            </div>

            {/* Title - compact */}
            <div className="px-4 pb-2 text-center">
              <h2 className="text-lg font-bold text-warm-900 leading-tight">
                MemryBox Requires Five High Quality Photos
              </h2>
            </div>

            {/* Description - compact */}
            <div className="px-4 pb-3 text-center">
              <p className="text-warm-700 text-xs leading-snug">
                These photos turn your object into a MemryBox!
              </p>
            </div>

            {/* Checklist - compact pills */}
            <div className="px-4 pb-3">
              <div className="flex flex-wrap gap-1.5 justify-center">
                <div className="inline-flex items-center gap-1.5 bg-green-50 border border-green-200 rounded-full px-3 py-1.5">
                  <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  <span className="text-green-800 text-xs font-medium">Good lighting</span>
                </div>
                <div className="inline-flex items-center gap-1.5 bg-green-50 border border-green-200 rounded-full px-3 py-1.5">
                  <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  <span className="text-green-800 text-xs font-medium">Fill the frame</span>
                </div>
                <div className="inline-flex items-center gap-1.5 bg-green-50 border border-green-200 rounded-full px-3 py-1.5">
                  <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  <span className="text-green-800 text-xs font-medium">Plain background</span>
                </div>
              </div>
            </div>

            {/* Processing time notice - compact */}
            <div className="px-4 pb-3">
              <div className="bg-violet-50 border border-violet-100 rounded-lg p-2">
                <p className="text-violet-800 text-[11px] font-medium text-center">
                  Photos take 30-60min to process
                </p>
              </div>
            </div>

            {/* Footer with CTA - compact */}
            <div className="px-4 pt-0 pb-4">
              <button
                onClick={handleDismissQualityTip}
                className="w-full text-white py-3 px-4 rounded-xl font-semibold flex items-center justify-center gap-2 shadow-medium transition-all duration-200 transform active:scale-98 bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700"
              >
                Start Photos
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
