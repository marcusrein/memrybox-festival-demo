import { Camera, ChevronRight } from 'lucide-react'

interface UnopenedBannerProps {
  count: number
  onScanClick: () => void
}

export default function UnopenedBanner({ count, onScanClick }: UnopenedBannerProps) {
  if (count === 0) return null

  return (
    <div className="bg-gradient-to-r from-primary-500 to-primary-600 rounded-xl py-2.5 px-4 mb-4 shadow-soft">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-lg flex-shrink-0">🎁</span>
          <p className="text-white font-medium text-sm truncate">
            {count} unopened
          </p>
        </div>
        <button
          onClick={onScanClick}
          className="bg-white/20 hover:bg-white/30 text-white py-1.5 px-3 rounded-lg font-medium text-sm flex items-center gap-1.5 transition-all flex-shrink-0"
        >
          <Camera size={16} />
          Scan
          <ChevronRight size={14} className="opacity-70" />
        </button>
      </div>
    </div>
  )
}
