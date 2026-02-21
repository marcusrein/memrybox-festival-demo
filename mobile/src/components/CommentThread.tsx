import { useState, useEffect, useCallback, useRef } from 'react'
import { X, Loader2, MessageCircle } from 'lucide-react'
import type { Comment, ShareRole } from '../types'
import { api } from '../services/api'
import CommentItem from './CommentItem'
import CommentInput from './CommentInput'

interface CommentThreadProps {
  isOpen: boolean
  onClose: () => void
  memoryId: string
  memoryThumbnail?: string
  onCommentCountChange?: (count: number) => void
}

export default function CommentThread({
  isOpen,
  onClose,
  memoryId,
  memoryThumbnail,
  onCommentCountChange
}: CommentThreadProps) {
  const [comments, setComments] = useState<Comment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<ShareRole>('viewer')
  const [hasLoaded, setHasLoaded] = useState(false)

  const commentsContainerRef = useRef<HTMLDivElement>(null)
  // Use ref to avoid recreating loadComments on every render
  const onCommentCountChangeRef = useRef(onCommentCountChange)
  onCommentCountChangeRef.current = onCommentCountChange

  // Load comments
  const loadComments = useCallback(async () => {
    if (!memoryId) return

    setIsLoading(true)
    setError(null)

    try {
      const result = await api.getComments(memoryId)
      if (result.success && result.data) {
        setComments(result.data.comments || [])
        setUserRole(result.data.userRole as ShareRole || 'viewer')
        onCommentCountChangeRef.current?.(result.data.count || 0)
      } else {
        setError(result.error || 'Failed to load comments')
      }
    } catch (err) {
      console.error('Failed to load comments:', err)
      setError('Failed to load comments')
    } finally {
      setIsLoading(false)
      setHasLoaded(true)
    }
  }, [memoryId])

  // Load comments when opened (only once per open)
  useEffect(() => {
    if (isOpen && memoryId && !hasLoaded) {
      loadComments()
    }
    // Reset hasLoaded when closed
    if (!isOpen) {
      setHasLoaded(false)
    }
  }, [isOpen, memoryId, hasLoaded, loadComments])

  // Scroll to bottom after new comment
  const scrollToBottom = useCallback(() => {
    if (commentsContainerRef.current) {
      commentsContainerRef.current.scrollTop = commentsContainerRef.current.scrollHeight
    }
  }, [])

  // Handle text comment submit
  const handleSubmitText = async (content: string) => {
    try {
      const result = await api.addTextComment(memoryId, content)
      if (result.success && result.data?.comment) {
        setComments(prev => [...prev, result.data!.comment])
        onCommentCountChangeRef.current?.(comments.length + 1)
        setTimeout(scrollToBottom, 100)
      } else {
        alert(result.error || 'Failed to add comment')
      }
    } catch (err) {
      console.error('Failed to add text comment:', err)
      alert('Failed to add comment')
    }
  }

  // Handle voice comment submit
  const handleSubmitVoice = async (file: File) => {
    try {
      const result = await api.addVoiceComment(memoryId, file)
      if (result.success && result.data?.comment) {
        setComments(prev => [...prev, result.data!.comment])
        onCommentCountChangeRef.current?.(comments.length + 1)
        setTimeout(scrollToBottom, 100)
      } else {
        alert(result.error || 'Failed to add voice comment')
      }
    } catch (err) {
      console.error('Failed to add voice comment:', err)
      alert('Failed to add voice comment')
    }
  }

  // Handle delete comment
  const handleDeleteComment = async (commentId: string) => {
    try {
      const result = await api.deleteComment(commentId)
      if (result.success) {
        setComments(prev => prev.filter(c => c.id !== commentId))
        onCommentCountChangeRef.current?.(Math.max(0, comments.length - 1))
      } else {
        alert(result.error || 'Failed to delete comment')
      }
    } catch (err) {
      console.error('Failed to delete comment:', err)
      alert('Failed to delete comment')
    }
  }

  // Handle edit comment
  const handleEditComment = async (commentId: string, newText: string) => {
    try {
      const result = await api.editComment(commentId, newText)
      if (result.success && result.data?.comment) {
        setComments(prev => prev.map(c =>
          c.id === commentId ? { ...c, textContent: result.data!.comment.textContent } : c
        ))
      } else {
        throw new Error(result.error || 'Failed to edit comment')
      }
    } catch (err) {
      console.error('Failed to edit comment:', err)
      throw err // Re-throw so CommentItem can handle it
    }
  }

  // Check if user can delete a comment
  const canDeleteComment = (comment: Comment): boolean => {
    // Owner can delete any comment
    if (userRole === 'owner') return true
    // Others can only delete their own
    return comment.isOwnComment || false
  }

  // Lock body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[60] flex flex-col">
      {/* Backdrop - tap to close */}
      <div
        className="absolute inset-0 bg-black/60"
        onClick={onClose}
      />

      {/* Bottom Sheet */}
      <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl max-h-[85dvh] flex flex-col animate-slide-up shadow-2xl">
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="w-10 h-1 bg-warm-300 rounded-full" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 pb-3 border-b border-warm-200">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-purple-500" />
            <h3 className="font-semibold text-warm-800">
              Comments {comments.length > 0 && `(${comments.length})`}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-warm-100 hover:bg-warm-200 text-warm-600 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Photo preview (small) */}
        {memoryThumbnail && (
          <div className="px-4 py-3 border-b border-warm-100 bg-warm-50">
            <div className="flex items-center gap-3">
              <img
                src={memoryThumbnail}
                alt=""
                className="w-12 h-12 rounded-lg object-cover"
              />
              <span className="text-sm text-warm-500">Commenting on this photo</span>
            </div>
          </div>
        )}

        {/* Comments list */}
        <div
          ref={commentsContainerRef}
          className="flex-1 overflow-y-auto px-4 min-h-0"
        >
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 text-purple-500 animate-spin" />
            </div>
          ) : error ? (
            <div className="text-center py-12">
              <p className="text-red-500 mb-3">{error}</p>
              <button
                onClick={loadComments}
                className="text-purple-500 hover:text-purple-600 text-sm font-medium"
              >
                Try again
              </button>
            </div>
          ) : comments.length === 0 ? (
            <div className="text-center py-12">
              <MessageCircle className="w-12 h-12 text-warm-300 mx-auto mb-3" />
              <p className="text-warm-500 font-medium">No comments yet</p>
              <p className="text-warm-400 text-sm mt-1">Be the first to leave a comment!</p>
            </div>
          ) : (
            <div className="divide-y divide-warm-100">
              {comments.map(comment => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  onDelete={handleDeleteComment}
                  onEdit={handleEditComment}
                  canDelete={canDeleteComment(comment)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Comment input - always visible */}
        <div className="flex-shrink-0 safe-area-bottom">
          <CommentInput
            onSubmitText={handleSubmitText}
            onSubmitVoice={handleSubmitVoice}
            disabled={isLoading}
          />
        </div>
      </div>
    </div>
  )
}
