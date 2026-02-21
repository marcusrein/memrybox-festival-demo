import { Image as ImageIcon, ChevronRight } from 'lucide-react'

interface SharedWithMeCardProps {
  qrId: string
  memryBoxName: string
  objectPhoto?: string
  ownerName?: string
  isOpened: boolean
  onClick: () => void
}

export default function SharedWithMeCard({
  memryBoxName,
  objectPhoto,
  ownerName,
  isOpened,
  onClick
}: SharedWithMeCardProps) {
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
              alt={memryBoxName}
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
              {memryBoxName || 'Unnamed MemryBox'}
            </span>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className={`text-xs px-2 py-0.5 rounded-full ${
                isOpened
                  ? 'bg-green-100 text-green-700'
                  : 'bg-warm-100 text-warm-600'
              }`}>
                {isOpened ? 'opened' : 'unopened'}
              </span>
              <ChevronRight className="w-4 h-4 text-warm-400" />
            </div>
          </div>
          <p className="text-xs text-warm-500">
            {ownerName ? `from: ${ownerName}` : 'Sent to you'}
          </p>
        </div>
      </div>
    </button>
  )
}
