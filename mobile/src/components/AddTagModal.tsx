import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Pencil, Trash2, Check } from 'lucide-react'
import EmojiPicker from './EmojiPicker'
import { api } from '../services/api'
import type { Tag } from '../types'

interface TagWithCount extends Tag {
  usageCount?: number
}

interface AddTagModalProps {
  isOpen: boolean
  onClose: () => void
  onAdd: (tag: Tag) => void
  onRemove?: (tagIndex: number) => void  // For removing tags from current MemryBox
  existingTags?: Tag[] // For suggestions (all user's tags)
  currentTags?: Tag[]  // Tags currently on this MemryBox
  // Bulk mode props
  bulkQrIds?: string[]  // When provided, modal is in bulk mode
  onBulkAdd?: (tag: Tag, qrIds: string[]) => Promise<void>  // Handler for bulk adding
  onTagsChanged?: () => void  // Callback to refresh tag data after global changes
}

export default function AddTagModal({
  isOpen,
  onClose,
  onAdd,
  onRemove,
  existingTags = [],
  currentTags = [],
  bulkQrIds,
  onBulkAdd,
  onTagsChanged
}: AddTagModalProps) {
  const [selectedEmoji, setSelectedEmoji] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const [isEditMode, setIsEditMode] = useState(false)
  const [tagsWithCounts, setTagsWithCounts] = useState<TagWithCount[]>([])
  const [editingTag, setEditingTag] = useState<{ emoji: string; label: string } | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [isRenaming, setIsRenaming] = useState(false)
  const [isBulkAdding, setIsBulkAdding] = useState(false)

  const isBulkMode = bulkQrIds && bulkQrIds.length > 0

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [isOpen])

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedEmoji(null)
      setLabel('')
      setIsEditMode(false)
      setEditingTag(null)
      setEditLabel('')
    }
  }, [isOpen])

  // Fetch tags with counts when edit mode is enabled
  useEffect(() => {
    if (isOpen && isEditMode) {
      const fetchTagsWithCounts = async () => {
        const result = await api.getUserTagsWithCounts()
        if (result.success && result.data) {
          setTagsWithCounts(result.data)
        }
      }
      fetchTagsWithCounts()
    }
  }, [isOpen, isEditMode])

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (editingTag) {
          setEditingTag(null)
          setEditLabel('')
        } else {
          onClose()
        }
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, editingTag])

  const handleAdd = async () => {
    if (!selectedEmoji) return

    const newTag = {
      emoji: selectedEmoji,
      label: label.trim()
    }

    if (isBulkMode && onBulkAdd) {
      setIsBulkAdding(true)
      try {
        await onBulkAdd(newTag, bulkQrIds!)
        onClose()
      } finally {
        setIsBulkAdding(false)
      }
    } else {
      onAdd(newTag)
      onClose()
    }
  }

  const handleQuickAdd = async (tag: Tag) => {
    if (isBulkMode && onBulkAdd) {
      setIsBulkAdding(true)
      try {
        await onBulkAdd(tag, bulkQrIds!)
        onClose()
      } finally {
        setIsBulkAdding(false)
      }
    } else {
      onAdd(tag)
      onClose()
    }
  }

  const handleDeleteTag = async (tag: TagWithCount) => {
    setIsDeleting(true)
    try {
      const result = await api.deleteTagGlobally(tag.emoji, tag.label)
      if (result.success) {
        // Remove from local state
        setTagsWithCounts(prev => prev.filter(
          t => !(t.emoji === tag.emoji && t.label === tag.label)
        ))
        onTagsChanged?.()
      }
    } finally {
      setIsDeleting(false)
    }
  }

  const handleRenameTag = async () => {
    if (!editingTag || !editLabel.trim()) return

    setIsRenaming(true)
    try {
      const result = await api.renameTagGlobally(
        editingTag.emoji,
        editingTag.label,
        editLabel.trim()
      )
      if (result.success) {
        // Update local state
        setTagsWithCounts(prev => prev.map(t =>
          t.emoji === editingTag.emoji && t.label === editingTag.label
            ? { ...t, label: editLabel.trim() }
            : t
        ))
        setEditingTag(null)
        setEditLabel('')
        onTagsChanged?.()
      }
    } finally {
      setIsRenaming(false)
    }
  }

  // Get unique existing tags that could be suggested
  const suggestions = isEditMode
    ? tagsWithCounts
    : existingTags.filter(
        (tag, index, self) =>
          index === self.findIndex(t => t.emoji === tag.emoji && t.label === tag.label)
      ).slice(0, 6)

  if (!isOpen) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose()
      }}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative w-full max-w-md bg-white rounded-t-2xl p-4 pb-safe animate-slide-up max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-warm-900">
            {isBulkMode
              ? `Add Tags to ${bulkQrIds.length} MemryBox${bulkQrIds.length > 1 ? 'es' : ''}`
              : currentTags.length > 0
                ? 'Manage Tags'
                : 'Add Tag'}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-warm-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-warm-500" />
          </button>
        </div>

        {/* Current tags on this MemryBox - with remove option (not in bulk mode) */}
        {!isBulkMode && currentTags.length > 0 && onRemove && (
          <div className="mb-4">
            <p className="text-xs text-warm-500 mb-2">Tags on this MemryBox</p>
            <div className="flex flex-wrap gap-1.5">
              {currentTags.map((tag, index) => (
                <span
                  key={`current-${tag.emoji}-${tag.label}-${index}`}
                  className="inline-flex items-center gap-1 pl-2 pr-1 py-1 bg-primary-100 rounded-full text-sm group"
                >
                  <span>{tag.emoji}</span>
                  {tag.label && <span className="text-primary-700">{tag.label}</span>}
                  <button
                    onClick={() => onRemove(index)}
                    className="p-0.5 hover:bg-primary-200 rounded-full transition-colors ml-0.5"
                    title="Remove tag"
                  >
                    <X className="w-3.5 h-3.5 text-primary-500" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Quick suggestions from existing tags */}
        {suggestions.length > 0 && (
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-warm-500">Your tags</p>
              {/* Edit mode toggle */}
              <button
                onClick={() => setIsEditMode(!isEditMode)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs transition-colors ${
                  isEditMode
                    ? 'bg-primary-100 text-primary-600'
                    : 'text-warm-400 hover:text-warm-600 hover:bg-warm-100'
                }`}
              >
                <Pencil className="w-3 h-3" />
                {isEditMode ? 'Done' : 'Edit'}
              </button>
            </div>

            {isEditMode ? (
              // Edit mode - show tags with usage counts and actions
              <div className="space-y-2">
                {tagsWithCounts.length === 0 ? (
                  <p className="text-sm text-warm-400 italic py-2">No tags yet</p>
                ) : (
                  tagsWithCounts.map((tag, index) => (
                    <div
                      key={`edit-${tag.emoji}-${tag.label}-${index}`}
                      className="flex items-center justify-between p-2 bg-warm-50 rounded-lg"
                    >
                      {editingTag?.emoji === tag.emoji && editingTag?.label === tag.label ? (
                        // Editing this tag
                        <div className="flex items-center gap-2 flex-1">
                          <span className="text-lg">{tag.emoji}</span>
                          <input
                            type="text"
                            value={editLabel}
                            onChange={(e) => setEditLabel(e.target.value)}
                            placeholder="Label"
                            maxLength={20}
                            className="flex-1 px-2 py-1 bg-white border border-warm-200 rounded text-sm focus:outline-none focus:ring-1 focus:ring-primary-400"
                            autoFocus
                          />
                          <button
                            onClick={handleRenameTag}
                            disabled={isRenaming || !editLabel.trim()}
                            className="p-1.5 bg-primary-100 hover:bg-primary-200 text-primary-600 rounded-lg transition-colors disabled:opacity-50"
                            title="Save"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setEditingTag(null)
                              setEditLabel('')
                            }}
                            className="p-1.5 hover:bg-warm-200 text-warm-400 rounded-lg transition-colors"
                            title="Cancel"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        // Display mode
                        <>
                          <div className="flex items-center gap-2">
                            <span className="text-lg">{tag.emoji}</span>
                            <span className="text-sm text-warm-700">{tag.label || '(no label)'}</span>
                            <span className="text-xs text-warm-400">
                              ({tag.usageCount} {tag.usageCount === 1 ? 'box' : 'boxes'})
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                setEditingTag({ emoji: tag.emoji, label: tag.label })
                                setEditLabel(tag.label)
                              }}
                              className="p-1.5 hover:bg-warm-200 text-warm-400 hover:text-warm-600 rounded-lg transition-colors"
                              title="Rename"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteTag(tag)}
                              disabled={isDeleting}
                              className="p-1.5 hover:bg-red-100 text-warm-400 hover:text-red-500 rounded-lg transition-colors disabled:opacity-50"
                              title="Delete from all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : (
              // Normal mode - clickable tag chips
              <div className="flex flex-wrap gap-1.5">
                {(suggestions as Tag[]).map((tag, index) => (
                  <button
                    key={`${tag.emoji}-${tag.label}-${index}`}
                    onClick={() => handleQuickAdd(tag)}
                    disabled={isBulkAdding}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-warm-100 hover:bg-warm-200 rounded-full text-sm transition-colors disabled:opacity-50"
                  >
                    <span>{tag.emoji}</span>
                    {tag.label && <span className="text-warm-700">{tag.label}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Divider if has suggestions and not in edit mode */}
        {suggestions.length > 0 && !isEditMode && (
          <div className="flex items-center gap-2 mb-4">
            <div className="flex-1 h-px bg-warm-200" />
            <span className="text-xs text-warm-400">or create new</span>
            <div className="flex-1 h-px bg-warm-200" />
          </div>
        )}

        {/* Create new tag section - hidden in edit mode */}
        {!isEditMode && (
          <>
            {/* Step 1: Pick emoji */}
            <div className="mb-4">
              <p className="text-sm font-medium text-warm-700 mb-2">
                1. Pick an emoji
              </p>
              <EmojiPicker
                selectedEmoji={selectedEmoji}
                onSelect={setSelectedEmoji}
              />
            </div>

            {/* Step 2: Optional label */}
            <div className="mb-4">
              <p className="text-sm font-medium text-warm-700 mb-2">
                2. Label <span className="text-warm-400 font-normal">(optional)</span>
              </p>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., wedding, family"
                maxLength={20}
                className="w-full px-3 py-2 bg-warm-50 border border-warm-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent"
              />
            </div>

            {/* Preview */}
            {selectedEmoji && (
              <div className="mb-4 p-3 bg-warm-50 rounded-lg">
                <p className="text-xs text-warm-500 mb-1">Preview</p>
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-warm-200 rounded-full text-sm">
                  <span>{selectedEmoji}</span>
                  {label.trim() && <span className="text-warm-700">{label.trim()}</span>}
                </span>
              </div>
            )}

            {/* Actions */}
            <button
              onClick={handleAdd}
              disabled={!selectedEmoji || isBulkAdding}
              className={`w-full py-3 rounded-xl font-medium transition-all ${
                selectedEmoji && !isBulkAdding
                  ? 'bg-primary-500 hover:bg-primary-600 text-white active:scale-[0.98]'
                  : 'bg-warm-200 text-warm-400 cursor-not-allowed'
              }`}
            >
              {isBulkAdding ? 'Adding...' : isBulkMode ? `Add to ${bulkQrIds.length} MemryBoxes` : 'Add Tag'}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}
