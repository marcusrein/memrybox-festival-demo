import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { Memory } from '../types'
import NarrationSlideshow from './NarrationSlideshow'
import NarrationAudioRecorder from './NarrationAudioRecorder'

interface NarrationRecorderProps {
  isOpen: boolean
  onClose: () => void
  memories: Memory[]
  qrId: string
  onComplete: (narration: {
    audioFile: File
    duration: number
    navigationTimeline: Array<{ timestamp: number; slideIndex: number }>
  }) => void
}

const MAX_NARRATION_DURATION = 300 // 5 minutes

export default function NarrationRecorder({
  isOpen,
  onClose,
  memories,
  qrId: _qrId,
  onComplete
}: NarrationRecorderProps) {
  const [isRecording, setIsRecording] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const startTimestampRef = useRef<number>(0)
  const navigationTimelineRef = useRef<Array<{ timestamp: number; slideIndex: number }>>([])

  const handleRecordingStart = () => {
    console.log('🎬 [NarrationRecorder] Recording started')
    startTimestampRef.current = Date.now()
    setIsRecording(true)
    setError(null)
  }

  const handleRecordingStop = (audioFile: File, duration: number) => {
    console.log('✅ [NarrationRecorder] Recording stopped')
    console.log('📊 Navigation timeline:', navigationTimelineRef.current.length, 'events')
    console.log('⏱️  Duration:', duration, 'seconds')

    setIsRecording(false)

    // Pass results to parent
    onComplete({
      audioFile,
      duration,
      navigationTimeline: navigationTimelineRef.current
    })
  }

  const handleNavigationChange = (timeline: Array<{ timestamp: number; slideIndex: number }>) => {
    navigationTimelineRef.current = timeline
  }

  const handleError = (errorMessage: string) => {
    console.error('❌ [NarrationRecorder] Error:', errorMessage)
    setError(errorMessage)
    setIsRecording(false)
  }

  if (!isOpen) return null

  const modalContent = (
    <div className="fixed inset-0 z-[300] bg-black flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-warm-900/90 backdrop-blur-sm border-b border-warm-700">
        <h3 className="text-lg font-semibold text-white">Record Narration</h3>
        <button
          onClick={() => {
            if (isRecording) {
              setError('Please stop recording before closing')
              return
            }
            onClose()
          }}
          className="p-2 text-warm-400 hover:text-white hover:bg-warm-800 rounded-lg transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Error message */}
      {error && (
        <div className="mx-4 mt-4 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Status Banner - Fixed height to prevent layout shift */}
      <div className={`px-4 py-3 backdrop-blur-sm border-b min-h-[52px] flex items-center justify-center ${isRecording ? 'bg-red-900/50 border-red-700' : 'bg-blue-900/50 border-blue-700'}`}>
        {isRecording ? (
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
            <span className="text-red-300 text-sm font-medium">Recording in progress...</span>
          </div>
        ) : (
          <div className="text-center space-y-1">
            <p className="text-blue-300 text-sm font-semibold">
              🎙️ Narrate your Gallery slideshow
            </p>
            <p className="text-blue-400 text-xs">
              Press record, then navigate slides as you tell your story
            </p>
          </div>
        )}
      </div>

      {/* Slideshow (handles navigation and timeline tracking) */}
      <NarrationSlideshow
        memories={memories}
        isRecording={isRecording}
        startTimestamp={startTimestampRef.current}
        onNavigationChange={handleNavigationChange}
      />

      {/* Audio Recorder (handles audio only) */}
      <NarrationAudioRecorder
        isRecording={isRecording}
        onRecordingStart={handleRecordingStart}
        onRecordingStop={handleRecordingStop}
        onError={handleError}
        maxDuration={MAX_NARRATION_DURATION}
      />
    </div>
  )

  return createPortal(modalContent, document.body)
}
