/**
 * BottomTabBar - Primary mode switcher for Explore/Create modes
 *
 * Design: Clean, warm, gift-oriented aesthetic matching MemryBox brand
 * - Two tabs: Explore (orange) and Create (violet)
 * - Smooth animated indicator
 * - Safe area handling for notched devices
 */

import { Search, Wrench } from 'lucide-react'
import { useAppStore } from '../services/store'

interface BottomTabBarProps {
  className?: string
}

export default function BottomTabBar({ className = '' }: BottomTabBarProps) {
  const { isGiverMode, toggleGiverMode } = useAppStore()

  // Handle Explore tab click - switch to Explore mode
  const handleExploreClick = () => {
    if (isGiverMode) {
      toggleGiverMode()
    }
    // If already in Explore mode, do nothing - use the "Open MemryBox" button for scanner
  }

  // Handle Create tab click - switch to Create mode
  const handleCreateClick = () => {
    if (!isGiverMode) {
      toggleGiverMode()
    }
    // If already in Create mode, do nothing - use the "Create MemryBox" button for create flow
  }

  return (
    <nav
      className={`
        fixed bottom-0 left-0 right-0 z-40
        bg-white/95 backdrop-blur-md
        border-t border-warm-200/80
        shadow-[0_-4px_20px_rgba(0,0,0,0.06)]
        ${className}
      `}
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="relative flex">
        {/* Animated background indicator */}
        <div
          className={`
            absolute top-1 bottom-1 w-[calc(50%-4px)] mx-1
            rounded-2xl transition-all duration-300 ease-out
            ${isGiverMode
              ? 'translate-x-[calc(100%+4px)] bg-gradient-to-br from-violet-500/20 to-purple-500/20'
              : 'translate-x-0 bg-gradient-to-br from-primary-500/20 to-orange-500/20'
            }
          `}
        />

        {/* Explore Tab */}
        <button
          onClick={handleExploreClick}
          className={`
            relative flex-1 flex flex-col items-center justify-center
            py-2 gap-0.5
            transition-all duration-200
            active:scale-95
            ${!isGiverMode
              ? 'text-primary-600'
              : 'text-warm-500 hover:text-warm-600'
            }
          `}
          aria-label="Switch to Explore mode"
          aria-current={!isGiverMode ? 'page' : undefined}
        >
          <div className={`
            relative p-2 rounded-xl transition-all duration-300
            ${!isGiverMode
              ? 'bg-primary-500 text-white shadow-md shadow-primary-500/30'
              : 'bg-transparent'
            }
          `}>
            <Search
              className={`
                w-4 h-4 transition-transform duration-300
                ${!isGiverMode ? 'scale-110' : 'scale-100'}
              `}
              strokeWidth={!isGiverMode ? 2.5 : 2}
            />
          </div>
          <span className={`
            text-xs font-semibold tracking-wide transition-all duration-200
            ${!isGiverMode ? 'opacity-100' : 'opacity-70'}
          `}>
            Explore
          </span>
        </button>

        {/* Divider */}
        <div className="w-px bg-warm-200/50 my-2" />

        {/* Create Tab */}
        <button
          onClick={handleCreateClick}
          className={`
            relative flex-1 flex flex-col items-center justify-center
            py-2 gap-0.5
            transition-all duration-200
            active:scale-95
            ${isGiverMode
              ? 'text-violet-600'
              : 'text-warm-500 hover:text-warm-600'
            }
          `}
          aria-label="Switch to Create mode"
          aria-current={isGiverMode ? 'page' : undefined}
        >
          <div className={`
            relative p-2 rounded-xl transition-all duration-300
            ${isGiverMode
              ? 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md shadow-violet-500/30'
              : 'bg-transparent'
            }
          `}>
            <Wrench
              className={`
                w-4 h-4 transition-transform duration-300
                ${isGiverMode ? 'scale-110' : 'scale-100'}
              `}
              strokeWidth={isGiverMode ? 2.5 : 2}
            />
          </div>
          <span className={`
            text-xs font-semibold tracking-wide transition-all duration-200
            ${isGiverMode ? 'opacity-100' : 'opacity-70'}
          `}>
            Create
          </span>
        </button>
      </div>
    </nav>
  )
}
