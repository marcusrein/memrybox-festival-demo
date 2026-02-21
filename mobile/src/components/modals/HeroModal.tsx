import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export interface HeroModalProps {
  isOpen: boolean
  onClose: () => void
  // Header
  photo?: string
  photoAlt?: string
  photoHeight?: 'sm' | 'md' | 'lg'
  gradientColor?: 'primary' | 'green' | 'amber' | 'violet' | 'red'
  // Badge
  badge?: ReactNode
  badgeColor?: 'primary' | 'green' | 'amber' | 'violet' | 'red'
  // Content
  children: ReactNode
  // Footer
  footer?: ReactNode
  // Options
  showCloseButton?: boolean
}

const photoHeightClasses = {
  sm: 'h-24',
  md: 'h-36',
  lg: 'h-44',
}

const gradientClasses = {
  primary: 'from-primary-500/30',
  green: 'from-green-500/30',
  amber: 'from-amber-500/30',
  violet: 'from-violet-500/30',
  red: 'from-red-500/30',
}

const badgeColorClasses = {
  primary: 'bg-primary-100',
  green: 'bg-green-100',
  amber: 'bg-amber-100',
  violet: 'bg-violet-100',
  red: 'bg-red-100',
}

export default function HeroModal({
  isOpen,
  onClose,
  photo,
  photoAlt = 'Modal image',
  photoHeight = 'md',
  gradientColor = 'primary',
  badge,
  badgeColor = 'primary',
  children,
  footer,
  showCloseButton = true,
}: HeroModalProps) {
  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Handle Escape key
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

  const heightClass = photoHeightClasses[photoHeight]
  const gradientClass = gradientClasses[gradientColor]
  const badgeClass = badgeColorClasses[badgeColor]

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto max-h-[90vh] overflow-y-auto">
        {/* Photo header */}
        <div className="relative">
          {photo ? (
            <div className={`w-full ${heightClass} relative`}>
              <img
                src={photo}
                alt={photoAlt}
                className="w-full h-full object-cover"
              />
              <div
                className={`absolute inset-0 bg-gradient-to-b ${gradientClass} via-transparent to-warm-50`}
              />
            </div>
          ) : (
            <div className="w-full h-24 bg-gradient-to-br from-primary-100 to-warm-100" />
          )}

          {/* Badge */}
          {badge && (
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
              <div
                className={`w-12 h-12 ${badgeClass} rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50`}
              >
                {badge}
              </div>
            </div>
          )}

          {/* Close button */}
          {showCloseButton && (
            <button
              onClick={onClose}
              className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5 text-warm-600" />
            </button>
          )}
        </div>

        {/* Content */}
        <div className={`p-4 ${badge ? 'pt-8' : 'pt-4'} text-center`}>
          {children}
        </div>

        {/* Footer */}
        {footer && <div className="px-4 pb-4">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}
