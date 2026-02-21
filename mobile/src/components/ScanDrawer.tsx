import { useState, useCallback } from 'react'
import { ChevronUp, ChevronDown, Pause, Play, Star } from 'lucide-react'
import type { MatchWithMeta } from '../hooks/useContinuousScan'

interface ScanDrawerProps {
  matches: MatchWithMeta[]
  isScanning: boolean
  isPaused: boolean
  lastScanDuration: number
  scanCount: number
  selectedMatchId: string | null
  onSelectMatch: (match: MatchWithMeta) => void
  onOpenMatch: (match: MatchWithMeta) => void
  onTogglePause: () => void
}

// Confidence indicator with progress bar
function ConfidenceBar({ confidence, range }: { confidence: number; range: 'high' | 'medium' | 'low' }) {
  const config = {
    high: { bgColor: 'bg-emerald-500', label: 'HIGH' },
    medium: { bgColor: 'bg-amber-500', label: 'MEDIUM' },
    low: { bgColor: 'bg-gray-400', label: 'LOW' }
  }[range]

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 bg-gray-200 rounded-full h-1.5 max-w-[80px]">
        <div
          className={`h-1.5 rounded-full ${config.bgColor} transition-all duration-300`}
          style={{ width: `${Math.min(confidence * 100, 100)}%` }}
        />
      </div>
      <span className={`text-xs font-medium ${range === 'high' ? 'text-emerald-600' : range === 'medium' ? 'text-amber-600' : 'text-gray-500'}`}>
        {config.label}
      </span>
    </div>
  )
}

