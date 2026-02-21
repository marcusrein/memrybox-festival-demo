import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Mail, Trash2, Check, Loader2, User, MessageSquare, AlertTriangle, Eye, Lock, Users, MoreVertical } from 'lucide-react'
import { api } from '../services/api'
import { useAppStore } from '../services/store'
import { analytics } from '../config/posthog'
import type { ShareRole } from '../types'
import ModeChangeWarningModal from './ModeChangeWarningModal'

interface ShareModalProps {
  isOpen: boolean
  onClose: () => void
  qrId: string
  memryBoxName: string
  objectPhoto?: string
  currentUserAddress: string
  visibilityMode?: 'private' | 'public' | 'social'
  /** Callback when shares change (created/revoked) - use to refresh parent state */
  onShareChange?: () => void
}

interface ShareEntry {
  shareId: string
  sharedWith: string
  role: ShareRole
  status: string
  createdAt: string
  acceptedAt: string | null
  firstViewedAt?: string | null  // When they actually scanned/unlocked the MemryBox
  giftFromName?: string
  giftMessage?: string
  scanBypassUntil?: string | null
  failedScanCount?: number
}

export default function ShareModal({
  isOpen,
  onClose,
  qrId,
  memryBoxName,
  objectPhoto,
  currentUserAddress: _currentUserAddress,
  visibilityMode = 'social',
  onShareChange
}: ShareModalProps) {
  const { isGiverMode, showToast, user } = useAppStore()

  // Mode selector state
  const [showModeSelector, setShowModeSelector] = useState(false)
  const [localVisibilityMode, setLocalVisibilityMode] = useState(visibilityMode)
  const [isChangingMode, setIsChangingMode] = useState(false)
  const [showWarningModal, setShowWarningModal] = useState(false)
  const [pendingModeChange, setPendingModeChange] = useState<'private' | 'public' | 'social' | null>(null)

  // Form state
  const [email, setEmail] = useState('')
  const [selectedRole, setSelectedRole] = useState<'viewer' | 'editor'>('viewer')
  const [giftFromName, setGiftFromName] = useState('')
  const [giftMessage, setGiftMessage] = useState('')

  // Set default role based on visibility mode
  useEffect(() => {
    const defaultRole = localVisibilityMode === 'social' ? 'editor' : 'viewer'
    setSelectedRole(defaultRole)
  }, [localVisibilityMode])

  // Data state
  const [shares, setShares] = useState<ShareEntry[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)

  // Derived state - filter for all active recipients (multi-recipient support)
  const recipients = shares.filter(s => ['viewer', 'editor'].includes(s.role) && !['revoked', 'declined', 'left'].includes(s.status))
  const hasRecipients = recipients.length > 0

  // Handle close
  const handleClose = () => {
    onClose()
  }

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Handle Escape key to close modal
  useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && isOpen && !showConfirmation) {
          handleClose()
        }
      }
      if (isOpen) {
        document.addEventListener('keydown', handleKeyDown)
      }
      return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, showConfirmation, handleClose])

  // Load shares when modal opens
  useEffect(() => {
    if (isOpen) {
      // Sync local state with prop to prevent flickering when switching between MemryBoxes
      setLocalVisibilityMode(visibilityMode)
      setShowModeSelector(false)

      loadShares()
      setEmail('')
      setSelectedRole('viewer')
      setGiftFromName('')
      setGiftMessage('')
      setError(null)
      setSuccessMessage(null)
      setShowConfirmation(false)
      setOpenMenuId(null)
    } else {
      // Close menu when modal closes
      setOpenMenuId(null)
    }
  }, [isOpen, qrId, visibilityMode])

  // Clear messages after timeout
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 5000)
      return () => clearTimeout(timer)
    }
  }, [successMessage])

  const loadShares = async () => {
    setIsLoading(true)
    setError(null)

    try {
      const result = await api.getShares(qrId)
      if (result.success && result.data) {
        // Deduplicate shares by shareId to prevent display issues
        const sharesData = result.data.shares || []
        const uniqueShares = Array.from(
          new Map(sharesData.map(share => [share.shareId, share])).values()
        )
        setShares(uniqueShares)
      } else {
        setError(result.error || 'Failed to load shares')
      }
    } catch (err) {
      setError('Failed to load shares')
    } finally {
      setIsLoading(false)
    }
  }

  const handleShareWithRecipient = () => {
    if (!email.trim()) {
      setError('Please enter an email address')
      return
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      setError('Please enter a valid email address')
      return
    }

    setError(null)
    analytics.shareInitiated(selectedRole)
    setShowConfirmation(true)
  }

  const confirmAndShare = async () => {
    setShowConfirmation(false)
    setIsSending(true)
    setError(null)

    try {
      const result = await api.createShare(
        qrId,
        email.trim(),
        selectedRole,
        giftFromName.trim() || undefined,
        giftMessage.trim() || undefined
      )

      // Ignore TEST_SCAN_REQUIRED errors (test scans no longer required)
      if ((result.success && result.data) || result.error === 'TEST_SCAN_REQUIRED') {
        analytics.shareCompleted()
        setSuccessMessage(`Invitation sent to ${email}`)
        showToast(`Invitation sent to ${email}!`, 'success')
        setEmail('')
        setGiftFromName('')
        setGiftMessage('')
        // Wait for shares to load before notifying parent
        await loadShares()
        // Notify parent to refresh share status (e.g., to show "Shared with xxx" badge)
        onShareChange?.()
      } else {
        setError(result.error || 'Failed to send MemryBox')
      }
    } catch (err) {
      setError('Failed to send MemryBox')
    } finally {
      setIsSending(false)
    }
  }

  const handleRevokeAccess = async (shareId: string) => {
    try {
      const result = await api.revokeShare(shareId)
      if (result.success) {
        // Close modal, refresh parent state, and show toast
        handleClose()
        onShareChange?.()  // Trigger parent to refresh share status
        showToast('Access revoked', 'success')
      } else {
        setError(result.error || 'Failed to revoke access')
      }
    } catch (err) {
      setError('Failed to revoke access')
    }
  }


  const handleModeChange = (newMode: 'private' | 'public' | 'social') => {
    if (newMode === localVisibilityMode) {
      setShowModeSelector(false)
      return
    }

    // Always show warning modal for educational purposes
    setPendingModeChange(newMode)
    setShowWarningModal(true)
  }

  const executeModeChange = async (newMode: 'private' | 'public' | 'social') => {
    setIsChangingMode(true)
    setShowWarningModal(false)
    setPendingModeChange(null)

    try {
      const result = await api.changeMemryBoxVisibility(qrId, newMode)

      if (result.success) {
        setLocalVisibilityMode(newMode)
        setShowModeSelector(false)

        // Notify parent to refresh
        onShareChange?.()
      } else {
        showToast(result.error || 'Failed to update privacy mode', 'error')
      }
    } catch (err) {
      showToast('Failed to update privacy mode', 'error')
    } finally {
      setIsChangingMode(false)
    }
  }

  const handleWarningConfirm = () => {
    if (pendingModeChange) {
      executeModeChange(pendingModeChange)
    }
  }

  const handleWarningCancel = () => {
    setShowWarningModal(false)
    setPendingModeChange(null)
  }

  // Unmount when closed
  if (!isOpen) return null

  // Modal content element
  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="relative bg-warm-50 shadow-xl w-[min(440px,90vw)] overflow-hidden flex flex-col rounded-2xl max-h-[90vh] transition-all duration-300 ease-in-out"
      style={{ willChange: 'height' }}
    >
      {/* HERO SECTION - Mode-First Design */}
      <div className="relative transition-all duration-300 ease-in-out">
        {/* Background with mode-specific gradient */}
        {objectPhoto ? (
          <div className="w-full h-48 relative">
            <img
              src={objectPhoto}
              alt={memryBoxName}
              className="w-full h-full object-cover"
            />
            <div className={`absolute inset-0 transition-all duration-300 ease-in-out ${
              localVisibilityMode === 'private'
                ? 'bg-gradient-to-b from-slate-900/80 via-slate-900/60 to-warm-50'
                : localVisibilityMode === 'public'
                  ? 'bg-gradient-to-b from-blue-900/80 via-blue-900/60 to-warm-50'
                  : 'bg-gradient-to-b from-violet-900/80 via-violet-900/60 to-warm-50'
            }`} />
          </div>
        ) : (
          <div className={`w-full h-48 transition-all duration-300 ease-in-out ${
            localVisibilityMode === 'private'
              ? 'bg-gradient-to-br from-slate-100 via-slate-50 to-warm-50'
              : localVisibilityMode === 'public'
                ? 'bg-gradient-to-br from-blue-100 via-blue-50 to-warm-50'
                : 'bg-gradient-to-br from-violet-100 via-violet-50 to-warm-50'
          }`} />
        )}

        {/* Close button */}
        <button
          onClick={handleClose}
          className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/90 hover:bg-white transition-colors shadow-lg z-20"
          aria-label="Close"
        >
          <X className="w-5 h-5 text-warm-700" />
        </button>

        {/* Hero Content - Centered on background */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 py-6">
          {/* Large Mode Icon */}
          <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-3 shadow-xl transition-all duration-300 ease-in-out ${
            localVisibilityMode === 'private'
              ? 'bg-slate-100 border-4 border-slate-200'
              : localVisibilityMode === 'public'
                ? 'bg-blue-100 border-4 border-blue-200'
                : 'bg-violet-100 border-4 border-violet-200'
          }`}>
            {localVisibilityMode === 'private' && <Lock size={32} className="text-slate-700" />}
            {localVisibilityMode === 'public' && <Eye size={32} className="text-blue-700" />}
            {localVisibilityMode === 'social' && <Users size={32} className="text-violet-700" />}
          </div>

          {/* Mode Badge */}
          <div className={`text-xs font-bold mb-2 px-3 py-1 rounded-full inline-block transition-all duration-300 ease-in-out ${
            objectPhoto ? 'bg-white/30 text-white backdrop-blur-md border border-white/30' :
            localVisibilityMode === 'private' ? 'bg-slate-200 text-slate-800' :
            localVisibilityMode === 'public' ? 'bg-blue-200 text-blue-800' :
            'bg-violet-200 text-violet-800'
          }`} style={objectPhoto ? { textShadow: '0 2px 4px rgba(0,0,0,0.5)' } : {}}>
            {localVisibilityMode === 'private' && 'Personal MemryBox'}
            {localVisibilityMode === 'public' && 'Gallery MemryBox'}
            {localVisibilityMode === 'social' && 'Collaborative MemryBox'}
          </div>

          {/* MemryBox Name - Main Title */}
          <h1 className={`text-2xl font-bold mb-3 transition-all duration-300 ease-in-out ${
            objectPhoto ? 'text-white' :
            localVisibilityMode === 'private' ? 'text-slate-900' :
            localVisibilityMode === 'public' ? 'text-blue-900' :
            'text-violet-900'
          }`} style={objectPhoto ? { textShadow: '0 2px 8px rgba(0,0,0,0.8)' } : {}}>
            {memryBoxName}
          </h1>

        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5 min-h-[400px] transition-all duration-300 ease-in-out relative">
        {/* Loading Overlay - doesn't replace content, overlays on top */}
        {isLoading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-warm-50/80 backdrop-blur-sm">
            <Loader2 className="w-6 h-6 text-warm-400 animate-spin" />
          </div>
        )}

        {/* Mode Selector Expandable Panel */}
        {showModeSelector && (
          <div className="mb-5 bg-warm-50 rounded-2xl p-4 border border-warm-200 animate-in fade-in slide-in-from-top-2 duration-200">
            <p className="text-xs font-medium text-warm-600 mb-3">Switch to:</p>
            <div className="space-y-2 mb-3">
              {(['private', 'public', 'social'] as const).filter(mode => mode !== localVisibilityMode).map((mode) => (
                <button
                  key={mode}
                  onClick={() => handleModeChange(mode)}
                  disabled={isChangingMode}
                  className="w-full text-left p-3 rounded-xl border-2 border-warm-200 hover:border-warm-300 bg-white transition-all disabled:opacity-50"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                      mode === 'private' ? 'bg-slate-100' :
                      mode === 'public' ? 'bg-blue-100' :
                      'bg-violet-100'
                    }`}>
                      {mode === 'private' && <Lock size={20} className="text-slate-700" />}
                      {mode === 'public' && <Eye size={20} className="text-blue-700" />}
                      {mode === 'social' && <Users size={20} className="text-violet-700" />}
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-bold text-warm-800 mb-0.5">
                        {mode === 'private' && 'Personal MemryBox'}
                        {mode === 'public' && 'Gallery MemryBox'}
                        {mode === 'social' && 'Collaborative MemryBox'}
                      </div>
                      <div className="text-xs text-warm-600">
                        {mode === 'private' && 'Just for you - sharing disabled'}
                        {mode === 'public' && 'All shares get view-only access'}
                        {mode === 'social' && 'All shares can add & edit'}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

          {/* Error/Success Messages */}
          {error && (
            <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm text-center animate-in fade-in slide-in-from-top-2 duration-200">
              {error}
            </div>
          )}
          {successMessage && (
            <div className="mb-3 p-3 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm flex items-center justify-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
              <Check className="w-4 h-4" />
              {successMessage}
            </div>
          )}

          {/* Content always rendered - no loading state replacement */}
          {localVisibilityMode === 'private' ? (
            // PRIVATE MODE - Just for you
            <div className="text-center py-12 px-4 transition-all duration-300 ease-in-out">
              <div className="max-w-xs mx-auto">
                <p className="text-sm font-medium text-slate-800 mb-2">
                  This is a Personal MemryBox
                </p>
                <p className="text-xs text-slate-600 mb-6">
                  Switch to Gallery (view-only) or Collaborative (everyone edits) to enable sharing.
                </p>

                <button
                  onClick={() => setShowModeSelector(true)}
                  className="w-full bg-gradient-to-r from-blue-500 to-violet-600 hover:from-blue-600 hover:to-violet-700 text-white py-3 px-6 rounded-xl font-semibold text-sm shadow-md hover:shadow-lg active:scale-[0.98] transition-all duration-200"
                >
                  Change Type
                </button>
              </div>
            </div>
          ) : (
            // PUBLIC / SOCIAL MODE - Sharing enabled
            <div className="transition-all duration-300 ease-in-out">
              {/* People with Access - Google Drive style */}
              <div className="mb-6">
                <p className="text-sm font-medium text-warm-800 mb-2">
                  People with access
                </p>

                {/* Permission explanation based on MemryBox type */}
                <div className={`mb-3 p-2.5 rounded-lg text-xs transition-all duration-300 ease-in-out ${
                  localVisibilityMode === 'public'
                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                    : 'bg-violet-50 text-violet-800 border border-violet-200'
                }`}>
                  <div className="flex items-center justify-between gap-3">
                    {localVisibilityMode === 'public' ? (
                      <div className="flex items-start gap-2 flex-1">
                        <Eye className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                        <span>
                          <strong>Gallery MemryBox:</strong> Invited people can view only, not edit.
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 flex-1">
                        <Users className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                        <span>
                          <strong>Collaborative MemryBox:</strong> Invited people can add, edit, and comment on memrys.
                        </span>
                      </div>
                    )}

                    {/* Change Type Button */}
                    <button
                      onClick={() => setShowModeSelector(!showModeSelector)}
                      className={`text-xs font-semibold px-3 py-1 rounded-md transition-all whitespace-nowrap ${
                        localVisibilityMode === 'public'
                          ? 'bg-blue-200 hover:bg-blue-300 text-blue-800'
                          : 'bg-violet-200 hover:bg-violet-300 text-violet-800'
                      }`}
                    >
                      {showModeSelector ? '✕ Cancel' : 'Change Type'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  {/* Owner (you) - Always shown first */}
                  <div className="flex items-center gap-3 p-3 rounded-lg hover:bg-warm-50 transition-all duration-200">
                    <div className="w-10 h-10 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0">
                      <User className="w-5 h-5 text-violet-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-warm-900">
                        {user?.displayName || user?.email || _currentUserAddress} <span className="text-warm-500 font-normal">(you)</span>
                      </p>
                    </div>
                    <span className="text-xs text-warm-500 font-medium">Owner</span>
                  </div>

                  {/* Recipients List */}
                  {recipients.map((r) => {
                    // Extract name from email (e.g., "taelynhunt@gmail.com" -> "Taelyn Hunt")
                    const emailUsername = r.sharedWith.split('@')[0]
                    const displayName = emailUsername
                      .split(/[._-]/)
                      .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
                      .join(' ')

                    const initials = displayName
                      .split(' ')
                      .map(n => n[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2)

                    const isPending = r.status === 'pending'
                    const hasScanned = !!r.firstViewedAt

                    // Generate random color for avatar based on email
                    const colors = [
                      { bg: 'bg-blue-100', text: 'text-blue-700' },
                      { bg: 'bg-green-100', text: 'text-green-700' },
                      { bg: 'bg-purple-100', text: 'text-purple-700' },
                      { bg: 'bg-pink-100', text: 'text-pink-700' },
                      { bg: 'bg-orange-100', text: 'text-orange-700' },
                    ]
                    const colorIndex = r.sharedWith.charCodeAt(0) % colors.length
                    const color = colors[colorIndex]

                    return (
                      <div key={r.shareId} className="group flex items-center gap-3 p-3 rounded-lg hover:bg-warm-50 transition-all duration-200 animate-in fade-in slide-in-from-left-2">
                        {/* Avatar with initials */}
                        <div className={`w-10 h-10 rounded-full ${color.bg} flex items-center justify-center flex-shrink-0`}>
                          <span className={`text-sm font-semibold ${color.text}`}>{initials}</span>
                        </div>

                        {/* Name/Email + Status */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-warm-900 truncate">
                                {displayName}
                              </p>
                              <p className="text-xs text-warm-500 truncate">
                                {r.sharedWith}
                              </p>
                            </div>
                            {isPending && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-700 flex-shrink-0">
                                Pending
                              </span>
                            )}
                            {hasScanned && (
                              <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                            )}
                          </div>
                        </div>

                        {/* Role + Actions */}
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-warm-500 font-medium hidden sm:block">
                            {r.role === 'editor' ? 'Editor' : 'Viewer'}
                          </span>

                          {/* 3-dot menu */}
                          <div className="relative">
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                setOpenMenuId(openMenuId === r.shareId ? null : r.shareId)
                              }}
                              className="p-2 hover:bg-warm-100 rounded-lg transition-all"
                              aria-label="More options"
                            >
                              <MoreVertical className="w-4 h-4 text-warm-600" />
                            </button>

                            {/* Dropdown menu */}
                            {openMenuId === r.shareId && (
                              <>
                                {/* Backdrop to close menu */}
                                <div
                                  className="fixed inset-0 z-[60]"
                                  onClick={() => setOpenMenuId(null)}
                                />

                                {/* Menu */}
                                <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-lg shadow-xl border border-warm-200 py-1 z-[70] animate-in fade-in slide-in-from-top-2 duration-200">
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null)
                                      handleRevokeAccess(r.shareId)
                                    }}
                                    className="w-full px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-3 transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    Remove access
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Share Form - Always visible */}
              <div>
                {/* Email */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-warm-700 mb-2">
                    {hasRecipients ? 'Add another person' : 'Share with'}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-warm-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="recipient@email.com"
                      className="w-full pl-10 pr-4 py-3 border border-warm-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent text-sm bg-white transition-all duration-200"
                    />
                  </div>
                </div>

                {/* From Name */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-warm-700 mb-2">
                    Your name <span className="text-warm-400 font-normal">(optional)</span>
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-warm-400" />
                    <input
                      type="text"
                      value={giftFromName}
                      onChange={(e) => setGiftFromName(e.target.value)}
                      placeholder="e.g., Mom & Dad"
                      className="w-full pl-10 pr-4 py-3 border border-warm-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent text-sm bg-white transition-all duration-200"
                    />
                  </div>
                </div>

                {/* Personal Message */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-warm-700 mb-2">
                    Personal message <span className="text-warm-400 font-normal">(optional)</span>
                  </label>
                  <div className="relative">
                    <MessageSquare className="absolute left-3 top-3 w-5 h-5 text-warm-400" />
                    <textarea
                      value={giftMessage}
                      onChange={(e) => setGiftMessage(e.target.value.slice(0, 300))}
                      placeholder="A heartfelt message they'll see when they open it..."
                      rows={3}
                      className="w-full pl-10 pr-4 py-3 border border-warm-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent text-sm bg-white resize-none transition-all duration-200"
                    />
                  </div>
                  <p className="text-xs text-warm-400 mt-1 text-right">
                    {giftMessage.length}/300
                  </p>
                </div>

                {/* Send Button - Mode-aware coloring */}
                <button
                  onClick={handleShareWithRecipient}
                  disabled={isSending || !email.trim()}
                  className={`w-full text-white py-4 px-6 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
                    localVisibilityMode === 'public'
                      ? 'bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700'
                      : 'bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700'
                  }`}
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Mail className="w-5 h-5" />
                      {hasRecipients ? 'Send Another Invite' : 'Send Invitation'}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Confirmation Dialog Overlay */}
        {showConfirmation && (
          <div className="absolute inset-0 z-10 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm rounded-2xl animate-in fade-in duration-200">
            <div className="bg-warm-50 rounded-2xl shadow-xl max-w-sm w-full overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-300">
              {/* Header with icon */}
              <div className="relative">
                <div className="w-full h-16 bg-gradient-to-br from-amber-100 to-warm-100" />
                <div className="absolute -bottom-5 left-1/2 -translate-x-1/2">
                  <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50">
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                  </div>
                </div>
              </div>

              {/* Content */}
              <div className="p-6 pt-8 text-center">
                <h3 className="text-lg font-bold text-warm-800 mb-2">Ready to send?</h3>
                <p className="text-warm-600 text-sm mb-4">
                  Sending to <strong>{email}</strong>
                </p>

                {/* Info bullets - dynamic based on MemryBox type */}
                <div className={`rounded-xl p-4 mb-6 text-left space-y-2 transition-all duration-300 ease-in-out ${
                  localVisibilityMode === 'public'
                    ? 'bg-blue-50/70'
                    : 'bg-violet-50/70'
                }`}>
                  <div className="flex items-start gap-2">
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 transition-all duration-300 ease-in-out ${
                      localVisibilityMode === 'public'
                        ? 'bg-blue-200'
                        : 'bg-violet-200'
                    }`}>
                      <span className={`text-xs font-bold transition-colors duration-300 ease-in-out ${
                        localVisibilityMode === 'public'
                          ? 'text-blue-700'
                          : 'text-violet-700'
                      }`}>1</span>
                    </div>
                    <p className="text-sm text-warm-700">
                      They'll receive an <strong>email invitation</strong> to open it
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 transition-all duration-300 ease-in-out ${
                      localVisibilityMode === 'public'
                        ? 'bg-blue-200'
                        : 'bg-violet-200'
                    }`}>
                      <span className={`text-xs font-bold transition-colors duration-300 ease-in-out ${
                        localVisibilityMode === 'public'
                          ? 'text-blue-700'
                          : 'text-violet-700'
                      }`}>2</span>
                    </div>
                    <p className="text-sm text-warm-700">
                      {localVisibilityMode === 'public' ? (
                        <>They can <strong>view only</strong>, not edit</>
                      ) : (
                        <>They can <strong>add, edit, and comment</strong> on memrys</>
                      )}
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 transition-all duration-300 ease-in-out ${
                      localVisibilityMode === 'public'
                        ? 'bg-blue-200'
                        : 'bg-violet-200'
                    }`}>
                      <span className={`text-xs font-bold transition-colors duration-300 ease-in-out ${
                        localVisibilityMode === 'public'
                          ? 'text-blue-700'
                          : 'text-violet-700'
                      }`}>3</span>
                    </div>
                    <p className="text-sm text-warm-700">
                      {localVisibilityMode === 'public' ? (
                        <>You can update your Gallery <strong>anytime</strong></>
                      ) : (
                        <>Everyone collaborates in <strong>real-time</strong></>
                      )}
                    </p>
                  </div>
                </div>

                {/* Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowConfirmation(false)}
                    className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
                  >
                    Go Back
                  </button>
                  <button
                    onClick={confirmAndShare}
                    className={`flex-1 py-3 rounded-xl font-semibold text-white transition-all duration-200 flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] hover:shadow-lg ${
                      isGiverMode
                        ? 'bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700'
                        : 'bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700'
                    }`}
                  >
                    <span className="text-base">🎁</span>
                    Send It
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
  )

  const getWarningType = (): 'to-personal' | 'to-gallery' | 'to-collaborative' => {
    if (pendingModeChange === 'private') return 'to-personal'
    if (pendingModeChange === 'public') return 'to-gallery'
    return 'to-collaborative'
  }

  // Centered modal
  return (
    <>
      {/* Warning Modal */}
      {showWarningModal && pendingModeChange && (
        <ModeChangeWarningModal
          isOpen={showWarningModal}
          onClose={handleWarningCancel}
          onConfirm={handleWarningConfirm}
          warningType={getWarningType()}
          affectedUsers={recipients.map(r => ({
            name: r.giftFromName,
            email: r.sharedWith
          }))}
          isLoading={isChangingMode}
        />
      )}

      {/* Main Share Modal */}
      {createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        handleClose()
      }}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div onClick={(e) => e.stopPropagation()}>
        {modalContent}
      </div>
    </div>,
    document.body
  )}
    </>
  )
}
