import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, ChevronDown, ChevronUp, Users, Eye } from 'lucide-react'

interface AffectedUser {
  name?: string
  email: string
}

interface ModeChangeWarningModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  warningType: 'to-personal' | 'to-gallery' | 'to-collaborative'
  affectedUsers: AffectedUser[]
  isLoading?: boolean
}

export default function ModeChangeWarningModal({
  isOpen,
  onClose,
  onConfirm,
  warningType,
  affectedUsers,
  isLoading = false
}: ModeChangeWarningModalProps) {
  const [showUserList, setShowUserList] = useState(false)

  if (!isOpen) return null

  const getConfig = () => {
    const hasShares = affectedUsers.length > 0

    switch (warningType) {
      case 'to-personal':
        return {
          icon: <AlertTriangle size={32} className="text-red-600" />,
          iconBg: 'bg-red-100',
          title: 'Switch to Personal MemryBox?',
          description: hasShares
            ? `This will revoke access for ${affectedUsers.length} ${affectedUsers.length === 1 ? 'person' : 'people'}`
            : 'This MemryBox will become private',
          details: hasShares
            ? 'They will receive a notification that access has been removed.'
            : 'You can share this MemryBox again later by switching to Gallery or Collaborative mode.',
          bullets: hasShares
            ? [
                '✗ They will lose all access',
                '✗ They cannot view or download anymore',
                '✓ You can re-share later by switching modes'
              ]
            : null,
          accentColor: 'red'
        }
      case 'to-gallery':
        return {
          icon: <Eye size={32} className="text-blue-600" />,
          iconBg: 'bg-blue-100',
          title: 'Switch to Gallery MemryBox?',
          description: hasShares
            ? `${affectedUsers.length} ${affectedUsers.length === 1 ? 'person' : 'people'} will be changed to view-only`
            : 'Create a narrated slideshow experience',
          details: hasShares
            ? 'They will receive a notification about this change.'
            : 'Everyone you share with will have view-only access. Perfect for polished photo galleries with narration.',
          bullets: hasShares
            ? [
                '✓ View and download memories',
                '✓ Experience narrated slideshow',
                '✗ Cannot add or edit anymore'
              ]
            : [
                '✓ Record narration over slideshow',
                '✓ Recipients can view and download',
                '✗ Recipients cannot add or edit'
              ],
          accentColor: 'blue'
        }
      case 'to-collaborative':
        return {
          icon: <Users size={32} className="text-violet-600" />,
          iconBg: 'bg-violet-100',
          title: 'Switch to Collaborative MemryBox?',
          description: hasShares
            ? `${affectedUsers.length} ${affectedUsers.length === 1 ? 'person' : 'people'} will gain edit access`
            : 'Allow everyone to contribute',
          details: hasShares
            ? 'They will receive a notification about their new permissions.'
            : 'Everyone you share with can add memories, edit content, and comment. Perfect for shared albums.',
          bullets: hasShares
            ? [
                '✓ Add new memories',
                '✓ Edit and delete content',
                '✓ Comment on memories'
              ]
            : [
                '✓ Recipients can add memories',
                '✓ Recipients can edit content',
                '✓ Recipients can comment'
              ],
          accentColor: 'violet'
        }
    }
  }

  const config = getConfig()

  const modalContent = (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation()
        if (!isLoading) onClose()
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl w-[min(420px,90vw)] max-h-[80vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="p-6 text-center border-b border-warm-100">
          {/* Icon */}
          <div className={`w-16 h-16 ${config.iconBg} rounded-full flex items-center justify-center mx-auto mb-4 shadow-md`}>
            {config.icon}
          </div>

          {/* Title */}
          <h2 className="text-xl font-bold text-warm-900 mb-2">
            {config.title}
          </h2>

          {/* Description */}
          <p className="text-sm text-warm-700">
            {config.description}
          </p>

          {/* Expandable User List Toggle */}
          {affectedUsers.length > 0 && (
            <button
              onClick={() => setShowUserList(!showUserList)}
              className="mt-2 text-xs text-violet-600 hover:text-violet-700 font-medium flex items-center gap-1 mx-auto"
            >
              {showUserList ? (
                <>
                  <ChevronUp size={14} />
                  Hide list
                </>
              ) : (
                <>
                  <ChevronDown size={14} />
                  View all
                </>
              )}
            </button>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Expandable User List */}
          {showUserList && affectedUsers.length > 0 && (
            <div className="mb-4 bg-warm-50 rounded-lg p-3 border border-warm-200">
              <p className="text-xs font-medium text-warm-600 mb-2">Affected people:</p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {affectedUsers.map((user, idx) => (
                  <div key={idx} className="text-xs text-warm-700 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-warm-400 flex-shrink-0" />
                    <span>{user.name || user.email}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Details Text */}
          {config.details && (
            <p className="text-sm text-warm-600 mb-4">
              {config.details}
            </p>
          )}

          {/* Bullet Points */}
          {config.bullets && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-warm-600 mb-2">
                {affectedUsers.length > 0
                  ? warningType === 'to-gallery' ? 'They will only be able to:' : 'They will be able to:'
                  : warningType === 'to-gallery' ? 'With Gallery mode:' : 'With Collaborative mode:'}
              </p>
              {config.bullets.map((bullet, idx) => (
                <p key={idx} className="text-sm text-warm-700 pl-2">
                  {bullet}
                </p>
              ))}
            </div>
          )}

          {/* Warning message for Personal mode with existing shares */}
          {warningType === 'to-personal' && affectedUsers.length > 0 && (
            <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-3">
              <p className="text-xs text-amber-800">
                Are you sure you want to continue?
              </p>
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="p-4 border-t border-warm-100 flex gap-3">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 py-3 px-4 rounded-xl font-semibold text-warm-700 bg-warm-100 hover:bg-warm-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className={`flex-1 py-3 px-4 rounded-xl font-semibold text-white transition-all ${
              warningType === 'to-personal'
                ? 'bg-red-600 hover:bg-red-700'
                : warningType === 'to-gallery'
                  ? 'bg-blue-600 hover:bg-blue-700'
                  : 'bg-violet-600 hover:bg-violet-700'
            } disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg active:scale-[0.98]`}
          >
            {isLoading ? 'Switching...' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
