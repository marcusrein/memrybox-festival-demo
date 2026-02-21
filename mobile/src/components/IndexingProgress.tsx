import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { Clock, ChevronRight, ChevronDown } from 'lucide-react'
import { useAppStore } from '../services/store'
import { api } from '../services/api'
import type { Screen } from '../types'

// Poll every 5 minutes for real index status
const POLL_INTERVAL_MS = 5 * 60 * 1000

interface IndexingProgressProps {
  onNavigate?: (screen: Screen, params?: Record<string, any>) => void
}

interface IndexingItem {
  qrId: string
  objectName: string
  objectPhoto?: string
  activatedAt: Date
  minutesSinceCreation: number
  isChecking: boolean
  isComplete: boolean
  reindexTriggered: boolean
  message?: string
}

export default function IndexingProgress({ onNavigate }: IndexingProgressProps) {
  const { activeQRAssociations, updateQRAssociation } = useAppStore()
  const [indexingItems, setIndexingItems] = useState<IndexingItem[]>([])
  const [isCollapsed, setIsCollapsed] = useState(false)
  const checkedQrIds = useRef<Set<string>>(new Set())

  // Check index status via API
  const checkIndexStatus = useCallback(async (qrId: string) => {
    setIndexingItems(prev => prev.map(item =>
      item.qrId === qrId ? { ...item, isChecking: true } : item
    ))

    try {
      const result = await api.checkIndexStatus(qrId)

      if (result.success && result.data) {
        const { indexed, minutesSinceCreation, reindexTriggered, message } = result.data

        if (indexed) {
          // Mark as complete in store
          updateQRAssociation(qrId, { indexingComplete: true })
          setIndexingItems(prev => prev.map(item =>
            item.qrId === qrId ? { ...item, isComplete: true, isChecking: false } : item
          ))
        } else {
          // Update with latest status
          setIndexingItems(prev => prev.map(item =>
            item.qrId === qrId ? {
              ...item,
              isChecking: false,
              minutesSinceCreation: minutesSinceCreation || item.minutesSinceCreation,
              reindexTriggered: reindexTriggered || false,
              message
            } : item
          ))
        }
      } else {
        setIndexingItems(prev => prev.map(item =>
          item.qrId === qrId ? { ...item, isChecking: false } : item
        ))
      }
    } catch {
      setIndexingItems(prev => prev.map(item =>
        item.qrId === qrId ? { ...item, isChecking: false } : item
      ))
    }
  }, [updateQRAssociation])

  // Create stable dependency for object qrIds
  const pendingObjectQrIds = useMemo(() => {
    return activeQRAssociations
      .filter(assoc => assoc.qrId.startsWith('obj_') && assoc.indexingComplete !== true)
      .map(assoc => assoc.qrId)
      .sort()
      .join(',')
  }, [activeQRAssociations])

  // Find objects that need indexing progress shown
  useEffect(() => {
    // Detect object-triggered by qrId pattern (starts with "obj_")
    const objectAssociations = activeQRAssociations.filter(assoc =>
      assoc.qrId.startsWith('obj_')
    )

    const itemsNeedingProgress = objectAssociations
      .filter(assoc => assoc.indexingComplete !== true)
      .map(assoc => {
        const activatedTime = new Date(assoc.activatedAt).getTime()
        const minutesSinceCreation = Math.floor((Date.now() - activatedTime) / 60000)

        return {
          qrId: assoc.qrId,
          objectName: assoc.displayName || assoc.userObjectName || assoc.objectName,
          objectPhoto: assoc.objectPhoto,
          activatedAt: new Date(assoc.activatedAt),
          minutesSinceCreation,
          isChecking: false,
          isComplete: false,
          reindexTriggered: false
        }
      })

    setIndexingItems(itemsNeedingProgress)

    // Check status immediately ONLY for new items we haven't checked yet
    // This prevents flooding the API on every re-render
    itemsNeedingProgress.forEach(item => {
      if (!checkedQrIds.current.has(item.qrId)) {
        checkedQrIds.current.add(item.qrId)
        checkIndexStatus(item.qrId)
      }
    })
  }, [pendingObjectQrIds]) // Use stable string dependency, remove checkIndexStatus

  // Periodic polling for uncompleted items
  useEffect(() => {
    // Get current items that need checking (read fresh from state in interval)
    const getItemsToCheck = () => indexingItems.filter(item => !item.isComplete && !item.isChecking)

    if (getItemsToCheck().length === 0) return

    const interval = setInterval(() => {
      // Re-check which items need polling (state may have changed)
      const currentItemsToCheck = getItemsToCheck()
      currentItemsToCheck.forEach(item => checkIndexStatus(item.qrId))
    }, POLL_INTERVAL_MS)

    return () => clearInterval(interval)
  }, [pendingObjectQrIds]) // Use stable string dependency, remove checkIndexStatus and indexingItems

  // Get visible items (not complete)
  const visibleItems = indexingItems.filter(item => !item.isComplete)

  // Nothing to show
  if (visibleItems.length === 0) return null

  return (
    <div className="mb-4">
      {/* Collapsible Header */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="flex items-center justify-between w-full mb-3"
      >
        <h2 className="text-lg font-semibold text-warm-800">Processing...</h2>
        <div className="flex items-center gap-2">
          <span className="text-sm text-warm-500">{visibleItems.length} processing</span>
          <ChevronDown className={`w-5 h-5 text-warm-400 transition-transform ${isCollapsed ? '-rotate-180' : ''}`} />
        </div>
      </button>

      {/* Collapsible Content */}
      {!isCollapsed && (
        <div className="space-y-3">
          {visibleItems.map(item => (
            <button
              key={item.qrId}
              onClick={() => onNavigate?.('memory-gallery', { qrId: item.qrId })}
              className="w-full bg-primary-50/80 backdrop-blur-sm rounded-2xl p-3 text-left hover:bg-primary-50 transition-colors cursor-pointer border border-primary-200/50"
            >
              <div className="flex items-start gap-3">
                {/* Thumbnail */}
                <div className="w-14 h-14 rounded-xl overflow-hidden bg-warm-200 flex-shrink-0">
                  {item.objectPhoto ? (
                    <img
                      src={item.objectPhoto}
                      alt={item.objectName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-warm-400">
                      <Clock className="w-6 h-6" />
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-warm-700 truncate">
                      {item.objectName}
                    </span>
                    <ChevronRight className="w-4 h-4 text-warm-400 flex-shrink-0" />
                  </div>

                  {/* Spinner bar */}
                  <div className="w-full bg-warm-200 rounded-full h-2 overflow-hidden relative">
                    <div className="absolute inset-0 bg-gradient-to-r from-primary-400 via-primary-500 to-primary-400 animate-pulse" />
                    <div
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer"
                      style={{ backgroundSize: '200% 100%' }}
                    />
                  </div>

                  <p className="text-xs text-warm-500 mt-1">
                    Creating your new MemryBox, please wait...
                  </p>
                </div>
              </div>
            </button>
          ))}
          <p className="text-xs text-primary-600">
            Tap to open and add memrys while waiting.
          </p>
        </div>
      )}
    </div>
  )
}
