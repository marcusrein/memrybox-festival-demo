import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Camera, X } from 'lucide-react'

interface FirstScanGuideModalProps {
  isOpen: boolean
  qrId: string
  objectName: string
  objectPhoto?: string
  senderName: string
  giftMessage?: string
  onScan: (qrId: string) => void
  onClose: () => void
}

/**
 * Modal shown when recipient taps an unopened MemryBox
 * Shows large photo of the object + gift message to help them find it
 *
 * DESIGN PATTERN: HeroPhotoModal
 * - Full-width object photo header (h-40 to h-44) with gradient overlay
 * - Centered badge at bottom of header (-bottom-6, overlaps into content)
 * - Content area starts with pt-8 to accommodate badge
 * - See also: ObjectSetupConfirmScreen (processing modal), GiftReceivedModal, UnlockSuccessModal
 */
export default function FirstScanGuideModal({
  isOpen,
  qrId,
  objectName,
  objectPhoto,
  senderName,
  giftMessage,
  onScan,
  onClose
}: FirstScanGuideModalProps) {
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
        aria-labelledby="first-scan-modal-title"
        className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with object photo - matches LockedModal style */}
        <div className="relative">
          {objectPhoto ? (
            <div className="w-full h-44 relative">
              <img
                src={objectPhoto}
                alt={objectName}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-warm-50" />
              {/* Gift label overlay - shows sender info since this modal is only for received boxes */}
              <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm px-2.5 py-1.5 rounded-full shadow-sm max-w-[70%]">
                <span className="text-xs font-semibold text-primary-600 flex items-center gap-1">
                  <span>🎁</span>
                  <span className="truncate">Gift from {senderName}</span>
                </span>
              </div>
            </div>
          ) : (
            <div className="w-full h-32 bg-gradient-to-br from-primary-100 to-warm-100" />
          )}

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-primary-400"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-warm-600" />
          </button>

          {/* Gift icon badge - centered at bottom of photo */}
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
            <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50">
              <span className="text-2xl">🎁</span>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 pt-8 text-center">
          <h2 id="first-scan-modal-title" className="text-xl font-bold text-warm-800 mb-1">
            A MemryBox Awaits!
          </h2>

          <p className="text-primary-600 font-semibold mb-1">"{objectName}"</p>
          <p className="text-warm-500 text-sm mb-4">from {senderName}</p>

          {/* Gift message if present */}
          {giftMessage && (
            <div className="bg-primary-50 border border-primary-100 rounded-xl p-3 mb-4">
              <p className="text-warm-700 text-sm italic leading-relaxed">
                "{giftMessage}"
              </p>
            </div>
          )}

          <p className="text-warm-600 text-sm mb-5">
            Find this object and scan it to unlock.
          </p>

          {/* Primary CTA */}
          <button
            onClick={() => onScan(qrId)}
            className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 active:from-primary-700 active:to-primary-800 text-white py-3.5 px-5 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 shadow-medium transition-all duration-200 transform active:scale-98 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2"
          >
            <Camera className="w-5 h-5" />
            Scan to Unlock
          </button>

          {/* Secondary action */}
          <button
            onClick={onClose}
            className="mt-3 text-warm-500 text-sm hover:text-warm-600 transition-colors"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
