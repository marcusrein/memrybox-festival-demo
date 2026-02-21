import { useState, useRef, useEffect } from 'react'
import { Check } from 'lucide-react'
import { createTextFile } from '../utils/fileUtils'
import { useAppStore } from '../services/store'

interface TextNoteInputProps {
  onSave: (file: File) => void
  onCancel: () => void
  qrId: string // For unique draft key per MemryBox
  maxLength?: number // default 10000 chars
}

export default function TextNoteInput({
  onSave,
  onCancel,
  qrId,
  maxLength = 10000
}: TextNoteInputProps) {
  const { isGiverMode } = useAppStore()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)

  const DRAFT_KEY = `memrybox_note_draft_${qrId}`

  // Restore draft on mount
  useEffect(() => {
    const saved = localStorage.getItem(DRAFT_KEY)
    if (saved) {
      try {
        const { title: savedTitle, content: savedContent } = JSON.parse(saved)
        setTitle(savedTitle || '')
        setContent(savedContent || '')
      } catch {
        // Invalid JSON, ignore
      }
    }
  }, [DRAFT_KEY])

  // Auto-focus title input on mount
  useEffect(() => {
    if (titleInputRef.current) {
      titleInputRef.current.focus()
    }
  }, [])

  // Save draft on change
  useEffect(() => {
    if (title || content) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, content }))
    } else {
      localStorage.removeItem(DRAFT_KEY)
    }
  }, [title, content, DRAFT_KEY])

  const handleSave = () => {
    const trimmedContent = content.trim()
    if (trimmedContent) {
      const trimmedTitle = title.trim()
      // Use title as filename if provided, otherwise default
      const filename = trimmedTitle
        ? `${trimmedTitle.replace(/[^a-zA-Z0-9\s-]/g, '')}.txt`
        : `note_${Date.now()}.txt`
      const file = createTextFile(trimmedContent, filename)
      console.log('📝 Saving text note:', file.name, file.size, 'bytes')
      // Clear draft on successful save
      localStorage.removeItem(DRAFT_KEY)
      onSave(file)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Cmd/Ctrl + Enter to save
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      handleSave()
    }
  }

  const charCount = content.length
  const isOverLimit = charCount > maxLength
  const isEmpty = content.trim().length === 0

  return (
    <div className="p-6">
      {/* Title input */}
      <input
        ref={titleInputRef}
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Title (optional)"
        maxLength={100}
        className={`w-full px-4 py-2 border rounded-lg mb-3 focus:outline-none focus:ring-2 transition-colors text-warm-800 placeholder-warm-400 ${
          isGiverMode
            ? 'border-warm-200 focus:ring-violet-200 focus:border-violet-400'
            : 'border-warm-200 focus:ring-primary-200 focus:border-primary-400'
        }`}
      />

      {/* Textarea */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder=""
          className={`w-full h-48 p-4 border rounded-xl resize-none focus:outline-none focus:ring-2 transition-colors text-warm-800 placeholder-warm-400 ${
            isOverLimit
              ? 'border-red-300 focus:ring-red-200 focus:border-red-400'
              : isGiverMode
                ? 'border-warm-200 focus:ring-violet-200 focus:border-violet-400'
                : 'border-warm-200 focus:ring-primary-200 focus:border-primary-400'
          }`}
          maxLength={maxLength + 100} // Allow slight overage for better UX
        />

        {/* Character count */}
        <div className={`absolute bottom-3 right-3 text-xs ${
          isOverLimit ? 'text-red-500' : charCount > maxLength * 0.9 ? 'text-yellow-600' : 'text-warm-500'
        }`}>
          {charCount.toLocaleString()} / {maxLength.toLocaleString()}
        </div>
      </div>

      {/* Error message */}
      {isOverLimit && (
        <p className="mt-2 text-sm text-red-500">
          Note is too long. Please shorten it to {maxLength.toLocaleString()} characters or less.
        </p>
      )}

      {/* Action buttons */}
      <div className="flex gap-3 justify-end mt-4">
        <button
          onClick={onCancel}
          className="px-4 py-2 bg-warm-100 text-warm-700 rounded-lg hover:bg-warm-200 transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={isEmpty || isOverLimit}
          className={`flex items-center gap-2 px-6 py-2 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isGiverMode
              ? 'bg-violet-500 hover:bg-violet-600 disabled:hover:bg-violet-500'
              : 'bg-primary-500 hover:bg-primary-600 disabled:hover:bg-primary-500'
          }`}
        >
          <Check className="w-4 h-4" />
          Save Note
        </button>
      </div>

      {/* Help text */}
      <p className="text-center text-xs text-warm-400 mt-4">
        Press <span className="font-mono bg-warm-100 px-1 rounded">⌘</span> + <span className="font-mono bg-warm-100 px-1 rounded">Enter</span> to save
      </p>
    </div>
  )
}
