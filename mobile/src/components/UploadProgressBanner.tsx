import { useEffect } from 'react'
import { Upload, CheckCircle, XCircle, Loader2 } from 'lucide-react'
import { useAppStore } from '../services/store'

export default function UploadProgressBanner() {
  const { activeUpload, clearActiveUpload } = useAppStore()

  // Auto-dismiss after success/error
  useEffect(() => {
    if (activeUpload?.status === 'complete' || activeUpload?.status === 'error') {
      const timer = setTimeout(() => {
        clearActiveUpload()
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [activeUpload?.status, clearActiveUpload])

  if (!activeUpload) return null

  const { fileName, status, errorMessage, multiFile } = activeUpload

  // Truncate filename for display
  const displayName = fileName.length > 25 ? fileName.slice(0, 22) + '...' : fileName

  // Calculate progress percentage for multi-file uploads
  const progressPercent = multiFile
    ? Math.round(((multiFile.completed + 0.5) / multiFile.total) * 100)
    : status === 'uploading' ? 60 : 90

  // Determine status text
  const getStatusText = () => {
    if (multiFile) {
      if (status === 'complete') {
        return multiFile.failed > 0
          ? `${multiFile.completed} uploaded, ${multiFile.failed} failed`
          : `${multiFile.total} files uploaded!`
      }
      if (status === 'error' && multiFile.completed === 0) {
        return 'All uploads failed'
      }
      return `Uploading ${multiFile.current} of ${multiFile.total}...`
    }
    // Single file
    if (status === 'uploading') return 'Uploading...'
    if (status === 'processing') return 'Processing...'
    if (status === 'complete') return 'Upload complete!'
    if (status === 'error') return 'Upload failed'
    return ''
  }

  // For multi-file completion with failures, use warning styling
  const hasPartialFailure = multiFile && status === 'complete' && multiFile.failed > 0

  return (
    <div className="fixed top-0 left-0 right-0 z-[60] safe-area-top">
      <div className={`mx-3 mt-3 rounded-xl shadow-lg p-3 flex items-center gap-3 ${
        status === 'error'
          ? 'bg-red-50 border border-red-200'
          : hasPartialFailure
            ? 'bg-amber-50 border border-amber-200'
            : status === 'complete'
              ? 'bg-green-50 border border-green-200'
              : 'bg-white border border-warm-200'
      }`}>
        {/* Icon */}
        <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
          status === 'error'
            ? 'bg-red-100'
            : hasPartialFailure
              ? 'bg-amber-100'
              : status === 'complete'
                ? 'bg-green-100'
                : 'bg-primary-100'
        }`}>
          {status === 'uploading' && (
            <Upload className="w-5 h-5 text-primary-600 animate-pulse" />
          )}
          {status === 'processing' && (
            <Loader2 className="w-5 h-5 text-primary-600 animate-spin" />
          )}
          {status === 'complete' && !hasPartialFailure && (
            <CheckCircle className="w-5 h-5 text-green-600" />
          )}
          {hasPartialFailure && (
            <CheckCircle className="w-5 h-5 text-amber-600" />
          )}
          {status === 'error' && (
            <XCircle className="w-5 h-5 text-red-600" />
          )}
        </div>

        {/* Text */}
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-medium truncate ${
            status === 'error'
              ? 'text-red-800'
              : hasPartialFailure
                ? 'text-amber-800'
                : status === 'complete'
                  ? 'text-green-800'
                  : 'text-warm-800'
          }`}>
            {getStatusText()}
          </p>
          <p className={`text-xs truncate ${
            status === 'error'
              ? 'text-red-600'
              : hasPartialFailure
                ? 'text-amber-600'
                : status === 'complete'
                  ? 'text-green-600'
                  : 'text-warm-500'
          }`}>
            {status === 'error' && errorMessage ? errorMessage : displayName}
          </p>
        </div>

        {/* Progress bar (only for uploading/processing) */}
        {(status === 'uploading' || status === 'processing') && (
          <div className="w-16 h-1.5 bg-warm-200 rounded-full overflow-hidden flex-shrink-0">
            <div
              className="h-full bg-primary-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}

        {/* Dismiss button for error/complete */}
        {(status === 'error' || status === 'complete') && (
          <button
            onClick={clearActiveUpload}
            className="p-1 hover:bg-warm-100 rounded-full transition-colors flex-shrink-0"
          >
            <XCircle className="w-4 h-4 text-warm-400" />
          </button>
        )}
      </div>
    </div>
  )
}
