import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import confetti from 'canvas-confetti'

interface GiftReceivedModalProps {
  isOpen: boolean
  objectName: string
  objectPhoto?: string
  giftFromName?: string
  giftMessage?: string
  expiresAt?: string  // ISO timestamp for unlock expiry
  onOpen: () => void
  onClose?: () => void  // Optional close handler for backdrop click
}

// Format expiry time as "Tomorrow at 3:45 PM" or "Today at 3:45 PM"
function formatExpiryTime(expiresAtStr: string): string {
  const expiry = new Date(expiresAtStr)
  const now = new Date()
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)

  const timeStr = expiry.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })

  if (expiry.toDateString() === tomorrow.toDateString()) {
    return `tomorrow at ${timeStr}`
  }

  if (expiry.toDateString() === now.toDateString()) {
    return `today at ${timeStr}`
  }

  const dateStr = expiry.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })
  return `${dateStr} at ${timeStr}`
}

export default function GiftReceivedModal({
  isOpen,
  objectName,
  objectPhoto,
  giftFromName,
  giftMessage,
  expiresAt,
  onOpen,
  onClose
}: GiftReceivedModalProps) {
  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Celebration confetti when gift is received
  useEffect(() => {
    if (isOpen) {
      // Festive gift-opening burst
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.5 },
        colors: ['#F97316', '#FB923C', '#FDBA74', '#8B5CF6', '#A78BFA']
      })
      // Side bursts for extra celebration
      setTimeout(() => {
        confetti({
          particleCount: 40,
          angle: 60,
          spread: 50,
          origin: { x: 0, y: 0.6 },
          colors: ['#F97316', '#FB923C', '#FDBA74']
        })
        confetti({
          particleCount: 40,
          angle: 120,
          spread: 50,
          origin: { x: 1, y: 0.6 },
          colors: ['#F97316', '#FB923C', '#FDBA74']
        })
      }, 100)
    }
  }, [isOpen])

  if (!isOpen) return null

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
        role="dialog"
        aria-modal="true"
        aria-labelledby="gift-modal-title"
        className="relative bg-warm-50 rounded-2xl shadow-xl max-w-sm w-full overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with object photo */}
        <div className="relative">
          {objectPhoto ? (
            <div className="w-full h-40 relative">
              <img
                src={objectPhoto}
                alt={objectName}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-primary-500/30 via-transparent to-warm-50" />
            </div>
          ) : (
            <div className="w-full h-28 bg-gradient-to-br from-primary-100 to-warm-100" />
          )}

          {/* Gift icon badge */}
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
            <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50 animate-circle-fill">
              <span className="text-2xl animate-check-bounce">🎁</span>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 pt-8 text-center">
          <h1 id="gift-modal-title" className="text-xl font-bold text-warm-800 mb-1">
            Welcome to your MemryBox!
          </h1>
          <p className="text-primary-600 font-semibold mb-2">"{objectName}"</p>

          {/* Gift From */}
          {giftFromName && (
            <p className="text-warm-500 text-sm mb-3">
              from {giftFromName}
            </p>
          )}

          {/* Gift Message */}
          {giftMessage && (
            <div className="bg-primary-50 border border-primary-100 rounded-xl p-3 mb-4">
              <p className="text-warm-700 text-sm italic leading-relaxed">
                "{giftMessage}"
              </p>
            </div>
          )}

          {/* Access info */}
          <p className="text-warm-500 text-sm mb-5">
            {expiresAt
              ? `You have access until ${formatExpiryTime(expiresAt)}. Scan again anytime to extend.`
              : 'You have 24-hour access. Scan again anytime to extend.'
            }
          </p>

          {/* Open Button */}
          <button
            onClick={onOpen}
            className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white py-3.5 px-5 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 shadow-medium transition-all duration-200 transform active:scale-98"
          >
            <span className="text-xl">🎁</span>
            Open Your MemryBox
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
