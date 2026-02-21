import { useState, useRef, useEffect } from 'react'
import { Mic, Square, AlertCircle } from 'lucide-react'

interface NarrationAudioRecorderProps {
  isRecording: boolean
  onRecordingStart: () => void
  onRecordingStop: (audioFile: File, duration: number) => void
  onError: (error: string) => void
  maxDuration?: number // seconds
}

export default function NarrationAudioRecorder({
  isRecording,
  onRecordingStart,
  onRecordingStop,
  onError,
  maxDuration = 300 // 5 minutes
}: NarrationAudioRecorderProps) {
  const [duration, setDuration] = useState(0)
  const [permissionDenied, setPermissionDenied] = useState(false)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const durationRef = useRef<number>(0) // Track actual duration for callback

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
      }
    }
  }, [])

  // Check browser support
  const isSupported = typeof MediaRecorder !== 'undefined' && navigator.mediaDevices?.getUserMedia

  // Get supported MIME type
  const getSupportedMimeType = (): string => {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
      'audio/ogg'
    ]
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type
      }
    }
    return 'audio/webm'
  }

  const startRecording = async () => {
    try {
      console.log('🎤 [NarrationAudio] Requesting microphone permission...')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      console.log('✅ [NarrationAudio] Microphone access granted')

      const mimeType = getSupportedMimeType()
      console.log('🎙️ [NarrationAudio] Starting recording with MIME type:', mimeType)

      const mediaRecorder = new MediaRecorder(stream, { mimeType })

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data)
        }
      }

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType })
        const finalDuration = durationRef.current // Use ref for accurate duration
        console.log('✅ [NarrationAudio] Recording stopped, blob size:', blob.size)
        console.log('⏱️  [NarrationAudio] Final duration:', finalDuration, 'seconds')

        // Determine extension based on MIME type
        const extension = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm'
        const audioFile = new File([blob], `narration_${Date.now()}.${extension}`, {
          type: mimeType
        })

        // Stop stream
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop())
          console.log('🛑 [NarrationAudio] Microphone stream stopped')
        }

        onRecordingStop(audioFile, finalDuration)
      }

      mediaRecorder.onerror = (e) => {
        console.error('❌ [NarrationAudio] MediaRecorder error:', e)
        onError('Recording failed. Please try again.')
      }

      mediaRecorderRef.current = mediaRecorder
      chunksRef.current = []

      // Start recording
      mediaRecorder.start(1000)
      setDuration(0)
      durationRef.current = 0 // Reset duration ref
      console.log('▶️  [NarrationAudio] MediaRecorder started')

      // Start duration timer
      timerRef.current = window.setInterval(() => {
        setDuration(d => {
          const newDuration = d + 1
          durationRef.current = newDuration // Keep ref in sync

          if (newDuration >= maxDuration) {
            stopRecording()
            return maxDuration
          }
          return newDuration
        })
      }, 1000)

      onRecordingStart()
    } catch (err: any) {
      console.error('❌ [NarrationAudio] Failed to start recording:', err)
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setPermissionDenied(true)
        onError('Microphone access denied. Please enable microphone permission.')
      } else {
        onError('Failed to access microphone. Please try again.')
      }
    }
  }

  const stopRecording = () => {
    console.log('⏹️  [NarrationAudio] Stopping recording...')
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  // Format duration as MM:SS
  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  // Calculate progress percentage for timer ring
  const progressPercent = (duration / maxDuration) * 100

  if (!isSupported) {
    return (
      <div className="p-6 text-center">
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8 text-red-500" />
        </div>
        <h3 className="text-lg font-semibold text-warm-800 mb-2">Recording Not Supported</h3>
        <p className="text-warm-600 text-sm">
          Your browser doesn't support audio recording. Please use Chrome, Firefox, or Safari.
        </p>
      </div>
    )
  }

  if (permissionDenied) {
    return (
      <div className="p-6 text-center">
        <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Mic className="w-8 h-8 text-yellow-600" />
        </div>
        <h3 className="text-lg font-semibold text-warm-800 mb-2">Microphone Access Required</h3>
        <p className="text-warm-600 text-sm mb-4">
          Please enable microphone access in your browser settings to record narration.
        </p>
        <button
          onClick={() => {
            setPermissionDenied(false)
            startRecording()
          }}
          className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors"
        >
          Try Again
        </button>
      </div>
    )
  }

  return (
    <div className="px-4 py-4 bg-warm-900/90 backdrop-blur-sm border-t border-warm-700">
      <div className="flex items-center justify-center gap-4">
        {/* Timer ring */}
        <div className="relative w-16 h-16">
          <svg className="w-full h-full transform -rotate-90">
            <circle
              cx="32"
              cy="32"
              r="28"
              fill="none"
              stroke="#374151"
              strokeWidth="4"
            />
            <circle
              cx="32"
              cy="32"
              r="28"
              fill="none"
              stroke={isRecording ? '#ef4444' : '#6b7280'}
              strokeWidth="4"
              strokeDasharray={`${2 * Math.PI * 28}`}
              strokeDashoffset={`${2 * Math.PI * 28 * (1 - progressPercent / 100)}`}
              strokeLinecap="round"
              className="transition-all duration-1000"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-sm font-mono font-bold text-white">
              {formatDuration(duration)}
            </span>
            <span className="text-[10px] text-warm-500">
              / {formatDuration(maxDuration)}
            </span>
          </div>
        </div>

        {/* Record/Stop button */}
        {!isRecording ? (
          <button
            onClick={startRecording}
            className="w-14 h-14 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95"
          >
            <Mic className="w-6 h-6 text-white" />
          </button>
        ) : (
          <button
            onClick={stopRecording}
            className="w-14 h-14 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95 animate-pulse"
          >
            <Square className="w-6 h-6 text-white" fill="white" />
          </button>
        )}
      </div>

      {/* Help text */}
      {!isRecording && (
        <p className="text-center text-[11px] text-warm-500 mt-3">
          Tap record button to start
        </p>
      )}
      {isRecording && (
        <p className="text-center text-[11px] text-red-400 mt-3 flex items-center justify-center gap-1">
          <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
          Recording audio...
        </p>
      )}
    </div>
  )
}
