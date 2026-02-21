import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Play, Pause, RotateCcw, Check } from 'lucide-react'
import type { Memory } from '../types'

interface NarrationPreviewModalProps {
  isOpen: boolean
  onClose: () => void
  memories: Memory[]
  audioFile: File
  duration: number
  navigationTimeline: Array<{ timestamp: number; slideIndex: number }>
  onReRecord: () => void
  onSave: () => void
}

export default function NarrationPreviewModal({
  isOpen,
  onClose,
  memories,
  audioFile,
  duration,
  navigationTimeline,
  onReRecord,
  onSave
}: NarrationPreviewModalProps) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const currentSlideIndexRef = useRef(currentSlideIndex)
  const audioUrlRef = useRef<string | null>(null) // Track blob URL to prevent premature cleanup
  const audioSrcSetRef = useRef(false) // Track if we've set the audio src already

  // DEBUG: Non-blocking log collector
  const debugLogsRef = useRef<Array<{ timestamp: number; event: string; data?: any }>>([])
  const logEvent = (event: string, data?: any) => {
    debugLogsRef.current.push({ timestamp: Date.now(), event, data })
  }
  const dumpLogs = () => {
    console.log('🔍 [DEBUG] Playback event log:')
    debugLogsRef.current.forEach(log => {
      console.log(`  ${new Date(log.timestamp).toISOString().split('T')[1]} - ${log.event}`, log.data || '')
    })
    debugLogsRef.current = []
  }

  // Keep ref in sync with state
  useEffect(() => {
    currentSlideIndexRef.current = currentSlideIndex
  }, [currentSlideIndex])

  const currentMemory = memories[currentSlideIndex]

  // Create audio URL from file (only once, prevent StrictMode double-cleanup)
  useEffect(() => {
    if (!audioFile) return

    // If we already have a URL for this file, reuse it (avoid unnecessary state update)
    if (audioUrlRef.current) {
      // No logging - blocks main thread!
      // Only update state if it's actually different
      if (audioUrl !== audioUrlRef.current) {
        setAudioUrl(audioUrlRef.current)
      }
      return
    }

    // No logging - blocks main thread during setup!

    const url = URL.createObjectURL(audioFile)
    audioUrlRef.current = url
    setAudioUrl(url)

    // Cleanup only when modal truly closes (isOpen becomes false)
    return () => {
      if (!isOpen && audioUrlRef.current) {
        // No logging - blocks main thread!
        URL.revokeObjectURL(audioUrlRef.current)
        audioUrlRef.current = null
        audioSrcSetRef.current = false
      }
    }
  }, [audioFile, isOpen])

  // Set audio src imperatively (only once) to prevent reload on re-renders
  useEffect(() => {
    if (audioRef.current && audioUrl && !audioSrcSetRef.current) {
      // No logging - console.log blocks main thread during playback!
      audioRef.current.src = audioUrl
      audioSrcSetRef.current = true
    }
  }, [audioUrl])

  // Log timeline data on mount (for debugging)
  useEffect(() => {
    if (isOpen && navigationTimeline.length > 0) {
      console.log('🎬 [NarrationPreview] Timeline received:', navigationTimeline.length, 'events')
    }
  }, [isOpen, navigationTimeline])

  // Sync slideshow with narration timeline using requestAnimationFrame with PURE DOM manipulation (zero React re-renders)
  useEffect(() => {
    if (!audioRef.current || !isPlaying) {
      return
    }

    let rafId: number
    const slideContainer = document.querySelector('[data-narration-slides]')

    const syncSlides = () => {
      if (!audioRef.current || !slideContainer) return

      const currentTime = audioRef.current.currentTime * 1000 // Convert to ms

      // Find which slide should be showing at this time
      const currentSlide = navigationTimeline
        .slice()
        .reverse()
        .find(event => event.timestamp <= currentTime)

      if (currentSlide && currentSlide.slideIndex !== currentSlideIndexRef.current) {
        // Update ref immediately
        const prevSlide = currentSlideIndexRef.current
        currentSlideIndexRef.current = currentSlide.slideIndex
        logEvent('slide.change', `${prevSlide} -> ${currentSlide.slideIndex} @ ${currentTime.toFixed(0)}ms`)

        // PURE DOM MANIPULATION - No React re-render!
        const startDom = performance.now()
        const allSlides = slideContainer.querySelectorAll('[data-slide-index]')
        allSlides.forEach((slide: Element) => {
          const htmlSlide = slide as HTMLElement
          const slideIndex = parseInt(htmlSlide.dataset.slideIndex || '0', 10)
          if (slideIndex === currentSlide.slideIndex) {
            htmlSlide.style.opacity = '1'
            htmlSlide.style.zIndex = '1'
            htmlSlide.style.pointerEvents = 'auto'
          } else {
            htmlSlide.style.opacity = '0'
            htmlSlide.style.zIndex = '0'
            htmlSlide.style.pointerEvents = 'none'
          }
        })

        // Update counter text directly (no React state update)
        const counterEl = document.querySelector('[data-slide-counter]')
        if (counterEl) {
          counterEl.textContent = `Slide ${currentSlide.slideIndex + 1} of ${memories.length}`
        }

        const domTime = performance.now() - startDom
        if (domTime > 5) {
          logEvent('slide.dom.slow', `${domTime.toFixed(2)}ms`)
        }
      }

      // Continue syncing on next frame
      rafId = requestAnimationFrame(syncSlides)
    }

    // Start the sync loop
    rafId = requestAnimationFrame(syncSlides)

    return () => {
      cancelAnimationFrame(rafId)
    }
  }, [isPlaying, navigationTimeline, memories.length])

  // Auto-play on mount + add audio event listeners for debugging
  useEffect(() => {
    if (isOpen && audioRef.current && audioUrl) {
      const audio = audioRef.current

      // Add debug event listeners
      const onPlay = () => logEvent('audio.play')
      const onPause = () => logEvent('audio.pause')
      const onWaiting = () => logEvent('audio.waiting', 'BUFFERING')
      const onStalled = () => logEvent('audio.stalled', 'NETWORK STALL')
      const onSuspend = () => logEvent('audio.suspend', 'DOWNLOAD SUSPENDED')
      const onPlaying = () => logEvent('audio.playing', 'PLAYBACK RESUMED')

      audio.addEventListener('play', onPlay)
      audio.addEventListener('pause', onPause)
      audio.addEventListener('waiting', onWaiting)
      audio.addEventListener('stalled', onStalled)
      audio.addEventListener('suspend', onSuspend)
      audio.addEventListener('playing', onPlaying)

      logEvent('audio.autoplay.start')
      audio.play().then(() => {
        setIsPlaying(true)
        logEvent('audio.autoplay.success')
      }).catch(err => {
        console.error('❌ [NarrationPreview] Auto-play failed:', err)
        logEvent('audio.autoplay.failed', err.message)
      })

      return () => {
        audio.removeEventListener('play', onPlay)
        audio.removeEventListener('pause', onPause)
        audio.removeEventListener('waiting', onWaiting)
        audio.removeEventListener('stalled', onStalled)
        audio.removeEventListener('suspend', onSuspend)
        audio.removeEventListener('playing', onPlaying)
      }
    }
  }, [isOpen, audioUrl])

  // Handle audio ended
  const handleAudioEnded = () => {
    logEvent('audio.ended')
    dumpLogs() // Dump all collected logs
    setIsPlaying(false)
    setCurrentSlideIndex(0) // Reset to first slide
  }

  // Toggle playback
  const togglePlayback = () => {
    if (!audioRef.current) return

    if (isPlaying) {
      logEvent('user.pause')
      audioRef.current.pause()
      dumpLogs() // Dump logs when user pauses
    } else {
      logEvent('user.play')
      audioRef.current.play()
    }
    setIsPlaying(!isPlaying)
  }

  // Format duration as MM:SS
  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  // Render a single slide (all slides pre-rendered with opacity transitions)
  const renderSlide = (memory: Memory) => {
    switch (memory.fileType) {
      case 'image':
        return (
          <img
            key={`${memory.id}-img`}
            src={memory.thumbnail}
            alt={memory.displayName || memory.fileName}
            className="max-w-full max-h-full object-contain rounded-lg"
            loading="eager"
          />
        )

      case 'video':
        return (
          <video
            key={`${memory.id}-video`}
            src={memory.storageId}
            className="max-w-full max-h-full rounded-lg"
            muted
            preload="none"
            playsInline
          />
        )

      case 'audio':
        return (
          <div key={`${memory.id}-audio`} className="flex flex-col items-center gap-4 p-8">
            <div className="text-6xl">{memory.displayName?.charAt(0) || '🎵'}</div>
            <div className="text-white text-lg font-medium text-center">
              {memory.displayName || memory.fileName}
            </div>
          </div>
        )

      case 'text':
        return (
          <div key={`${memory.id}-text`} className="bg-white rounded-xl p-6 max-w-2xl max-h-[60vh] overflow-auto">
            <h3 className="text-xl font-bold text-warm-800 mb-4">
              {memory.displayName || memory.fileName}
            </h3>
            <div className="text-warm-700 whitespace-pre-wrap">
              {(memory as any).metadata?.description || 'No content'}
            </div>
          </div>
        )

      default:
        return (
          <div key={`${memory.id}-default`} className="text-white text-center">
            <div className="text-4xl mb-4">📄</div>
            <div className="text-lg">{memory.displayName || memory.fileName}</div>
          </div>
        )
    }
  }

  if (!isOpen) return null

  const modalContent = (
    <div className="fixed inset-0 z-[300] bg-black flex flex-col">
      {/* Hidden audio element - src set imperatively to prevent reload */}
      <audio
        ref={audioRef}
        onEnded={handleAudioEnded}
        className="hidden"
      />

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-warm-900/90 backdrop-blur-sm border-b border-warm-700">
        <h3 className="text-lg font-semibold text-white">Preview Narration</h3>
        <button
          onClick={onClose}
          className="p-2 text-warm-400 hover:text-white hover:bg-warm-800 rounded-lg transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Playback status bar */}
      <div className="px-4 py-3 bg-blue-900/50 backdrop-blur-sm border-b border-blue-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {isPlaying ? (
            <div className="w-3 h-3 bg-blue-400 rounded-full animate-pulse" />
          ) : (
            <div className="w-3 h-3 bg-warm-500 rounded-full" />
          )}
          <span className="text-blue-300 text-sm font-medium">
            {isPlaying ? 'Playing' : 'Paused'}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-white text-sm font-mono" data-slide-counter>
            Slide {currentSlideIndex + 1} of {memories.length}
          </span>
          <span className="text-white text-base font-mono font-bold">
            {formatDuration(duration)}
          </span>
        </div>
      </div>

      {/* Slideshow content - ALL slides pre-rendered with opacity transitions */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden relative" data-narration-slides>
        {memories.map((memory, index) => (
          <div
            key={memory.id}
            data-slide-index={index}
            className="absolute inset-0 flex items-center justify-center transition-opacity duration-300"
            style={{
              opacity: index === currentSlideIndex ? 1 : 0,
              pointerEvents: index === currentSlideIndex ? 'auto' : 'none',
              zIndex: index === currentSlideIndex ? 1 : 0
            }}
          >
            {renderSlide(memory)}
          </div>
        ))}
      </div>

      {/* Play/Pause button overlay (center) */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
        <button
          onClick={togglePlayback}
          className="w-16 h-16 bg-black/60 hover:bg-black/80 backdrop-blur-sm rounded-full flex items-center justify-center transition-all active:scale-95 border border-white/20"
        >
          {isPlaying ? (
            <Pause className="w-8 h-8 text-white" fill="white" />
          ) : (
            <Play className="w-8 h-8 text-white ml-1" fill="white" />
          )}
        </button>
      </div>

      {/* Action buttons */}
      <div className="px-4 py-4 bg-warm-900/90 backdrop-blur-sm border-t border-warm-700">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              // No logging - blocks main thread!
              onClose()
              onReRecord()
            }}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-warm-700 hover:bg-warm-600 text-white rounded-lg font-medium transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
            Re-record
          </button>
          <button
            onClick={() => {
              // No logging - blocks main thread!
              onClose()
              onSave()
            }}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg font-semibold transition-colors"
          >
            <Check className="w-5 h-5" />
            Save Narration
          </button>
        </div>
      </div>

      {/* Memory title */}
      {currentMemory && (
        <div className="px-4 py-2 bg-warm-900/90 backdrop-blur-sm border-t border-warm-700">
          <p className="text-warm-300 text-sm text-center truncate">
            {currentMemory.displayName || currentMemory.fileName}
          </p>
        </div>
      )}
    </div>
  )

  return createPortal(modalContent, document.body)
}
