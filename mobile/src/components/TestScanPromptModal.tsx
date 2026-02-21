import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Camera, X, Loader2, Target } from 'lucide-react'

interface TestScanPromptModalProps {
  isOpen: boolean
  objectName?: string
  objectPhoto?: string
  isIndexing?: boolean  // True if Vision API is still indexing
  onClose: () => void
  onTestScan: () => void  // Navigate to scan screen in test mode
}

/**
 * Modal shown when user wants to optionally test their object-triggered MemryBox.
 * Test scanning is now optional - this modal can be triggered from gallery options.
 */
export default function TestScanPromptModal({
  isOpen,
  objectName,
  objectPhoto,
  isIndexing = false,
  onClose,
  onTestScan
}: TestScanPromptModalProps) {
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

  const handleTestScan = () => {
    onClose()
    onTestScan()
  }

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
        aria-labelledby="test-scan-modal-title"
          className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
          onClick={(e) => e.stopPropagation()}
        >
        {/* Header with object photo */}
        <div className="relative">
          {objectPhoto ? (
            <div className="w-full h-36 relative">
              <img
                src={objectPhoto}
                alt={objectName || 'MemryBox'}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-white" />
            </div>
          ) : (
            <div className="w-full h-24 bg-gradient-to-br from-violet-100 to-purple-100" />
          )}

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-violet-400"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-warm-600" />
          </button>

          {/* Target icon badge */}
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
            <div className="w-12 h-12 bg-violet-100 rounded-full flex items-center justify-center shadow-lg border-4 border-white">
              <Target className="w-6 h-6 text-violet-600" />
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 pt-8 text-center">
          <h2 id="test-scan-modal-title" className="text-xl font-bold text-warm-800 mb-1">
            Test Your MemryBox
          </h2>

          {objectName && (
            <p className="text-violet-600 font-semibold mb-3">"{objectName}"</p>
          )}

          <p className="text-warm-600 text-sm mb-5">
            Verify scanning works before sharing!
          </p>

          {/* Indexing warning */}
          {isIndexing && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-5 flex items-start gap-3">
              <Loader2 className="w-5 h-5 text-amber-600 animate-spin flex-shrink-0 mt-0.5" />
              <div className="text-left">
                <p className="text-amber-800 text-sm font-medium">Still Learning</p>
                <p className="text-amber-600 text-xs">
                  Our AI needs about 30 minutes to learn your object. Please wait before testing.
                </p>
              </div>
            </div>
          )}

          {/* Primary CTA - Test Scan button */}
          <button
            onClick={handleTestScan}
            disabled={isIndexing}
            className={`w-full py-3.5 px-5 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 shadow-medium transition-all duration-200 transform active:scale-98 focus:outline-none focus:ring-2 focus:ring-offset-2 ${
              isIndexing
                ? 'bg-warm-200 text-warm-400 cursor-not-allowed'
                : 'bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 active:from-violet-700 active:to-purple-800 text-white focus:ring-violet-400'
            }`}
          >
            {isIndexing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Please Wait...
              </>
            ) : (
              <>
                <Camera className="w-5 h-5" />
                Test Now
              </>
            )}
          </button>

          {/* Secondary action */}
          <button
            onClick={onClose}
            className="mt-3 text-warm-500 text-sm hover:text-warm-600 transition-colors"
          >
            I'll do this later
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
