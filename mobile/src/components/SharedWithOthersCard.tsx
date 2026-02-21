import { Image as ImageIcon, ChevronRight, Users } from 'lucide-react'
import type { ShareRecipient } from '../types'

interface SharedWithOthersCardProps {
  qrId: string
  memryBoxName: string
  objectPhoto?: string
  recipients: ShareRecipient[]
  onClick: () => void
}

export default function SharedWithOthersCard({
  memryBoxName,
  objectPhoto,
  recipients,
  onClick
}: SharedWithOthersCardProps) {
  // Build share summary text
  const getShareSummary = () => {
    if (recipients.length === 0) return 'Not sent yet'
    const firstEmail = recipients[0].email
    if (recipients.length === 1) return `Sent to ${firstEmail}`
    return `Sent to ${firstEmail} +${recipients.length - 1} more`
  }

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
              <div className="flex items-center gap-1 text-primary-600">
                <Users className="w-3 h-3" />
                <span className="text-xs font-medium">{recipients.length}</span>
              </div>
              <ChevronRight className="w-4 h-4 text-warm-400" />
            </div>
          </div>
          <p className="text-xs text-warm-500">
            {getShareSummary()}
          </p>
        </div>
      </div>
    </button>
  )
}
