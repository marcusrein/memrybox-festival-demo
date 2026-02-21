import { Check, Edit3, EyeOff, AlertCircle } from 'lucide-react'

interface GalleryStatusBannerProps {
  status: 'published' | 'unpublished' | 'draft'
  version?: number
  onEdit?: () => void
  onUnpublish?: () => void
  onCancelEdit?: () => void
  isEditingDraft?: boolean
  isEditingLoading?: boolean
}

export default function GalleryStatusBanner({
  status,
  version: _version = 1,
  onEdit,
  onUnpublish: _onUnpublish,
  onCancelEdit,
  isEditingDraft = false,
  isEditingLoading = false
}: GalleryStatusBannerProps) {
  // Published status - Gallery is live (warm emerald with golden undertones)
  if (status === 'published' && !isEditingDraft) {
    return (
      <div className="bg-gradient-to-r from-emerald-100/90 via-teal-100/80 to-amber-100/70 border-l-4 border-emerald-600 px-3 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-700 flex-shrink-0" />
          <span className="text-sm font-bold text-emerald-900">Gallery Live</span>
        </div>
        {onEdit && (
          <button
            onClick={onEdit}
            disabled={isEditingLoading}
            className="flex items-center gap-1.5 bg-white hover:bg-amber-50 border border-amber-400 text-amber-800 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          >
            <Edit3 className="w-3.5 h-3.5" />
            {isEditingLoading ? 'Loading...' : 'Edit'}
          </button>
        )}
      </div>
    )
  }

  // Unpublished status - Gallery is offline
  if (status === 'unpublished') {
    return (
      <div className="bg-gradient-to-r from-amber-100/80 to-orange-100/80 border-l-4 border-amber-500 px-3 py-2 flex items-center gap-2">
        <EyeOff className="w-4 h-4 text-amber-700 flex-shrink-0" />
        <span className="text-sm font-bold text-amber-900">Gallery Unpublished</span>
      </div>
    )
  }

  // Editing published Gallery - draft mode (zero downtime) - Warm amber/orange cinema theme
  if (isEditingDraft) {
    return (
      <div className="bg-gradient-to-r from-amber-100/90 via-orange-100/80 to-red-100/70 border-l-4 border-amber-600 px-3 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-amber-700 flex-shrink-0" />
          <span className="text-sm font-bold text-amber-900">Editing Draft</span>
        </div>
        {onCancelEdit && (
          <button
            onClick={onCancelEdit}
            className="bg-white hover:bg-stone-50 border border-stone-400 text-stone-700 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors shadow-sm"
          >
            Cancel
          </button>
        )}
      </div>
    )
  }

  // Draft status - creating new Gallery (warm burgundy/amber theatrical tones)
  if (status === 'draft') {
    return (
      <div className="bg-gradient-to-r from-orange-100/80 via-amber-100/80 to-yellow-100/70 border-l-4 border-orange-500 px-3 py-2">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-orange-700 flex-shrink-0" />
          <span className="text-sm font-bold text-orange-900">Gallery Draft</span>
        </div>
        <p className="text-xs text-amber-700 mt-1 ml-6">Not visible until you publish</p>
      </div>
    )
  }

  return null
}
