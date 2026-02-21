import { X } from 'lucide-react'
import { clsx } from 'clsx'

interface ErrorMessageProps {
  message: string
  onDismiss?: () => void
  className?: string
}

export default function ErrorMessage({
  message,
  onDismiss,
  className
}: ErrorMessageProps) {
  return (
    <div
      className={clsx(
        'flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg shadow-sm',
        'animate-slide-up',
        className
      )}
    >
      <div className="flex-1 text-sm text-red-800">
        {message}
      </div>

      {onDismiss && (
        <button
          onClick={onDismiss}
          className="flex-shrink-0 p-1 text-red-400 hover:text-red-600 transition-colors focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 rounded"
          aria-label="Dismiss error"
        >
          <X size={16} />
        </button>
      )}
    </div>
  )
}