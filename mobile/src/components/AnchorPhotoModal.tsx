import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Camera, Image as ImageIcon } from 'lucide-react'

interface AnchorPhotoModalProps {
  isOpen: boolean
  onClose: () => void
  photoUrl: string
  memryBoxName: string
  isOwner?: boolean  // True if viewing as owner/creator
}

export default function AnchorPhotoModal({
  isOpen,
  onClose,
  photoUrl,
  memryBoxName,
  isOwner = false
}: AnchorPhotoModalProps) {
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

  // Use portal to render at document root level (above everything including toolbar)
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-8 bg-black/70 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose()
      }}
      onTouchEnd={(e) => {
        e.stopPropagation()
      }}
    >
      <div
        className="relative bg-warm-50 rounded-2xl w-full max-w-[260px] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
          className="absolute top-2 right-2 z-10 p-1.5 bg-black/40 hover:bg-black/60 rounded-full transition-colors"
          aria-label="Close"
        >
          <X className="w-4 h-4 text-white" />
        </button>

        {/* Photo - constrained aspect ratio */}
        <div className="aspect-square bg-warm-100">
          <img
            src={photoUrl}
            alt={`Reference photo for ${memryBoxName}`}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Info section */}
        <div className="p-3 text-center">
          <h3 className="text-base font-semibold text-warm-800 truncate mb-1" title={memryBoxName}>
            {memryBoxName}
          </h3>
          <div className="flex items-center justify-center gap-1.5 text-warm-500">
            {isOwner ? (
              <>
                <ImageIcon className="w-3.5 h-3.5" />
                <p className="text-xs">Reference Photo</p>
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5" />
                <p className="text-xs">Scan to Open</p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