// Scanning status indicator
function ScanningIndicator({ isScanning, isPaused, matchCount }: { isScanning: boolean; isPaused: boolean; matchCount: number }) {
  if (isPaused) {
    return (
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-gray-400" />
        <span className="text-gray-500 text-sm">Paused</span>
      </div>
    )
  }

  if (isScanning) {
    return (
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse-scan" />
        <span className="text-emerald-600 text-sm">Scanning...</span>
      </div>
    )
  }

  if (matchCount > 0) {
    return (
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-emerald-500" />
        <span className="text-emerald-600 text-sm">{matchCount} match{matchCount !== 1 ? 'es' : ''}</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <div className="w-2 h-2 rounded-full bg-gray-400 animate-pulse" />
      <span className="text-gray-500 text-sm">Looking...</span>
    </div>
  )
}

export default function ScanDrawer({
  matches,
  isScanning,
  isPaused,
  lastScanDuration,
  scanCount,
  selectedMatchId,
  onSelectMatch,
  onOpenMatch,
  onTogglePause
}: ScanDrawerProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  const handleMatchClick = useCallback((match: MatchWithMeta) => {
    if (selectedMatchId === match.objectId) {
      // Second tap - open the match
      console.log(`[DRAWER] Opening gallery for: "${match.objectName}"`)
      onOpenMatch(match)
    } else {
      // First tap - select the match
      console.log(`[DRAWER] Match selected: "${match.objectName}"`)
      onSelectMatch(match)
    }
  }, [selectedMatchId, onSelectMatch, onOpenMatch])

  const toggleExpanded = useCallback(() => {
    const newExpanded = !isExpanded
    console.log(`[DRAWER] ${newExpanded ? 'Expanded' : 'Collapsed'}`)
    setIsExpanded(newExpanded)
  }, [isExpanded])

  const topMatch = matches[0]

  return (
    <div
      className={`absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl shadow-2xl transition-all duration-300 ease-out z-20 ${
        isExpanded ? 'drawer-expanded' : 'drawer-collapsed'
      }`}
      style={{
        transform: isExpanded ? 'translateY(0)' : 'translateY(calc(100% - 80px))',
        maxHeight: '70vh'
      }}
    >
      {/* Drag handle */}
      <div
        className="flex justify-center py-2 cursor-pointer"
        onClick={toggleExpanded}
      >
        <div className="w-12 h-1 bg-gray-300 rounded-full" />
      </div>

      {/* Collapsed view - shows top match only */}
      <div
        className="px-4 pb-3 flex items-center justify-between cursor-pointer"
        onClick={toggleExpanded}
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <ScanningIndicator isScanning={isScanning} isPaused={isPaused} matchCount={matches.length} />

          {topMatch && !topMatch.isStale && (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-gray-400">|</span>
              <span className="text-gray-800 font-medium truncate">{topMatch.objectName}</span>
              <span className="text-emerald-600 font-semibold text-sm">
                {Math.round(topMatch.confidence * 100)}%
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Pause/Resume button */}
          <button
            onClick={(e) => {
              e.stopPropagation()
              onTogglePause()
            }}
            className="p-2 rounded-full hover:bg-gray-100 transition-colors"
          >
            {isPaused ? (
              <Play className="w-5 h-5 text-emerald-600" />
            ) : (
              <Pause className="w-5 h-5 text-gray-500" />
            )}
          </button>

          {/* Expand/Collapse icon */}
          {isExpanded ? (
            <ChevronDown className="w-5 h-5 text-gray-400" />
          ) : (
            <ChevronUp className="w-5 h-5 text-gray-400" />
          )}
        </div>
      </div>

      {/* Expanded view - full match list */}
      <div className={`overflow-hidden transition-all duration-300 ${isExpanded ? 'max-h-[50dvh]' : 'max-h-0'}`}>
        <div className="px-4 pb-4">
          {/* Header */}
          <div className="flex items-center justify-between mb-3 pt-1 border-t border-gray-100">
            <span className="text-gray-600 font-medium">
              Live Matches ({matches.filter(m => !m.isStale).length})
            </span>
            <span className="text-xs text-gray-400">
              Scan #{scanCount} - {lastScanDuration}ms
            </span>
          </div>

          {/* Match list */}
          <div className="space-y-2 max-h-[40dvh] overflow-y-auto">
            {matches.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <div className="text-4xl mb-2">🔍</div>
                <p>Point camera at a MemryBox</p>
                <p className="text-sm mt-1">Scanning automatically...</p>
              </div>
            ) : (
              matches.map((match, index) => (
                <button
                  key={match.objectId}
                  onClick={() => handleMatchClick(match)}
                  className={`w-full p-3 rounded-xl text-left transition-all ${
                    selectedMatchId === match.objectId
                      ? 'bg-emerald-50 border-2 border-emerald-500 shadow-sm'
                      : match.isStale
                      ? 'bg-gray-50 border border-gray-200 opacity-50'
                      : 'bg-gray-50 border border-gray-200 hover:border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      {index === 0 && !match.isStale && (
                        <Star className="w-4 h-4 text-emerald-500 flex-shrink-0" fill="currentColor" />
                      )}
                      <span className={`font-medium truncate ${match.isStale ? 'text-gray-400' : 'text-gray-800'}`}>
                        {match.objectName}
                      </span>
                      {match.isStale && (
                        <span className="text-xs text-gray-400 flex-shrink-0">(stale)</span>
                      )}
                    </div>
                    <span className={`font-semibold text-sm flex-shrink-0 ml-2 ${
                      match.confidenceRange === 'high' ? 'text-emerald-600' :
                      match.confidenceRange === 'medium' ? 'text-amber-600' : 'text-gray-500'
                    }`}>
                      {Math.round(match.confidence * 100)}%
                    </span>
                  </div>
                  <div className="mt-1">
                    <ConfidenceBar confidence={match.confidence} range={match.confidenceRange || 'low'} />
                  </div>
                  {selectedMatchId === match.objectId && (
                    <div className="mt-2 text-xs text-emerald-600 font-medium">
                      Tap again to open
                    </div>
                  )}
                </button>
              ))
            )}
          </div>

          {/* Quick action for top match when selected */}
          {selectedMatchId && topMatch && selectedMatchId === topMatch.objectId && (
            <button
              onClick={() => onOpenMatch(topMatch)}
              className="w-full mt-3 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition-colors"
            >
              Open "{topMatch.objectName}"
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
