import { useState, useEffect, useCallback, useRef } from 'react'
import { Check, Loader2, Lock, ChevronRight } from 'lucide-react'
import { api } from '../services/api'

// Poll every 5 minutes for real index status
const POLL_INTERVAL_MS = 5 * 60 * 1000

interface IndexingEngagementPanelProps {
  qrId: string
  activatedAt: Date
  indexingComplete?: boolean
  memoryCount: number
  hasBeenShared: boolean
  hasBeenReviewed: boolean
  onComplete?: () => void
  onAddPhoto: () => void
  onAddVoice: () => void
  onAddNote: () => void
  onReview: () => void
  onShare: () => void
}

type StepStatus = 'completed' | 'in_progress' | 'pending' | 'locked'

interface Step {
  id: string
  label: string
  description: string
  status: StepStatus
}

export default function IndexingEngagementPanel({
  qrId,
  activatedAt,
  indexingComplete: initialIndexingComplete,
  memoryCount: _memoryCount,
  hasBeenShared,
  hasBeenReviewed: _hasBeenReviewed,
  onComplete,
  onAddPhoto: _onAddPhoto,
  onAddVoice: _onAddVoice,
  onAddNote: _onAddNote,
  onReview: _onReview,
  onShare
}: IndexingEngagementPanelProps) {
  // These props kept for API compatibility but not used in simplified design
  void _memoryCount
  void _onAddPhoto
  void _onAddVoice
  void _onAddNote
  void _hasBeenReviewed  // Verification is now optional
  void _onReview         // Verification is now optional
  const [isChecking, setIsChecking] = useState(false)
  const [isComplete, setIsComplete] = useState(initialIndexingComplete === true)
  const [minutesSinceCreation, setMinutesSinceCreation] = useState(0)
  const [reindexTriggered, setReindexTriggered] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)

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

  // Update minutes since creation
  useEffect(() => {
    const updateMinutes = () => {
      const now = Date.now()
      const activatedTime = new Date(activatedAt).getTime()
      // Guard against NaN if activatedAt is invalid
      if (isNaN(activatedTime)) {
        setMinutesSinceCreation(0)
        return
      }
      const elapsed = now - activatedTime
      setMinutesSinceCreation(Math.floor(elapsed / 60000))
    }

    updateMinutes()
    const interval = setInterval(updateMinutes, 60000)
    return () => clearInterval(interval)
  }, [activatedAt])

  // Check API for real index status
  const checkIndexStatus = useCallback(async () => {
    if (isCheckingRef.current || isComplete || hasCalledComplete.current) return

    isCheckingRef.current = true
    setIsChecking(true)

    try {
      const result = await api.checkIndexStatus(qrId)

      if (result.success && result.data) {
        const { indexed, minutesSinceCreation: apiMinutes, reindexTriggered: apiReindex } = result.data

        if (indexed) {
          setIsComplete(true)
          if (!hasCalledComplete.current) {
            hasCalledComplete.current = true
            onCompleteRef.current?.()
          }
        } else {
          if (apiMinutes !== undefined) {
            setMinutesSinceCreation(apiMinutes)
          }
          if (apiReindex) {
            setReindexTriggered(true)
          }
        }
      }
    } catch {
      // Silently fail - will retry
    }

    isCheckingRef.current = false
    setIsChecking(false)
  }, [qrId, isComplete])

  // Check immediately on mount and then periodically
  useEffect(() => {
    if (isComplete) return

    checkIndexStatus()
    const interval = setInterval(checkIndexStatus, POLL_INTERVAL_MS)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrId, isComplete])

  // Don't show if already shared
  if (hasBeenShared) return null

  // Calculate estimated time remaining (typically ~30 min total)
  const estimatedTotalMinutes = 30
  const estimatedRemaining = Math.max(0, estimatedTotalMinutes - minutesSinceCreation)
  const progressPercent = Math.min(100, (minutesSinceCreation / estimatedTotalMinutes) * 100)

  // Build journey steps (Review step removed - verification is now optional)
  const steps: Step[] = [
    {
      id: 'created',
      label: 'MemryBox Created',
      description: 'Your object is registered and ready to hold memories',
      status: 'completed'
    },
    {
      id: 'learning',
      label: 'AI Learning Object',
      description: 'While waiting, add Memories to MemryBox',
      status: isComplete ? 'completed' : 'in_progress'
    },
    {
      id: 'share',
      label: 'Share with Someone',
      description: 'Gift this MemryBox to someone special',
      status: isComplete ? 'pending' : 'locked'
    }
  ]

  const completedCount = steps.filter(s => s.status === 'completed').length
  const nextStep = steps.find(s => s.status === 'pending' || s.status === 'in_progress')

  const handleStepClick = (step: Step) => {
    if (step.status === 'locked') return
    switch (step.id) {
      case 'share':
        if (isComplete) onShare()
        break
    }
  }

  const getStepIcon = (status: StepStatus) => {
    switch (status) {
      case 'completed':
        return <Check className="w-3 h-3 text-white" strokeWidth={3} />
      case 'in_progress':
        return <Loader2 className="w-3 h-3 text-white animate-spin" />
      case 'locked':
        return <Lock className="w-2.5 h-2.5 text-warm-400" />
      default:
        return null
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

  return (
    <div className="mt-4 mb-1">
      {/* Compact Progress Bar - optimized for small screens */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full bg-white/80 backdrop-blur-sm border border-warm-200 rounded-xl p-2.5 shadow-soft hover:shadow-medium transition-all"
      >
        {/* Header with current step info */}
        <div className="flex items-start justify-between mb-1.5">
          <div className="flex-1 min-w-0">
            {isComplete ? (
              // Ready to share state (verification no longer required)
              <div className="flex items-center gap-1.5">
                <span className="text-base">✨</span>
                <div className="min-w-0">
                  <span className="text-xs sm:text-sm font-semibold text-warm-800 block truncate">Ready to share!</span>
                  <span className="text-[10px] sm:text-xs text-warm-500 block truncate">Gift this MemryBox to someone special</span>
                </div>
              </div>
            ) : nextStep ? (
              // Show next step with description
              <div className="flex items-center gap-1.5">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
                  nextStep.status === 'in_progress' ? 'bg-violet-100' : 'bg-primary-100'
                }`}>
                  {nextStep.status === 'in_progress' ? (
                    <Loader2 className="w-3 h-3 text-violet-600 animate-spin" />
                  ) : (
                    <ChevronRight className="w-3 h-3 text-primary-600" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-xs sm:text-sm font-semibold text-warm-800 block truncate">
                    {nextStep.id === 'learning'
                      ? isChecking
                        ? 'Checking AI status...'
                        : reindexTriggered
                          ? 'Re-learning object...'
                          : `AI Learning (~${estimatedRemaining}m left)`
                      : `Next: ${nextStep.label}`}
                  </span>
                  <span className="text-[10px] sm:text-xs text-warm-500 block truncate">{nextStep.description}</span>
                </div>
              </div>
            ) : (
              <span className="text-xs sm:text-sm text-warm-600">Getting ready...</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 ml-2 flex-shrink-0">
            <span className="text-[10px] sm:text-xs text-warm-400 bg-warm-100 px-1.5 py-0.5 rounded">{completedCount}/{steps.length}</span>
            <ChevronRight className={`w-3.5 h-3.5 text-warm-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
          </div>
        </div>

        {/* Mini progress dots */}
        <div className="flex items-center gap-0.5">
          {steps.map((step) => (
            <div
              key={step.id}
              className={`h-1 flex-1 rounded-full transition-all ${
                step.status === 'completed' ? 'bg-green-400' :
                step.status === 'in_progress' ? 'bg-violet-400 animate-pulse' :
                step.status === 'pending' ? 'bg-warm-300' :
                'bg-warm-200'
              }`}
            />
          ))}
        </div>
      </button>

      {/* Expanded Details */}
      {isExpanded && (
        <div className="mt-1.5 bg-white/90 backdrop-blur-sm border border-warm-200 rounded-xl p-3 shadow-soft animate-in slide-in-from-top-2 duration-200">
          {/* Progress bar during indexing */}
          {!isComplete && (
            <div className="mb-3">
              <div className="flex justify-between text-[10px] sm:text-xs text-warm-600 mb-1">
                <span>AI Learning Progress</span>
                <span>{Math.round(progressPercent)}%</span>
              </div>
              <div className="w-full bg-warm-100 rounded-full h-1 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-400 to-purple-500 rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Step list */}
          <div className="space-y-0.5">
            {steps.map((step) => (
              <button
                key={step.id}
                onClick={() => handleStepClick(step)}
                disabled={step.status === 'locked' || step.status === 'completed'}
                className={`w-full flex items-start gap-2 p-2 rounded-lg transition-all ${
                  step.status === 'pending' ? 'hover:bg-warm-50 cursor-pointer' :
                  step.status === 'in_progress' ? 'bg-violet-50/50' :
                  ''
                }`}
              >
                <div className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${getStepBg(step.status)}`}>
                  {getStepIcon(step.status)}
                </div>
                <div className="flex-1 text-left min-w-0">
                  <span className={`text-xs sm:text-sm block truncate ${
                    step.status === 'completed' ? 'text-warm-500 line-through' :
                    step.status === 'in_progress' ? 'text-violet-700 font-medium' :
                    step.status === 'locked' ? 'text-warm-400' :
                    'text-warm-700 font-medium'
                  }`}>
                    {step.label}
                  </span>
                  <span className={`text-[10px] sm:text-xs block truncate ${
                    step.status === 'completed' ? 'text-warm-400' :
                    step.status === 'in_progress' ? 'text-violet-600' :
                    step.status === 'locked' ? 'text-warm-300' :
                    'text-warm-500'
                  }`}>
                    {step.description}
                  </span>
                </div>
                {step.status === 'pending' && (
                  <ChevronRight className="w-3.5 h-3.5 text-warm-400 mt-0.5 flex-shrink-0" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
