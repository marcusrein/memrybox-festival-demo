import { useState } from 'react'
import { ArrowLeft, MoreVertical, Share, Trash2, Volume2, Loader2 } from 'lucide-react'

import { useAppStore } from '../services/store'
import { formatFileSize } from '../utils/fileUtils'
import LoadingSpinner from '../components/LoadingSpinner'
import { useMediaDownload } from '../hooks/useMediaDownload'
import type { Memory } from '../types'

// Helper to get display name for a memory
// Prefers displayName from backend, falls back to computing locally
function getMemoryDisplayName(memory: Memory): string {
  return memory.displayName || memory.name || memory.fileName || 'Unnamed'
}

export default function MemoryDetailScreen() {
  const {
    currentQRId,
    getMemories,
    removeMemory,
    goBack
  } = useAppStore()

  const [showActions, setShowActions] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  if (!currentQRId) {
    // Fallback to gallery
    setTimeout(() => useAppStore.getState().setCurrentScreen('gallery'), 100)
    return (
      <div className="min-h-screen-mobile flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  const memories = getMemories(currentQRId)
  // For now, show the first memory - in a real app this would be passed via params
  const memory = memories[0]

  // Media download hook for video/audio
  const {
    blobUrl: mediaBlobUrl,
    isLoading: isMediaLoading,
    isReady: isMediaReady,
    isError: isMediaError,
    download: downloadMedia
  } = useMediaDownload(memory)

  if (!memory) {
    // Fallback to gallery if no memory
    setTimeout(() => useAppStore.getState().setCurrentScreen('gallery'), 100)
    return (
      <div className="min-h-screen-mobile flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  const handleDelete = () => {
    removeMemory(currentQRId, memory.id)
    useAppStore.getState().setCurrentScreen('gallery')
  }

  const handleShare = () => {
    if (navigator.share && memory.thumbnail) {
      navigator.share({
        title: getMemoryDisplayName(memory),
        text: `Check out this memory from my MemryBox`,
        url: memory.thumbnail
      }).catch(console.error)
    } else {
      // Fallback: copy to clipboard or show share modal
      console.log('Share not supported')
    }
  }

  return (
    <div className="min-h-screen-mobile bg-black relative">
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 z-10 safe-area-top">
        <div className="flex items-center justify-between p-4 bg-black/20 backdrop-blur-sm">
          <button
            onClick={goBack}
            className="btn-icon bg-black/50 backdrop-blur text-white hover:bg-black/60"
          >
            <ArrowLeft size={20} />
          </button>

          <button
            onClick={() => setShowActions(!showActions)}
            className="btn-icon bg-black/50 backdrop-blur text-white hover:bg-black/60"
          >
            <MoreVertical size={20} />
          </button>
        </div>
      </div>

      {/* Media Content */}
      <div className="flex items-center justify-center min-h-screen-mobile p-4">
        {memory.fileType === 'video' ? (
          // Video with authenticated download
          isMediaLoading ? (
            <div className="flex flex-col items-center justify-center">
              <Loader2 className="w-16 h-16 text-white animate-spin mb-4" />
              <p className="text-white">Loading video...</p>
            </div>
          ) : isMediaError ? (
            <div className="flex flex-col items-center justify-center">
              <p className="text-red-400 mb-4">Failed to load video</p>
              <button onClick={downloadMedia} className="text-blue-400 underline">
                Retry
              </button>
            </div>
          ) : isMediaReady && mediaBlobUrl ? (
            <video
              src={mediaBlobUrl}
              controls
              className="max-w-full max-h-full object-contain"
              autoPlay={false}
              poster={memory.thumbnail}
            />
          ) : (
            <img
              src={memory.thumbnail}
              alt={getMemoryDisplayName(memory)}
              className="max-w-full max-h-full object-contain"
            />
          )
        ) : memory.fileType === 'audio' ? (
          // Audio with authenticated download
          <div className="flex flex-col items-center justify-center p-8 bg-gradient-to-b from-gray-800 to-gray-900 rounded-2xl max-w-md w-full">
            {/* Audio Icon */}
            <div className="w-32 h-32 mb-6 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shadow-lg">
              {isMediaLoading ? (
                <Loader2 className="w-16 h-16 text-white animate-spin" />
              ) : (
                <Volume2 className="w-16 h-16 text-white" />
              )}
            </div>

            {/* File Name */}
            <h3 className="text-white text-lg font-medium text-center mb-2 truncate max-w-full">
              {getMemoryDisplayName(memory)}
            </h3>
            <p className="text-gray-400 text-sm mb-4">
              {formatFileSize(memory.fileSize)}
            </p>

            {/* Loading state */}
            {isMediaLoading && (
              <p className="text-purple-400 text-sm mb-4 animate-pulse">Loading audio...</p>
            )}

            {/* Error state */}
            {isMediaError && (
              <div className="mb-4 text-center">
                <p className="text-red-400 text-sm mb-2">Failed to load audio</p>
                <button onClick={downloadMedia} className="text-purple-400 text-sm underline">
                  Retry
                </button>
              </div>
            )}

            {/* Audio Element - only show when ready */}
            {isMediaReady && mediaBlobUrl && (
              <audio className="w-full" controls src={mediaBlobUrl}>
                Your browser does not support the audio element.
              </audio>
            )}
          </div>
        ) : (
          <img
            src={memory.thumbnail}
            alt={getMemoryDisplayName(memory)}
            className="max-w-full max-h-full object-contain"
          />
        )}
      </div>

      {/* Bottom Info */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 safe-area-bottom">
        <div className="text-white">
          <h2 className="font-semibold mb-1 truncate">
            {getMemoryDisplayName(memory)}
          </h2>
          <div className="flex items-center gap-4 text-sm text-gray-300">
            <span>
              {new Date(memory.uploadedAt).toLocaleDateString()}
            </span>
            <span>
              {formatFileSize(memory.fileSize)}
            </span>
            <span className="capitalize">
              {memory.fileType}
            </span>
          </div>
        </div>
      </div>

      {/* Action Menu */}
      {showActions && (
        <div
          className="fixed inset-0 bg-black/50 flex items-end justify-center z-50"
          onClick={() => setShowActions(false)}
        >
          <div
            className="bg-white rounded-t-xl w-full max-w-md safe-area-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6">
              <div className="flex items-center gap-3 mb-6">
                <img
                  src={memory.thumbnail}
                  alt={getMemoryDisplayName(memory)}
                  className="w-12 h-12 object-cover rounded-lg"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate">
                    {getMemoryDisplayName(memory)}
                  </p>
                  <p className="text-sm text-gray-600">
                    {formatFileSize(memory.fileSize)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  onClick={handleShare}
                  className="w-full flex items-center gap-3 p-3 text-left hover:bg-gray-50 rounded-lg transition-colors"
                >
                  <Share className="w-5 h-5 text-gray-600" />
                  <span>Share</span>
                </button>

                <button
                  onClick={() => {
                    setShowActions(false)
                    setShowDeleteConfirm(true)
                  }}
                  className="w-full flex items-center gap-3 p-3 text-left hover:bg-gray-50 rounded-lg transition-colors text-red-600"
                >
                  <Trash2 className="w-5 h-5" />
                  <span>Delete</span>
                </button>
              </div>

              <button
                onClick={() => setShowActions(false)}
                className="btn-secondary w-full mt-4"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50">
          <div className="bg-white rounded-t-xl w-full max-w-md safe-area-bottom">
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Delete Memory?
              </h3>
              <p className="text-gray-600 mb-6">
                This will permanently delete "{getMemoryDisplayName(memory)}" from your MemryBox.
                This action cannot be undone.
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  className="btn-primary flex-1 bg-red-600 hover:bg-red-700 active:bg-red-800"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}