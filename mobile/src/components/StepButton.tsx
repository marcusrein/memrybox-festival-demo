import { Lock } from 'lucide-react'

type StepState = 'locked' | 'ready' | 'active' | 'complete' | 'reviewed' | 'published'

interface StepButtonProps {
  stepNumber: 1 | 2 | 3
  label: string
  icon: React.ReactNode
  state: StepState
  onClick: () => void
  disabled?: boolean
  subtitle?: string
  isActive?: boolean  // New prop to indicate active tab
  onInfoClick?: () => void  // Optional info button click handler
  showInfoIcon?: boolean  // Show info icon when tip is available
}

export default function StepButton({
  stepNumber: _stepNumber,
  label,
  icon,
  state,
  onClick,
  disabled = false,
  subtitle: _subtitle,
  isActive = false,
  onInfoClick,
  showInfoIcon = false
}: StepButtonProps) {
  // Tab-style appearance - Cinema Production Studio theme
  const getTabStyles = () => {
    // Active tab - warm cream background with golden underline
    if (isActive) {
      return 'bg-gradient-to-b from-amber-50 to-orange-50 text-red-900 border-b-4 border-amber-500 shadow-lg z-10'
    }

    // Locked state
    if (state === 'locked') {
      return 'bg-transparent text-stone-500 cursor-not-allowed opacity-60 border-b-2 border-transparent'
    }

    // Inactive but clickable tabs - warm theatrical undertones
    return 'bg-gradient-to-b from-stone-100/50 to-amber-100/30 hover:from-amber-100/60 hover:to-orange-100/40 text-amber-900 border-b-2 border-transparent hover:border-amber-300 cursor-pointer transition-all duration-300'
  }

  const showLock = state === 'locked'

  return (
    <div className="flex-1 relative">
      <button
        onClick={onClick}
        disabled={disabled || state === 'locked'}
        className={`
          flex items-center gap-1.5 px-2 py-3 w-full font-semibold text-sm
          transition-all duration-300 ease-in-out
          ${getTabStyles()}
          rounded-t-lg
        `}
      >
        {/* Icon */}
        <span className={`w-4 h-4 transition-colors duration-300 ${isActive ? 'text-amber-600' : ''}`}>
          {showLock ? <Lock className="w-4 h-4" /> : icon}
        </span>

        {/* Label */}
        <span className="whitespace-nowrap transition-colors duration-300 text-xs">{label}</span>
      </button>

      {/* Info icon - only show when active and info handler provided - Cinema orange */}
      {isActive && showInfoIcon && onInfoClick && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onInfoClick()
          }}
          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-gradient-to-br from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white flex items-center justify-center shadow-lg transition-all hover:scale-110 z-20"
          style={{
            boxShadow: '0 4px 12px rgba(255, 107, 53, 0.4), inset 0 1px 2px rgba(255, 255, 255, 0.3)'
          }}
          aria-label="Toggle tip"
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </button>
      )}
    </div>
  )
}
