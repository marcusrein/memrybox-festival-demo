import { Check, Loader2, Lock } from 'lucide-react'

export interface JourneyStep {
  id: string
  label: string
  status: 'completed' | 'in_progress' | 'pending' | 'locked'
  count?: number // For "Add memories (3 added)"
}

interface JourneyChecklistProps {
  steps: JourneyStep[]
  onStepClick?: (stepId: string) => void
}

export default function JourneyChecklist({ steps, onStepClick }: JourneyChecklistProps) {
  const getStepIcon = (status: JourneyStep['status']) => {
    switch (status) {
      case 'completed':
        return (
          <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
            <Check className="w-3 h-3 text-white" strokeWidth={3} />
          </div>
        )
      case 'in_progress':
        return (
          <div className="w-5 h-5 rounded-full bg-violet-500 flex items-center justify-center">
            <Loader2 className="w-3 h-3 text-white animate-spin" />
          </div>
        )
      case 'locked':
        return (
          <div className="w-5 h-5 rounded-full bg-warm-300 flex items-center justify-center">
            <Lock className="w-3 h-3 text-warm-500" />
          </div>
        )
      case 'pending':
      default:
        return (
          <div className="w-5 h-5 rounded-full border-2 border-warm-300 bg-white" />
        )
    }
  }

  const getStepTextClass = (status: JourneyStep['status']) => {
    switch (status) {
      case 'completed':
        return 'text-warm-600 line-through'
      case 'in_progress':
        return 'text-violet-700 font-medium'
      case 'locked':
        return 'text-warm-400'
      case 'pending':
      default:
        return 'text-warm-700'
    }
  }

  const isClickable = (status: JourneyStep['status']) => {
    return status === 'pending' || status === 'completed'
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-warm-500 uppercase tracking-wide mb-3">
        Your Journey
      </p>
      {steps.map((step, index) => (
        <div
          key={step.id}
          className={`flex items-center gap-3 py-1 ${
            isClickable(step.status) && onStepClick ? 'cursor-pointer hover:bg-warm-50 -mx-2 px-2 rounded-lg' : ''
          }`}
          onClick={() => isClickable(step.status) && onStepClick?.(step.id)}
        >
          {/* Vertical connector line */}
          <div className="relative flex flex-col items-center">
            {getStepIcon(step.status)}
            {index < steps.length - 1 && (
              <div className={`absolute top-5 w-0.5 h-4 ${
                step.status === 'completed' ? 'bg-green-300' : 'bg-warm-200'
              }`} />
            )}
          </div>

          {/* Step label */}
          <span className={`text-sm ${getStepTextClass(step.status)}`}>
            {step.label}
            {step.count !== undefined && (
              <span className="text-warm-500 font-normal"> ({step.count} added)</span>
            )}
          </span>
        </div>
      ))}
    </div>
  )
}
