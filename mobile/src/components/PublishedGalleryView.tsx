import { Play, Pencil, Share2, Eye, X } from 'lucide-react'
import type { GalleryNarration } from '../types'

interface PublishedGalleryViewProps {
  narration: GalleryNarration
  memoryCount: number
  objectName: string
  objectPhoto?: string
  onPlay: () => void
  onEdit: () => void
  onShare: () => void
  onClose: () => void
}

export default function PublishedGalleryView({
  narration,
  memoryCount,
  objectName,
  objectPhoto,
  onPlay,
  onEdit,
  onShare,
  onClose
}: PublishedGalleryViewProps) {
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-50 via-purple-50 to-warm-50 p-4">
      <div className="max-w-lg mx-auto pt-6">

        {/* Status Badge */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 bg-green-100 border border-green-300 rounded-full px-3 py-1.5">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            <span className="text-green-700 text-xs font-bold uppercase tracking-wide">
              Published & Live
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-warm-500 hover:text-warm-700 transition-colors p-2"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hero Card */}
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-warm-200">

          {/* Object Photo */}
          {objectPhoto && (
            <div className="relative h-48 bg-gradient-to-br from-violet-100 to-purple-100">
              <img
                src={objectPhoto}
                alt={objectName}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />

              {/* Title Overlay */}
              <div className="absolute bottom-4 left-4 right-4">
                <h1 className="text-2xl font-bold text-white mb-1 drop-shadow-lg">
                  {objectName}
                </h1>
                <p className="text-white/90 text-sm drop-shadow">
                  Gallery Experience
                </p>
              </div>
            </div>
          )}

          {/* Stats */}
          <div className="p-6">
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="text-center">
                <div className="text-3xl font-bold text-violet-600">
                  {memoryCount}
                </div>
                <div className="text-warm-600 text-sm">Memories</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-violet-600">
                  {formatDuration(narration.duration)}
                </div>
                <div className="text-warm-600 text-sm">Duration</div>
              </div>
            </div>

            {/* Info Message */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
              <div className="flex items-start gap-3">
                <Eye className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-blue-900 text-sm font-semibold mb-1">
                    Viewers see this experience
                  </p>
                  <p className="text-blue-700 text-xs leading-relaxed">
                    Anyone who scans this MemryBox will experience your narrated slideshow with {memoryCount} memories.
                  </p>
                </div>
              </div>
            </div>

            {/* Published Date */}
            {narration.publishedAt && (
              <p className="text-warm-500 text-xs text-center mb-6">
                Published {new Date(narration.publishedAt).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric'
                })}
              </p>
            )}

            {/* Action Buttons */}
            <div className="space-y-3">
              {/* Play */}
              <button
                onClick={onPlay}
                className="w-full bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white py-3.5 rounded-xl font-semibold flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.98]"
              >
                <Play className="w-5 h-5" />
                Preview Experience
              </button>

              {/* Edit */}
              <button
                onClick={onEdit}
                className="w-full bg-white hover:bg-warm-50 text-violet-600 border-2 border-violet-300 py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <Pencil className="w-5 h-5" />
                Edit Draft
              </button>

              {/* Share */}
              <button
                onClick={onShare}
                className="w-full bg-warm-100 hover:bg-warm-200 text-warm-700 py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <Share2 className="w-5 h-5" />
                Share MemryBox
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
