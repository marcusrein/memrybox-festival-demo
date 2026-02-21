import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, CreditCard } from 'lucide-react'
import { Drawer } from 'vaul'
import { useResponsiveModal } from '../hooks/useResponsiveModal'

interface CreditsConfirmModalProps {
  isOpen: boolean
  credits: number
  isFreeFirst?: boolean  // True if this is user's first MemryBox (free)
  onClose: () => void
  onConfirm: () => void
  onBuyMore?: () => void
}

/**
 * Confirmation modal shown before creating a MemryBox.
 * Shows available MemryBoxes and asks user to confirm.
 */
// Reusable content component used for both mobile drawer and desktop dialog
function ModalContent({
  credits,
  isFreeFirst,
  onClose,
  onConfirm,
  onBuyMore
}: Omit<CreditsConfirmModalProps, 'isOpen'>) {
  return (
    <>
      {/* Header */}
      <div className="relative bg-gradient-to-br from-violet-100 to-purple-100 py-6 rounded-t-2xl">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-violet-400"
          aria-label="Close"
        >
          <X className="w-5 h-5 text-warm-600" />
        </button>

        {/* Gift icon */}
        <div className="flex justify-center">
          <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg">
            <span className="text-3xl">🎁</span>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-5 text-center">
        <h2 id="credits-confirm-title" className="text-xl font-bold text-warm-800 mb-2">
          {isFreeFirst ? 'Create Your First MemryBox!' : 'Create a MemryBox?'}
        </h2>

        {isFreeFirst ? (
          <>
            <p className="text-warm-600 text-sm mb-2">
              <span className="font-semibold text-emerald-600">Your first MemryBox is free!</span> 🎉
            </p>
            <p className="text-warm-500 text-sm mb-6">
              Start preserving your memories today.
            </p>
          </>
        ) : (
          <>
            <p className="text-warm-600 text-sm mb-2">
              You have <span className="font-semibold text-violet-600">{credits} MemryBox{credits === 1 ? '' : 'es'}</span> available.
            </p>
            <p className="text-warm-500 text-sm mb-6">
              This will use 1 of your MemryBoxes.
            </p>
          </>
        )}

        {/* Action buttons */}
        <div className="space-y-3">
          <button
            onClick={onConfirm}
            className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white rounded-xl py-3.5 px-5 font-semibold text-lg shadow-medium transition-all duration-200 transform active:scale-98 flex items-center justify-center gap-2 min-h-12"
          >
            <span className="text-xl">🎁</span>
            Create MemryBox
          </button>
          {onBuyMore && (
            <button
              onClick={onBuyMore}
              className="w-full bg-warm-100 hover:bg-warm-200 text-warm-700 rounded-xl py-3 px-5 font-medium transition-colors flex items-center justify-center gap-2 min-h-12"
            >
              <CreditCard className="w-4 h-4" />
              Buy More
            </button>
          )}
          <button
            onClick={onClose}
            className="text-warm-500 text-sm hover:text-warm-600 transition-colors min-h-11"
          >
            Cancel
          </button>
        </div>
      </div>
    </>
  )
}

export default function CreditsConfirmModal({
  isOpen,
  credits,
  isFreeFirst = false,
  onClose,
  onConfirm,
  onBuyMore
}: CreditsConfirmModalProps) {
  const { isMobile } = useResponsiveModal()

  // Internal state to control drawer animation on mobile
  const [internalOpen, setInternalOpen] = useState(isOpen)

  // Sync internal state with parent's isOpen prop
  useEffect(() => {
    if (isMobile && isOpen) {
      setInternalOpen(true)
    } else if (!isMobile) {
      // On desktop, always sync
      setInternalOpen(isOpen)
    }
  }, [isOpen, isMobile])

  // Handle close with animation on mobile
  const handleClose = () => {
    if (isMobile) {
      // On mobile, trigger drawer animation by setting internal state
      setInternalOpen(false)
      // Wait for animation to complete (300ms), then notify parent
      setTimeout(() => {
        onClose()
      }, 300)
    } else {
      // On desktop, close immediately
      onClose()
    }
  }

  // Prevent body scroll when modal is open (desktop only - Vaul handles this on mobile)
  useEffect(() => {
    if (isOpen && !isMobile) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen, isMobile])

  // Handle Escape key to close modal (desktop only - Vaul handles this on mobile)
  useEffect(() => {
    if (!isMobile) {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && isOpen) {
          handleClose()
        }
      }
      if (isOpen) {
        document.addEventListener('keydown', handleKeyDown)
      }
      return () => document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, isMobile, handleClose])

  // On desktop, unmount when closed. On mobile, keep mounted to preserve Vaul state
  if (!isOpen && !isMobile) return null

  // MOBILE: Bottom sheet drawer
  if (isMobile) {
    return (
      <Drawer.Root
        open={internalOpen}
        onOpenChange={(open) => {
          if (!open) {
            // Animation completed, now notify parent
            onClose()
          }
        }}
        shouldScaleBackground
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-[100] bg-black/40" />
          <Drawer.Content className="fixed bottom-0 left-0 right-0 z-[100] mx-auto w-full max-w-sm bg-warm-50 rounded-t-2xl focus:outline-none flex flex-col">
            <ModalContent
              credits={credits}
              isFreeFirst={isFreeFirst}
              onClose={handleClose}
              onConfirm={onConfirm}
              onBuyMore={onBuyMore}
            />
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )
  }

  // DESKTOP: Centered dialog
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        handleClose()
      }}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="credits-confirm-title"
        className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <ModalContent
          credits={credits}
          isFreeFirst={isFreeFirst}
          onClose={handleClose}
          onConfirm={onConfirm}
          onBuyMore={onBuyMore}
        />
      </div>
    </div>,
    document.body
  )
}
