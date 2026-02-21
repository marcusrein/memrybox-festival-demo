import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Play, Pause, Mic, MoreVertical, Trash2, RefreshCw, Loader2 } from 'lucide-react'
import { api } from '../services/api'
import type { WelcomeAudio } from '../types'
import WelcomeMessageRecorder from './WelcomeMessageRecorder'

interface WelcomeMessagePlayerProps {
  qrId: string
  isOwner: boolean
  welcomeAudio: WelcomeAudio | null | undefined
  onUpdate: () => void
}

export default function WelcomeMessagePlayer({
  qrId,
  isOwner,
  welcomeAudio,
  onUpdate
}: WelcomeMessagePlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [showMenu, setShowMenu] = useState(false)
  const [showRecorder, setShowRecorder] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, right: 0 })

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  // Cleanup audio URL on unmount
  useEffect(() => {
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
      }
    }
  }, [])

  // No longer needed - backdrop click will handle closing

  // Don't render for non-owners without a message
  if (!isOwner && !welcomeAudio) {
    return null
  }

  const formatDuration = (seconds: number | null) => {
    if (!seconds) return '0:00'
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const handlePlay = async () => {
    setError(null)

    // If already loaded, toggle play/pause
    if (audioRef.current && audioUrlRef.current) {
      if (isPlaying) {
        audioRef.current.pause()
        setIsPlaying(false)
      } else {
        audioRef.current.play()
        setIsPlaying(true)
      }
      return
    }

    // Load audio first
    setIsLoading(true)
    try {
      const response = await api.downloadWelcomeMessage(qrId)
      if (!response.success || !response.data) {
        setError('Failed to load audio')
        setIsLoading(false)
        return
      }

      const url = URL.createObjectURL(response.data)
      audioUrlRef.current = url

      const audio = new Audio(url)
      audioRef.current = audio

      audio.onended = () => {
        setIsPlaying(false)
        setProgress(0)
      }

      audio.ontimeupdate = () => {
        if (audio.duration) {
          setProgress((audio.currentTime / audio.duration) * 100)
        }
      }

      audio.onloadeddata = () => {
        setIsLoading(false)
        audio.play()
        setIsPlaying(true)
      }

      audio.onerror = () => {
        setError('Failed to play audio')
        setIsLoading(false)
      }
    } catch (err) {
      setError('Failed to load audio')
      setIsLoading(false)
    }
  }

  const handlePause = () => {
    if (audioRef.current) {
      audioRef.current.pause()
      setIsPlaying(false)
    }
  }

  const handleRecordingComplete = async (file: File, duration: number) => {
    setShowRecorder(false)
    setIsUploading(true)
    setError(null)

    try {
      const response = await api.uploadWelcomeMessage(qrId, file, duration)
      if (!response.success) {
        setError(response.error || 'Failed to save welcome message')
        setIsUploading(false)
        return
      }

      // Clear any cached audio
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
        audioUrlRef.current = null
      }
      audioRef.current = null
      setProgress(0)
      setIsPlaying(false)

      onUpdate()
    } catch (err) {
      setError('Failed to save welcome message')
    } finally {
      setIsUploading(false)
    }
  }

  const handleDelete = async () => {
    setShowMenu(false)
    setIsLoading(true)
    setError(null)

    try {
      const response = await api.deleteWelcomeMessage(qrId)
      if (!response.success) {
        setError(response.error || 'Failed to delete')
        setIsLoading(false)
        return
      }

      // Clear any cached audio
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
        audioUrlRef.current = null
      }
      audioRef.current = null
      setProgress(0)
      setIsPlaying(false)

      onUpdate()
    } catch (err) {
      setError('Failed to delete')
    } finally {
      setIsLoading(false)
    }
  }

  // Owner without message - show record button
  if (isOwner && !welcomeAudio) {
    return (
      <>
        <button
          onClick={() => setShowRecorder(true)}
          disabled={isUploading}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-warm-100 hover:bg-warm-200 text-warm-600 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 border border-warm-200"
        >
          {isUploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
          <span>{isUploading ? 'Saving...' : 'Add Welcome Message'}</span>
        </button>

        <WelcomeMessageRecorder
          isOpen={showRecorder}
          onClose={() => setShowRecorder(false)}
          onRecordingComplete={handleRecordingComplete}
        />
      </>
    )
  }

  // Has welcome message - show player
  return (
    <>
      <div className="flex items-center bg-warm-100 rounded-lg border border-warm-200 overflow-hidden">
        {/* Play/Pause button with progress */}
        <button
          onClick={isPlaying ? handlePause : handlePlay}
          disabled={isLoading}
          className="relative flex items-center gap-1.5 px-3 py-1.5 hover:bg-warm-200/50 text-warm-600 text-xs font-medium transition-colors disabled:opacity-50 overflow-hidden"
        >
          {/* Progress background */}
          {isPlaying && (
            <div
              className="absolute inset-0 bg-primary-500/30 transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          )}

          <span className="relative z-10 flex items-center gap-1.5">
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-3.5 h-3.5" fill="currentColor" />
            ) : (
              <Play className="w-3.5 h-3.5" fill="currentColor" />
            )}
            <span>Welcome Message</span>
            <span className="text-warm-400">{formatDuration(welcomeAudio?.duration ?? null)}</span>
          </span>
        </button>

        {/* Owner menu - inside the grey container */}
        {isOwner && (
          <div className="border-l border-warm-200">
            <button
              ref={menuButtonRef}
              onClick={(e) => {
                e.stopPropagation()
                if (showMenu) {
                  setShowMenu(false)
                } else {
                  if (menuButtonRef.current) {
                    const rect = menuButtonRef.current.getBoundingClientRect()
                    setDropdownPosition({
                      top: rect.bottom + 4,
                      right: window.innerWidth - rect.right
                    })
                  }
                  setShowMenu(true)
                }
              }}
              className="p-1.5 text-warm-400 hover:text-warm-600 hover:bg-warm-200/50 transition-colors"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {showMenu && createPortal(
              <div
                className="fixed inset-0 z-[9999] bg-black/5"
                onClick={() => setShowMenu(false)}
              >
                <div
                  className="fixed bg-white border border-warm-200 rounded-lg shadow-xl py-1 min-w-[140px]"
                  style={{ top: dropdownPosition.top, right: dropdownPosition.right }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => {
                      setShowMenu(false)
                      setShowRecorder(true)
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-warm-700 hover:bg-warm-50 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Re-record
                  </button>
                  <button
                    onClick={handleDelete}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </div>
              </div>,
              document.body
            )}
          </div>
        )}
      </div>

      {error && (
        <p className="text-xs text-red-500 mt-1">{error}</p>
      )}

      <WelcomeMessageRecorder
        isOpen={showRecorder}
        onClose={() => setShowRecorder(false)}
        onRecordingComplete={handleRecordingComplete}
      />
    </>
  )
}
