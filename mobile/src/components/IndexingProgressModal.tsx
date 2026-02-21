import { useEffect, useState, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2, Check, Lock, ChevronRight, Plus } from 'lucide-react'
import { api } from '../services/api'

interface IndexingProgressModalProps {
  isOpen: boolean
  qrId: string
  objectName: string
  objectPhoto?: string
  indexingComplete?: boolean
  hasBeenReviewed?: boolean
  onClose: () => void
  onAddMemory: () => void
  onReview?: () => void
  onComplete?: () => void
}

type StepStatus = 'completed' | 'in_progress' | 'pending' | 'locked'

interface Step {
  id: string
  label: string
  status: StepStatus
}

/**
 * HeroModal showing AI photo processing progress
 * 2-step journey: Photo Processing → Ready (verification now optional)
 */
export default function IndexingProgressModal({
  isOpen,
  qrId,
  objectName,
  objectPhoto,
  indexingComplete: initialIndexingComplete,
  hasBeenReviewed: _hasBeenReviewed = false,
  onClose,
  onAddMemory,
  onReview: _onReview,
  onComplete
}: IndexingProgressModalProps) {
  // Verification is now optional - props kept for API compatibility
  void _hasBeenReviewed
  void _onReview
  const [isComplete, setIsComplete] = useState(initialIndexingComplete === true)
  const [isChecking, setIsChecking] = useState(false)

  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete
  const hasCalledComplete = useRef(false)
  const isCheckingRef = useRef(false)

  // Update complete state from props
  useEffect(() => {
    if (initialIndexingComplete === true) {
      setIsComplete(true)
    }
  }, [initialIndexingComplete])

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Handle Escape key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  // Check API for real index status when modal opens
  const checkIndexStatus = useCallback(async () => {
    if (isCheckingRef.current || isComplete || hasCalledComplete.current) return

    isCheckingRef.current = true
    setIsChecking(true)

    try {
      const result = await api.checkIndexStatus(qrId)

      if (result.success && result.data) {
        const { indexed } = result.data

        if (indexed) {
          setIsComplete(true)
          if (!hasCalledComplete.current) {
            hasCalledComplete.current = true
            onCompleteRef.current?.()
          }
        }
      }
    } catch {
      // Silently fail
    }

    isCheckingRef.current = false
    setIsChecking(false)
  }, [qrId, isComplete])

  // Check status when modal opens
  useEffect(() => {
    if (isOpen && !isComplete) {
      checkIndexStatus()
    }
  }, [isOpen, isComplete, checkIndexStatus])

  if (!isOpen) return null

  // Build 2-step journey (Review step removed - verification now optional)
  const steps: Step[] = [
    {
      id: 'processing',
      label: 'Photo Processing',
      status: isComplete ? 'completed' : 'in_progress'
    },
    {
      id: 'ready',
      label: 'Ready to Share',
      status: isComplete ? 'completed' : 'locked'
    }
  ]

  const getStepIcon = (status: StepStatus) => {
    switch (status) {
      case 'completed':
        return <Check className="w-3 h-3 text-white" strokeWidth={3} />
      case 'in_progress':
        return <Loader2 className="w-3 h-3 text-white animate-spin" />
      case 'locked':
        return <Lock className="w-2.5 h-2.5 text-warm-400" />
      default:
        return <span className="w-1.5 h-1.5 bg-warm-400 rounded-full" />
    }
  }

  const getStepBg = (status: StepStatus) => {
    switch (status) {
      case 'completed':
        return 'bg-green-500'
      case 'in_progress':
        return 'bg-violet-500'
      case 'locked':
        return 'bg-warm-200'
      default:
        return 'bg-white border-2 border-warm-300'
    }
  }

  // No step click handler needed - Review step removed
  const handleStepClick = (_step: Step) => {
    // No-op - steps are informational only now
  }

  const handleAddMemory = () => {
    onClose()
    onAddMemory()
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose()
      }}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="indexing-modal-title"
        className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with object photo */}
        <div className="relative">
          {objectPhoto ? (
            <div className="w-full h-36 relative">
              <img
                src={objectPhoto}
                alt={objectName}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-warm-50" />
            </div>
          ) : (
            <div className="w-full h-24 bg-gradient-to-br from-violet-100 to-purple-100" />
          )}

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-violet-400"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-warm-600" />
          </button>

          {/* Spinner/check badge */}
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50 ${
              isComplete ? 'bg-green-100' : 'bg-violet-100'
            }`}>
              {isComplete ? (
                <Check className="w-6 h-6 text-green-600" />
              ) : (
                <Loader2 className="w-6 h-6 text-violet-600 animate-spin" />
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 pt-8 text-center">
          <h2 id="indexing-modal-title" className="text-xl font-bold text-warm-800 mb-1">
            {isComplete ? 'Processing Complete!' : 'Photo Processing'}
          </h2>

          <p className="text-violet-600 font-semibold mb-1">"{objectName}"</p>

          {!isComplete && (
            <p className="text-warm-500 text-sm mb-4">
              {isChecking ? 'Checking status...' : 'Usually ready within 30 minutes. You will be emailed when ready.'}
            </p>
          )}

          {/* Indeterminate progress bar - only show during processing */}
          {!isComplete && (
            <div className="mb-4">
              <div className="w-full bg-warm-100 rounded-full h-2 overflow-hidden relative">
                <div
                  className="absolute h-full w-1/3 bg-gradient-to-r from-violet-300 via-violet-500 to-violet-300 rounded-full"
                  style={{
                    animation: 'indeterminate 1.5s ease-in-out infinite'
                  }}
                />
              </div>
              <style>{`
                @keyframes indeterminate {
                  0% { left: -33%; }
                  100% { left: 100%; }
                }
              `}</style>
            </div>
          )}

          {/* 3-step checklist */}
          <div className="bg-warm-100/50 rounded-xl p-3 mb-4 text-left">
            {steps.map((step) => (
              <button
                key={step.id}
                onClick={() => handleStepClick(step)}
                disabled={step.status === 'locked' || step.status === 'completed' || step.status === 'in_progress'}
                className={`w-full flex items-center gap-2.5 py-2 px-1 rounded-lg transition-all ${
                  step.status === 'pending' ? 'hover:bg-warm-100 cursor-pointer' : ''
                }`}
              >
                <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${getStepBg(step.status)}`}>
                  {getStepIcon(step.status)}
                </div>
                <span className={`text-sm flex-1 text-left ${
                  step.status === 'completed' ? 'text-warm-500 line-through' :
                  step.status === 'in_progress' ? 'text-violet-700 font-medium' :
                  step.status === 'locked' ? 'text-warm-400' :
                  'text-warm-700 font-medium'
                }`}>
                  {step.label}
                </span>
                {step.status === 'pending' && (
                  <ChevronRight className="w-4 h-4 text-warm-400 flex-shrink-0" />
                )}
              </button>
            ))}
          </div>

          {/* Quality info - only during processing */}
          {!isComplete && (
            <div className="bg-violet-50 rounded-xl p-3 mb-4 text-left">
              <p className="text-violet-800 text-sm font-medium mb-1">Why the wait?</p>
              <p className="text-violet-600 text-xs leading-relaxed">
                We're analyzing every angle and detail of your object to ensure reliable recognition. This high-quality processing means your MemryBox will work accurately every time.
              </p>
            </div>
          )}

          {/* Encouragement text */}
          {!isComplete && (
            <p className="text-warm-600 text-sm mb-4">
              While waiting, add Memories!
            </p>
          )}

          {/* Primary CTA */}
          <button
            onClick={handleAddMemory}
            className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white py-3.5 px-5 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 shadow-medium transition-all duration-200 transform active:scale-98"
          >
            <Plus className="w-5 h-5" />
            Add a Memory
          </button>

          {/* Close link */}
          <button
            onClick={onClose}
            className="mt-3 text-warm-500 text-sm hover:text-warm-600 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
