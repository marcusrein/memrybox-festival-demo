import { useEffect } from 'react'
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react'
import { useAppStore } from '../services/store'

interface ToastNotificationProps {
  id: string
  message: string
  type: 'info' | 'success' | 'warning' | 'error'
  duration?: number
}

export default function ToastNotification({ id, message, type, duration }: ToastNotificationProps) {
  const hideToast = useAppStore(state => state.hideToast)

  useEffect(() => {
    if (duration && duration > 0) {
      const timer = setTimeout(() => {
        hideToast(id)
      }, duration)

      return () => clearTimeout(timer)
    }
  }, [id, duration, hideToast])

  const handleClose = () => {
    hideToast(id)
  }

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="w-5 h-5 text-green-500" />
      case 'error':
        return <AlertCircle className="w-5 h-5 text-red-500" />
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-yellow-500" />
      default:
        return <Info className="w-5 h-5 text-blue-500" />
    }
  }

  const getBackgroundColor = () => {
    switch (type) {
      case 'success':
        return 'bg-green-50 border-green-200'
      case 'error':
        return 'bg-red-50 border-red-200'
      case 'warning':
        return 'bg-yellow-50 border-yellow-200'
      default:
        return 'bg-blue-50 border-blue-200'
    }
  }

  const getTextColor = () => {
    switch (type) {
      case 'success':
        return 'text-green-800'
      case 'error':
        return 'text-red-800'
      case 'warning':
        return 'text-yellow-800'
      default:
        return 'text-blue-800'
    }
  }

  return (
    <div className={`
      flex items-center gap-3 p-4 rounded-lg border shadow-lg
      ${getBackgroundColor()} ${getTextColor()}
      animate-slide-in-from-top
    `}>
      {getIcon()}
      <div className="flex-1 text-sm font-medium">
        {message}
      </div>
      <button
        onClick={handleClose}
        className="p-1 rounded-full hover:bg-black/10 transition-colors"
        aria-label="Close notification"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}

export function ToastContainer() {
  const toasts = useAppStore(state => state.toasts)

  return (
    <div className="fixed top-0 left-0 right-0 z-50 pointer-events-none">
      <div className="space-y-2 pt-safe-area-top p-4 pointer-events-auto">
        {toasts.map((toast) => (
          <ToastNotification
            key={toast.id}
            id={toast.id}
            message={toast.message}
            type={toast.type}
            duration={toast.duration}
          />
        ))}
      </div>
    </div>
  )
}