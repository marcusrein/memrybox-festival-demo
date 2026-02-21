import { useState, useEffect, useMemo, useCallback, memo, useRef } from 'react'
import { X, ChevronLeft, ChevronRight, Play, Volume2, Download, Info, Trash2, Loader2, ZoomIn, ZoomOut, Maximize2, Minimize2, RotateCcw, Pencil, Check, File, FileText, FileSpreadsheet, MessageCircle } from 'lucide-react'
import type { Memory } from '../types'
import { formatFileSize } from '../utils/fileUtils'
import { api } from '../services/api'
import { useMediaDownload, getStorageKey, needsAuthDownload } from '../hooks/useMediaDownload'
import CommentThread from './CommentThread'

interface MediaViewerModalProps {
  isOpen: boolean
  onClose: () => void
  memories: Memory[]
  initialIndex: number
  onDelete?: (memory: Memory) => void
  canDelete?: boolean
  onMemoryUpdated?: (memory: Memory) => void
  qrId?: string  // For cache invalidation on memory updates
  hideComments?: boolean  // Hide comments button (e.g., in gallery mode)
}

function MediaViewerModalComponent({ isOpen, onClose, memories, initialIndex, onDelete, canDelete = true, onMemoryUpdated, qrId, hideComments = false }: MediaViewerModalProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted] = useState(false)
  const [showInfo, setShowInfo] = useState(false)

  // Image zoom state
  const [zoomLevel, setZoomLevel] = useState(1)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [panPosition, setPanPosition] = useState({ x: 0, y: 0 })
  const [showZoomControls, setShowZoomControls] = useState(true)
  const zoomControlsTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Rename state
  const [isEditingName, setIsEditingName] = useState(false)
  const [editedName, setEditedName] = useState('')
  const [isSavingName, setIsSavingName] = useState(false)
  const nameInputRef = useRef<HTMLInputElement>(null)

  // Comments state
  const [showComments, setShowComments] = useState(false)

  // Text note editing state - notes are always in edit mode
  const [editedTextContent, setEditedTextContent] = useState('')
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const autosaveTimerRef = useRef<NodeJS.Timeout | null>(null)
  const lastSavedContentRef = useRef<string>('')

  // Authentication handled by API service via useAppStore internally

  // Keep currentIndex in sync only when initialIndex itself changes.
  useEffect(() => {
    setCurrentIndex(initialIndex)
  }, [initialIndex])

  // Auto-hide zoom controls after 3 seconds
  const resetZoomControlsTimer = useCallback(() => {
    setShowZoomControls(true)
    if (zoomControlsTimerRef.current) {
      clearTimeout(zoomControlsTimerRef.current)
    }
    zoomControlsTimerRef.current = setTimeout(() => {
      setShowZoomControls(false)
    }, 3000)
  }, [])

  // If the list shrinks (e.g., deletion), clamp index; if it grows, keep index as-is (no reset).
  useEffect(() => {
    if (currentIndex > 0 && currentIndex >= memories.length) {
      setCurrentIndex(memories.length - 1)
    }
  }, [memories.length, currentIndex])

  // Compute current memory safely
  const currentMemory = useMemo(() => {
    if (!memories.length) return undefined
    const idx = Math.min(Math.max(currentIndex, 0), memories.length - 1)
    return memories[idx]
  }, [memories, currentIndex])

  // Start auto-hide timer when modal opens or image changes
  useEffect(() => {
    if (isOpen && currentMemory?.fileType === 'image') {
      resetZoomControlsTimer()
    }
    return () => {
      if (zoomControlsTimerRef.current) {
        clearTimeout(zoomControlsTimerRef.current)
      }
    }
  }, [isOpen, currentIndex, resetZoomControlsTimer, currentMemory?.fileType])

  // Unified media download hook for video/audio
  const {
    blobUrl: mediaBlobUrl,
    isLoading: isMediaLoading,
    isReady: isMediaReady,
    isError: isMediaError,
    download: downloadMedia
  } = useMediaDownload(currentMemory)

  // Lock scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
      setIsPlaying(false)
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = async (event: KeyboardEvent) => {
      if (!isOpen) return
      switch (event.key) {
        case 'Escape':
          // Save text notes before closing
          if (autosaveTimerRef.current) {
            clearTimeout(autosaveTimerRef.current)
            autosaveTimerRef.current = null
          }
          if (currentMemory?.fileType === 'text' && editedTextContent.trim() !== lastSavedContentRef.current) {
            try {
              await api.updateTextMemory(currentMemory.id, editedTextContent.trim(), qrId || '')
            } catch (error) {
              console.error('Error saving on escape:', error)
            }
          }
          onClose()
          break
        case 'ArrowLeft':
          if (memories.length > 1) {
            event.preventDefault()
            handlePrevious()
          }
          break
        case 'ArrowRight':
          if (memories.length > 1) {
            event.preventDefault()
            handleNext()
          }
          break
      }
    }
    if (isOpen) document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, memories.length, currentMemory, editedTextContent, qrId])

  // Reset zoom when changing images
  const resetZoom = useCallback(() => {
    setZoomLevel(1)
    setPanPosition({ x: 0, y: 0 })
  }, [])

  const handlePrevious = useCallback(() => {
    setCurrentIndex(prev => (prev > 0 ? prev - 1 : Math.max(memories.length - 1, 0)))
    resetZoom()
    setIsPlaying(false)
    setIsEditingName(false)
  }, [memories.length, resetZoom])

  const handleNext = useCallback(() => {
    setCurrentIndex(prev => (prev < memories.length - 1 ? prev + 1 : 0))
    resetZoom()
    setIsPlaying(false)
    setIsEditingName(false)
  }, [memories.length, resetZoom])

  // Zoom controls
  const handleZoomIn = useCallback(() => {
    setZoomLevel(prev => Math.min(prev + 0.5, 4))
  }, [])

  const handleZoomOut = useCallback(() => {
    setZoomLevel(prev => {
      const newLevel = Math.max(prev - 0.5, 1)
      if (newLevel === 1) setPanPosition({ x: 0, y: 0 })
      return newLevel
    })
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.()
      setIsFullscreen(true)
    } else {
      document.exitFullscreen?.()
      setIsFullscreen(false)
    }
  }, [])

  // Video play/pause toggle - media download is handled by the hook
  const handleVideoPlay = useCallback(() => {
    const videoElement = document.getElementById('modal-video') as HTMLVideoElement | null
    if (!videoElement) return

    if (isMediaError) {
      // Retry download
      downloadMedia()
      return
    }

    if (!isMediaReady) {
      // Still loading, do nothing
      return
    }

    // Toggle play/pause
    if (isPlaying) {
      videoElement.pause()
      setIsPlaying(false)
    } else {
      videoElement.play().then(() => setIsPlaying(true)).catch(() => {})
    }
  }, [isMediaReady, isMediaError, isPlaying, downloadMedia])

  const handleImageClick = useCallback(() => {
    if (currentMemory?.fileType === 'image') {
      // Show controls on tap and reset auto-hide timer
      resetZoomControlsTimer()
      if (zoomLevel === 1) {
        setZoomLevel(2)
      } else {
        resetZoom()
      }
    }
  }, [currentMemory?.fileType, zoomLevel, resetZoom, resetZoomControlsTimer])

  const handleDownload = useCallback(async () => {
    if (!currentMemory) return

    // For video/audio, use the cached blob URL from the hook, or download fresh
    if (needsAuthDownload(currentMemory)) {
      let downloadUrl = mediaBlobUrl

      // If not yet downloaded, fetch it now
      if (!downloadUrl) {
        const key = getStorageKey(currentMemory)
        if (!key) return

        try {
          const result = await api.downloadMediaBlob(key)
          if (result.success && result.data) {
            downloadUrl = URL.createObjectURL(result.data as Blob)
          }
        } catch (error) {
          console.error('Failed to download media:', error)
          alert('Failed to download. Please try again.')
          return
        }
      }

      if (downloadUrl) {
        const link = document.createElement('a')
        link.href = downloadUrl
        link.download = currentMemory.fileName
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)

        // Clean up if we created a new blob URL (not from the hook cache)
        if (downloadUrl !== mediaBlobUrl) {
          setTimeout(() => URL.revokeObjectURL(downloadUrl!), 1000)
        }
      }
      return
    }

    // For images and text, use the thumbnail (usually base64)
    const url = currentMemory.thumbnail
    if (!url) return

    const link = document.createElement('a')
    link.href = url
    link.download = currentMemory.fileName
    link.target = '_blank' // For mobile compatibility
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }, [currentMemory, mediaBlobUrl])

  const handleBackdropClick = useCallback(async (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      // Save text notes before closing
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current)
        autosaveTimerRef.current = null
      }
      if (currentMemory?.fileType === 'text' && editedTextContent.trim() !== lastSavedContentRef.current) {
        setSaveStatus('saving')
        try {
          const result = await api.updateTextMemory(currentMemory.id, editedTextContent.trim(), qrId || '')
          if (result.success && result.data) {
            onMemoryUpdated?.(result.data)
          }
        } catch (error) {
          console.error('Error saving on close:', error)
        }
      }
      onClose()
    }
  }, [onClose, currentMemory, editedTextContent, qrId, onMemoryUpdated])

  // Handle name editing
  const handleStartEditName = useCallback(() => {
    if (!currentMemory) return
    setEditedName(currentMemory.name || '')
    setIsEditingName(true)
    // Focus input after state update
    setTimeout(() => nameInputRef.current?.focus(), 50)
  }, [currentMemory])

  const handleCancelEditName = useCallback(() => {
    setIsEditingName(false)
    setEditedName('')
  }, [])

  const handleSaveName = useCallback(async () => {
    if (!currentMemory) return

    const newName = editedName.trim()
    // Only save if name actually changed
    if (newName === (currentMemory.name || '')) {
      setIsEditingName(false)
      return
    }

    setIsSavingName(true)
    try {
      const result = await api.updateMemoryName(currentMemory.id, newName || null, qrId)
      if (result.success && result.data) {
        onMemoryUpdated?.(result.data)
        setIsEditingName(false)
      } else {
        console.error('Failed to save name:', result.error)
        alert(result.error || 'Failed to save name')
      }
    } catch (error) {
      console.error('Error saving name:', error)
      alert('Failed to save name')
    } finally {
      setIsSavingName(false)
    }
  }, [currentMemory, editedName, onMemoryUpdated])

  // Handle Enter key to save name
  const handleNameKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSaveName()
    } else if (e.key === 'Escape') {
      handleCancelEditName()
    }
  }, [handleSaveName, handleCancelEditName])

  // Auto-initialize text content when viewing a text note
  useEffect(() => {
    if (currentMemory?.fileType === 'text' && isOpen) {
      const content = currentMemory.thumbnail || ''
      setEditedTextContent(content)
      lastSavedContentRef.current = content
      setSaveStatus('saved')
      // Focus textarea after a short delay
      setTimeout(() => textareaRef.current?.focus(), 100)
    }
  }, [currentMemory?.id, currentMemory?.fileType, isOpen])

  // Cleanup autosave timer on unmount
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current)
      }
    }
  }, [])

  // Autosave function
  const performAutosave = useCallback(async (content: string) => {
    if (!currentMemory || !qrId || currentMemory.fileType !== 'text') return

    const newContent = content.trim()
    // Only save if content actually changed from last saved version
    if (newContent === lastSavedContentRef.current) {
      setSaveStatus('saved')
      return
    }

    setSaveStatus('saving')
    try {
      const result = await api.updateTextMemory(currentMemory.id, newContent, qrId)
      if (result.success && result.data) {
        lastSavedContentRef.current = newContent
        onMemoryUpdated?.(result.data)
        setSaveStatus('saved')
      } else {
        console.error('Failed to autosave:', result.error)
        setSaveStatus('unsaved')
      }
    } catch (error) {
      console.error('Error autosaving:', error)
      setSaveStatus('unsaved')
    }
  }, [currentMemory, qrId, onMemoryUpdated])

  // Handle text content change with debounced autosave
  const handleTextChange = useCallback((newContent: string) => {
    setEditedTextContent(newContent)

    // Mark as unsaved
    if (newContent.trim() !== lastSavedContentRef.current) {
      setSaveStatus('unsaved')
    }

    // Clear existing timer
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current)
    }

    // Set new autosave timer (1 second debounce)
    autosaveTimerRef.current = setTimeout(() => {
      performAutosave(newContent)
    }, 1000)
  }, [performAutosave])

  // Save immediately before closing if there are unsaved changes
  const handleCloseWithSave = useCallback(async () => {
    // Cancel pending autosave
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current)
      autosaveTimerRef.current = null
    }

    // Save if there are unsaved changes
    if (currentMemory?.fileType === 'text' && editedTextContent.trim() !== lastSavedContentRef.current) {
      await performAutosave(editedTextContent)
    }

    onClose()
  }, [currentMemory?.fileType, editedTextContent, performAutosave, onClose])

  // Get display name (prefers backend displayName, falls back to computing locally)
  const displayName = useMemo(() => {
    if (!currentMemory) return ''
    return currentMemory.displayName || currentMemory.name || currentMemory.fileName || 'Unnamed'
  }, [currentMemory])

  if (!isOpen || !currentMemory) return null

  // Use unified media state from hook for video/audio
  const isVideoReady = currentMemory.fileType === 'video' && isMediaReady && mediaBlobUrl

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-viewer-title"
      className="fixed inset-0 z-50 bg-black flex flex-col"
      onClick={handleBackdropClick}
    >
      {/* Fixed Header - Always at top */}
      <div className="flex-shrink-0 bg-black/90 backdrop-blur-sm border-b border-white/10 px-4 py-3 safe-area-top">
        <div className="flex items-center justify-between">
          {/* Left: Close + Title */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              onClick={handleCloseWithSave}
              aria-label="Close media viewer"
              className="flex-shrink-0 w-10 h-10 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              {isEditingName ? (
                <div className="flex items-center gap-2">
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    onKeyDown={handleNameKeyDown}
                    placeholder={currentMemory.fileName.replace(/\.[^/.]+$/, '')}
                    className="flex-1 min-w-0 bg-white/20 text-white text-sm px-3 py-1.5 rounded-lg
                               border border-white/30 focus:border-white/50 focus:outline-none
                               placeholder-white/40"
                    maxLength={100}
                    disabled={isSavingName}
                  />
                  <button
                    onClick={handleSaveName}
                    disabled={isSavingName}
                    aria-label="Save name"
                    className="w-8 h-8 rounded-full bg-green-500/80 text-white hover:bg-green-500 flex items-center justify-center transition-colors disabled:opacity-50"
                  >
                    {isSavingName ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={handleCancelEditName}
                    disabled={isSavingName}
                    aria-label="Cancel edit"
                    className="w-8 h-8 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center transition-colors disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <h3 id="media-viewer-title" className="text-white font-medium text-sm truncate">{displayName}</h3>
                    <p className="text-white/60 text-xs">{currentIndex + 1} of {memories.length}</p>
                  </div>
                  {canDelete && (
                    <button
                      onClick={handleStartEditName}
                      aria-label="Rename memory"
                      className="flex-shrink-0 w-7 h-7 rounded-full bg-white/10 text-white/70 hover:bg-white/20 hover:text-white flex items-center justify-center transition-colors"
                      title="Rename"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => setShowInfo(v => !v)}
              aria-label={showInfo ? 'Hide info' : 'Show info'}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${showInfo ? 'bg-white/30 text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
            >
              <Info className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleDownload()}
              aria-label="Download media"
              className="w-9 h-9 rounded-full bg-white/10 text-white/80 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <Download className="w-4 h-4" />
            </button>
            {canDelete && onDelete && (
              <button
                onClick={() => onDelete(currentMemory)}
                aria-label="Delete memory"
                className="w-9 h-9 rounded-full bg-red-500/60 text-white hover:bg-red-500/80 flex items-center justify-center transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 relative overflow-hidden">
        {/* Navigation Arrows */}
        {memories.length > 1 && (
          <>
            <button
              onClick={handlePrevious}
              aria-label="Previous memory"
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-black/50 text-white hover:bg-black/70 flex items-center justify-center transition-colors backdrop-blur-sm"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={handleNext}
              aria-label="Next memory"
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-black/50 text-white hover:bg-black/70 flex items-center justify-center transition-colors backdrop-blur-sm"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}

        {/* Media Content - tap black space to close */}
        <div
          className="absolute inset-0 flex items-center justify-center p-4 sm:p-8"
          onClick={handleBackdropClick}
        >

          {/* IMAGE VIEWER with zoom */}
          {currentMemory.fileType === 'image' && (
            <div className="relative flex flex-col items-center justify-center gap-4">
              {/* Loading state while downloading actual image */}
              {isMediaLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-10">
                  <div className="text-center">
                    <Loader2 className="w-8 h-8 text-white animate-spin mx-auto mb-2" />
                    <p className="text-white/70 text-sm">Loading image...</p>
                  </div>
                </div>
              )}
              <img
                src={mediaBlobUrl || currentMemory.thumbnail}
                alt={displayName}
                className="max-w-full object-contain cursor-pointer transition-transform duration-200"
                style={{
                  transform: `scale(${zoomLevel}) translate(${panPosition.x}px, ${panPosition.y}px)`,
                  maxHeight: 'calc(100dvh - 200px)',
                  imageOrientation: 'from-image'
                }}
                onClick={(e) => { e.stopPropagation(); handleImageClick(); }}
                draggable={false}
              />

              {/* Image Zoom Controls - Below image, auto-hide after 3s */}
              <div
                className={`flex items-center gap-2 bg-black/70 backdrop-blur-sm rounded-full px-3 py-2 transition-opacity duration-300 ${showZoomControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                onMouseEnter={resetZoomControlsTimer}
                onTouchStart={resetZoomControlsTimer}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={handleZoomOut}
                  disabled={zoomLevel <= 1}
                  aria-label="Zoom out"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-white text-xs font-medium min-w-[3rem] text-center">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <button
                  onClick={handleZoomIn}
                  disabled={zoomLevel >= 4}
                  aria-label="Zoom in"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                {zoomLevel > 1 && (
                  <button
                    onClick={resetZoom}
                    aria-label="Reset zoom"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-white/20 transition-colors ml-1"
                    title="Reset zoom"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <div className="w-px h-5 bg-white/30 mx-1" />
                <button
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-white/20 transition-colors"
                  title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>

            </div>
          )}

        {/* VIDEO VIEWER */}
        {currentMemory.fileType === 'video' && (
          <div
            className="relative w-full max-w-3xl mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Floating close button - always visible on video */}
            <button
              onClick={onClose}
              aria-label="Close video"
              className="absolute top-3 right-3 z-30 w-10 h-10 rounded-full bg-black/60 text-white hover:bg-black/80 flex items-center justify-center transition-colors backdrop-blur-sm"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Loading/Error state over thumbnail */}
            {!isVideoReady && (
              <div className="relative rounded-2xl overflow-hidden bg-black">
                <img
                  src={currentMemory.thumbnail}
                  alt={displayName}
                  className="w-full object-contain opacity-50"
                  style={{ maxHeight: 'calc(100vh - 200px)' }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  {isMediaLoading ? (
                    <div className="text-center">
                      <Loader2 className="w-12 h-12 text-white animate-spin mx-auto mb-3" />
                      <p className="text-white text-sm">Loading video...</p>
                    </div>
                  ) : isMediaError ? (
                    <button
                      onClick={() => downloadMedia()}
                      className="bg-white/20 hover:bg-white/30 backdrop-blur-sm text-white rounded-xl px-6 py-4 transition-colors"
                    >
                      <X className="w-8 h-8 mx-auto mb-2" />
                      <p className="text-sm font-medium">Failed to load</p>
                      <p className="text-xs opacity-75">Tap to retry</p>
                    </button>
                  ) : (
                    <button
                      onClick={handleVideoPlay}
                      className="w-16 h-16 bg-white/20 hover:bg-white/30 backdrop-blur-sm text-white rounded-full flex items-center justify-center transition-all hover:scale-110"
                    >
                      <Play className="w-7 h-7 ml-1" fill="currentColor" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Video player - native controls only */}
            {isVideoReady && mediaBlobUrl && (
              <video
                id="modal-video"
                className="w-full rounded-2xl bg-black"
                style={{ maxHeight: 'calc(100vh - 200px)' }}
                controls
                autoPlay
                src={mediaBlobUrl}
                muted={isMuted}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                poster={currentMemory.thumbnail}
              />
            )}

          </div>
        )}

        {/* AUDIO VIEWER */}
        {currentMemory.fileType === 'audio' && (
          <div
            className="w-full max-w-sm mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-b from-warm-800/95 to-warm-900/95 backdrop-blur-sm rounded-3xl p-8 shadow-2xl border border-warm-700/50">
              {/* Waveform visualization placeholder */}
              <div className="w-24 h-24 mx-auto mb-6 bg-gradient-to-br from-purple-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg">
                {isMediaLoading ? (
                  <Loader2 className="w-10 h-10 text-white animate-spin" />
                ) : (
                  <Volume2 className="w-10 h-10 text-white" />
                )}
              </div>

              {/* File info */}
              <div className="text-center mb-6">
                <h3 className="text-white font-medium truncate mb-1">{displayName}</h3>
                <p className="text-warm-400 text-sm">{formatFileSize(currentMemory.fileSize || 0)}</p>
              </div>

              {/* Loading state */}
              {isMediaLoading && (
                <p className="text-purple-400 text-sm text-center mb-4 animate-pulse">
                  Loading audio...
                </p>
              )}

              {/* Error state */}
              {isMediaError && (
                <div className="text-center mb-4">
                  <p className="text-red-400 text-sm mb-2">Failed to load audio</p>
                  <button
                    onClick={() => downloadMedia()}
                    className="text-purple-400 text-sm underline hover:text-purple-300"
                  >
                    Tap to retry
                  </button>
                </div>
              )}

              {/* Audio player - native controls */}
              {isMediaReady && mediaBlobUrl && (
                <audio
                  id="modal-audio"
                  className="w-full"
                  controls
                  src={mediaBlobUrl}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  style={{ filter: 'invert(1)', borderRadius: '12px' }}
                />
              )}
            </div>
          </div>
        )}

          {/* TEXT VIEWER/EDITOR */}
          {currentMemory.fileType === 'text' && (
            <div
              className="w-full max-w-2xl mx-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-warm-50 rounded-2xl shadow-2xl overflow-hidden">
                {/* Text header with autosave status */}
                <div className="bg-warm-100 px-4 py-3 border-b border-warm-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                        <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="font-medium text-warm-800">{displayName}</h3>
                        <p className="text-xs text-warm-500">
                          {formatFileSize(currentMemory.fileSize || 0)}
                        </p>
                      </div>
                    </div>
                    {/* Autosave status indicator */}
                    <div className="flex items-center gap-2">
                      <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        saveStatus === 'saving' ? 'bg-amber-100 text-amber-700' :
                        saveStatus === 'unsaved' ? 'bg-warm-200 text-warm-600' :
                        'bg-green-100 text-green-700'
                      }`}>
                        {saveStatus === 'saving' ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Saving...
                          </>
                        ) : saveStatus === 'unsaved' ? (
                          <>
                            <Pencil className="w-4 h-4" />
                            Editing
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4" />
                            Saved
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                </div>
                {/* Always-editable text content */}
                <div className="p-4 max-h-[60dvh] overflow-y-auto">
                  {canDelete ? (
                    <textarea
                      ref={textareaRef}
                      value={editedTextContent}
                      onChange={(e) => handleTextChange(e.target.value)}
                      className="w-full min-h-[300px] p-4 text-warm-700 bg-white border border-warm-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-400 leading-relaxed"
                      placeholder="Write your note..."
                    />
                  ) : (
                    <p className="text-warm-700 whitespace-pre-wrap leading-relaxed p-4">
                      {currentMemory.thumbnail || 'No content available'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DOCUMENT/FILE VIEWER */}
          {(currentMemory.fileType === 'document' || currentMemory.fileType === 'file') && (
            <div
              className="w-full max-w-md mx-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-warm-50 rounded-2xl shadow-2xl overflow-hidden">
                {/* File display */}
                <div className="p-8 flex flex-col items-center">
                  {/* Icon based on file type */}
                  <div className={`w-20 h-20 rounded-2xl flex items-center justify-center mb-6 ${
                    currentMemory.fileType === 'document' ? 'bg-green-100' : 'bg-warm-200'
                  }`}>
                    {currentMemory.fileType === 'document' ? (
                      currentMemory.fileName.toLowerCase().endsWith('.pdf') ? (
                        <FileText className="w-10 h-10 text-red-600" />
                      ) : currentMemory.fileName.match(/\.(xlsx?|csv)$/i) ? (
                        <FileSpreadsheet className="w-10 h-10 text-green-600" />
                      ) : (
                        <FileText className="w-10 h-10 text-blue-600" />
                      )
                    ) : (
                      <File className="w-10 h-10 text-warm-600" />
                    )}
                  </div>

                  {/* File info */}
                  <h3 className="font-semibold text-warm-800 text-center mb-1 max-w-full truncate px-4">
                    {displayName}
                  </h3>
                  <p className="text-warm-500 text-sm mb-6">
                    {formatFileSize(currentMemory.fileSize || 0)}
                  </p>

                  {/* Download button */}
                  <button
                    onClick={handleDownload}
                    className="w-full bg-primary-500 hover:bg-primary-600 text-white py-3 px-6 rounded-xl font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-5 h-5" />
                    Download File
                  </button>
                </div>

                {/* File metadata */}
                <div className="bg-warm-100 px-6 py-4 border-t border-warm-200">
                  <div className="text-sm text-warm-600 space-y-1">
                    <p><span className="text-warm-800">File name:</span> {currentMemory.fileName}</p>
                    <p><span className="text-warm-800">Type:</span> {currentMemory.fileType}</p>
                    <p><span className="text-warm-800">Uploaded:</span> {new Date(currentMemory.uploadedAt).toLocaleDateString()}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Info Panel - Slide up from bottom */}
        {showInfo && (
          <div className="absolute bottom-0 left-0 right-0 bg-black/95 backdrop-blur-sm border-t border-white/10 p-4 max-h-[50dvh] overflow-y-auto safe-area-bottom">
            <div className="text-white space-y-3">
              <div className="flex items-center justify-between">
                <div className="min-w-0">
                  <h4 className="font-medium truncate">{displayName}</h4>
                  {currentMemory.name && currentMemory.name !== currentMemory.fileName && (
                    <p className="text-white/50 text-xs truncate">{currentMemory.fileName}</p>
                  )}
                </div>
                <button
                  onClick={() => setShowInfo(false)}
                  aria-label="Close info panel"
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {currentMemory.name && (
                  <div className="text-white/60">Name: <span className="text-white">{currentMemory.name}</span></div>
                )}
                <div className="text-white/60">Type: <span className="text-white">{currentMemory.fileType}</span></div>
                <div className="text-white/60">Size: <span className="text-white">{formatFileSize(currentMemory.fileSize)}</span></div>
                <div className="text-white/60">Uploaded: <span className="text-white">{new Date(currentMemory.uploadedAt).toLocaleDateString()}</span></div>
              </div>
              {currentMemory.blobId && (
                <div className="pt-2 border-t border-white/10">
                  <a
                    href={`https://walruscan.com/${import.meta.env.VITE_WALRUS_NETWORK || 'mainnet'}/blob/${currentMemory.blobId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary-400 hover:text-primary-300 text-sm"
                  >
                    View on Walruscan ↗
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating Action Buttons - Fixed at bottom of screen */}
      {!hideComments && (currentMemory.fileType === 'image' || currentMemory.fileType === 'video') && (
        <div className="fixed bottom-6 right-6 z-40 flex items-center gap-3">
          {/* Comments Button */}
          <button
            onClick={() => setShowComments(true)}
            aria-label="View comments"
            className="w-14 h-14 rounded-full bg-white/90 hover:bg-white text-purple-600 flex items-center justify-center shadow-xl transition-all transform hover:scale-105 active:scale-95 relative"
            title="Comments"
          >
            <MessageCircle className="w-6 h-6" />
            {/* Comment count badge */}
            {currentMemory.commentCount && currentMemory.commentCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1.5 bg-purple-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                {currentMemory.commentCount > 99 ? '99+' : currentMemory.commentCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Comment Thread */}
      <CommentThread
        isOpen={showComments}
        onClose={() => setShowComments(false)}
        memoryId={currentMemory.id}
        memoryThumbnail={currentMemory.thumbnail}
        onCommentCountChange={(count) => {
          // Update memory's comment count for badge display
          if (onMemoryUpdated && currentMemory) {
            onMemoryUpdated({ ...currentMemory, commentCount: count })
          }
        }}
      />
    </div>
  )
}

/**
 * Custom memo comparator:
 * - Re-render if: isOpen changes, initialIndex changes, onClose ref changes,
 *   the currently visible item changes, or the *prefix* of memories up to the current index changes.
 * - Ignore simple appends at the end of the array (prevents "refresh" when array increases).
 */
function areEqual(prev: MediaViewerModalProps, next: MediaViewerModalProps) {
  if (prev.isOpen !== next.isOpen) return false
  if (prev.initialIndex !== next.initialIndex) return false
  if (prev.onClose !== next.onClose) return false

  // If both arrays are empty / same length 0
  if (prev.memories.length === 0 && next.memories.length === 0) return true

  // Keep the UI stable when new items are appended to the end.
  // Compare only up to the smaller length and ensure the "visible" item is unchanged.
  const minLen = Math.min(prev.memories.length, next.memories.length)
  for (let i = 0; i < minLen; i++) {
    const a = prev.memories[i]
    const b = next.memories[i]
    // Compare by a stable identity; prefer blobId or a unique id field.
    const aId = (a as any).id ?? a.blobId ?? a.fileName
    const bId = (b as any).id ?? b.blobId ?? b.fileName
    if (aId !== bId) return false
  }

  // If only appended (next is longer but prefix identical), skip re-render.
  if (next.memories.length > prev.memories.length) return true

  // If shorter (items removed), allow re-render to clamp index.
  if (next.memories.length < prev.memories.length) return false

  return true
}

export default memo(MediaViewerModalComponent, areEqual)