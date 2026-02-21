import { useState, useRef, useEffect } from 'react'
import { Info, X, Star, Loader2, ChevronRight } from 'lucide-react'
import AnchorPhotoModal from './AnchorPhotoModal'
import type { Tag } from '../types'

interface NavigationBarProps {
  title?: string
  subtitle?: string
  subtitleInfoIcon?: boolean
  subtitleInfoTooltip?: string
  thumbnail?: string
  thumbnailIsOwner?: boolean  // Whether the viewer is the owner of this MemryBox
  tags?: Tag[]
  isFavorited?: boolean
  onToggleFavorite?: () => void
  onBack?: () => void
  rightAction?: React.ReactNode
  showBorder?: boolean
  showProgressBar?: boolean
  onSubtitleTap?: () => void  // Makes subtitle tappable (for indexing progress)
  bottomSection?: React.ReactNode  // Optional content below main row (e.g., welcome message, storage)
  subtitlePrefix?: React.ReactNode  // Optional element before subtitle (e.g., privacy badge)
}

export default function NavigationBar({
  title,
  subtitle,
  subtitleInfoIcon,
  subtitleInfoTooltip,
  thumbnail,
  thumbnailIsOwner = false,
  tags,
  isFavorited,
  onToggleFavorite,
  onBack,
  rightAction,
  showBorder = true,
  showProgressBar = false,
  onSubtitleTap,
  bottomSection,
  subtitlePrefix
}: NavigationBarProps) {
  const [showTooltip, setShowTooltip] = useState(false)
  const [showAnchorPhoto, setShowAnchorPhoto] = useState(false)
  const tooltipRef = useRef<HTMLDivElement>(null)

  // Close tooltip when clicking outside
  useEffect(() => {
    if (!showTooltip) return

    const handleClickOutside = (e: MouseEvent) => {
      if (tooltipRef.current && !tooltipRef.current.contains(e.target as Node)) {
        setShowTooltip(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showTooltip])
  // Don't render anything if no navigation elements are provided
  if (!title && !subtitle && !onBack && !rightAction && !thumbnail) {
    return null
  }

  return (
    <div className={`bg-warm-50 ${showBorder ? 'border-b border-warm-300' : ''}`}>
      <div className="px-4 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {onBack && (
              <button
                onClick={onBack}
                className="p-2 hover:bg-warm-100 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5 text-warm-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            )}
            {thumbnail && (
              <button
                onClick={() => setShowAnchorPhoto(true)}
                className="w-12 h-12 rounded-xl overflow-hidden bg-warm-200 flex-shrink-0 focus:outline-none focus:ring-2 focus:ring-primary-400"
                aria-label={`View reference photo for ${title || 'MemryBox'}`}
              >
                <img
                  src={thumbnail}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </button>
            )}
            {(title || subtitle) && (
              <div className="flex-1 min-w-0">
                {title && (
                  <div className="flex items-center gap-1.5">
                    <h1 className="text-sm font-semibold text-warm-800 truncate flex-1 min-w-0">{title}</h1>
                    {/* Favorite star - next to title */}
                    {onToggleFavorite && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          onToggleFavorite()
                        }}
                        className={`p-0.5 rounded transition-colors flex-shrink-0 ${
                          isFavorited
                            ? 'text-amber-500 hover:text-amber-600'
                            : 'text-warm-300 hover:text-warm-400'
                        }`}
                        title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFavorited ? 'fill-current' : ''}`} />
                      </button>
                    )}
                  </div>
                )}
                {/* Subtitle + Tags row */}
                <div className="text-[11px] text-warm-500 mt-0.5 flex items-center gap-1.5 relative min-w-0">
                  {/* Tags */}
                  {tags?.slice(0, 2).map((tag, index) => (
                    <span key={`${tag.emoji}-${index}`} className="text-sm flex-shrink-0" title={tag.label || tag.emoji}>
                      {tag.emoji}
                    </span>
                  ))}
                  {tags && tags.length > 2 && (
                    <span className="text-[10px] text-warm-400 flex-shrink-0">+{tags.length - 2}</span>
                  )}
                  {/* Subtitle prefix (e.g., privacy badge) */}
                  {subtitlePrefix && (
                    <div className="flex-shrink-0">
                      {subtitlePrefix}
                    </div>
                  )}
                  {/* Subtitle - with optional tap handler for indexing progress */}
                  {subtitle && (
                    onSubtitleTap ? (
                      <button
                        onClick={onSubtitleTap}
                        className="flex items-center gap-1.5 text-[11px] text-warm-500 hover:text-warm-600 transition-colors min-w-0"
                      >
                        <Loader2 className="w-3 h-3 text-violet-500 animate-spin flex-shrink-0" />
                        <span className="truncate">{subtitle}</span>
                        <ChevronRight className="w-3 h-3 text-warm-400 flex-shrink-0" />
                      </button>
                    ) : (
                      <span className="truncate text-warm-400" title={subtitle}>{subtitle}</span>
                    )
                  )}
                  {subtitleInfoIcon && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setShowTooltip(!showTooltip)
                      }}
                      className="p-0.5 hover:bg-warm-100 rounded-full transition-colors flex-shrink-0"
                    >
                      <Info className="w-3.5 h-3.5 text-primary-400 hover:text-primary-600" />
                    </button>
                  )}

                  {/* Tooltip popover */}
                  {showTooltip && subtitleInfoTooltip && (
                    <div
                      ref={tooltipRef}
                      className="absolute top-full left-0 mt-2 z-50 w-72 bg-white rounded-xl shadow-lg border border-warm-200 p-3 animate-in fade-in slide-in-from-top-1 duration-200"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm text-warm-700 leading-relaxed">{subtitleInfoTooltip}</p>
                        <button
                          onClick={() => setShowTooltip(false)}
                          className="p-1 hover:bg-warm-100 rounded-full transition-colors flex-shrink-0"
                        >
                          <X className="w-3.5 h-3.5 text-warm-400" />
                        </button>
                      </div>
                      {/* Arrow pointing up */}
                      <div className="absolute -top-1.5 left-4 w-3 h-3 bg-white border-l border-t border-warm-200 transform rotate-45" />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          {rightAction && (
            <div className="flex items-center gap-1 flex-shrink-0">
              {rightAction}
            </div>
          )}
        </div>

        {/* Bottom section with divider (e.g., welcome message, storage) */}
        {bottomSection && (
          <div className="border-t border-warm-300 mt-2 pt-1.5">
            {bottomSection}
          </div>
        )}
      </div>
      {/* Full-width progress bar - outside padding for edge-to-edge effect */}
      {showProgressBar && (
        <div className="h-1.5 bg-warm-200 overflow-hidden relative">
          {/* Animated indeterminate progress bar */}
          <div
            className="absolute h-full w-1/3 bg-gradient-to-r from-primary-300 via-primary-500 to-primary-300 rounded-full"
            style={{
              animation: 'indeterminate 1.5s ease-in-out infinite'
            }}
          />
          <style>{`
            @keyframes indeterminate {
              0% { left: -33%; }
              100% { left: 100%; }
            }
          `}</style>
        </div>
      )}

      {/* Anchor Photo Modal */}
      {thumbnail && (
        <AnchorPhotoModal
          isOpen={showAnchorPhoto}
          onClose={() => setShowAnchorPhoto(false)}
          photoUrl={thumbnail}
          memryBoxName={title || 'MemryBox'}
          isOwner={thumbnailIsOwner}
        />
      )}
    </div>
  )
}