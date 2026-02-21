import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import { X, LogOut, Pencil, Trash2 } from 'lucide-react'
import { Camera, Plus } from '@phosphor-icons/react'
import Layout from '../components/Layout'
import LockedModal from '../components/LockedModal'
import FirstScanGuideModal from '../components/FirstScanGuideModal'
import CreditsConfirmModal from '../components/CreditsConfirmModal'
import ShareModal from '../components/ShareModal'
import { useAppStore } from '../services/store'
import { api } from '../services/api'
import type { Screen, UnlockedBox, TriggerType, Tag, VisibilityMode } from '../types'

interface SharedMemryBoxInfo {
  qrId: string
  objectName?: string
  objectPhoto?: string
  senderName?: string
  role?: string
}

// Unified item type for the grid
interface MemryBoxItem {
  qrId: string
  displayName: string
  objectPhoto?: string
  type: 'owned' | 'shared'
  subtitle: string
  onClick: () => void
  isUnlocked?: boolean
  remainingMs?: number
  isIndexing?: boolean
  isNewlyReady?: boolean
  triggerType?: TriggerType
  testVerifiedAt?: string
  visibilityMode?: VisibilityMode
  tags?: Tag[]
  isFavorited?: boolean
  shareId?: string
  userRole?: 'viewer' | 'editor'
  // Whether this is a locked shared box (needs scan)
  isLocked?: boolean
  // Whether this is an unopened shared box (never scanned)
  isUnopened?: boolean
  // From whom (for shared boxes)
  fromName?: string
  // Memory count
  memoryCount?: number
}

// localStorage key prefix for tracking newly ready boxes
const NEWLY_READY_KEY_PREFIX = 'newly_ready_'

// Poll for indexing status every 2 minutes
const INDEXING_POLL_INTERVAL_MS = 2 * 60 * 1000

function isBoxNewlyReady(qrId: string): boolean {
  const timestamp = localStorage.getItem(`${NEWLY_READY_KEY_PREFIX}${qrId}`)
  if (!timestamp) return false
  const readyTime = parseInt(timestamp, 10)
  if (isNaN(readyTime)) return false
  const oneDayMs = 24 * 60 * 60 * 1000
  return (Date.now() - readyTime) < oneDayMs
}

function markBoxNewlyReady(qrId: string): void {
  localStorage.setItem(`${NEWLY_READY_KEY_PREFIX}${qrId}`, Date.now().toString())
}

// Format remaining time as "Xh Ym left"
function formatRemainingTime(ms: number): string {
  const hours = Math.floor(ms / (1000 * 60 * 60))
  const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60))
  if (hours > 0) {
    return `${hours}h ${minutes}m left`
  }
  return `${minutes}m left`
}

async function checkIndexingStatus(objectId: string): Promise<boolean> {
  try {
    const result = await api.checkIndexStatus(objectId)
    return result.success && result.data?.indexed === true
  } catch {
    return false
  }
}

interface HomeScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
  sharedMemryBox?: SharedMemryBoxInfo
  initialMode?: 'explore' | 'create'
}

