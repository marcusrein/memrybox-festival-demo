import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X, User } from 'lucide-react'
import { api } from '../services/api'
import { useAppStore } from '../services/store'

interface SetDisplayNameModalProps {
  isOpen: boolean
  onComplete: (displayName: string) => void
  /** If true, shows as "Edit" mode with cancel button */
  isEditing?: boolean
  /** Current name for editing mode */
  currentName?: string
  onCancel?: () => void
}

/**
 * Modal for setting/editing user display name
 * Shows after first login if user has no name, or when editing from profile
 *
 * DESIGN PATTERN: HeroPhotoModal
 * - Gradient hero header with badge overlapping into content
 * - Close button (edit mode only)
 * - Clean form below
 */
export default function SetDisplayNameModal({
  isOpen,
  onComplete,
  isEditing = false,
  currentName = '',
  onCancel
}: SetDisplayNameModalProps) {
  const [name, setName] = useState(currentName)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { setUserDisplayName } = useAppStore()

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setName(currentName)
      setError(null)
      setIsSaving(false)
      // Focus input after a brief delay to ensure modal is rendered
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [isOpen, currentName])

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Handle Escape key (only in edit mode, not initial setup)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && isEditing && onCancel) {
        onCancel()
      }
    }
    if (isOpen && isEditing) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isEditing, onCancel])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const trimmedName = name.trim()

    // Validate
    if (!trimmedName) {
      setError('Please enter your name')
      return
    }
    if (trimmedName.length > 50) {
      setError('Name must be 50 characters or less')
      return
    }

    setError(null)
    setIsSaving(true)

    try {
      const result = await api.updateUserProfile(trimmedName)

      if (!result.success) {
        setError(result.error || 'Failed to save name')
        setIsSaving(false)
        return
      }

      // Update store
      setUserDisplayName(trimmedName)

      // Notify parent
      onComplete(trimmedName)
    } catch (err) {
      setError('Something went wrong. Please try again.')
      setIsSaving(false)
    }
  }

  if (!isOpen) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-safe overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        // Only allow backdrop click to close in edit mode
        if (isEditing && onCancel) {
          e.stopPropagation()
          onCancel()
        }
      }}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="set-name-modal-title"
        className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hero Header - gradient pattern */}
        <div className="relative">
          <div className="w-full h-32 bg-gradient-to-br from-primary-400 via-primary-500 to-violet-500 relative overflow-hidden">
            {/* Decorative pattern overlay */}
            <div className="absolute inset-0 opacity-20">
              <div className="absolute top-4 left-8 w-16 h-16 rounded-full border-4 border-white/30" />
              <div className="absolute top-12 right-12 w-8 h-8 rounded-full border-2 border-white/30" />
              <div className="absolute bottom-8 left-1/3 w-12 h-12 rounded-full border-3 border-white/30" />
            </div>
            {/* Gradient fade to content */}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-warm-50" />
          </div>

          {/* Close button - only in edit mode */}
          {isEditing && onCancel && (
            <button
              onClick={onCancel}
              className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/80 hover:bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-primary-400"
              aria-label="Close"
            >
              <X className="w-5 h-5 text-warm-600" />
            </button>
          )}

          {/* Badge - centered at bottom of header, overlaps into content */}
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2">
            <div className="w-14 h-14 bg-white rounded-full flex items-center justify-center shadow-medium border-4 border-warm-50">
              {isEditing ? (
                <User className="w-7 h-7 text-primary-500" />
              ) : (
                <span className="text-3xl">🎁</span>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 pt-10 text-center">
          <h2 id="set-name-modal-title" className="text-xl font-bold text-warm-800 mb-2">
            {isEditing ? 'Edit Your Name' : 'Welcome to MemryBox!'}
          </h2>

          <p className="text-warm-600 text-sm mb-5">
            {isEditing
              ? 'Update how your name appears to others.'
              : 'What should we call you? This name will appear when you share MemryBoxes with others.'
            }
          </p>

          {/* Form */}
          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <label htmlFor="display-name" className="sr-only">Your name</label>
              <input
                ref={inputRef}
                id="display-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setError(null)
                }}
                placeholder="Enter your name"
                maxLength={50}
                className={`w-full px-4 py-3.5 border-2 rounded-xl text-warm-800 placeholder-warm-400 focus:outline-none focus:ring-2 focus:ring-primary-400 transition-colors text-center font-medium ${
                  error ? 'border-red-300' : 'border-warm-200'
                }`}
                autoComplete="name"
                disabled={isSaving}
              />
              {error && (
                <p className="mt-2 text-sm text-red-600">{error}</p>
              )}
              <p className="mt-2 text-xs text-warm-400 text-right">
                {name.length}/50
              </p>
            </div>

            {/* Primary Button */}
            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 active:from-primary-700 active:to-primary-800 text-white py-3.5 px-5 rounded-xl font-semibold text-lg flex items-center justify-center gap-2 shadow-medium transition-all duration-200 transform active:scale-98 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Saving...
                </>
              ) : (
                isEditing ? 'Save Changes' : 'Continue'
              )}
            </button>

            {/* Secondary action - only in edit mode */}
            {isEditing && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={isSaving}
                className="mt-3 text-warm-500 text-sm hover:text-warm-600 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            )}
          </form>
        </div>
      </div>
    </div>,
    document.body
  )
}
