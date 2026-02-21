import { useRef, useCallback, useState, useEffect } from 'react'
import Webcam from 'react-webcam'
import { detectObjects, captureWebcamImage, ObjectMatch } from '../utils/objectDetection'

// Test photos available in development mode
const TEST_PHOTOS = [
  { name: 'Front View', path: '/testphotos/images-front.jpeg' },
  { name: 'Side View', path: '/testphotos/images-side1.jpeg' },
  { name: 'Behind View', path: '/testphotos/images-behind.jpeg' },
  { name: 'Close Up', path: '/testphotos/images-close.jpeg' },
  { name: 'Statue Side', path: '/testphotos/statue-liberty-side-view-space-inscription-259099883.jpeg' }
]

interface ObjectScannerProps {
  onMatchesFound: (matches: ObjectMatch[]) => void
  onError?: (error: string) => void
  threshold?: number
  isActive?: boolean
}

export default function ObjectScanner({
  onMatchesFound,
  onError,
  threshold = 0.5,
  isActive = true
}: ObjectScannerProps) {
  const webcamRef = useRef<Webcam>(null)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [lastScanTime, setLastScanTime] = useState<number>(0)
  const [secondsSinceLastScan, setSecondsSinceLastScan] = useState<number>(0)

  // Update seconds since last scan every second (instead of on every render)
  useEffect(() => {
    if (lastScanTime <= 0) return
    const interval = setInterval(() => {
      setSecondsSinceLastScan(Math.floor((Date.now() - lastScanTime) / 1000))
    }, 1000)
    return () => clearInterval(interval)
  }, [lastScanTime])

  // Test photo mode (dev only)
  const [useTestPhotos, setUseTestPhotos] = useState(false)
  const [selectedTestPhoto, setSelectedTestPhoto] = useState<string | null>(null)

  // Convert image URL to base64
  const urlToBase64 = async (url: string): Promise<string> => {
    const response = await fetch(url)
    const blob = await response.blob()
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => {
        const base64 = reader.result as string
        // Remove data URL prefix for API
        const base64Data = base64.split(',')[1]
        resolve(base64Data)
      }
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  }

  // Process frame and detect objects
  const processFrame = useCallback(async () => {
    if (isProcessing || !isActive) {
      return
    }

    try {
      setIsProcessing(true)

      let imageBase64: string | null = null

      if (useTestPhotos && selectedTestPhoto) {
        // Use selected test photo
        imageBase64 = await urlToBase64(selectedTestPhoto)
      } else if (!useTestPhotos) {
        // Capture image from webcam
        imageBase64 = captureWebcamImage(webcamRef)
      }

      if (!imageBase64) {
        return
      }

      // Call detection API
      const results = await detectObjects(imageBase64, threshold)

      // Update last scan time
      setLastScanTime(Date.now())

      // Notify parent component of results
      onMatchesFound(results.matches)

    } catch (error: any) {
      console.error('❌ Object detection error:', error)
      if (onError) {
        onError(error.message || 'Failed to detect objects')
      }
    } finally {
      setIsProcessing(false)
    }
  }, [isProcessing, threshold, onMatchesFound, onError, isActive, useTestPhotos, selectedTestPhoto])

  // Set up interval for continuous scanning
  useEffect(() => {
    if (!isActive) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
      return
    }

    if (cameraError) {
      return
    }

    // Clear existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
    }

    // Start new interval - scan every 2 seconds
    intervalRef.current = setInterval(() => {
      processFrame()
    }, 2000)

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
    }
  }, [processFrame, cameraError, isActive])

  const handleUserMedia = (_stream: MediaStream) => {
    setCameraError(null)
  }

  const handleUserMediaError = (error: string | DOMException) => {
    console.error('❌ Webcam error:', error)
    const errorMessage = typeof error === 'string' ? error : error.message
    setCameraError(errorMessage)
    if (onError) {
      onError(`Camera access failed: ${errorMessage}`)
    }
  }

  if (cameraError) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-900">
        <div className="text-center text-white p-6">
          <div className="text-6xl mb-4">📸</div>
          <h2 className="text-xl font-semibold mb-2">Camera Access Required</h2>
          <p className="text-gray-300 mb-4">{cameraError}</p>
          <button
            onClick={() => window.location.reload()}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-lg font-medium"
          >
            Try Again
          </button>
        </div>
      </div>
    )
  }

  // Scan test photo manually
  const handleScanTestPhoto = () => {
    if (selectedTestPhoto) {
      processFrame()
    }
  }

  // Simple test photo mode - completely separate UI
  if (useTestPhotos) {
    return (
      <div className="flex-1 flex flex-col bg-gray-900">
        {/* Toggle back to camera */}
        <div className="p-4 flex justify-end">
          <button
            onClick={() => setUseTestPhotos(false)}
            className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            Back to Camera
          </button>
        </div>

        {/* Photo preview */}
        <div className="flex-1 flex items-center justify-center p-4">
          {selectedTestPhoto ? (
            <img
              src={selectedTestPhoto}
              alt="Test"
              className="max-w-full max-h-64 object-contain rounded-lg"
            />
          ) : (
            <p className="text-gray-400">Select a photo below</p>
          )}
        </div>

        {/* Photo selector */}
        <div className="p-4 bg-gray-800">
          <p className="text-white text-sm mb-3 text-center">Select Test Photo:</p>
          <div className="flex gap-2 justify-center flex-wrap mb-4">
            {TEST_PHOTOS.map((photo) => (
              <button
                key={photo.path}
                onClick={() => setSelectedTestPhoto(photo.path)}
                className={`w-12 h-12 rounded-lg overflow-hidden border-2 ${
                  selectedTestPhoto === photo.path
                    ? 'border-emerald-500'
                    : 'border-gray-600'
                }`}
              >
                <img src={photo.path} alt={photo.name} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>

          {/* Scan button */}
          <button
            onClick={handleScanTestPhoto}
            disabled={isProcessing || !selectedTestPhoto}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-600 text-white py-3 rounded-lg font-medium"
          >
            {isProcessing ? 'Scanning...' : 'Scan This Photo'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex-1 bg-black">
      {/* Dev mode toggle - only in development */}
      {import.meta.env.DEV && (
        <div className="absolute top-16 right-4 z-30">
          <button
            onClick={() => {
              setUseTestPhotos(true)
              setSelectedTestPhoto(TEST_PHOTOS[0].path)
            }}
            className="bg-amber-500 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            Test Photos
          </button>
        </div>
      )}

      {/* Live Webcam */}
      <Webcam
            ref={webcamRef}
            audio={false}
            screenshotFormat="image/jpeg"
            videoConstraints={{
              facingMode: 'environment',
              width: { ideal: 1280 },
              height: { ideal: 720 }
            }}
            onUserMedia={handleUserMedia}
            onUserMediaError={handleUserMediaError}
            className="w-full h-full object-cover"
          />

      {/* Instructions */}
      <div className="absolute bottom-6 left-4 right-4 z-10">
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 shadow-xl">
          <p className="text-gray-800 text-center font-semibold">
            Point camera at object
          </p>
          <p className="text-gray-600 text-sm text-center mt-1">
            Scanning automatically every 2 seconds
          </p>
        </div>
      </div>

      {/* Scanning indicator */}
      {isProcessing && (
        <div className="absolute top-4 left-4 right-4 z-10">
          <div className="bg-emerald-600/90 backdrop-blur text-white px-4 py-2 rounded-xl flex items-center justify-center">
            <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
            <span className="font-medium">Scanning for objects...</span>
          </div>
        </div>
      )}

      {/* Scan stats */}
      {lastScanTime > 0 && !isProcessing && !useTestPhotos && (
        <div className="absolute top-4 left-4 right-4 z-10">
          <div className="bg-gray-800/80 backdrop-blur text-white px-4 py-2 rounded-xl text-center text-sm">
            Last scanned {secondsSinceLastScan}s ago
          </div>
        </div>
      )}
    </div>
  )
}
