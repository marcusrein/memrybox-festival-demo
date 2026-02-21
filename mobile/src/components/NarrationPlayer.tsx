import { useState, useEffect } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import type { Memory } from '../types'

interface NarrationPlayerProps {
  narrationAudioRef: React.RefObject<HTMLAudioElement>
  mediaRef: React.RefObject<HTMLVideoElement | HTMLAudioElement>
  currentMemory?: Memory // Optional: current memory to check if it has audio
}

export default function NarrationPlayer({
  narrationAudioRef,
  mediaRef: _mediaRef,
  currentMemory: _currentMemory
}: NarrationPlayerProps) {
  const [narrationVolume, setNarrationVolume] = useState(100)
  const [narrationMuted, setNarrationMuted] = useState(false)

  // Apply narration volume
  useEffect(() => {
    if (narrationAudioRef.current) {
      const volume = narrationMuted ? 0 : narrationVolume / 100
      narrationAudioRef.current.volume = volume
      // No logging - blocks main thread during playback!
    }
  }, [narrationVolume, narrationMuted, narrationAudioRef])

  const toggleNarrationMute = () => {
    const newMutedState = !narrationMuted
    // No logging - blocks main thread during playback!
    setNarrationMuted(newMutedState)
  }

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-20 bg-black/90 backdrop-blur-md rounded-2xl px-5 py-4 shadow-2xl border border-white/10 min-w-[320px]">
      {/* Narration Volume */}
      <div className="flex items-center gap-3">
        <button
          onClick={toggleNarrationMute}
          className="p-2 rounded-lg hover:bg-white/10 transition-colors flex-shrink-0"
          aria-label={narrationMuted ? 'Unmute narration' : 'Mute narration'}
        >
          {narrationMuted ? (
            <VolumeX className="w-5 h-5 text-red-400" />
          ) : (
            <Volume2 className="w-5 h-5 text-blue-400" />
          )}
        </button>
        <div className="flex-1">
          <input
            type="range"
            min="0"
            max="100"
            value={narrationVolume}
            onChange={(e) => setNarrationVolume(Number(e.target.value))}
            className="w-full h-2 bg-warm-700 rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-blue-400 [&::-webkit-slider-thumb]:cursor-pointer [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-blue-400 [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:cursor-pointer"
          />
        </div>
        <span className="text-xs text-white font-medium flex-shrink-0 w-16">
          Narration
        </span>
      </div>
    </div>
  )
}
