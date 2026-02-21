import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Unlock, Clock, ArrowRight, Sparkles, Eye } from 'lucide-react'

interface UnlockSuccessModalProps {
  isOpen: boolean
  objectName: string
  objectPhoto?: string
  expiresAt: string
  onViewMemories: (dontShowAgain: boolean) => void
  onClose?: () => void  // Optional close handler for backdrop click
}

/**
 * Format expiry time for display
 * Shows "Tomorrow at 3:45 PM" or "Today at 3:45 PM"
 */
function formatExpiryTime(expiresAt: string): string {
  const expiry = new Date(expiresAt)
  const now = new Date()
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)

  const timeStr = expiry.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })

  if (expiry.toDateString() === tomorrow.toDateString()) {
    return `Tomorrow at ${timeStr}`
  }

  if (expiry.toDateString() === now.toDateString()) {
    return `Today at ${timeStr}`
  }

  const dateStr = expiry.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })
  return `${dateStr} at ${timeStr}`
}

/**
 * Modal shown when user successfully unlocks a MemryBox via scan
 * Celebrates the unlock and shows expiry time
 */
export default function UnlockSuccessModal({
  isOpen,
  objectName,
  objectPhoto,
  expiresAt,
  onViewMemories,
  onClose
}: UnlockSuccessModalProps) {
  const [dontShowAgain, setDontShowAgain] = useState(false)

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  if (!isOpen) return null

  const expiryDisplay = formatExpiryTime(expiresAt)

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        if (onClose) onClose()
      }}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden animate-in zoom-in-95 duration-300 my-auto"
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
              <div className="absolute inset-0 bg-gradient-to-b from-green-500/20 via-transparent to-warm-50" />
            </div>
          ) : (
            <div className="w-full h-24 bg-gradient-to-br from-green-100 to-warm-100" />
          )}

          {/* Unlock icon badge */}
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
            <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50">
              <Unlock className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 pt-10 text-center">
          <h2 className="text-xl font-bold text-warm-800 mb-1">MemryBox Unlocked!</h2>
          <p className="text-primary-600 font-semibold mb-4">"{objectName}"</p>

          {/* Info bullets */}
          <div className="bg-warm-100/70 rounded-xl p-4 mb-4 text-left space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <Eye className="w-4 h-4 text-green-600" />
              </div>
              <div>
                <p className="text-warm-700 text-sm font-medium">Full Access</p>
                <p className="text-warm-500 text-xs">Browse all memories inside</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <Clock className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <p className="text-warm-700 text-sm font-medium">Open Until</p>
                <p className="text-warm-500 text-xs">{expiryDisplay}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-primary-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <Sparkles className="w-4 h-4 text-primary-600" />
              </div>
              <div>
                <p className="text-warm-700 text-sm font-medium">Rescan Anytime</p>
                <p className="text-warm-500 text-xs">Get another 24-hour window</p>
              </div>
            </div>
          </div>

          {/* Don't show again checkbox */}
          <label className="flex items-center justify-center gap-2 cursor-pointer mb-4">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="w-4 h-4 text-primary-500 border-warm-300 rounded focus:ring-primary-400"
            />
            <span className="text-warm-500 text-xs">Don't show this again</span>
          </label>

          {/* CTA Button */}
          <button
            onClick={() => onViewMemories(dontShowAgain)}
            className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white py-4 px-6 rounded-xl font-semibold text-lg flex items-center justify-center gap-3 shadow-medium transition-all duration-200 transform active:scale-98"
          >
            View Memories
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
