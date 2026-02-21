import { useState, useRef, useEffect } from 'react'
import { Check } from 'lucide-react'
import { createLinkFile } from '../utils/fileUtils'
import { useAppStore } from '../services/store'

interface LinkInputProps {
  onSave: (file: File) => void
  onCancel: () => void
  qrId: string // For unique draft key per MemryBox
}

export default function LinkInput({
  onSave,
  onCancel,
  qrId
}: LinkInputProps) {
  const { isGiverMode } = useAppStore()
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const urlInputRef = useRef<HTMLInputElement>(null)

  const DRAFT_KEY = `memrybox_link_draft_${qrId}`

  // Restore draft on mount
  useEffect(() => {
    const saved = localStorage.getItem(DRAFT_KEY)
    if (saved) {
      try {
        const { url: savedUrl, title: savedTitle, description: savedDesc } = JSON.parse(saved)
        setUrl(savedUrl || '')
        setTitle(savedTitle || '')
        setDescription(savedDesc || '')
      } catch {
        // Invalid JSON, ignore
      }
    }
  }, [DRAFT_KEY])

  // Auto-focus URL input on mount
  useEffect(() => {
    if (urlInputRef.current) {
      urlInputRef.current.focus()
    }
  }, [])

  // Save draft on change
  useEffect(() => {
    if (url || title || description) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ url, title, description }))
    } else {
      localStorage.removeItem(DRAFT_KEY)
    }
  }, [url, title, description, DRAFT_KEY])

  // Normalize URL - add https:// if no protocol provided
  const normalizeUrl = (str: string): string => {
    const trimmed = str.trim()
    if (!trimmed) return ''
    // Already has protocol
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed
    }
    // Add https://
    return `https://${trimmed}`
  }

  // Check if URL looks valid (domain-like pattern)
  const isValidUrl = (str: string): boolean => {
    if (!str.trim()) return false
    const normalized = normalizeUrl(str)
    try {
      const parsed = new URL(normalized)
      // Must have a dot in hostname (e.g., google.com, not just "google")
      return (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
             parsed.hostname.includes('.')
    } catch {
      return false
    }
  }

  const handleSave = () => {
    const trimmedUrl = url.trim()
    if (isValidUrl(trimmedUrl)) {
      const normalizedUrl = normalizeUrl(trimmedUrl)
      const trimmedTitle = title.trim() || undefined
      const trimmedDesc = description.trim() || undefined
      const file = createLinkFile(normalizedUrl, trimmedTitle, trimmedDesc)
      console.log('🔗 Saving link:', file.name, file.size, 'bytes')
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

  const urlValid = isValidUrl(url)
  const urlTouched = url.length > 0
  const showUrlError = urlTouched && !urlValid

  return (
    <div className="p-6">
      {/* URL input */}
      <input
        ref={urlInputRef}
        type="text"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="google.com or https://..."
        className={`w-full px-4 py-2 border rounded-lg mb-3 focus:outline-none focus:ring-2 transition-colors text-warm-800 placeholder-warm-400 ${
          showUrlError
            ? 'border-red-300 focus:ring-red-200 focus:border-red-400'
            : isGiverMode
              ? 'border-warm-200 focus:ring-violet-200 focus:border-violet-400'
              : 'border-warm-200 focus:ring-primary-200 focus:border-primary-400'
        }`}
      />
      {showUrlError && (
        <p className="text-red-500 text-xs mb-3 -mt-2">Please enter a valid URL (e.g., google.com)</p>
      )}

      {/* Title input */}
      <input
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

      {/* Description textarea */}
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Description (optional)"
        maxLength={500}
        className={`w-full h-24 p-4 border rounded-xl resize-none focus:outline-none focus:ring-2 transition-colors text-warm-800 placeholder-warm-400 ${
          isGiverMode
            ? 'border-warm-200 focus:ring-violet-200 focus:border-violet-400'
            : 'border-warm-200 focus:ring-primary-200 focus:border-primary-400'
        }`}
      />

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
          disabled={!urlValid}
          className={`flex items-center gap-2 px-6 py-2 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isGiverMode
              ? 'bg-violet-500 hover:bg-violet-600 disabled:hover:bg-violet-500'
              : 'bg-primary-500 hover:bg-primary-600 disabled:hover:bg-primary-500'
          }`}
        >
          <Check className="w-4 h-4" />
          Save Link
        </button>
      </div>

      {/* Help text */}
      <p className="text-center text-xs text-warm-400 mt-4">
        Press <span className="font-mono bg-warm-100 px-1 rounded">⌘</span> + <span className="font-mono bg-warm-100 px-1 rounded">Enter</span> to save
      </p>
    </div>
  )
}
