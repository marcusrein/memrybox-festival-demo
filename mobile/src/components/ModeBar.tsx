import { Info } from 'lucide-react'
import { useAppStore } from '../services/store'

interface ModeBarProps {
  variant: 'expanded' | 'collapsed' | 'hidden'
  onInfoClick?: () => void
}

export default function ModeBar({ variant, onInfoClick }: ModeBarProps) {
  const { isGiverMode } = useAppStore()
  const isExpanded = variant === 'expanded'
  const isHidden = variant === 'hidden'

  // Height classes: expanded = 40px, collapsed = 6px, hidden = 0
  const heightClass = isHidden ? 'h-0' : isExpanded ? 'h-10' : 'h-1.5'

  return (
    <div
      className={`w-full overflow-hidden transition-all duration-[400ms] ease-out ${
        isGiverMode
          ? 'bg-gradient-to-r from-violet-500 to-purple-600'
          : 'bg-gradient-to-r from-primary-400 to-primary-500'
      } ${heightClass}`}
    >
      <div className={`h-full flex items-center justify-center transition-opacity duration-300 ${
        isExpanded ? 'opacity-100' : 'opacity-0'
      }`}>
        <div className="flex items-center gap-2 text-white text-sm font-medium">
          <span className="text-base">{isGiverMode ? '🛠️' : '🔍'}</span>
          <span>{isGiverMode ? 'Create MemryBoxes' : 'Explore MemryBoxes'}</span>
          {onInfoClick && (
            <button
              onClick={onInfoClick}
              className="ml-1 p-1 rounded-full hover:bg-white/20 transition-colors"
            >
              <Info className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
