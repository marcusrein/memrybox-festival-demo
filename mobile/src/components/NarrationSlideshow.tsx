import { useState, useRef, useEffect } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Memory } from '../types'

interface NarrationSlideshowProps {
  memories: Memory[]
  isRecording: boolean
  startTimestamp: number
  onNavigationChange: (timeline: Array<{ timestamp: number; slideIndex: number }>) => void
}

export default function NarrationSlideshow({
  memories,
  isRecording,
  startTimestamp: _startTimestamp,
  onNavigationChange
}: NarrationSlideshowProps) {
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0)
  const navigationTimelineRef = useRef<Array<{ timestamp: number; slideIndex: number }>>([])
  const recordingStartTimeRef = useRef<number>(0)

  const currentMemory = memories[currentSlideIndex]
  const isFirstSlide = currentSlideIndex === 0
  const isLastSlide = currentSlideIndex === memories.length - 1

  // Reset on mount (only once)
  useEffect(() => {
    setCurrentSlideIndex(0)
    navigationTimelineRef.current = [{ timestamp: 0, slideIndex: 0 }]
    onNavigationChange([{ timestamp: 0, slideIndex: 0 }])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Capture recording start time
  useEffect(() => {
    if (isRecording && recordingStartTimeRef.current === 0) {
      recordingStartTimeRef.current = Date.now()
      console.log('🎬 [Slideshow] Recording started at:', recordingStartTimeRef.current)
    } else if (!isRecording) {
      recordingStartTimeRef.current = 0
    }
  }, [isRecording])

  // Track navigation changes
  useEffect(() => {
    if (!isRecording || recordingStartTimeRef.current === 0) return

    const elapsed = Date.now() - recordingStartTimeRef.current
    const newEntry = { timestamp: elapsed, slideIndex: currentSlideIndex }

    console.log('📍 [Slideshow] Navigation: slide', currentSlideIndex, 'at', elapsed, 'ms')

    navigationTimelineRef.current.push(newEntry)
    onNavigationChange([...navigationTimelineRef.current])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSlideIndex, isRecording])

  const handleNext = () => {
    if (isLastSlide) return
    setCurrentSlideIndex(prev => prev + 1)
  }

  const handlePrev = () => {
    if (isFirstSlide) return
    setCurrentSlideIndex(prev => prev - 1)
  }

  // Render slide content
  const renderSlide = () => {
    if (!currentMemory) return null

    switch (currentMemory.fileType) {
      case 'image':
        return (
          <div className="w-full h-full flex items-center justify-center">
            <img
              src={currentMemory.thumbnail}
              alt={currentMemory.displayName || currentMemory.fileName}
              className="max-w-full max-h-full object-contain rounded-lg"
              loading="eager"
            />
          </div>
        )

      case 'video':
        return (
          <div className="flex flex-col items-center gap-4 p-8">
            <div className="text-6xl">🎬</div>
            <div className="text-white text-lg font-medium text-center">
              {currentMemory.displayName || currentMemory.fileName}
            </div>
            <div className="text-warm-400 text-sm">Video</div>
          </div>
        )

      case 'audio':
        return (
          <div className="flex flex-col items-center gap-4 p-8">
            <div className="text-6xl">🎵</div>
            <div className="text-white text-lg font-medium text-center">
              {currentMemory.displayName || currentMemory.fileName}
            </div>
            <div className="text-warm-400 text-sm">Audio</div>
          </div>
        )

      case 'text':
        return (
          <div className="bg-white rounded-xl p-6 max-w-2xl max-h-[60vh] overflow-auto">
            <h3 className="text-xl font-bold text-warm-800 mb-4">
              {currentMemory.displayName || currentMemory.fileName}
            </h3>
            <div className="text-warm-700 whitespace-pre-wrap">
              {(currentMemory as any).metadata?.description || 'No content'}
            </div>
          </div>
        )

      default:
        return (
          <div className="text-white text-center">
            <div className="text-4xl mb-4">📄</div>
            <div className="text-lg">{currentMemory.displayName || currentMemory.fileName}</div>
          </div>
        )
    }
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Slide content with slide counter overlay */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-auto bg-warm-950 relative">
        {/* PRIMARY: Bold orange numbered circle (matches Arrange view) */}
        <div
          className="absolute bottom-6 left-6 z-20 flex items-center justify-center text-white font-bold rounded-full shadow-2xl"
          style={{
            width: '64px',
            height: '64px',
            fontSize: '28px',
            background: 'linear-gradient(135deg, #FF6B35 0%, #FF8C42 100%)',
            boxShadow: '0 8px 32px rgba(255, 107, 53, 0.5), 0 0 0 4px rgba(255, 107, 53, 0.15), inset 0 2px 8px rgba(255, 255, 255, 0.2)'
          }}
        >
          {currentSlideIndex + 1}
        </div>

        {/* SECONDARY: Total count indicator (context) */}
        <div className="absolute top-4 right-4 px-3 py-1.5 bg-black/50 backdrop-blur-sm rounded-full text-white/80 text-xs font-medium">
          {currentSlideIndex + 1} / {memories.length}
        </div>

        {renderSlide()}
      </div>

      {/* Navigation buttons - Always visible for consistent layout */}
      <div className="px-4 py-4 bg-warm-900/90 backdrop-blur-sm border-t border-warm-700 min-h-[76px] flex items-center">
        {isRecording ? (
          <div className="flex items-center gap-3 w-full">
            <button
              onClick={handlePrev}
              disabled={isFirstSlide}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-warm-700 hover:bg-warm-600 text-white rounded-lg font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-5 h-5" />
              Prev
            </button>
            <button
              onClick={handleNext}
              disabled={isLastSlide}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-warm-700 hover:bg-warm-600 text-white rounded-lg font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              Next
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="text-center text-warm-500 text-xs w-full">
            Navigation buttons will appear when recording starts
          </div>
        )}
      </div>
    </div>
  )
}
