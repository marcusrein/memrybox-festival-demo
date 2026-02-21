import { useState } from 'react'
import { Image as ImageIcon, MoreVertical, LogOut, Square, CheckSquare, Pencil, Trash2, EyeOff } from 'lucide-react'
import { Star, Users, Lock, Share, QrCode, Globe, Clock } from '@phosphor-icons/react'
import AnchorPhotoModal from './AnchorPhotoModal'
import type { TriggerType, Tag } from '../types'

export type MemryBoxType = 'received-unopened' | 'received-opened' | 'sent' | 'draft' | 'owned-explore'

interface UnifiedMemryBoxCardProps {
  qrId: string
  displayName: string
  objectPhoto?: string
  type: MemryBoxType
  subtitle: string
  onClick: () => void
  // Unlock status
  isUnlocked?: boolean
  remainingMs?: number
  // Status props (not rendered - status shown in subtitle instead)
  isIndexing?: boolean
  isNewlyReady?: boolean
  // Verification status for object-triggered MemryBoxes
  triggerType?: TriggerType
  testVerifiedAt?: string
  // Whether user is in Create Mode (owned boxes don't need to show Locked)
  isGiverMode?: boolean
  // Visibility mode (privacy setting)
  visibilityMode?: 'private' | 'public' | 'social'
  // Organization features
  tags?: Tag[]
  isFavorited?: boolean
  onToggleFavorite?: (e: React.MouseEvent) => void
  // Click handler for "Shared" badge to open share modal
  onSharedClick?: (e: React.MouseEvent) => void
  // Click handler for "Leave" button (received boxes in Explore mode)
  onLeaveClick?: (e: React.MouseEvent) => void
  // Click handler for "Rescan" (unlocked boxes in Explore mode to reset 24h timer)
  onScanAgainClick?: (e: React.MouseEvent) => void
  // Click handler for "Forget" (hides from Explore without deleting)
  onForgetClick?: (e: React.MouseEvent) => void
  isForgotten?: boolean  // True when showing in Forgotten section (changes button text to "Restore")
  // Click handlers for owned boxes dropdown menu (Create mode only)
  onShareMenuClick?: (e: React.MouseEvent) => void  // Opens share modal
  onRenameClick?: (e: React.MouseEvent) => void     // Opens rename modal
  onDeleteClick?: (e: React.MouseEvent) => void     // Opens delete confirmation
  // Selection mode (for bulk edit operations)
  isSelectable?: boolean
  isSelected?: boolean
  onSelectToggle?: () => void
}

