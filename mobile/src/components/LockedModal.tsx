import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Lock, Camera, X, Pencil, Eye, Image, Calendar, User } from 'lucide-react'
import type { Screen } from '../types'

interface LockedModalProps {
  isOpen: boolean
  qrId?: string
  objectName?: string
  objectPhoto?: string
  onClose: () => void
  onNavigate?: (screen: Screen, params?: Record<string, any>) => void
  onScanToUnlock?: (qrId?: string) => void  // Alternative to onNavigate for use from HomeScreen
  // Metadata for enriched display (from received boxes)
  userRole?: 'viewer' | 'editor'
  ownerName?: string
  memoryCount?: number
  modifiedDate?: string
}

/**
 * Modal shown when user tries to access a locked MemryBox
 * Educational + encouraging - prompts them to scan the object to unlock for 24 hours
 *
 * DESIGN PATTERN: HeroPhotoModal
 * - Full-width object photo header (h-44) with gradient overlay
 * - Status label overlay at top-left
 * - Centered badge at bottom of header (-bottom-6, overlaps into content)
 * - Content area starts with pt-8 to accommodate badge
 */
export default function LockedModal({
  isOpen,
  qrId,
  objectName,
  objectPhoto,
  onClose,
  onNavigate,
  onScanToUnlock,
  userRole,
  ownerName,
  memoryCount,
  modifiedDate
}: LockedModalProps) {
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

  if (!isOpen) return null

  const handleScanToOpen = () => {
    onClose()
    if (onScanToUnlock) {
      onScanToUnlock(qrId)
    } else if (onNavigate) {
      // Pass targetQrId for context-aware scanning
      onNavigate('unified-scan', qrId ? { targetQrId: qrId } : undefined)
    }
  }

  // Determine if this is a received box (has owner info) vs owned box
  const isReceivedBox = !!ownerName || !!userRole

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
        aria-labelledby="locked-modal-title"
        className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hero Header with object photo - taller like FirstScanGuideModal */}
        <div className="relative">
          {objectPhoto ? (
            <div className="w-full h-44 relative">
              <img
                src={objectPhoto}
                alt={objectName || 'MemryBox'}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-warm-50" />

              {/* Status label overlay at top-left */}
              <div className="absolute top-3 left-3 bg-amber-500/90 backdrop-blur-sm px-2.5 py-1 rounded-full shadow-sm">
                <span className="text-xs font-semibold text-white flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              </div>
            </div>
          ) : (
            <div className="w-full h-28 bg-gradient-to-br from-amber-100 to-warm-100" />
          )}

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-primary-400"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-warm-600" />
          </button>

          {/* Lock icon badge - centered at bottom of photo */}
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
            <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50">
              <Lock className="w-6 h-6 text-amber-600" />
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 pt-8 text-center">
          <h2 id="locked-modal-title" className="text-xl font-bold text-warm-800 mb-1">
            This MemryBox is Locked
          </h2>

          {objectName && (
            <p className="text-primary-600 font-semibold mb-4">"{objectName}"</p>
          )}

          {/* Role badge for received boxes - prominent display */}
          {userRole && (
            <div className="flex justify-center mb-3">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${
                userRole === 'editor'
                  ? 'bg-teal-100 text-teal-700'
                  : 'bg-warm-200 text-warm-600'
              }`}>
                {userRole === 'editor' ? (
                  <><Pencil className="w-4 h-4" /> You can edit</>
                ) : (
                  <><Eye className="w-4 h-4" /> View only</>
                )}
              </span>
            </div>
          )}

          {/* Metadata grid - shows available info in card style */}
          {(ownerName || memoryCount !== undefined || modifiedDate) && (
            <div className="bg-warm-100/50 rounded-xl p-3 mb-4">
              <div className="grid grid-cols-2 gap-2 text-left">
                {/* From (owner) */}
                {ownerName && (
                  <div className="bg-white rounded-lg p-2.5 flex items-center gap-2">
                    <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <User className="w-4 h-4 text-primary-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-warm-400 uppercase tracking-wide">From</p>
                      <p className="text-sm font-medium text-warm-700 truncate">{ownerName}</p>
                    </div>
                  </div>
                )}

                {/* Memories count */}
                {memoryCount !== undefined && (
                  <div className="bg-white rounded-lg p-2.5 flex items-center gap-2">
                    <div className="w-8 h-8 bg-violet-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <Image className="w-4 h-4 text-violet-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-warm-400 uppercase tracking-wide">Memories</p>
                      <p className="text-sm font-medium text-warm-700">{memoryCount}</p>
                    </div>
                  </div>
                )}

                {/* Modified date - spans full width if only item, or takes second row */}
                {modifiedDate && (
                  <div className={`bg-white rounded-lg p-2.5 flex items-center gap-2 ${
                    !ownerName && memoryCount === undefined ? 'col-span-2' : ''
                  }`}>
                    <div className="w-8 h-8 bg-amber-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <Calendar className="w-4 h-4 text-amber-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-warm-400 uppercase tracking-wide">Modified</p>
                      <p className="text-sm font-medium text-warm-700">{modifiedDate}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Instruction text */}
          <p className="text-warm-600 text-sm mb-5">
            {isReceivedBox
              ? 'Find this object and scan it to unlock for 24 hours.'
              : 'Scan to unlock for 24 hours.'}
          </p>

          {/* Primary CTA - Scan button */}
          <button
            onClick={handleScanToOpen}
            className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 active:from-primary-700 active:to-primary-800 text-white py-3.5 px-5 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 shadow-medium transition-all duration-200 transform active:scale-98 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2"
          >
            <Camera className="w-5 h-5" />
            Scan to Open
          </button>

          {/* Secondary action */}
          <button
            onClick={onClose}
            className="mt-3 text-warm-500 text-sm hover:text-warm-600 transition-colors"
          >
            Go back
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
