import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export interface UtilityModalProps {
  isOpen: boolean
  onClose: () => void
  // Header
  icon?: ReactNode
  iconColor?: 'primary' | 'green' | 'amber' | 'violet' | 'red' | 'warm'
  title?: string
  description?: string
  // Content
  children?: ReactNode
  // Footer
  footer?: ReactNode
  // Options
  size?: 'sm' | 'md' | 'lg'
  showCloseButton?: boolean
}

const sizeClasses = {
  sm: 'max-w-xs',
  md: 'max-w-sm',
  lg: 'max-w-md',
}

const iconColorClasses = {
  primary: 'bg-primary-100',
  green: 'bg-green-100',
  amber: 'bg-amber-100',
  violet: 'bg-violet-100',
  red: 'bg-red-100',
  warm: 'bg-warm-100',
}

export default function UtilityModal({
  isOpen,
  onClose,
  icon,
  iconColor = 'primary',
  title,
  description,
  children,
  footer,
  size = 'sm',
  showCloseButton = false,
}: UtilityModalProps) {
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

  const sizeClass = sizeClasses[size]
  const iconClass = iconColorClasses[iconColor]

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={`bg-warm-50 rounded-2xl ${sizeClass} w-full shadow-xl overflow-hidden relative max-h-[90vh] overflow-y-auto`}>
        {/* Close button */}
        {showCloseButton && (
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center rounded-full hover:bg-warm-100 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-warm-500" />
          </button>
        )}

        {/* Icon */}
        {icon && (
          <div className="pt-6 pb-2 flex justify-center">
            <div
              className={`w-14 h-14 ${iconClass} rounded-full flex items-center justify-center`}
            >
              {icon}
            </div>
          </div>
        )}

        {/* Title/description */}
        {(title || description) && (
          <div className={`px-6 ${icon ? 'pb-4' : 'pt-6 pb-4'} text-center`}>
            {title && (
              <h2 className="text-xl font-bold text-warm-800 mb-1">{title}</h2>
            )}
            {description && (
              <p className="text-warm-600 text-sm">{description}</p>
            )}
          </div>
        )}

        {/* Content */}
        {children && <div className="px-6">{children}</div>}

        {/* Footer */}
        {footer && <div className="p-6 pt-4">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}
