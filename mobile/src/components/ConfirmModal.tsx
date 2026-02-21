import { X, AlertTriangle } from 'lucide-react'
import { useEffect } from 'react'

interface ConfirmModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info'
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Continue',
  cancelText = 'Cancel',
  variant = 'warning'
}: ConfirmModalProps) {
  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  if (!isOpen) return null

  const getVariantStyles = () => {
    switch (variant) {
      case 'danger':
        return {
          icon: 'text-red-500',
          button: 'bg-red-500 hover:bg-red-600 active:bg-red-700'
        }
      case 'warning':
        return {
          icon: 'text-amber-500',
          button: 'bg-amber-500 hover:bg-amber-600 active:bg-amber-700'
        }
      case 'info':
        return {
          icon: 'text-blue-500',
          button: 'bg-blue-500 hover:bg-blue-600 active:bg-blue-700'
        }
    }
  }

  const styles = getVariantStyles()

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 z-50 animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Modal - Bottom sheet on mobile, centered on desktop */}
      <div className="fixed inset-x-0 bottom-0 sm:inset-0 sm:flex sm:items-center sm:justify-center z-50 pointer-events-none">
        <div className="pointer-events-auto bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md sm:mx-4 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200">

          {/* Header */}
          <div className="flex items-start gap-4 p-6 pb-4">
            {/* Icon */}
            <div className={`flex-shrink-0 w-12 h-12 rounded-full bg-${variant === 'danger' ? 'red' : variant === 'warning' ? 'amber' : 'blue'}-50 flex items-center justify-center ${styles.icon}`}>
              <AlertTriangle className="w-6 h-6" />
            </div>

            {/* Title & Close */}
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-bold text-warm-900 pr-8">
                {title}
              </h2>
            </div>

            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-warm-100 active:bg-warm-200 transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5 text-warm-600" />
            </button>
          </div>

          {/* Message */}
          <div className="px-6 pb-6 pt-2">
            <p className="text-warm-700 text-base leading-[1.6] whitespace-pre-line">
              {message}
            </p>
          </div>

          {/* Actions */}
          <div className="flex gap-3 p-6 pt-4 pb-8">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-3 rounded-xl font-semibold text-warm-700 bg-warm-100 hover:bg-warm-200 active:bg-warm-300 transition-colors"
            >
              {cancelText}
            </button>
            <button
              onClick={() => {
                onConfirm()
                onClose()
              }}
              className={`flex-1 px-4 py-3 rounded-xl font-semibold text-white ${styles.button} transition-colors shadow-md`}
            >
              {confirmText}
            </button>
          </div>

        </div>
      </div>
    </>
  )
}
