import { Clock, Image as ImageIcon, ChevronRight } from 'lucide-react'

interface UnlockedBoxCardProps {
  qrId: string
  objectName: string
  objectPhoto?: string
  remainingMs: number
  memoryCount: number
  isSharedAccess?: boolean
  onClick: () => void
}

/**
 * Format remaining time for display
 * Shows hours if >1hr, otherwise minutes
 */
function formatRemainingTime(remainingMs: number): string {
  const hours = Math.floor(remainingMs / (1000 * 60 * 60))
  const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60))

  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  return `${minutes}m`
}

export default function UnlockedBoxCard({
  qrId: _qrId,
  objectName,
  objectPhoto,
  remainingMs,
  memoryCount,
  isSharedAccess: _isSharedAccess,
  onClick
}: UnlockedBoxCardProps) {
  const timeDisplay = formatRemainingTime(remainingMs)

  return (
    <button
      onClick={onClick}
      className="w-full bg-warm-50 rounded-2xl p-3 text-left hover:bg-warm-100 transition-all duration-200 cursor-pointer border border-warm-200 shadow-soft active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2"
    >
      <div className="flex items-center gap-3">
        {/* Thumbnail */}
        <div className="w-14 h-14 rounded-xl overflow-hidden bg-warm-200 flex-shrink-0">
          {objectPhoto ? (
            <img
              src={objectPhoto}
              alt={objectName}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-warm-400">
              <ImageIcon className="w-6 h-6" />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm font-medium text-warm-800 truncate">
              {objectName}
            </span>
            <div className="flex items-center gap-2 flex-shrink-0">
              <div className="flex items-center gap-1 text-primary-600">
                <Clock className="w-3 h-3" />
                <span className="text-xs font-medium">{timeDisplay}</span>
              </div>
              <ChevronRight className="w-4 h-4 text-warm-400" />
            </div>
          </div>
          <p className="text-xs text-warm-500">
            {memoryCount} {memoryCount === 1 ? 'memory' : 'memories'}
          </p>
        </div>
      </div>
    </button>
  )
}
