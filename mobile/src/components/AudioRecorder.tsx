import { useState, useRef, useEffect } from 'react'
import { Mic, Square, Play, Pause, RotateCcw, Check, AlertCircle } from 'lucide-react'
import { FILE_LIMITS } from '../utils/fileUtils'
import { useAppStore } from '../services/store'

interface AudioRecorderProps {
  onRecordingComplete: (file: File, duration?: number) => void
  onCancel: () => void
  maxDuration?: number // seconds, default 300 (5 min)
}

export default function AudioRecorder({
  onRecordingComplete,
  onCancel,
  maxDuration = FILE_LIMITS.MAX_AUDIO_DURATION
}: AudioRecorderProps) {
  const { isGiverMode } = useAppStore()
  const [isRecording, setIsRecording] = useState(false)
  const [duration, setDuration] = useState(0)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [permissionDenied, setPermissionDenied] = useState(false)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  // Check if MediaRecorder is supported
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
    return 'audio/webm' // fallback
  }

  const startRecording = async () => {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      const mimeType = getSupportedMimeType()
      console.log('🎤 Starting recording with MIME type:', mimeType)

      const mediaRecorder = new MediaRecorder(stream, { mimeType })

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data)
        }
      }

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType })
        setAudioBlob(blob)
        setAudioUrl(URL.createObjectURL(blob))
        stream.getTracks().forEach(track => track.stop())
        console.log('✅ Recording stopped, blob size:', blob.size)
      }

      mediaRecorder.onerror = (e) => {
        console.error('❌ MediaRecorder error:', e)
        setError('Recording failed. Please try again.')
        setIsRecording(false)
      }

      mediaRecorderRef.current = mediaRecorder
      chunksRef.current = []
      mediaRecorder.start(1000) // Collect data every second
      setIsRecording(true)
      setDuration(0)

      // Start duration timer
      timerRef.current = window.setInterval(() => {
        setDuration(d => {
          if (d >= maxDuration - 1) {
            stopRecording()
            return maxDuration
          }
          return d + 1
        })
      }, 1000)
    } catch (err: any) {
      console.error('❌ Failed to start recording:', err)
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setPermissionDenied(true)
        setError('Microphone access denied. Please enable microphone permission in your browser settings.')
      } else {
        setError('Failed to access microphone. Please try again.')
      }
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
    setIsRecording(false)
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  const handleSave = () => {
    if (audioBlob) {
      // Determine extension based on MIME type
      const mimeType = audioBlob.type
      const extension = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm'
      const file = new File([audioBlob], `recording_${Date.now()}.${extension}`, {
        type: mimeType
      })
      console.log('💾 Saving audio file:', file.name, file.size, 'duration:', duration)
      onRecordingComplete(file, duration)
    }
  }

  const handleRedo = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setAudioBlob(null)
    setAudioUrl(null)
    setDuration(0)
    setIsPlaying(false)
    chunksRef.current = []
  }

  const togglePlayback = () => {
    if (!audioRef.current || !audioUrl) return

    if (isPlaying) {
      audioRef.current.pause()
    } else {
      audioRef.current.play()
    }
    setIsPlaying(!isPlaying)
  }

  const handleAudioEnded = () => {
    setIsPlaying(false)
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
        <p className="text-warm-600 text-sm mb-4">
          Your browser doesn't support audio recording. Please try using a modern browser like Chrome, Firefox, or Safari.
        </p>
        <button
          onClick={onCancel}
          className="px-4 py-2 bg-warm-100 text-warm-700 rounded-lg hover:bg-warm-200 transition-colors"
        >
          Go Back
        </button>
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
          Please enable microphone access in your browser settings to record audio.
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={onCancel}
            className="px-4 py-2 bg-warm-100 text-warm-700 rounded-lg hover:bg-warm-200 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              setPermissionDenied(false)
              setError(null)
              startRecording()
            }}
            className={`px-4 py-2 text-white rounded-lg transition-colors ${
              isGiverMode
                ? 'bg-violet-500 hover:bg-violet-600'
                : 'bg-primary-500 hover:bg-primary-600'
            }`}
          >
            Try Again
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="py-1">
      {/* Error message */}
      {error && (
        <div className="mb-3 p-2 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs">
          {error}
        </div>
      )}

      {/* Compact Timer + Record button in one row */}
      {!audioBlob ? (
        <div className="flex items-center justify-center gap-4">
          {/* Timer ring - smaller */}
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
      ) : (
        // Review controls - compact
        <div className="space-y-3">
          <audio
            ref={audioRef}
            src={audioUrl || undefined}
            onEnded={handleAudioEnded}
            className="hidden"
          />

          {/* Playback + Actions in one row */}
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={handleRedo}
              className="flex items-center gap-1.5 px-3 py-2 bg-warm-700 text-warm-200 rounded-lg hover:bg-warm-600 transition-colors text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              Redo
            </button>
            <button
              onClick={togglePlayback}
              className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95 ${
                isGiverMode
                  ? 'bg-violet-500 hover:bg-violet-600'
                  : 'bg-primary-500 hover:bg-primary-600'
              }`}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 text-white" fill="white" />
              ) : (
                <Play className="w-5 h-5 text-white ml-0.5" fill="white" />
              )}
            </button>
            <button
              onClick={handleSave}
              className={`flex items-center gap-1.5 px-3 py-2 text-white rounded-lg transition-colors text-sm ${
                isGiverMode
                  ? 'bg-violet-500 hover:bg-violet-600'
                  : 'bg-primary-500 hover:bg-primary-600'
              }`}
            >
              <Check className="w-4 h-4" />
              Save
            </button>
          </div>
        </div>
      )}

      {/* Help text - minimal */}
      {!audioBlob && !isRecording && (
        <p className="text-center text-[11px] text-warm-500 mt-3">
          Tap to record
        </p>
      )}
      {isRecording && (
        <p className="text-center text-[11px] text-red-400 mt-3 flex items-center justify-center gap-1">
          <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
          Recording...
        </p>
      )}
    </div>
  )
}
