import { useState, useRef, useCallback, useEffect } from 'react'
import { Send, Mic, Square, Loader2, X } from 'lucide-react'

interface CommentInputProps {
  onSubmitText: (content: string) => Promise<void>
  onSubmitVoice: (file: File) => Promise<void>
  disabled?: boolean
  placeholder?: string
}

export default function CommentInput({
  onSubmitText,
  onSubmitVoice,
  disabled = false,
  placeholder = 'Add a comment...'
}: CommentInputProps) {
  const [text, setText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false)
  const [recordingDuration, setRecordingDuration] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)

  // Format duration as MM:SS
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${String(secs).padStart(2, '0')}`
  }

  // Handle text submit
  const handleSubmitText = async () => {
    const trimmed = text.trim()
    if (!trimmed || isSubmitting || disabled) return

    setIsSubmitting(true)
    try {
      await onSubmitText(trimmed)
      setText('')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle Enter key
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmitText()
    }
  }

  // Start voice recording
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4'
      })

      chunksRef.current = []

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data)
        }
      }

      mediaRecorder.onstop = async () => {
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop())

        // Create blob
        const blob = new Blob(chunksRef.current, { type: mediaRecorder.mimeType })
        const file = new File([blob], `voice_comment_${Date.now()}.webm`, { type: mediaRecorder.mimeType })

        // Submit
        setIsSubmitting(true)
        try {
          await onSubmitVoice(file)
        } finally {
          setIsSubmitting(false)
          setRecordingDuration(0)
        }
      }

      mediaRecorderRef.current = mediaRecorder
      mediaRecorder.start(100) // Collect data every 100ms

      setIsRecording(true)
      setRecordingDuration(0)

      // Start timer
      timerRef.current = setInterval(() => {
        setRecordingDuration(prev => {
          // Max 2 minutes
          if (prev >= 120) {
            stopRecording()
            return prev
          }
          return prev + 1
        })
      }, 1000)

    } catch (err) {
      console.error('Failed to start recording:', err)
      alert('Could not access microphone. Please allow microphone access.')
    }
  }, [onSubmitVoice])

  // Stop recording
  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }

    setIsRecording(false)
  }, [])

  // Cancel recording
  const cancelRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }

    if (mediaRecorderRef.current) {
      // Stop without triggering onstop handler
      const stream = mediaRecorderRef.current.stream
      stream.getTracks().forEach(track => track.stop())
      mediaRecorderRef.current = null
    }

    chunksRef.current = []
    setIsRecording(false)
    setRecordingDuration(0)
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current)
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop())
      }
    }
  }, [])

  // Recording mode UI
  if (isRecording) {
    return (
      <div className="flex items-center gap-3 px-4 py-3 bg-red-50 border-t border-red-200">
        {/* Recording indicator */}
        <div className="flex items-center gap-2 flex-1">
          <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
          <span className="text-red-600 font-medium text-sm">Recording</span>
          <span className="text-red-500 text-sm font-mono">{formatDuration(recordingDuration)}</span>
        </div>

        {/* Cancel button */}
        <button
          onClick={cancelRecording}
          className="w-10 h-10 rounded-full bg-warm-200 hover:bg-warm-300 text-warm-600 flex items-center justify-center transition-colors"
          title="Cancel recording"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Stop/Send button */}
        <button
          onClick={stopRecording}
          className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
          title="Stop and send"
        >
          <Square className="w-4 h-4" fill="currentColor" />
        </button>
      </div>
    )
  }

  // Normal text input mode
  return (
    <div className="flex items-center gap-2 px-4 py-3 bg-warm-50 border-t border-warm-200">
      {/* Text input */}
      <div className="flex-1 relative">
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || isSubmitting}
          className="w-full px-4 py-2.5 bg-white border border-warm-200 rounded-full text-sm text-warm-800 placeholder-warm-400 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-100 disabled:opacity-50 disabled:bg-warm-100"
        />
      </div>

      {/* Send text or record voice */}
      {text.trim() ? (
        <button
          onClick={handleSubmitText}
          disabled={disabled || isSubmitting}
          className="w-10 h-10 rounded-full bg-purple-500 hover:bg-purple-600 text-white flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Send comment"
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Send className="w-5 h-5" />
          )}
        </button>
      ) : (
        <button
          onClick={startRecording}
          disabled={disabled || isSubmitting}
          className="w-10 h-10 rounded-full bg-purple-500 hover:bg-purple-600 text-white flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Record voice comment"
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Mic className="w-5 h-5" />
          )}
        </button>
      )}
    </div>
  )
}
