import { X } from 'lucide-react'
import AudioRecorder from './AudioRecorder'

interface WelcomeMessageRecorderProps {
  isOpen: boolean
  onClose: () => void
  onRecordingComplete: (file: File, duration: number) => void
}

const MAX_WELCOME_MESSAGE_DURATION = 60 // 60 seconds (1 minute)

export default function WelcomeMessageRecorder({
  isOpen,
  onClose,
  onRecordingComplete
}: WelcomeMessageRecorderProps) {
  if (!isOpen) return null

  const handleRecordingComplete = (file: File, duration?: number) => {
    // Use actual duration from AudioRecorder, fallback to max if not provided
    const actualDuration = duration ?? MAX_WELCOME_MESSAGE_DURATION
    onRecordingComplete(file, actualDuration)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-warm-900 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl border border-warm-700">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-warm-700">
          <h3 className="text-lg font-semibold text-white">Record Welcome Message</h3>
          <button
            onClick={onClose}
            className="p-1.5 text-warm-400 hover:text-white hover:bg-warm-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          <p className="text-sm text-warm-400 text-center mb-4">
            Record a greeting for anyone who opens this MemryBox
          </p>

          <AudioRecorder
            maxDuration={MAX_WELCOME_MESSAGE_DURATION}
            onRecordingComplete={handleRecordingComplete}
            onCancel={onClose}
          />
        </div>
      </div>
    </div>
  )
}
