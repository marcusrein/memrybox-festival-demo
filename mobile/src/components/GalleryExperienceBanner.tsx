import { Sparkles, Eye, X } from 'lucide-react'

interface GalleryExperienceBannerProps {
  onPreview: () => void  // Opens slideshow in preview mode
  onDismiss: () => void  // Hides banner permanently
}

/**
 * Educational banner shown to Gallery creators in Create Mode.
 * Explains that recipients will see an auto-playing slideshow experience.
 * Includes preview button and dismissible.
 */
export default function GalleryExperienceBanner({
  onPreview,
  onDismiss
}: GalleryExperienceBannerProps) {
  return (
    <div className="bg-gradient-to-r from-blue-500 via-purple-500 to-violet-600 text-white p-4 rounded-xl shadow-lg mb-4 relative">
      {/* Dismiss button */}
      <button
        onClick={onDismiss}
        className="absolute top-2 right-2 p-1 rounded-full hover:bg-white/20 transition-colors"
        aria-label="Dismiss banner"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Content */}
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 mt-0.5">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-base mb-1">
            🎨 Creating Gallery Experience
          </h3>
          <p className="text-sm text-white/90 mb-3">
            Recipients will see this as an auto-playing slideshow when they unlock it.
            Use <strong>Arrange</strong> to set the order and tell your story.
          </p>

          <button
            onClick={onPreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-sm font-medium transition-colors"
          >
            <Eye className="w-4 h-4" />
            Preview Experience
          </button>
        </div>
      </div>
    </div>
  )
}
