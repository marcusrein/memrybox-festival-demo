import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X, Play, Pause, ChevronLeft, ChevronRight, Check } from 'lucide-react'
import type { Memory, GalleryNarration } from '../types'

interface SlideshowModalProps {
  isOpen: boolean
  onClose: () => void
  memories: Memory[]
  startIndex?: number // Optional: start at specific memory
  narration?: GalleryNarration | null // Optional: narration data for Gallery mode
  narrationAudioUrl?: string | null // Optional: pre-loaded narration audio URL
  showPublishButton?: boolean // Optional: show publish button for draft narrations
  onPublish?: () => Promise<void> // Optional: callback when publish button clicked
  isEditingDraft?: boolean // Optional: whether this is editing a published gallery
  isPublishing?: boolean // Optional: whether publish is in progress
}

export default function SlideshowModal({
  isOpen,
  onClose,
  memories,
  startIndex = 0,
  narration,
  narrationAudioUrl,
  showPublishButton = false,
  onPublish,
  isEditingDraft = false,
  isPublishing = false
}: SlideshowModalProps) {
  const [currentIndex, setCurrentIndex] = useState(startIndex)
  const [isPlaying, setIsPlaying] = useState(!narration) // Start paused if narration exists (requires user interaction)
  const [autoAdvanceDelay] = useState(5000) // 5 seconds default
  const [isAudioReady, setIsAudioReady] = useState(false) // Track when audio element is ready
  const [hasStarted, setHasStarted] = useState(!narration) // Track if user has started the experience (for narration mode)
  const [audioError, setAudioError] = useState<string | null>(null) // Track audio playback errors

  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null)
  const narrationAudioRef = useRef<HTMLAudioElement | null>(null)
  const currentIndexRef = useRef(currentIndex)

  // DEBUG: Log props when modal opens
  useEffect(() => {
    if (isOpen) {
      console.log('🎬 [SlideshowModal] Modal opened with props:', {
        memoriesCount: memories.length,
        hasNarration: !!narration,
        hasNarrationAudioUrl: !!narrationAudioUrl,
        narrationAudioUrl,
        narrationData: narration ? {
          id: narration.id,
          duration: narration.duration,
          timelineLength: narration.navigationTimeline?.length,
          timeline: narration.navigationTimeline
        } : null
      })
    }
  }, [isOpen, narration, narrationAudioUrl, memories.length])

  // Keep ref in sync with state
  useEffect(() => {
    currentIndexRef.current = currentIndex
  }, [currentIndex])

  const currentMemory = memories[currentIndex]
  const isLastSlide = currentIndex === memories.length - 1
  const isFirstSlide = currentIndex === 0

  // Auto-advance timer (disabled when narration exists - narration timeline controls navigation)
  useEffect(() => {
    if (!isOpen || !isPlaying || !currentMemory || narration) return

    // Clear existing timer
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }

    // Calculate delay based on media type
    let delay = autoAdvanceDelay

    if (currentMemory.fileType === 'video' || currentMemory.fileType === 'audio') {
      // Wait for media duration + 1 second buffer
      const mediaDuration = mediaRef.current?.duration
      if (mediaDuration && !isNaN(mediaDuration)) {
        delay = (mediaDuration * 1000) + 1000 // Convert to ms and add buffer
      }
    }

    // Set timer to advance
    timerRef.current = setTimeout(() => {
      if (!isLastSlide) {
        setCurrentIndex(prev => prev + 1)
      } else {
        // Reached end - stop playing
        setIsPlaying(false)
      }
    }, delay)

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [currentIndex, isPlaying, isOpen, currentMemory, autoAdvanceDelay, isLastSlide, narration])

  // Narration timeline sync - drives slideshow navigation when narration exists (PURE DOM manipulation for zero React re-renders)
  useEffect(() => {
    console.log('🎬 [SlideshowModal] Timeline sync effect triggered', {
      isOpen,
      hasNarration: !!narration,
      hasAudioRef: !!narrationAudioRef.current,
      isAudioReady,
      isPlaying,
      timelineLength: narration?.navigationTimeline?.length || 0
    })

    if (!isOpen || !narration || !narrationAudioRef.current || !isAudioReady || !isPlaying) {
      console.log('🎬 [SlideshowModal] Timeline sync NOT starting - missing requirements', {
        isOpen,
        hasNarration: !!narration,
        hasAudioRef: !!narrationAudioRef.current,
        isAudioReady,
        isPlaying
      })
      return
    }

    console.log('🎬 [SlideshowModal] Starting timeline sync loop')
    console.log('🎬 [SlideshowModal] Timeline data:', narration.navigationTimeline)

    let rafId: number
    const slideContainer = document.querySelector('[data-slideshow-slides]')

    if (!slideContainer) {
      console.error('❌ [SlideshowModal] Could not find slide container with [data-slideshow-slides]')
      return
    }

    console.log('✅ [SlideshowModal] Found slide container')

    const syncSlides = () => {
      if (!narrationAudioRef.current || !slideContainer) {
        console.warn('⚠️ [SlideshowModal] Lost audio ref or slide container in sync loop')
        return
      }

      const currentTime = narrationAudioRef.current.currentTime * 1000 // Convert to ms

      // Find which slide should be showing at this time
      const currentSlide = narration.navigationTimeline
        .slice()
        .reverse()
        .find(event => event.timestamp <= currentTime)

      if (currentSlide && currentSlide.slideIndex !== currentIndexRef.current) {
        console.log(`🎬 [SlideshowModal] Advancing slide: ${currentIndexRef.current} → ${currentSlide.slideIndex} @ ${currentTime.toFixed(0)}ms`)

        // Update ref immediately
        currentIndexRef.current = currentSlide.slideIndex

        // PURE DOM MANIPULATION - No React re-render!
        const allSlides = slideContainer.querySelectorAll('[data-slide-index]')
        console.log(`🎬 [SlideshowModal] Found ${allSlides.length} slide elements`)

        allSlides.forEach((slide: Element) => {
          const htmlSlide = slide as HTMLElement
          const slideIndex = parseInt(htmlSlide.dataset.slideIndex || '0', 10)
          if (slideIndex === currentSlide.slideIndex) {
            htmlSlide.style.opacity = '1'
            htmlSlide.style.zIndex = '1'
            htmlSlide.style.pointerEvents = 'auto'
            console.log(`✅ [SlideshowModal] Activated slide ${slideIndex}`)
          } else {
            htmlSlide.style.opacity = '0'
            htmlSlide.style.zIndex = '0'
            htmlSlide.style.pointerEvents = 'none'
          }
        })

        // Update progress counter directly (no React state update)
        const progressEl = document.querySelector('[data-progress-counter]')
        if (progressEl) {
          progressEl.textContent = `${currentSlide.slideIndex + 1} / ${memories.length}`
          console.log(`✅ [SlideshowModal] Updated progress counter: ${currentSlide.slideIndex + 1} / ${memories.length}`)
        } else {
          console.warn('⚠️ [SlideshowModal] Could not find progress counter element')
        }
      }

      // Continue syncing on next frame
      rafId = requestAnimationFrame(syncSlides)
    }

    // Start the sync loop
    console.log('🎬 [SlideshowModal] Starting requestAnimationFrame loop')
    rafId = requestAnimationFrame(syncSlides)

    return () => {
      console.log('🎬 [SlideshowModal] Stopping timeline sync loop')
      cancelAnimationFrame(rafId)
    }
  }, [isOpen, narration, isAudioReady, isPlaying, memories.length])

  // Start narration audio when user clicks "Start Experience" AND audio is ready
  // CRITICAL: Must wait for user interaction to comply with browser autoplay policies
  useEffect(() => {
    console.log('🔊 [SlideshowModal] Audio play effect triggered', {
      isOpen,
      hasNarration: !!narration,
      hasAudioRef: !!narrationAudioRef.current,
      hasAudioUrl: !!narrationAudioUrl,
      isAudioReady,
      hasStarted
    })

    if (isOpen && narration && narrationAudioRef.current && narrationAudioUrl && isAudioReady && hasStarted) {
      console.log('🔊 [SlideshowModal] Attempting to play narration audio (user-initiated)')
      console.log('🔊 [SlideshowModal] Audio URL:', narrationAudioUrl)

      narrationAudioRef.current.play().then(() => {
        console.log('✅ [SlideshowModal] Narration audio play SUCCESS')
        console.log('🔊 [SlideshowModal] Audio duration:', narrationAudioRef.current?.duration)
        console.log('🔊 [SlideshowModal] Audio current time:', narrationAudioRef.current?.currentTime)
        setIsPlaying(true)
      }).catch(err => {
        console.error('❌ [SlideshowModal] Failed to play narration:', err)
        setAudioError('Unable to play audio. Please check your browser settings.')
        setIsPlaying(false)
      })
    } else {
      console.log('⚠️ [SlideshowModal] Narration audio NOT playing - missing requirements or not started')
    }
  }, [isOpen, narration, narrationAudioUrl, isAudioReady, hasStarted])

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && !isFirstSlide) {
        setCurrentIndex(prev => prev - 1)
      } else if (e.key === 'ArrowRight' && !isLastSlide) {
        setCurrentIndex(prev => prev + 1)
      } else if (e.key === 'Escape') {
        onClose()
      } else if (e.key === ' ') {
        e.preventDefault()
        setIsPlaying(prev => !prev)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isFirstSlide, isLastSlide, onClose])

  // Reset when modal opens
  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(startIndex)
      setIsPlaying(true)
      setIsAudioReady(false) // Reset audio ready state
    }
  }, [isOpen, startIndex])

  if (!isOpen) return null

  const handleNext = () => {
    if (!isLastSlide) {
      // No logging during playback - blocks main thread!
      setCurrentIndex(prev => prev + 1)
    }
  }

  const handlePrev = () => {
    if (!isFirstSlide) {
      // No logging during playback - blocks main thread!
      setCurrentIndex(prev => prev - 1)
    }
  }

  // Render a single slide (all slides pre-rendered with opacity transitions)
  const renderSlide = (memory: Memory, index: number) => {
    const isCurrentSlide = index === currentIndex

    // Ken Burns effect variations for Gallery mode
    const kenBurnsVariations = [
      'ken-burns-zoom-in-left',
      'ken-burns-zoom-in-right',
      'ken-burns-zoom-in-center',
      'ken-burns-zoom-out-left',
      'ken-burns-zoom-out-right',
      'ken-burns-pan-left',
      'ken-burns-pan-right'
    ]
    const kenBurnsClass = kenBurnsVariations[index % kenBurnsVariations.length]

    switch (memory.fileType) {
      case 'image':
        return (
          <div
            key={`${memory.id}-container`}
            className="w-full h-full overflow-hidden flex items-center justify-center"
            style={{
              maxWidth: '100vw',
              maxHeight: '90vh',
            }}
          >
            <img
              key={`${memory.id}-img`}
              src={memory.thumbnail}
              alt={memory.displayName || memory.fileName}
              className={`w-full h-full object-contain ${narration && isCurrentSlide ? kenBurnsClass : ''}`}
              loading="eager"
            />
          </div>
        )

      case 'video':
        return (
          <video
            key={`${memory.id}-video`}
            ref={(el) => { if (isCurrentSlide) mediaRef.current = el }}
            src={memory.storageId}
            controls
            autoPlay={isCurrentSlide}
            className="w-full h-full object-contain"
            style={{
              maxWidth: '100vw',
              maxHeight: '90vh',
            }}
            muted={narration ? true : false}
            preload="none"
            playsInline
          />
        )

      case 'audio':
        return (
          <div key={`${memory.id}-audio`} className="flex flex-col items-center gap-4">
            <div className="text-6xl">{memory.displayName?.charAt(0) || '🎵'}</div>
            <audio
              ref={(el) => { if (isCurrentSlide) mediaRef.current = el }}
              src={memory.storageId}
              controls
              autoPlay={isCurrentSlide}
              className="w-full max-w-md"
              preload="none"
            />
            <div className="text-white text-lg font-medium">
              {memory.displayName || memory.fileName}
            </div>
          </div>
        )

      case 'text':
        return (
          <div key={`${memory.id}-text`} className="bg-white rounded-2xl p-8 max-w-2xl max-h-[80vh] overflow-auto">
            <h3 className="text-xl font-bold text-warm-800 mb-4">
              {memory.displayName || memory.fileName}
            </h3>
            <div className="text-warm-700 whitespace-pre-wrap">
              {memory.metadata?.description || 'No content'}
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

  const modalContent = (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center"
      style={{
        background: 'radial-gradient(ellipse at center, #1a0a0a 0%, #000000 100%)',
      }}
    >
      {/* Cinematic vignette effect */}
      <div
        className="absolute inset-0 pointer-events-none z-[1]"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.7) 100%)',
        }}
      />

      {/* Film grain texture overlay */}
      <div
        className="absolute inset-0 pointer-events-none z-[2] opacity-[0.03]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
          backgroundRepeat: 'repeat',
        }}
      />

      {/* Hidden narration audio element */}
      {narration && narrationAudioUrl && (
        <audio
          ref={narrationAudioRef}
          src={narrationAudioUrl}
          className="hidden"
          preload="auto"
          onLoadedMetadata={() => {
            console.log('🎵 [SlideshowModal] Audio metadata loaded - audio ready for timeline sync')
            setIsAudioReady(true)
          }}
          onError={(e) => {
            console.error('❌ [SlideshowModal] Audio element error:', e)
            setIsAudioReady(false)
            setAudioError('Failed to load audio. The narration may not be available.')
          }}
          onPlay={() => {
            console.log('▶️ [SlideshowModal] Audio started playing')
            setIsPlaying(true)
            setAudioError(null)
          }}
          onPause={() => {
            console.log('⏸ [SlideshowModal] Audio paused')
          }}
        />
      )}

      {/* Close button - Theatrical styling */}
      <button
        onClick={onClose}
        className="absolute top-6 right-6 z-20 text-amber-200/80 hover:text-amber-100 p-2.5 rounded-full transition-all backdrop-blur-sm"
        style={{
          background: 'linear-gradient(135deg, rgba(139, 69, 19, 0.3), rgba(101, 67, 33, 0.3))',
          boxShadow: '0 4px 16px rgba(218, 165, 32, 0.15), inset 0 1px 2px rgba(255, 255, 255, 0.1)',
        }}
        aria-label="Close slideshow"
      >
        <X className="w-6 h-6" />
      </button>

      {/* Progress indicator - Cinematic badge */}
      <div
        className="absolute top-6 left-6 z-20 text-amber-100 px-5 py-2.5 rounded-full text-sm font-bold tracking-wider backdrop-blur-sm"
        style={{
          background: 'linear-gradient(135deg, rgba(139, 69, 19, 0.4), rgba(101, 67, 33, 0.4))',
          boxShadow: '0 4px 16px rgba(218, 165, 32, 0.2), inset 0 1px 2px rgba(255, 255, 255, 0.15)',
          border: '1px solid rgba(218, 165, 32, 0.3)',
        }}
        data-progress-counter
      >
        {currentIndex + 1} / {memories.length}
      </div>

      {/* Play/Pause button - Cinema orange gradient */}
      <button
        onClick={() => {
          const newPlayingState = !isPlaying
          setIsPlaying(newPlayingState)

          // Control narration audio playback
          if (narrationAudioRef.current) {
            if (newPlayingState) {
              narrationAudioRef.current.play()
            } else {
              narrationAudioRef.current.pause()
            }
          }
        }}
        className="absolute top-6 left-1/2 -translate-x-1/2 z-20 text-white p-4 rounded-full transition-all active:scale-95 backdrop-blur-sm hover:scale-105"
        style={{
          background: 'linear-gradient(135deg, #FF6B35 0%, #F7931E 50%, #DAA520 100%)',
          boxShadow: '0 8px 24px rgba(255, 107, 53, 0.35), inset 0 2px 4px rgba(255, 255, 255, 0.2)',
          border: '2px solid rgba(255, 255, 255, 0.2)',
        }}
        aria-label={isPlaying ? 'Pause' : 'Play'}
      >
        {isPlaying ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white" />}
      </button>

      {/* Navigation arrows - Only show for non-narrated slideshows (manual control) */}
      {!narration && (
        <>
          <button
            onClick={handlePrev}
            disabled={isFirstSlide}
            className="absolute left-6 top-1/2 -translate-y-1/2 z-20 text-amber-200 hover:text-amber-100 p-4 rounded-full transition-all disabled:opacity-20 disabled:cursor-not-allowed backdrop-blur-sm active:scale-95"
            style={{
              background: isFirstSlide
                ? 'rgba(139, 69, 19, 0.2)'
                : 'linear-gradient(135deg, rgba(139, 69, 19, 0.5), rgba(101, 67, 33, 0.5))',
              boxShadow: isFirstSlide
                ? 'none'
                : '0 6px 20px rgba(218, 165, 32, 0.25), inset 0 1px 3px rgba(255, 255, 255, 0.15)',
              border: '1px solid rgba(218, 165, 32, 0.3)',
            }}
            aria-label="Previous"
          >
            <ChevronLeft className="w-7 h-7" />
          </button>

          <button
            onClick={handleNext}
            disabled={isLastSlide}
            className="absolute right-6 top-1/2 -translate-y-1/2 z-20 text-amber-200 hover:text-amber-100 p-4 rounded-full transition-all disabled:opacity-20 disabled:cursor-not-allowed backdrop-blur-sm active:scale-95"
            style={{
              background: isLastSlide
                ? 'rgba(139, 69, 19, 0.2)'
                : 'linear-gradient(135deg, rgba(139, 69, 19, 0.5), rgba(101, 67, 33, 0.5))',
              boxShadow: isLastSlide
                ? 'none'
                : '0 6px 20px rgba(218, 165, 32, 0.25), inset 0 1px 3px rgba(255, 255, 255, 0.15)',
              border: '1px solid rgba(218, 165, 32, 0.3)',
            }}
            aria-label="Next"
          >
            <ChevronRight className="w-7 h-7" />
          </button>
        </>
      )}

      {/* Media display - ALL slides pre-rendered with opacity transitions */}
      <div className="flex items-center justify-center w-full h-full overflow-hidden relative z-[5]" data-slideshow-slides>
        {memories.map((memory, index) => (
          <div
            key={memory.id}
            data-slide-index={index}
            className="absolute inset-0 flex items-center justify-center transition-opacity duration-500 px-2 py-20"
            style={{
              opacity: index === currentIndex ? 1 : 0,
              pointerEvents: index === currentIndex ? 'auto' : 'none',
              zIndex: index === currentIndex ? 1 : 0
            }}
          >
            {renderSlide(memory, index)}
          </div>
        ))}
      </div>

      {/* Start Experience Overlay - Required for narration audio playback (browser autoplay policy) */}
      {narration && !hasStarted && (
        <div className="absolute inset-0 z-[100] flex items-center justify-center backdrop-blur-md bg-black/60">
          <div className="flex flex-col items-center gap-6 max-w-md mx-4">
            {/* Icon */}
            <div
              className="w-24 h-24 rounded-full flex items-center justify-center"
              style={{
                background: 'linear-gradient(135deg, #FF6B35 0%, #F7931E 50%, #DAA520 100%)',
                boxShadow: '0 12px 48px rgba(255, 107, 53, 0.5), inset 0 2px 4px rgba(255, 255, 255, 0.3)',
              }}
            >
              <Play className="w-12 h-12 fill-white text-white ml-1" />
            </div>

            {/* Title */}
            <h2 className="text-3xl font-bold text-amber-100 text-center tracking-wide">
              Gallery Experience
            </h2>

            {/* Description */}
            <p className="text-amber-200/80 text-center text-base leading-relaxed">
              This Gallery includes a narrated audio experience that guides you through the memories.
            </p>

            {/* Error message */}
            {audioError && (
              <div
                className="w-full px-4 py-3 rounded-lg text-red-100 text-sm text-center"
                style={{
                  background: 'linear-gradient(135deg, rgba(220, 38, 38, 0.3), rgba(185, 28, 28, 0.3))',
                  border: '1px solid rgba(220, 38, 38, 0.5)',
                }}
              >
                {audioError}
              </div>
            )}

            {/* Start button */}
            <button
              onClick={() => {
                console.log('🎬 [SlideshowModal] User clicked "Start Experience"')
                setHasStarted(true)
                setAudioError(null)
              }}
              className="text-white px-10 py-5 rounded-full font-bold text-lg flex items-center gap-3 transition-all active:scale-95 hover:scale-105 backdrop-blur-sm"
              style={{
                background: 'linear-gradient(135deg, #FF6B35 0%, #F7931E 50%, #DAA520 100%)',
                boxShadow: '0 12px 40px rgba(255, 107, 53, 0.5), inset 0 2px 4px rgba(255, 255, 255, 0.2)',
                border: '2px solid rgba(255, 255, 255, 0.3)',
              }}
            >
              <Play className="w-6 h-6 fill-white" />
              Start Experience
            </button>

            {/* Hint */}
            <p className="text-amber-200/50 text-sm text-center">
              Tap to begin the cinematic journey
            </p>
          </div>
        </div>
      )}

      {/* Publish Button (shown after review for draft narrations) - Theatrical styling */}
      {showPublishButton && onPublish && (
        <div className="absolute bottom-28 right-6 z-30 flex flex-col items-end gap-3">
          {/* Draft Badge - Cinema theme */}
          {isEditingDraft && (
            <div
              className="backdrop-blur-sm rounded-full px-4 py-2 shadow-lg"
              style={{
                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.3), rgba(217, 119, 6, 0.3))',
                border: '1px solid rgba(245, 158, 11, 0.5)',
                boxShadow: '0 4px 16px rgba(245, 158, 11, 0.3)',
              }}
            >
              <span className="text-amber-100 text-xs font-bold uppercase tracking-wider">
                Editing Draft
              </span>
            </div>
          )}

          {/* Publish Button - Theatrical emerald-teal-amber gradient */}
          <button
            onClick={async () => {
              if (onPublish) {
                await onPublish()
                if (!isPublishing) {
                  onClose() // Close modal after successful publishing
                }
              }
            }}
            disabled={isPublishing}
            className="text-white px-8 py-4 rounded-full font-bold text-base flex items-center gap-3 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 backdrop-blur-sm"
            style={{
              background: isPublishing
                ? 'linear-gradient(135deg, rgba(107, 114, 128, 0.8), rgba(75, 85, 99, 0.8))'
                : 'linear-gradient(135deg, #10B981 0%, #14B8A6 50%, #F59E0B 100%)',
              boxShadow: isPublishing
                ? '0 4px 16px rgba(0, 0, 0, 0.3)'
                : '0 8px 32px rgba(16, 185, 129, 0.4), inset 0 2px 4px rgba(255, 255, 255, 0.2)',
              border: '2px solid rgba(255, 255, 255, 0.2)',
            }}
          >
            {isPublishing ? (
              <>
                <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>Publishing...</span>
              </>
            ) : (
              <>
                <Check className="w-6 h-6" />
                {isEditingDraft ? 'Publish Changes' : 'Publish Gallery'}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )

  return createPortal(modalContent, document.body)
}
