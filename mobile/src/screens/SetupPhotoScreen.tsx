import { useState, useRef, useEffect } from 'react'
import type { Screen, CameraCapture } from '../types'

interface SetupPhotoScreenProps {
  qrId: string
  qrData: string
  objectName: string
  description?: string
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

export default function SetupPhotoScreen({ qrId, qrData, objectName, description, onNavigate }: SetupPhotoScreenProps) {
  const [capturedPhoto, setCapturedPhoto] = useState<CameraCapture | null>(null)
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null)
  const [showingCamera, setShowingCamera] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Cleanup camera stream when component unmounts
  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => {
          track.stop()
        })
      }
    }
  }, [cameraStream])

  const handleOpenCamera = async () => {
    try {
      setIsLoading(true)
      setError(null)

      // Check if camera permissions are available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera not supported on this device')
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment', // Use back camera on mobile
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      })

      setCameraStream(stream)
      setShowingCamera(true)

      // Wait for React to render the video element
      await new Promise(resolve => setTimeout(resolve, 100))

      // Set up video element
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.muted = true
        videoRef.current.playsInline = true

        // Start playing video
        try {
          const playPromise = videoRef.current.play()
          if (playPromise !== undefined) {
            await playPromise
          }
        } catch (playError) {
          console.error('Camera video play failed:', playError)
          throw new Error('Failed to start video preview')
        }
      } else {
        throw new Error('Video element not found')
      }

    } catch (err: any) {
      // Provide specific error messages
      let errorMessage = 'Unable to access camera. Please try uploading a photo instead.'

      if (err.name === 'NotAllowedError') {
        errorMessage = 'Camera permission denied. Please allow camera access and try again.'
      } else if (err.name === 'NotFoundError') {
        errorMessage = 'No camera found. Please try uploading a photo instead.'
      } else if (err.name === 'NotSupportedError') {
        errorMessage = 'Camera not supported on this device. Please upload a photo instead.'
      }

      setError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  const handleCapturePhoto = async () => {
    if (!cameraStream || !videoRef.current) {
      setError('Camera not ready. Please try again.')
      return
    }

    try {
      setIsCapturing(true)
      setError(null)

      const video = videoRef.current

      // Ensure video is ready
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        throw new Error('Video not ready for capture')
      }

      // Create canvas and capture frame
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')!

      // Draw the video frame to canvas
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

      // Convert to blob
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', 0.8)
      })

      if (!blob) {
        throw new Error('Failed to capture image')
      }

      const file = new File([blob], 'object-photo.jpg', { type: 'image/jpeg' })
      const preview = canvas.toDataURL('image/jpeg', 0.8)

      setCapturedPhoto({
        file,
        preview
      })

      // Stop camera stream after successful capture
      handleCloseCamera()

    } catch (err: any) {
      setError('Failed to capture photo. Please try again.')
    } finally {
      setIsCapturing(false)
    }
  }

  const handleCloseCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => {
        track.stop()
      })
      setCameraStream(null)
    }
    setShowingCamera(false)
  }

  const handleRetakePhoto = () => {
    setCapturedPhoto(null)
    setError(null)
    // Don't automatically open camera, let user choose again
  }

  const handleUploadPhoto = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = (e) => {
        setCapturedPhoto({
          file,
          preview: e.target?.result as string
        })
      }
      reader.readAsDataURL(file)
    }
  }

  const handleContinue = async () => {
    setIsLoading(true)

    // Navigate to confirmation screen with all collected data
    onNavigate('setup-confirm', {
      qrId,
      qrData,
      objectName,
      description,
      objectPhoto: capturedPhoto?.preview // Base64 encoded photo
    })
  }

  const handleSkipPhoto = () => {
    // Continue without photo
    onNavigate('setup-confirm', {
      qrId,
      qrData,
      objectName,
      description
    })
  }

  const handleGoBack = () => {
    onNavigate('setup-metadata', { qrId, qrData })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100">
      {/* Header */}
      <div className="flex items-center justify-between p-4">
        <button
          onClick={handleGoBack}
          className="bg-white/80 backdrop-blur text-warm-800 p-2 rounded-lg hover:bg-white/90 transition-colors shadow-medium"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="text-center">
          <p className="text-sm text-warm-600 font-medium">Step 2 of 3</p>
          <p className="text-xs text-warm-500">Add Photo</p>
        </div>

        <div className="w-10" />
      </div>

      {/* Progress Bar */}
      <div className="px-6 mb-8">
        <div className="w-full bg-white/40 rounded-full h-2">
          <div className="bg-gradient-to-r from-orange-400 to-orange-500 h-2 rounded-full" style={{ width: '66%' }}></div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-6 pb-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold mb-2 text-warm-700 drop-shadow-sm">Add a photo (optional)</h1>
          <p className="text-warm-600">Take a photo of "{objectName}" to help identify it later.</p>
        </div>

        {/* Photo Section */}
        <div className="mb-8">
          {capturedPhoto ? (
            /* Photo Preview */
            <div className="space-y-4">
              <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-elevated">
                <img
                  src={capturedPhoto.preview}
                  alt="Captured object"
                  className="w-full h-64 object-cover rounded-xl"
                />
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={handleRetakePhoto}
                  className="flex-1 bg-white/90 hover:bg-white text-warm-800 px-4 py-3 rounded-2xl font-medium transition-colors shadow-medium backdrop-blur-sm border border-white/50"
                >
                  Retake Photo
                </button>
                <button
                  onClick={handleUploadPhoto}
                  className="flex-1 bg-white/90 hover:bg-white text-warm-800 px-4 py-3 rounded-2xl font-medium transition-colors shadow-medium backdrop-blur-sm border border-white/50"
                >
                  Choose Different
                </button>
              </div>
            </div>
          ) : showingCamera ? (
            /* Camera Preview */
            <div className="space-y-4">
              <div className="bg-black rounded-2xl overflow-hidden relative shadow-elevated">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-64 object-cover"
                  style={{ minHeight: '256px' }}
                />
                {!cameraStream && (
                  <div className="absolute inset-0 flex items-center justify-center text-white">
                    <div className="text-center">
                      <div className="animate-spin w-8 h-8 border-2 border-white border-t-transparent rounded-full mx-auto mb-2"></div>
                      <p>Loading camera...</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={handleCloseCamera}
                  className="flex-1 bg-white/90 hover:bg-white text-warm-800 px-4 py-3 rounded-2xl font-medium transition-colors shadow-medium backdrop-blur-sm border border-white/50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCapturePhoto}
                  disabled={isCapturing}
                  className="flex-1 bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 disabled:opacity-50 text-white px-4 py-3 rounded-2xl font-medium transition-colors shadow-elevated"
                >
                  {isCapturing ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                      Capturing...
                    </div>
                  ) : (
                    <>
                      <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Capture
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* Photo Capture Options */
            <div className="space-y-4">
              {/* Camera Placeholder */}
              <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-8 border-2 border-dashed border-white/50 shadow-elevated">
                <div className="text-center">
                  <div className="w-16 h-16 bg-warm-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-warm-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <p className="text-lg font-medium mb-2 text-warm-700">No photo taken yet</p>
                  <p className="text-sm text-warm-600">Take a photo or upload from your device</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3">
                <button
                  onClick={handleOpenCamera}
                  disabled={isLoading}
                  className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 disabled:opacity-50 text-white px-6 py-4 rounded-2xl font-semibold transition-all transform hover:scale-105 active:scale-95 shadow-elevated"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                      Opening Camera...
                    </div>
                  ) : (
                    <>
                      <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      </svg>
                      {error ? 'Try Camera Again' : 'Take Photo'}
                    </>
                  )}
                </button>

                <button
                  onClick={handleUploadPhoto}
                  className="w-full bg-white/90 hover:bg-white text-warm-800 px-6 py-3 rounded-2xl font-medium transition-colors shadow-medium backdrop-blur-sm border border-white/50"
                >
                  <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  Upload from Device
                </button>
              </div>
            </div>
          )}

          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Error Message */}
          {error && (
            <div className="mt-4 bg-red-100/90 border border-red-400/50 rounded-2xl p-3 backdrop-blur-sm">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}
        </div>

        {/* Navigation Buttons */}
        <div className="space-y-3">
          <button
            onClick={handleContinue}
            disabled={isLoading}
            className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 disabled:opacity-50 text-white px-6 py-4 rounded-2xl font-semibold transition-all transform hover:scale-105 active:scale-95 shadow-elevated"
          >
            {isLoading ? (
              <div className="flex items-center justify-center">
                <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                Processing...
              </div>
            ) : (
              'Continue to Review'
            )}
          </button>

          <button
            onClick={handleSkipPhoto}
            className="w-full bg-white/90 hover:bg-white text-warm-800 px-6 py-3 rounded-2xl font-medium transition-colors shadow-medium backdrop-blur-sm border border-white/50"
          >
            Skip Photo
          </button>
        </div>

        {/* Help Text */}
        <div className="mt-6 text-xs text-warm-600 text-center">
          <p>Photos help you and others identify the physical object associated with this MemryBox.</p>
        </div>
      </div>
    </div>
  )
}