// Helper to format remaining time for unlock timer
function formatRemainingTime(ms: number): string {
  const totalMinutes = Math.floor(ms / 1000 / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  return `${minutes}m`
}

export default function UnifiedMemryBoxCard({
  displayName,
  objectPhoto,
  type,
  subtitle,
  onClick,
  isUnlocked,
  remainingMs,
  isIndexing: _isIndexing,  // Received but not used - status shown in subtitle
  isNewlyReady: _isNewlyReady,  // Received but not used - status shown in subtitle
  triggerType: _triggerType,  // Kept for compat, not used in badge logic anymore
  testVerifiedAt: _testVerifiedAt,  // Kept for compat, verification now optional
  isGiverMode,
  visibilityMode,
  tags,
  isFavorited,
  onToggleFavorite,
  onSharedClick,
  onLeaveClick,
  onScanAgainClick,
  onForgetClick,
  isForgotten = false,
  onShareMenuClick,
  onRenameClick,
  onDeleteClick,
  isSelectable,
  isSelected,
  onSelectToggle,
}: UnifiedMemryBoxCardProps) {
  // Dropdown state for 3-dot menu
  const [showDropdown, setShowDropdown] = useState(false)
  // Anchor photo modal state
  const [showAnchorPhoto, setShowAnchorPhoto] = useState(false)

  // Mode badge - ALWAYS show for all boxes (owned and received)
  // Status (Processing/Ready) only shows in subtitle, never as a badge
  // Lock state shown on thumbnail in Explore mode
  const showModeBadge = (type === 'draft' || type === 'sent' || type === 'owned-explore' || type === 'received-opened' || type === 'received-unopened') && visibilityMode

  const modeBadge = showModeBadge ? (() => {
    switch (visibilityMode) {
      case 'private':
        return { label: 'Personal', icon: Lock, bgColor: 'bg-slate-100', textColor: 'text-slate-700' }
      case 'public':
        return { label: 'Gallery', icon: Globe, bgColor: 'bg-blue-100', textColor: 'text-blue-700' }
      case 'social':
        return { label: 'Collaborative', icon: Users, bgColor: 'bg-violet-100', textColor: 'text-violet-700' }
      default:
        return null
    }
  })() : null

  // Handle click - selection mode vs normal mode
  const handleClick = () => {
    if (isSelectable && onSelectToggle) {
      onSelectToggle()
    } else {
      onClick()
    }
  }

  return (
    <div
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          handleClick()
        }
      }}
      tabIndex={0}
      role="button"
      aria-pressed={isSelected}
      className={`w-full bg-warm-50 hover:bg-warm-100 active:bg-warm-150 rounded-2xl p-3 border transition-all duration-200 text-left group focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2 cursor-pointer ${
        isSelected ? 'border-primary-400 bg-primary-50' : 'border-warm-200'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* Selection checkbox */}
        {isSelectable && (
          <div className="flex-shrink-0">
            {isSelected ? (
              <CheckSquare className="w-5 h-5 text-primary-500" />
            ) : (
              <Square className="w-5 h-5 text-warm-400" />
            )}
          </div>
        )}

        {/* Thumbnail - tappable to view enlarged reference photo */}
        <div className="relative flex-shrink-0">
          {objectPhoto ? (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setShowAnchorPhoto(true)
              }}
              className="w-14 h-14 rounded-xl overflow-hidden bg-warm-200 focus:outline-none focus:ring-2 focus:ring-primary-400"
              aria-label={`View reference photo for ${displayName}`}
            >
              <img
                src={objectPhoto}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            </button>
          ) : (
            <div className="w-14 h-14 rounded-xl overflow-hidden bg-warm-200">
              <div className="w-full h-full flex items-center justify-center">
                <ImageIcon className="w-6 h-6 text-warm-400" />
              </div>
            </div>
          )}

          {/* Lock/Unlock indicator - only show in Explore mode */}
          {!isGiverMode && (
            <>
              {isUnlocked && remainingMs && remainingMs > 0 ? (
                // Unlocked indicator
                <div className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-green-500/90 backdrop-blur-sm flex items-center justify-center">
                  <Lock className="w-3 h-3 text-white" weight="duotone" style={{ transform: 'rotate(0deg)' }} />
                </div>
              ) : (
                // Locked indicator
                <div className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-warm-600/90 backdrop-blur-sm flex items-center justify-center">
                  <Lock className="w-3 h-3 text-white" weight="duotone" />
                </div>
              )}
            </>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <h3 className="text-xs font-medium text-warm-800 truncate" title={displayName}>
            {displayName}
          </h3>
          {/* Subtitle + Star + Tags row - Google Drive style */}
          <div className="text-[11px] text-warm-500 mt-0.5 flex items-center gap-1.5">
            {/* Favorite star */}
            {onToggleFavorite && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleFavorite(e)
                }}
                className={`p-0.5 rounded transition-colors flex-shrink-0 ${
                  isFavorited
                    ? 'text-amber-500 hover:text-amber-600'
                    : 'text-warm-300 hover:text-warm-400'
                }`}
                title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
              >
                <Star className="w-3.5 h-3.5" weight={isFavorited ? 'fill' : 'regular'} />
              </button>
            )}
            {/* Tags */}
            {tags?.slice(0, 2).map((tag, index) => (
              <span key={`${tag.emoji}-${index}`} className="text-sm flex-shrink-0" title={tag.label || tag.emoji}>
                {tag.emoji}
              </span>
            ))}
            {tags && tags.length > 2 && (
              <span className="text-[10px] text-warm-400 flex-shrink-0">+{tags.length - 2}</span>
            )}
            {/* Subtitle - show as pill for Processing/Ready/Timer, otherwise plain text */}
            {subtitle && (
              <>
                {subtitle === 'Processing' ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-violet-100 text-violet-700">
                    <Clock className="w-2.5 h-2.5" weight="duotone" />
                    Processing
                  </span>
                ) : subtitle === 'Ready' ? (
                  // Show timer if unlocked in Explore mode, otherwise show "Ready"
                  !isGiverMode && isUnlocked && remainingMs && remainingMs > 0 ? (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-700">
                      <Clock className="w-2.5 h-2.5" weight="duotone" />
                      {formatRemainingTime(remainingMs)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-700">
                      <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                      </svg>
                      Ready
                    </span>
                  )
                ) : (
                  <span className="truncate text-warm-500">
                    {subtitle}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right side: Badges (stacked) + 3-dot menu */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {/* Badges stacked vertically */}
          <div className="flex flex-col items-end gap-1">
            {/* Mode Badge (Personal/Gallery/Collaborative) - clickable to open share modal if handler provided */}
            {modeBadge && (
            onSharedClick || onShareMenuClick ? (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  if (onSharedClick) onSharedClick(e)
                  else if (onShareMenuClick) onShareMenuClick(e)
                }}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${modeBadge.bgColor} ${modeBadge.textColor} hover:opacity-80 transition-opacity cursor-pointer`}
              >
                <modeBadge.icon className="w-2.5 h-2.5" weight="duotone" />
                {modeBadge.label}
              </button>
            ) : (
              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${modeBadge.bgColor} ${modeBadge.textColor}`}>
                <modeBadge.icon className="w-2.5 h-2.5" weight="duotone" />
                {modeBadge.label}
              </span>
            )
          )}

          {/* Processing/Ready status shown in subtitle instead of badges */}
          {/* Role Badge moved to LockedModal for cleaner cards */}
          {/* Lock state shown on thumbnail */}
          </div>

          {/* 3-dot menu - different options per box type */}
          {(onLeaveClick || onShareMenuClick || onRenameClick || onDeleteClick || onScanAgainClick || onForgetClick) && (
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  e.preventDefault()
                  setShowDropdown(!showDropdown)
                }}
                className="p-1.5 rounded-full hover:bg-warm-200 text-warm-400 hover:text-warm-600 transition-colors active:scale-95"
                title="More options"
                aria-label="More options"
                aria-haspopup="menu"
                aria-expanded={showDropdown}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {/* Dropdown menu */}
              {showDropdown && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={(e) => {
                      e.stopPropagation()
                      e.preventDefault()
                      setShowDropdown(false)
                    }}
                  />
                  <div
                    className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-lg border border-warm-200 py-1 z-50"
                    role="menu"
                  >
                    {/* Share option (owned boxes) */}
                    {onShareMenuClick && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          e.preventDefault()
                          setShowDropdown(false)
                          onShareMenuClick(e)
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-warm-600 hover:bg-warm-50 hover:text-primary-600 transition-colors"
                        role="menuitem"
                      >
                        <Share className="w-4 h-4" weight="duotone" />
                        Share
                      </button>
                    )}
                    {/* Rename option (owned boxes) */}
                    {onRenameClick && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          e.preventDefault()
                          setShowDropdown(false)
                          onRenameClick(e)
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-warm-600 hover:bg-warm-50 hover:text-warm-700 transition-colors"
                        role="menuitem"
                      >
                        <Pencil className="w-4 h-4" />
                        Rename
                      </button>
                    )}
                    {/* Delete option (owned boxes) */}
                    {onDeleteClick && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          e.preventDefault()
                          setShowDropdown(false)
                          onDeleteClick(e)
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 transition-colors"
                        role="menuitem"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                    )}
                    {/* Rescan option (unlocked boxes in Explore mode to reset 24h timer) */}
                    {onScanAgainClick && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          e.preventDefault()
                          console.log('🔍 Dropdown Rescan button clicked')
                          setShowDropdown(false)
                          onScanAgainClick(e)
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-warm-600 hover:bg-warm-50 hover:text-primary-600 transition-colors"
                        role="menuitem"
                      >
                        <QrCode className="w-4 h-4" weight="duotone" />
                        Rescan
                      </button>
                    )}
                    {/* Forget/Restore option */}
                    {onForgetClick && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          e.preventDefault()
                          setShowDropdown(false)
                          onForgetClick(e)
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-warm-600 hover:bg-warm-50 hover:text-warm-700 transition-colors"
                        role="menuitem"
                      >
                        <EyeOff className="w-4 h-4" />
                        {isForgotten ? 'Restore' : 'Forget'}
                      </button>
                    )}
                    {/* Leave option (received boxes) */}
                    {onLeaveClick && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          e.preventDefault()
                          setShowDropdown(false)
                          onLeaveClick(e)
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-warm-600 hover:bg-warm-50 hover:text-red-600 transition-colors"
                        role="menuitem"
                      >
                        <LogOut className="w-4 h-4" />
                        Leave MemryBox
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Anchor Photo Modal */}
      {objectPhoto && (
        <AnchorPhotoModal
          isOpen={showAnchorPhoto}
          onClose={() => setShowAnchorPhoto(false)}
          photoUrl={objectPhoto}
          memryBoxName={displayName}
          isOwner={type === 'draft' || type === 'sent'}
        />
      )}
    </div>
  )
}
