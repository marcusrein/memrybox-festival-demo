import { useState, useEffect, useRef, memo } from 'react'
import { createPortal } from 'react-dom'
import { MoreVertical, Pencil, Trash2, Play, Pause, Loader2, X, Check } from 'lucide-react'
import type { Comment } from '../types'
import { api } from '../services/api'

interface CommentItemProps {
  comment: Comment
  onDelete?: (commentId: string) => void
  onEdit?: (commentId: string, newText: string) => void
  canDelete: boolean
  canEdit?: boolean
}

function CommentItemComponent({ comment, onDelete, onEdit, canDelete, canEdit }: CommentItemProps) {
  // Voice comment playback state
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoadingAudio, setIsLoadingAudio] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioError, setAudioError] = useState<string | null>(null)
  const [playbackProgress, setPlaybackProgress] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Menu and edit state
  const [menuOpen, setMenuOpen] = useState(false)
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, right: 0 })
  const [isEditing, setIsEditing] = useState(false)
  const [editText, setEditText] = useState(comment.textContent || '')
  const [isSaving, setIsSaving] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const editInputRef = useRef<HTMLTextAreaElement>(null)

  // Format relative time
  const formatRelativeTime = (dateString: string): string => {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'now'
    if (diffMins < 60) return `${diffMins}m`
    if (diffHours < 24) return `${diffHours}h`
    if (diffDays < 7) return `${diffDays}d`
    return date.toLocaleDateString()
  }

  // Get commenter display name
  const commenterName = comment.commenterName || comment.commenterEmail?.split('@')[0] || 'Unknown'
  const commenterInitial = commenterName.charAt(0).toUpperCase()

  // Can edit only text comments that are your own
  const canEditComment = canEdit !== false && comment.isOwnComment && comment.commentType === 'text'

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [menuOpen])

  // Focus edit input when editing starts
  useEffect(() => {
    if (isEditing && editInputRef.current) {
      editInputRef.current.focus()
      editInputRef.current.setSelectionRange(editText.length, editText.length)
    }
  }, [isEditing])

  // Load voice comment audio
  const loadAudio = async () => {
    if (audioUrl || isLoadingAudio) return

    setIsLoadingAudio(true)
    setAudioError(null)

    try {
      const result = await api.downloadCommentAudio(comment.id)
      if (result.success && result.data) {
        const url = URL.createObjectURL(result.data)
        setAudioUrl(url)
      } else {
        setAudioError('Failed to load audio')
      }
    } catch (err) {
      console.error('Failed to load comment audio:', err)
      setAudioError('Failed to load audio')
    } finally {
      setIsLoadingAudio(false)
    }
  }

  // Toggle voice playback
  const togglePlayback = async () => {
    if (!audioUrl) {
      await loadAudio()
      return
    }

    if (!audioRef.current) return

    if (isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    } else {
      audioRef.current.play()
      setIsPlaying(true)
    }
  }

  // Auto-play after loading
  useEffect(() => {
    if (audioUrl && audioRef.current && !isPlaying) {
      audioRef.current.play()
      setIsPlaying(true)
    }
  }, [audioUrl])

  // Cleanup audio URL on unmount
  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl)
      }
    }
  }, [audioUrl])

  // Handle delete - show confirmation modal
  const handleDeleteClick = () => {
    console.log('[COMMENT] Delete clicked, current showDeleteConfirm:', showDeleteConfirm)
    setMenuOpen(false)
    // Use setTimeout to ensure state update happens after menu closes
    setTimeout(() => {
      console.log('[COMMENT] Setting showDeleteConfirm to true')
      setShowDeleteConfirm(true)
    }, 0)
  }

  // Confirm delete
  const handleConfirmDelete = async () => {
    if (!onDelete || isDeleting) return

    setIsDeleting(true)
    try {
      onDelete(comment.id)
      setShowDeleteConfirm(false)
    } finally {
      setIsDeleting(false)
    }
  }

  // Handle edit
  const handleStartEdit = () => {
    setMenuOpen(false)
    setEditText(comment.textContent || '')
    setIsEditing(true)
  }

  const handleCancelEdit = () => {
    setIsEditing(false)
    setEditText(comment.textContent || '')
  }

  const handleSaveEdit = async () => {
    if (!onEdit || isSaving) return
    const trimmed = editText.trim()
    if (!trimmed || trimmed === comment.textContent) {
      handleCancelEdit()
      return
    }

    setIsSaving(true)
    try {
      await onEdit(comment.id, trimmed)
      setIsEditing(false)
    } catch (err) {
      console.error('Failed to edit comment:', err)
      alert('Failed to save edit')
    } finally {
      setIsSaving(false)
    }
  }

  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSaveEdit()
    } else if (e.key === 'Escape') {
      handleCancelEdit()
    }
  }

  const showMenu = canDelete || canEditComment

  return (
    <div className="flex gap-3 py-3 group">
      {/* Avatar */}
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-purple-500 flex items-center justify-center text-white text-sm font-medium">
        {commenterInitial}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {/* Header */}
        <div className="flex items-center gap-2 mb-1">
          <span className="text-sm font-medium text-warm-800 truncate">
            {commenterName}
          </span>
          <span className="text-xs text-warm-400">
            {formatRelativeTime(comment.createdAt)}
          </span>
          {comment.isOwnComment && (
            <span className="text-xs text-purple-500 font-medium">You</span>
          )}
        </div>

        {/* Text comment - normal or editing mode */}
        {comment.commentType === 'text' && (
          isEditing ? (
            <div className="flex flex-col gap-2">
              <textarea
                ref={editInputRef}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={handleEditKeyDown}
                className="w-full px-3 py-2 text-sm border border-purple-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 resize-none"
                rows={2}
                disabled={isSaving}
              />
              <div className="flex gap-2">
                <button
                  onClick={handleSaveEdit}
                  disabled={isSaving || !editText.trim()}
                  className="flex items-center gap-1 px-3 py-1 text-xs font-medium text-white bg-purple-500 rounded-full hover:bg-purple-600 disabled:opacity-50"
                >
                  {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                  Save
                </button>
                <button
                  onClick={handleCancelEdit}
                  disabled={isSaving}
                  className="flex items-center gap-1 px-3 py-1 text-xs font-medium text-warm-600 bg-warm-100 rounded-full hover:bg-warm-200"
                >
                  <X className="w-3 h-3" />
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-warm-700 whitespace-pre-wrap break-words">
              {comment.textContent}
            </p>
          )
        )}

        {/* Voice comment */}
        {comment.commentType === 'voice' && (
          <div className="flex items-center gap-2">
            <button
              onClick={togglePlayback}
              disabled={isLoadingAudio}
              className="flex items-center gap-2 bg-purple-100 hover:bg-purple-200 rounded-full px-3 py-1.5 transition-colors"
            >
              {isLoadingAudio ? (
                <Loader2 className="w-4 h-4 text-purple-600 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 text-purple-600" fill="currentColor" />
              ) : (
                <Play className="w-4 h-4 text-purple-600" fill="currentColor" />
              )}
              <span className="text-xs text-purple-700 font-medium">
                Voice Note
                {comment.audioDuration && ` · ${Math.floor(comment.audioDuration / 60)}:${String(comment.audioDuration % 60).padStart(2, '0')}`}
              </span>
            </button>

            {/* Progress bar */}
            {(isPlaying || playbackProgress > 0) && (
              <div className="flex-1 h-1 bg-purple-100 rounded-full overflow-hidden max-w-24">
                <div
                  className="h-full bg-purple-500 transition-all duration-100"
                  style={{ width: `${playbackProgress * 100}%` }}
                />
              </div>
            )}

            {/* Hidden audio element */}
            {audioUrl && (
              <audio
                ref={audioRef}
                src={audioUrl}
                onEnded={() => {
                  setIsPlaying(false)
                  setPlaybackProgress(0)
                }}
                onTimeUpdate={(e) => {
                  const audio = e.currentTarget
                  if (audio.duration) {
                    setPlaybackProgress(audio.currentTime / audio.duration)
                  }
                }}
                onError={() => {
                  setAudioError('Playback error')
                  setIsPlaying(false)
                }}
              />
            )}
          </div>
        )}

        {audioError && (
          <p className="text-xs text-red-500 mt-1">{audioError}</p>
        )}
      </div>

      {/* 3-dot menu */}
      {showMenu && !isEditing && (
        <div className="relative flex-shrink-0" ref={menuRef}>
          <button
            ref={menuButtonRef}
            onClick={() => {
              if (!menuOpen && menuButtonRef.current) {
                const rect = menuButtonRef.current.getBoundingClientRect()
                setDropdownPosition({
                  top: rect.bottom + 4,
                  right: window.innerWidth - rect.right
                })
              }
              setMenuOpen(!menuOpen)
            }}
            className="p-1 text-warm-400 hover:text-warm-600 transition-colors"
            title="More options"
          >
            {isDeleting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <MoreVertical className="w-4 h-4" />
            )}
          </button>

          {/* Dropdown menu - rendered via portal to appear over input field */}
          {menuOpen && createPortal(
            <div
              className="fixed inset-0 z-[9999]"
              onClick={() => setMenuOpen(false)}
            >
              <div
                className="fixed bg-white rounded-lg shadow-lg border border-warm-200 py-1 min-w-[120px]"
                style={{ top: dropdownPosition.top, right: dropdownPosition.right }}
                onClick={(e) => e.stopPropagation()}
              >
                {canEditComment && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      e.preventDefault()
                      console.log('[COMMENT] Edit button clicked')
                      handleStartEdit()
                    }}
                    onTouchEnd={(e) => {
                      e.stopPropagation()
                      e.preventDefault()
                      console.log('[COMMENT] Edit button touched')
                      handleStartEdit()
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-warm-700 hover:bg-warm-50"
                  >
                    <Pencil className="w-4 h-4" />
                    Edit
                  </button>
                )}
                {canDelete && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      e.preventDefault()
                      console.log('[COMMENT] Delete button clicked')
                      handleDeleteClick()
                    }}
                    onTouchEnd={(e) => {
                      e.stopPropagation()
                      e.preventDefault()
                      console.log('[COMMENT] Delete button touched')
                      handleDeleteClick()
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                )}
              </div>
            </div>,
            document.body
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-red-50 px-6 py-5 border-b border-red-200">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                  <Trash2 className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-warm-800">Delete Comment?</h2>
                  <p className="text-sm text-warm-500">This cannot be undone</p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6">
              <p className="text-sm text-warm-700 mb-6">
                Are you sure you want to delete this comment?
              </p>

              {/* Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="flex-1 py-3 bg-red-500 hover:bg-red-600 disabled:bg-red-300 rounded-xl font-semibold text-white transition-colors flex items-center justify-center gap-2"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    'Delete'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

export default memo(CommentItemComponent)