export default function HomeScreen({ onNavigate, sharedMemryBox }: HomeScreenProps) {
  const {
    getOwnedAssociations, updateQRAssociation, removeQRAssociation,
    user, sharedMemryBoxes, setSharesSent,
    credits, setCredits, shouldRefreshCredits,
    userMemryBoxMeta, setUserMemryBoxMeta,
  } = useAppStore()

  const [unlockedBoxes, setUnlockedBoxes] = useState<UnlockedBox[]>([])
  const [unlockedBoxesLoaded, setUnlockedBoxesLoaded] = useState(false)
  const [showSharedModal, setShowSharedModal] = useState(false)
  const [sharedModalInfo, setSharedModalInfo] = useState<SharedMemryBoxInfo | null>(null)
  const [showLockedModal, setShowLockedModal] = useState(false)
  const [lockedBoxInfo, setLockedBoxInfo] = useState<{
    objectName: string
    objectPhoto?: string
    qrId: string
    userRole?: 'viewer' | 'editor'
    ownerName?: string
    memoryCount?: number
    modifiedDate?: string
  } | null>(null)
  const [showFirstScanGuide, setShowFirstScanGuide] = useState(false)
  const [firstScanGuideInfo, setFirstScanGuideInfo] = useState<{
    qrId: string
    objectName: string
    objectPhoto?: string
    senderName: string
    giftMessage?: string
  } | null>(null)
  const [, setIsAdmin] = useState(false)
  const [isCheckingPayment, setIsCheckingPayment] = useState(false)
  const [unusedCredits, setUnusedCredits] = useState(0)
  const [isFreeFirst, setIsFreeFirst] = useState(false)
  const [showCreditsModal, setShowCreditsModal] = useState(false)
  // Share modal state
  const [showShareModal, setShowShareModal] = useState(false)
  const [shareModalQrId, setShareModalQrId] = useState<string | null>(null)
  const [shareModalName, setShareModalName] = useState<string>('')
  const [shareModalPhoto, setShareModalPhoto] = useState<string | undefined>(undefined)
  // Leave modal state
  const [showLeaveModal, setShowLeaveModal] = useState(false)
  const [leaveTargetBox, setLeaveTargetBox] = useState<{
    shareId: string
    qrId: string
    displayName: string
  } | null>(null)
  const [isLeaving, setIsLeaving] = useState(false)
  // Rename modal state
  const [showRenameModal, setShowRenameModal] = useState(false)
  const [renameTargetQrId, setRenameTargetQrId] = useState<string | null>(null)
  const [newMemryBoxName, setNewMemryBoxName] = useState('')
  const [isRenaming, setIsRenaming] = useState(false)
  // Single delete confirmation state
  const [showSingleDeleteConfirm, setShowSingleDeleteConfirm] = useState(false)
  const [deleteTargetQrId, setDeleteTargetQrId] = useState<string | null>(null)
  const [deleteTargetName, setDeleteTargetName] = useState('')
  const [isSingleDeleting, setIsSingleDeleting] = useState(false)

  // Floating scan button visibility
  const [showFloatingScan, setShowFloatingScan] = useState(false)
  const actionRowRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  // AutoAnimate ref for smooth list transitions
  const [listParent] = useAutoAnimate()

  // === DATA FETCHING ===

  // Fetch credits count on mount
  useEffect(() => {
    if (!user?.address) return
    if (credits !== null) setUnusedCredits(credits)
    if (!shouldRefreshCredits()) return
    const fetchCredits = async () => {
      try {
        const result = await api.checkPayment()
        if (result.success && result.data) {
          const newCredits = result.data.unusedCredits || 0
          setUnusedCredits(newCredits)
          setCredits(newCredits)
        }
      } catch (err) {
        console.error('Failed to fetch credits:', err)
      }
    }
    fetchCredits()
  }, [user?.address, credits, setCredits, shouldRefreshCredits])

  useEffect(() => {
    if (credits !== null) setUnusedCredits(credits)
  }, [credits])

  // Load user metadata
  useEffect(() => {
    if (!user?.address) return
    const loadUserMeta = async () => {
      try {
        const result = await api.getMemryBoxMeta()
        if (result.success && result.data) {
          setUserMemryBoxMeta(result.data)
        }
      } catch (err) {
        console.error('Failed to load user meta:', err)
      }
    }
    loadUserMeta()
  }, [user?.address, setUserMemryBoxMeta])

  // Handle Create MemryBox button
  const handleCreateClick = async () => {
    setIsCheckingPayment(true)
    try {
      const result = await api.checkPayment()
      if (result.success && result.data?.hasUnusedPurchase) {
        setUnusedCredits(result.data.unusedCredits || 1)
        setIsFreeFirst(result.data.isFreeFirst || false)
        setShowCreditsModal(true)
      } else {
        onNavigate('checkout')
      }
    } catch {
      onNavigate('checkout')
    } finally {
      setIsCheckingPayment(false)
    }
  }

  const handleCreditsConfirm = () => {
    setShowCreditsModal(false)
    onNavigate('intent-selection')
  }

  // Check admin status
  useEffect(() => {
    const apiAddress = api.getUserAddress()
    if (!user || !apiAddress) {
      setIsAdmin(false)
      return
    }
    const checkAdmin = async () => {
      try {
        const result = await api.checkAdminStatus()
        setIsAdmin(result.success && result.data?.isAdmin || false)
      } catch {
        setIsAdmin(false)
      }
    }
    checkAdmin()
  }, [user])

  // Show modal when shared MemryBox info is provided from invite flow
  useEffect(() => {
    if (sharedMemryBox) {
      setSharedModalInfo(sharedMemryBox)
      setShowSharedModal(true)
    }
  }, [sharedMemryBox])

  // Show welcome modal for shared boxes the user hasn't seen yet
  useEffect(() => {
    if (!unlockedBoxesLoaded) return
    if (sharedMemryBoxes && sharedMemryBoxes.length > 0 && !sharedMemryBox) {
      const unseenShared = sharedMemryBoxes.filter(s => {
        if (localStorage.getItem(`welcomed_shared_${s.qrId}`)) return false
        const isUnlocked = unlockedBoxes.some(u => u.qrId === s.qrId)
        if (isUnlocked) {
          localStorage.setItem(`welcomed_shared_${s.qrId}`, 'true')
          return false
        }
        return true
      })
      if (unseenShared.length > 0) {
        setSharedModalInfo({
          qrId: unseenShared[0].qrId,
          objectName: unseenShared[0].memryBoxName,
          objectPhoto: unseenShared[0].objectPhoto,
          senderName: unseenShared[0].ownerName,
          role: unseenShared[0].role
        })
        setShowSharedModal(true)
        localStorage.setItem(`welcomed_shared_${unseenShared[0].qrId}`, 'true')
      }
    }
  }, [sharedMemryBoxes, sharedMemryBox, unlockedBoxes, unlockedBoxesLoaded])

  // Get owned associations
  const ownedAssociations = getOwnedAssociations()

  // Fetch unlocked boxes
  const fetchUnlockedBoxes = useCallback(async () => {
    try {
      const result = await api.getUnlockedBoxes()
      if (result.success && result.data) {
        setUnlockedBoxes(result.data as UnlockedBox[])
      }
    } catch (error) {
      console.error('Failed to fetch unlocked boxes:', error)
    } finally {
      setUnlockedBoxesLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (!user?.address) return
    fetchUnlockedBoxes()
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchUnlockedBoxes()
    }, 60000)
    return () => clearInterval(interval)
  }, [user?.address, fetchUnlockedBoxes])

  // Fetch shares sent
  useEffect(() => {
    if (!user?.address) return
    const fetchSharesSent = async () => {
      const result = await api.getSharesSent()
      if (result.success && result.data) setSharesSent(result.data)
    }
    fetchSharesSent()
  }, [user?.address, setSharesSent])

  // Computed data
  const unlockDataMap = useMemo(() => {
    const map = new Map<string, { remainingMs: number }>()
    unlockedBoxes.forEach(b => {
      if (b.remainingMs && b.remainingMs > 0) {
        map.set(b.qrId, { remainingMs: b.remainingMs })
      }
    })
    return map
  }, [unlockedBoxes])

  const openedQrIds = useMemo(() => new Set(unlockedBoxes.map(b => b.qrId)), [unlockedBoxes])

  // === BUILD UNIFIED ITEMS ===

  const myItems = useMemo<MemryBoxItem[]>(() => {
    return ownedAssociations.map(assoc => {
      const unlockData = unlockDataMap.get(assoc.qrId)
      const isIndexing = assoc.qrId.startsWith('obj_') && assoc.indexingComplete !== true
      const newlyReady = isBoxNewlyReady(assoc.qrId)
      const displayName = assoc.displayName || assoc.userObjectName || assoc.objectName || 'Unnamed MemryBox'

      let subtitle = ''
      if (isIndexing) subtitle = 'Processing...'
      else if (newlyReady) subtitle = 'Ready'
      else if (assoc.memoryCount) subtitle = `${assoc.memoryCount} memr${assoc.memoryCount === 1 ? 'y' : 'ies'}`

      return {
        qrId: assoc.qrId,
        displayName,
        objectPhoto: assoc.objectPhoto,
        type: 'owned' as const,
        subtitle,
        onClick: () => {
          // Owner can always access their boxes
          onNavigate('memory-gallery', { qrId: assoc.qrId })
        },
        isUnlocked: !!unlockData,
        remainingMs: unlockData?.remainingMs,
        isIndexing,
        isNewlyReady: newlyReady,
        triggerType: assoc.triggerType,
        testVerifiedAt: assoc.testVerifiedAt,
        visibilityMode: assoc.visibilityMode,
        tags: userMemryBoxMeta[assoc.qrId]?.tags || assoc.tags,
        isFavorited: userMemryBoxMeta[assoc.qrId]?.isFavorited ?? assoc.isFavorited,
        memoryCount: assoc.memoryCount,
      }
    })
  }, [ownedAssociations, unlockDataMap, onNavigate, userMemryBoxMeta])

  const sharedItems = useMemo<MemryBoxItem[]>(() => {
    return (sharedMemryBoxes || []).map(box => {
      const isOpened = openedQrIds.has(box.qrId)
      const unlockData = unlockDataMap.get(box.qrId)
      const displayName = box.memryBoxName || 'Unnamed MemryBox'
      const fromName = box.ownerName || 'Someone'

      let subtitle = ''
      if (unlockData?.remainingMs) subtitle = formatRemainingTime(unlockData.remainingMs)
      else subtitle = `From ${fromName}`

      const isLocked = isOpened && !unlockData
      const isUnopened = !isOpened

      return {
        qrId: box.qrId,
        displayName,
        objectPhoto: box.objectPhoto,
        type: 'shared' as const,
        subtitle,
        onClick: () => {
          if (!isOpened) {
            // Never opened — show first scan guide
            setFirstScanGuideInfo({
              qrId: box.qrId,
              objectName: displayName,
              objectPhoto: box.objectPhoto,
              senderName: box.giftFromName || fromName,
              giftMessage: box.giftMessage
            })
            setShowFirstScanGuide(true)
          } else if (unlockData) {
            // Opened and unlocked — view gallery
            onNavigate('memory-gallery', { qrId: box.qrId })
          } else {
            // Opened but locked — show locked modal
            setLockedBoxInfo({
              objectName: displayName,
              objectPhoto: box.objectPhoto,
              qrId: box.qrId,
              userRole: box.role as 'viewer' | 'editor' | undefined,
              ownerName: fromName,
              memoryCount: box.memoryCount,
            })
            setShowLockedModal(true)
          }
        },
        isUnlocked: isOpened && !!unlockData,
        remainingMs: unlockData?.remainingMs,
        isLocked,
        isUnopened,
        fromName,
        visibilityMode: box.visibilityMode,
        shareId: box.shareId,
        memoryCount: box.memoryCount,
        tags: userMemryBoxMeta[box.qrId]?.tags,
        isFavorited: userMemryBoxMeta[box.qrId]?.isFavorited,
      }
    })
  }, [sharedMemryBoxes, openedQrIds, unlockDataMap, onNavigate, userMemryBoxMeta])

  // === ACTION HANDLERS ===

  const { showToast, setSharedMemryBoxes } = useAppStore()

  const handleLeaveMemryBox = useCallback(async () => {
    if (!leaveTargetBox) return
    setIsLeaving(true)
    try {
      const result = await api.leaveShare(leaveTargetBox.shareId)
      if (result.success) {
        const updated = (sharedMemryBoxes || []).filter(b => b.shareId !== leaveTargetBox.shareId)
        setSharedMemryBoxes(updated)
        setShowLeaveModal(false)
        setLeaveTargetBox(null)
        showToast('Left MemryBox', 'success')
      } else {
        showToast(result.error || 'Failed to leave', 'error')
      }
    } catch (err) {
      console.error('Failed to leave MemryBox:', err)
      showToast('Failed to leave MemryBox', 'error')
    } finally {
      setIsLeaving(false)
    }
  }, [leaveTargetBox, sharedMemryBoxes, setSharedMemryBoxes, showToast])

  const handleOpenRename = useCallback((qrId: string, currentName: string) => {
    setRenameTargetQrId(qrId)
    setNewMemryBoxName(currentName)
    setShowRenameModal(true)
  }, [])

  const handleRenameMemryBox = useCallback(async () => {
    if (!renameTargetQrId || !newMemryBoxName.trim()) return
    setIsRenaming(true)
    try {
      const result = await api.renameMemryBox(renameTargetQrId, newMemryBoxName.trim())
      if (result.success) {
        updateQRAssociation(renameTargetQrId, {
          userObjectName: newMemryBoxName.trim(),
          displayName: newMemryBoxName.trim()
        })
        setShowRenameModal(false)
        setRenameTargetQrId(null)
        showToast('MemryBox renamed', 'success')
      } else {
        showToast(result.error || 'Failed to rename', 'error')
      }
    } catch (err) {
      console.error('Failed to rename MemryBox:', err)
      showToast('Failed to rename MemryBox', 'error')
    } finally {
      setIsRenaming(false)
    }
  }, [renameTargetQrId, newMemryBoxName, updateQRAssociation, showToast])

  const handleOpenSingleDelete = useCallback((qrId: string, name: string) => {
    setDeleteTargetQrId(qrId)
    setDeleteTargetName(name)
    setShowSingleDeleteConfirm(true)
  }, [])

  const handleSingleDeleteMemryBox = useCallback(async () => {
    if (!deleteTargetQrId) return
    setIsSingleDeleting(true)
    try {
      const result = await api.deleteMemryBox(deleteTargetQrId)
      if (result.success) {
        removeQRAssociation(deleteTargetQrId)
        setShowSingleDeleteConfirm(false)
        setDeleteTargetQrId(null)
        setDeleteTargetName('')
        showToast('MemryBox deleted', 'success')
      } else {
        showToast(result.error || 'Failed to delete', 'error')
      }
    } catch (err) {
      console.error('Failed to delete MemryBox:', err)
      showToast('Failed to delete MemryBox', 'error')
    } finally {
      setIsSingleDeleting(false)
    }
  }, [deleteTargetQrId, removeQRAssociation, showToast])

  // Poll indexing status
  useEffect(() => {
    const checkPendingIndexing = async () => {
      const unindexedObjects = ownedAssociations.filter(
        assoc => assoc.qrId.startsWith('obj_') && assoc.indexingComplete !== true
      )
      if (unindexedObjects.length === 0) return
      await Promise.all(unindexedObjects.map(async (assoc) => {
        const isIndexed = await checkIndexingStatus(assoc.qrId)
        if (isIndexed) {
          updateQRAssociation(assoc.qrId, { indexingComplete: true })
          markBoxNewlyReady(assoc.qrId)
        }
      }))
    }
    checkPendingIndexing()
    const interval = setInterval(checkPendingIndexing, INDEXING_POLL_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [ownedAssociations, updateQRAssociation])

  // Floating scan button — appears when action row scrolls out of view
  useEffect(() => {
    const scrollEl = scrollRef.current
    const actionEl = actionRowRef.current
    if (!scrollEl || !actionEl) return

    const handleScroll = () => {
      const actionBottom = actionEl.getBoundingClientRect().bottom
      const scrollTop = scrollEl.getBoundingClientRect().top
      setShowFloatingScan(actionBottom < scrollTop + 10)
    }

    scrollEl.addEventListener('scroll', handleScroll, { passive: true })
    return () => scrollEl.removeEventListener('scroll', handleScroll)
  }, [])

  // Get user display name from store's user object
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'there'

  // === RENDER ===
  return (
    <Layout showHeader={false} onNavigate={onNavigate}>
      <div className="flex-1 relative overflow-hidden flex flex-col bg-gradient-to-b from-create-bg-start via-create-bg-mid to-white">

        {/* Scrollable content */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="px-5 pt-14 pb-32">

            {/* Header: Greeting + Avatar */}
            <div className="flex items-center justify-between mb-5">
              <h1 className="text-2xl text-warm-700 tracking-tight">
                Hi, <span className="font-serif font-semibold text-warm-800">{displayName}</span>
              </h1>
              <button
                onClick={() => onNavigate('profile')}
                className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-500 to-violet-700 text-white font-semibold text-sm flex items-center justify-center shadow-md active:scale-95 transition-transform"
              >
                {displayName.charAt(0).toUpperCase()}{displayName.charAt(1)?.toUpperCase() || ''}
              </button>
            </div>

            {/* Two Action Buttons */}
            <div ref={actionRowRef} className="flex gap-3 mb-6">
              <button
                onClick={() => onNavigate('unified-scan')}
                className="flex-1 flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-violet-600 text-white font-semibold text-[15px] shadow-lg shadow-violet-500/30 active:scale-[0.97] transition-transform"
              >
                <Camera size={20} weight="bold" />
                Scan
              </button>
              <button
                onClick={handleCreateClick}
                disabled={isCheckingPayment}
                className="flex-1 flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-white text-warm-700 font-semibold text-[15px] border-[1.5px] border-warm-300 shadow-sm active:scale-[0.97] transition-transform disabled:opacity-60"
              >
                <Plus size={20} weight="bold" />
                {isCheckingPayment ? 'Loading...' : 'Create'}
                {unusedCredits > 0 && (
                  <span className="bg-violet-100 text-violet-600 text-xs font-bold min-w-5 h-5 px-1.5 rounded-full flex items-center justify-center">
                    {unusedCredits}
                  </span>
                )}
              </button>
            </div>

            {/* My MemryBoxes Section */}
            {myItems.length > 0 && (
              <>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="font-serif text-[17px] font-semibold text-warm-800 tracking-tight">My MemryBoxes</h2>
                  <span className="text-sm text-warm-500">{myItems.length}</span>
                </div>
                <div ref={listParent} className="grid grid-cols-2 gap-3 mb-6">
                  {myItems.map(item => (
                    <MemryBoxCard
                      key={item.qrId}
                      item={item}
                      onRename={(qrId, name) => handleOpenRename(qrId, name)}
                      onDelete={(qrId, name) => handleOpenSingleDelete(qrId, name)}
                      onShare={(qrId, name, photo) => {
                        setShareModalQrId(qrId)
                        setShareModalName(name)
                        setShareModalPhoto(photo)
                        setShowShareModal(true)
                      }}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Shared with me Section */}
            {sharedItems.length > 0 && (
              <>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="font-serif text-[17px] font-semibold text-warm-800 tracking-tight">Shared with me</h2>
                  <span className="text-sm text-warm-500">{sharedItems.length}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-6">
                  {sharedItems.map(item => (
                    <MemryBoxCard
                      key={item.qrId}
                      item={item}
                      onLeave={item.shareId ? (shareId, qrId, name) => {
                        setLeaveTargetBox({ shareId, qrId, displayName: name })
                        setShowLeaveModal(true)
                      } : undefined}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Empty State */}
            {myItems.length === 0 && sharedItems.length === 0 && (
              <div className="mt-8 text-center">
                <div className="w-20 h-20 bg-violet-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <span className="text-4xl">🎁</span>
                </div>
                <h3 className="text-lg font-semibold text-warm-700 mb-2">Welcome to MemryBox</h3>
                <p className="text-warm-500 text-sm max-w-[260px] mx-auto mb-6">
                  Attach digital memories to physical objects. Create your first MemryBox or check your email for invites.
                </p>
                <button
                  onClick={handleCreateClick}
                  disabled={isCheckingPayment}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-violet-600 text-white font-semibold shadow-lg shadow-violet-500/30 active:scale-[0.97] transition-transform disabled:opacity-60"
                >
                  <Plus size={20} weight="bold" />
                  Create your first MemryBox
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Floating Scan Button — visible when action row scrolls out of view */}
        <button
          onClick={() => onNavigate('unified-scan')}
          className={`absolute bottom-8 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 py-3.5 px-7 rounded-full bg-violet-600 text-white font-semibold text-[15px] shadow-xl shadow-violet-500/35 active:scale-95 transition-all duration-300 ${
            showFloatingScan ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
          }`}
          style={{ paddingBottom: 'calc(14px + env(safe-area-inset-bottom, 0px))' }}
        >
          <Camera size={18} weight="bold" />
          Scan
        </button>
      </div>

      {/* === MODALS === */}

      {/* Shared MemryBox Welcome Modal */}
      {showSharedModal && sharedModalInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="relative">
              {sharedModalInfo.objectPhoto ? (
                <div className="w-full h-52 relative bg-warm-100">
                  <img src={sharedModalInfo.objectPhoto} alt={sharedModalInfo.objectName || 'MemryBox'} className="w-full h-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-warm-50 to-transparent" />
                </div>
              ) : (
                <div className="w-full h-32 bg-gradient-to-br from-violet-100 via-violet-50 to-warm-100" />
              )}
              <button
                onClick={() => setShowSharedModal(false)}
                className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/90 hover:bg-white transition-colors shadow-sm"
                aria-label="Close"
              >
                <X className="w-5 h-5 text-warm-600" />
              </button>
              <div className="absolute -bottom-5 left-1/2 -translate-x-1/2">
                <div className="w-14 h-14 bg-white rounded-full flex items-center justify-center shadow-lg border-4 border-warm-50">
                  <span className="text-2xl">🎁</span>
                </div>
              </div>
            </div>
            <div className="p-5 pt-8 text-center">
              <h2 className="text-xl font-bold text-warm-800 mb-2">Someone Made This For You</h2>
              <p className="text-warm-600 text-sm mb-5 leading-relaxed">
                {sharedModalInfo.senderName ? (
                  <><strong className="text-warm-700">{sharedModalInfo.senderName}</strong> attached memories to {sharedModalInfo.objectName ? `"${sharedModalInfo.objectName}"` : 'something special'}. Scan it to see what's inside.</>
                ) : (
                  <>Memories have been attached to {sharedModalInfo.objectName ? `"${sharedModalInfo.objectName}"` : 'something special'}. Scan it to see what's inside.</>
                )}
              </p>
              <button
                onClick={() => setShowSharedModal(false)}
                className="w-full bg-violet-600 hover:bg-violet-700 active:bg-violet-800 text-white py-3.5 px-5 rounded-xl font-semibold text-lg shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2"
              >
                Scan to Open <span className="text-lg">→</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Locked MemryBox Modal */}
      <LockedModal
        isOpen={showLockedModal}
        qrId={lockedBoxInfo?.qrId}
        objectName={lockedBoxInfo?.objectName}
        objectPhoto={lockedBoxInfo?.objectPhoto}
        userRole={lockedBoxInfo?.userRole}
        ownerName={lockedBoxInfo?.ownerName}
        memoryCount={lockedBoxInfo?.memoryCount}
        modifiedDate={lockedBoxInfo?.modifiedDate}
        onClose={() => setShowLockedModal(false)}
        onScanToUnlock={(qrId) => {
          setShowLockedModal(false)
          onNavigate('unified-scan', qrId ? { targetQrId: qrId } : undefined)
        }}
      />

      {/* First Scan Guide Modal */}
      <FirstScanGuideModal
        isOpen={showFirstScanGuide}
        qrId={firstScanGuideInfo?.qrId || ''}
        objectName={firstScanGuideInfo?.objectName || 'MemryBox'}
        objectPhoto={firstScanGuideInfo?.objectPhoto}
        senderName={firstScanGuideInfo?.senderName || 'Someone'}
        giftMessage={firstScanGuideInfo?.giftMessage}
        onScan={(qrId) => {
          setShowFirstScanGuide(false)
          onNavigate('unified-scan', { targetQrId: qrId })
        }}
        onClose={() => setShowFirstScanGuide(false)}
      />

      {/* Credits Confirmation Modal */}
      <CreditsConfirmModal
        isOpen={showCreditsModal}
        credits={unusedCredits}
        isFreeFirst={isFreeFirst}
        onClose={() => setShowCreditsModal(false)}
        onConfirm={handleCreditsConfirm}
        onBuyMore={() => {
          setShowCreditsModal(false)
          onNavigate('checkout')
        }}
      />

      {/* Share Modal */}
      {shareModalQrId && (
        <ShareModal
          isOpen={showShareModal}
          onClose={() => {
            setShowShareModal(false)
            setShareModalQrId(null)
            setShareModalPhoto(undefined)
          }}
          qrId={shareModalQrId}
          memryBoxName={shareModalName}
          objectPhoto={shareModalPhoto}
          currentUserAddress={user?.address || ''}
        />
      )}

      {/* Leave MemryBox Modal */}
      {showLeaveModal && leaveTargetBox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden">
            <div className="p-6 pb-0 text-center">
              <div className="w-14 h-14 bg-warm-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <LogOut className="w-7 h-7 text-warm-500" />
              </div>
              <h3 className="text-lg font-bold text-warm-800">Leave MemryBox?</h3>
              <p className="text-warm-600 text-sm mt-1">"{leaveTargetBox.displayName}"</p>
            </div>
            <div className="px-6 py-4 text-center">
              <p className="text-warm-500 text-sm">You'll need to be re-invited to access this MemryBox again.</p>
            </div>
            <div className="flex gap-3 p-6 pt-2">
              <button onClick={() => { setShowLeaveModal(false); setLeaveTargetBox(null) }} className="flex-1 py-3 px-4 rounded-xl bg-warm-100 hover:bg-warm-200 text-warm-700 font-medium transition-colors active:scale-[0.98]" disabled={isLeaving}>Cancel</button>
              <button onClick={handleLeaveMemryBox} className="flex-1 py-3 px-4 rounded-xl bg-warm-200 hover:bg-warm-300 text-warm-700 font-medium transition-colors active:scale-[0.98]" disabled={isLeaving}>{isLeaving ? 'Leaving...' : 'Leave'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {showRenameModal && renameTargetQrId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden">
            <div className="px-6 py-5 border-b border-warm-200">
              <h2 className="text-lg font-semibold text-warm-800">Rename MemryBox</h2>
            </div>
            <div className="p-6">
              <input
                type="text"
                value={newMemryBoxName}
                onChange={(e) => setNewMemryBoxName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-warm-300 focus:border-violet-400 focus:ring-2 focus:ring-violet-100 outline-none transition-colors bg-white"
                placeholder="Enter new name"
                autoFocus
              />
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button onClick={() => { setShowRenameModal(false); setRenameTargetQrId(null) }} className="flex-1 py-3 bg-warm-100 hover:bg-warm-200 rounded-xl font-medium text-warm-700 transition-colors" disabled={isRenaming}>Cancel</button>
              <button onClick={handleRenameMemryBox} disabled={isRenaming || !newMemryBoxName.trim()} className={`flex-1 py-3 rounded-xl font-semibold text-white transition-colors ${isRenaming || !newMemryBoxName.trim() ? 'bg-warm-300 cursor-not-allowed' : 'bg-violet-600 hover:bg-violet-700'}`}>{isRenaming ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Single Delete Modal */}
      {showSingleDeleteConfirm && deleteTargetQrId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" className="bg-warm-50 rounded-2xl max-w-sm w-full shadow-xl overflow-hidden">
            <div className="p-6 pb-0 text-center">
              <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-7 h-7 text-red-500" />
              </div>
              <h3 className="text-lg font-bold text-warm-800">Delete MemryBox?</h3>
              <p className="text-warm-600 text-sm mt-1">"{deleteTargetName}"</p>
            </div>
            <div className="px-6 py-4 text-center">
              <p className="text-warm-500 text-sm">This will permanently delete this MemryBox and all its memories. This action cannot be undone.</p>
            </div>
            <div className="flex gap-3 p-6 pt-2">
              <button onClick={() => { setShowSingleDeleteConfirm(false); setDeleteTargetQrId(null); setDeleteTargetName('') }} className="flex-1 py-3 px-4 rounded-xl bg-warm-100 hover:bg-warm-200 text-warm-700 font-medium transition-colors active:scale-[0.98]" disabled={isSingleDeleting}>Cancel</button>
              <button onClick={handleSingleDeleteMemryBox} className="flex-1 py-3 px-4 rounded-xl bg-red-500 hover:bg-red-600 text-white font-medium transition-colors active:scale-[0.98]" disabled={isSingleDeleting}>{isSingleDeleting ? 'Deleting...' : 'Delete'}</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}


// === PHOTO-FORWARD CARD COMPONENT ===

interface MemryBoxCardProps {
  item: MemryBoxItem
  onRename?: (qrId: string, name: string) => void
  onDelete?: (qrId: string, name: string) => void
  onShare?: (qrId: string, name: string, photo?: string) => void
  onLeave?: (shareId: string, qrId: string, name: string) => void
}

function MemryBoxCard({ item, onRename, onDelete, onShare, onLeave }: MemryBoxCardProps) {
  const [showMenu, setShowMenu] = useState(false)

  const isLocked = item.type === 'shared' && (item.isLocked || item.isUnopened)

  return (
    <div
      className="relative rounded-2xl overflow-hidden bg-white shadow-sm active:scale-[0.97] transition-transform cursor-pointer group"
      onClick={() => { if (!showMenu) item.onClick() }}
    >
      {/* Photo */}
      <div className="relative aspect-[4/5] bg-warm-100 overflow-hidden">
        {item.objectPhoto ? (
          <img
            src={item.objectPhoto}
            alt={item.displayName}
            className={`w-full h-full object-cover ${isLocked ? 'brightness-[0.65] blur-[1px]' : ''}`}
            loading="lazy"
          />
        ) : (
          <div className={`w-full h-full flex items-center justify-center ${item.type === 'owned' ? 'bg-gradient-to-br from-violet-100 to-violet-50' : 'bg-gradient-to-br from-warm-100 to-warm-50'}`}>
            <span className="text-4xl">🎁</span>
          </div>
        )}

        {/* Lock overlay for shared locked/unopened */}
        {isLocked && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-11 h-11 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center shadow-lg">
              <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
          </div>
        )}

        {/* Processing spinner */}
        {item.isIndexing && (
          <div className="absolute top-3 right-3 w-6 h-6 border-[2.5px] border-white/30 border-t-white rounded-full animate-spin" />
        )}

        {/* Three-dot menu for owned cards */}
        {item.type === 'owned' && (onRename || onDelete || onShare) && (
          <button
            onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu) }}
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity active:scale-90"
          >
            <svg viewBox="0 0 24 24" fill="white" className="w-4 h-4">
              <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
            </svg>
          </button>
        )}
      </div>

      {/* Info */}
      <div className="px-3 py-2.5">
        <div className="font-serif text-sm font-semibold text-warm-800 truncate leading-tight">{item.displayName}</div>
        {item.subtitle && (
          <div className={`text-xs mt-0.5 truncate ${item.isIndexing ? 'text-violet-500' : 'text-warm-500'}`}>
            {item.type === 'shared' && item.fromName && !item.isUnlocked ? (
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-500 flex-shrink-0" />
                {item.subtitle}
              </span>
            ) : (
              item.subtitle
            )}
          </div>
        )}
      </div>

      {/* Dropdown menu */}
      {showMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); setShowMenu(false) }} />
          <div className="absolute top-12 right-2 z-50 w-36 bg-white rounded-xl shadow-lg border border-warm-200 overflow-hidden">
            {onShare && (
              <button
                onClick={(e) => { e.stopPropagation(); setShowMenu(false); onShare(item.qrId, item.displayName, item.objectPhoto) }}
                className="w-full px-4 py-2.5 text-left text-sm text-warm-700 hover:bg-warm-50 flex items-center gap-2"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>
                Share
              </button>
            )}
            {onRename && (
              <button
                onClick={(e) => { e.stopPropagation(); setShowMenu(false); onRename(item.qrId, item.displayName) }}
                className="w-full px-4 py-2.5 text-left text-sm text-warm-700 hover:bg-warm-50 flex items-center gap-2"
              >
                <Pencil className="w-4 h-4" />
                Rename
              </button>
            )}
            {onDelete && (
              <button
                onClick={(e) => { e.stopPropagation(); setShowMenu(false); onDelete(item.qrId, item.displayName) }}
                className="w-full px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
          </div>
        </>
      )}

      {/* Leave button for shared cards (long-press could be an option, but menu works) */}
      {item.type === 'shared' && onLeave && item.shareId && showMenu && (
        <div className="absolute top-12 right-2 z-50 w-36 bg-white rounded-xl shadow-lg border border-warm-200 overflow-hidden">
          <button
            onClick={(e) => { e.stopPropagation(); setShowMenu(false); onLeave(item.shareId!, item.qrId, item.displayName) }}
            className="w-full px-4 py-2.5 text-left text-sm text-warm-700 hover:bg-warm-50 flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Leave
          </button>
        </div>
      )}
    </div>
  )
}
