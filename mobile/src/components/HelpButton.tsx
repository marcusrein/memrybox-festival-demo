import { useState, useEffect } from 'react'
import { Info, X, Send, Sparkles, Heart, Mail } from 'lucide-react'
import type { Screen } from '../types'

interface HelpButtonProps {
  onNavigate?: (screen: Screen, params?: Record<string, any>) => void
}

/**
 * HelpButton component - shows info (i) icon in header
 * If onNavigate is provided, navigates to help-info page
 * Otherwise falls back to showing a quick modal
 */
export default function HelpButton({ onNavigate }: HelpButtonProps) {
  const [showModal, setShowModal] = useState(false)

  // Handle Escape key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showModal) {
        setShowModal(false)
      }
    }
    if (showModal) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [showModal])

  const handleClick = () => {
    console.log('[HelpButton] clicked, onNavigate:', typeof onNavigate)
    if (onNavigate) {
      console.log('[HelpButton] navigating to info')
      onNavigate('info')
    } else {
      console.log('[HelpButton] showing modal (onNavigate not provided)')
      setShowModal(true)
    }
  }

  return (
    <>
      {/* Help button */}
      <button
        onClick={handleClick}
        className="p-2 text-warm-500 hover:text-warm-700 hover:bg-warm-100 active:scale-95 rounded-full transition-all focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2"
        aria-label="Help & Info"
      >
        <Info className="w-5 h-5" />
      </button>

      {/* Fallback Help Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div
            className="absolute inset-0"
            onClick={() => setShowModal(false)}
          />
          <div className="relative bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden">
            {/* Header */}
            <div className="relative">
              <div className="w-full h-20 bg-gradient-to-br from-primary-100 to-warm-100" />

              {/* Close button */}
              <button
                onClick={() => setShowModal(false)}
                className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white active:scale-95 transition-all"
                aria-label="Close"
              >
                <X className="w-5 h-5 text-warm-600" />
              </button>

              {/* Icon badge */}
              <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
                <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50">
                  <Sparkles className="w-6 h-6 text-primary-600" />
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 pt-10 text-center">
              <h2 className="text-xl font-bold text-warm-800 mb-1">What is MemryBox?</h2>
              <p className="text-warm-500 text-sm mb-4">Add Memories to your MemryBox</p>

              {/* Info bullets */}
              <div className="bg-warm-100/70 rounded-xl p-4 mb-4 text-left space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-primary-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <span className="text-base">🎁</span>
                  </div>
                  <div>
                    <p className="text-warm-700 text-sm font-medium">Create</p>
                    <p className="text-warm-500 text-xs">Choose an object, create a MemryBox, fill it with Memories</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Send className="w-4 h-4 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-warm-700 text-sm font-medium">Share</p>
                    <p className="text-warm-500 text-xs">They scan your MemryBox to unlock it</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Heart className="w-4 h-4 text-green-600" />
                  </div>
                  <div>
                    <p className="text-warm-700 text-sm font-medium">A Living MemryBox</p>
                    <p className="text-warm-500 text-xs">A keepsake that grows over time</p>
                  </div>
                </div>
              </div>

              <p className="text-warm-400 text-xs italic mb-4">
                Like a love letter hidden in a jewelry box.
              </p>

              {/* Feedback link */}
              <a
                href="mailto:support@memrybox.co?subject=MemryBox%20Feedback"
                className="flex items-center justify-center gap-1.5 text-warm-500 hover:text-primary-600 text-xs mb-4 transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                Need help? Contact support@memrybox.co
              </a>

              {/* Close button */}
              <button
                onClick={() => setShowModal(false)}
                className="w-full bg-warm-100 hover:bg-warm-200 text-warm-700 py-3 px-6 rounded-xl font-medium active:scale-[0.98] transition-all"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
