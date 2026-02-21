import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type {
  QRCodeAssociation,
  Memory,
  Screen,
  ScannerState,
  SharesSentGroup,
  Tag
} from '../types'

// User-specific metadata for MemryBoxes (tags, favorites)
interface UserMemryBoxMeta {
  tags: Tag[]
  isFavorited: boolean
}
import { setApiUserAuth } from './api'

interface ToastNotification {
  id: string
  message: string
  type: 'info' | 'success' | 'warning' | 'error'
  duration?: number
}

// Shared MemryBox (received from someone else)
interface SharedMemryBox {
  shareId: string
  qrId: string
  ownerAddress: string
  sharedWith: string
  role: 'viewer' | 'editor'  // viewer: read-only, editor: can add/edit/delete own
  status: 'pending' | 'accepted' | 'revoked' | 'left'
  createdAt: string
  acceptedAt?: string
  memryBoxName?: string
  ownerName?: string
  objectPhoto?: string
  triggerType?: 'qr' | 'object'
  giftFromName?: string
  giftMessage?: string
  // Metadata for LockedModal
  memoryCount?: number
  lastAccessedAt?: string
  visibilityMode?: 'private' | 'public' | 'social'
}

interface AppStore {
  // State
  isAuthenticated: boolean
  // user.address = Dynamic userId (or wallet/email fallback) - consistent across auth methods
  // user.walletAddress = actual blockchain wallet if connected
  // user.displayName = user's display name (set in profile)
  user?: { address: string; email?: string; walletAddress?: string | null; displayName?: string }
  // Modern naming (preferred)
  memryBoxes: QRCodeAssociation[]
  currentMemryBoxId?: string
  // Shared MemryBoxes (received from others)
  sharedMemryBoxes: SharedMemryBox[]
  // Shares sent BY the user (outgoing shares)
  sharesSent: SharesSentGroup[]
  // Giver Mode - toggles between creating/managing vs receiving experience
  isGiverMode: boolean
  // Explore mode ownership filter - filter MemryBoxes by ownership in Explore tab
  exploreOwnershipFilter: 'all' | 'mine' | 'shared'
  // Create mode status filter - filter MemryBoxes by sharing status in Create tab
  createStatusFilter: 'all' | 'shared' | 'notShared'
  // Background upload completion tracking
  uploadCompletedMemory: (Memory & { qrId: string }) | null
  // Active upload tracking (for progress indicator)
  activeUpload: {
    qrId: string
    fileName: string
    status: 'uploading' | 'processing' | 'complete' | 'error'
    errorMessage?: string
    // Multi-file upload tracking
    multiFile?: {
      current: number   // 1-indexed (file being uploaded)
      total: number     // Total files selected
      completed: number // Successfully uploaded
      failed: number    // Failed uploads
    }
  } | null
  // Credits tracking (global state for sync across screens)
  credits: number | null
  creditsLastFetched: number | null  // Timestamp of last fetch to avoid duplicate requests
  // User-specific metadata for MemryBoxes (per-user tags and favorites)
  userMemryBoxMeta: Record<string, UserMemryBoxMeta>
  // Legacy aliases (deprecated)
  activeQRAssociations: QRCodeAssociation[]  // @deprecated - use memryBoxes
  currentQRId?: string                        // @deprecated - use currentMemryBoxId
  currentScreen: Screen
  isLoading: boolean
  error?: string
  memories: Record<string, Memory[]>
  toasts: ToastNotification[]

  // Authentication actions
  setAuthenticated: (isAuthenticated: boolean, user?: { address: string; email?: string; walletAddress?: string | null; displayName?: string }) => void
  logout: () => void
  setUserDisplayName: (displayName: string) => void

  // Navigation actions
  setCurrentScreen: (screen: Screen, params?: Record<string, string>) => void
  goBack: () => void

  // MemryBox actions (modern naming - preferred)
  addMemryBox: (memryBox: QRCodeAssociation) => void
  updateMemryBox: (id: string, updates: Partial<QRCodeAssociation>) => void
  removeMemryBox: (id: string) => void
  getMemryBox: (id: string) => QRCodeAssociation | undefined
  getOwnedMemryBoxes: () => QRCodeAssociation[]
  setCurrentMemryBoxId: (id: string | undefined) => void
  syncMemryBoxesFromServer: (serverData: QRCodeAssociation[]) => void

  // Shared MemryBox actions
  setSharedMemryBoxes: (boxes: SharedMemryBox[]) => void
  getSharedMemryBoxes: () => SharedMemryBox[]

  // Shares sent actions (outgoing shares)
  setSharesSent: (shares: SharesSentGroup[]) => void
  getSharesSent: () => SharesSentGroup[]

  // Legacy aliases (deprecated - use MemryBox methods above)
  addQRAssociation: (association: QRCodeAssociation) => void
  updateQRAssociation: (qrId: string, updates: Partial<QRCodeAssociation>) => void
  removeQRAssociation: (qrId: string) => void
  getQRAssociation: (qrId: string) => QRCodeAssociation | undefined
  getOwnedAssociations: () => QRCodeAssociation[]
  setCurrentQRId: (qrId: string | undefined) => void
  syncFromServer: (serverAssociations: QRCodeAssociation[]) => void

  // Memory actions (id can be memryboxId or legacy qrId)
  addMemory: (id: string, memory: Memory) => void
  removeMemory: (id: string, memoryId: string) => void
  setMemories: (id: string, memories: Memory[]) => void
  getMemories: (id: string) => Memory[]

  // UI state actions
  setLoading: (isLoading: boolean) => void
  setError: (error: string | undefined) => void
  clearError: () => void

  // Toast notification actions
  showToast: (message: string, type?: ToastNotification['type'], duration?: number) => void
  hideToast: (id: string) => void
  clearToasts: () => void

  // Giver Mode actions
  setGiverMode: (enabled: boolean) => void
  toggleGiverMode: () => void
  // Explore ownership filter actions
  setExploreOwnershipFilter: (filter: 'all' | 'mine' | 'shared') => void
  // Create status filter actions
  setCreateStatusFilter: (filter: 'all' | 'shared' | 'notShared') => void

  // Background upload completion actions
  setUploadCompletedMemory: (memory: (Memory & { qrId: string }) | null) => void
  clearUploadCompletedMemory: () => void

  // Active upload actions (for progress indicator)
  setActiveUpload: (upload: {
    qrId: string
    fileName: string
    status: 'uploading' | 'processing' | 'complete' | 'error'
    errorMessage?: string
    multiFile?: {
      current: number
      total: number
      completed: number
      failed: number
    }
  } | null) => void
  clearActiveUpload: () => void

  // Credits actions
  setCredits: (count: number) => void
  decrementCredits: () => void
  shouldRefreshCredits: () => boolean  // Returns true if credits should be refetched (stale > 30s)
  invalidateCreditsCache: () => void  // Force next credits fetch to be fresh

  // User meta actions (per-user tags and favorites)
  setUserMemryBoxMeta: (meta: Record<string, UserMemryBoxMeta>) => void
  updateUserMemryBoxMeta: (qrId: string, meta: Partial<UserMemryBoxMeta>) => void
  getUserMemryBoxMeta: (qrId: string) => UserMemryBoxMeta | undefined
}

interface ScannerStore extends ScannerState {
  setScanning: (isScanning: boolean) => void
  setPermission: (hasPermission: boolean) => void
  setScannerError: (error: string | undefined) => void
  setScannedQR: (qrData: string | undefined) => void
  clearScanner: () => void
}

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      // Initial state - using modern naming
      isAuthenticated: false,
      user: undefined,
      memryBoxes: [],              // Primary state (modern naming)
      activeQRAssociations: [],    // Will be synced with memryBoxes for backward compat
      sharedMemryBoxes: [],        // MemryBoxes shared with this user by others
      sharesSent: [],              // Shares the user has sent to others
      currentMemryBoxId: undefined, // Primary state (modern naming)
      currentQRId: undefined,       // Will be synced with currentMemryBoxId for backward compat
      currentScreen: 'login',
      isLoading: false,
      error: undefined,
      memories: {},
      toasts: [],
      isGiverMode: false,  // Default: receiving/experiencing mode
      exploreOwnershipFilter: 'all',  // Default: show all MemryBoxes in Explore mode
      createStatusFilter: 'all',  // Default: show all MemryBoxes in Create mode
      uploadCompletedMemory: null,  // Temp holder for background upload completion
      activeUpload: null,  // Current upload in progress (for progress indicator)
      credits: null,  // Credits count (null = not fetched yet)
      creditsLastFetched: null,  // Timestamp of last fetch
      userMemryBoxMeta: {},  // Per-user tags and favorites

      // Authentication actions
      setAuthenticated: (isAuthenticated, user) => {
        setApiUserAuth(user?.address || null)

        return set({
          isAuthenticated,
          user,
          currentScreen: isAuthenticated ? 'home' : 'login'
        })
      },

      logout: () => {
        setApiUserAuth(null)
        return set({
          isAuthenticated: false,
          user: undefined,
          currentScreen: 'login',
          currentMemryBoxId: undefined,
          currentQRId: undefined
        })
      },

      setUserDisplayName: (displayName) => {
        const { user } = get()
        if (user) {
          set({ user: { ...user, displayName } })
        }
      },

      // Navigation actions
      setCurrentScreen: (screen) => set({ currentScreen: screen }),

      goBack: () => {
        const { currentScreen } = get()
        if (currentScreen === 'gallery' || currentScreen === 'memory-gallery') {
          set({ currentScreen: 'home' })
        } else if (currentScreen === 'memory-detail' || currentScreen === 'upload-memory') {
          set({ currentScreen: 'memory-gallery' })
        } else if (currentScreen === 'activation') {
          set({ currentScreen: 'scanner' })
        } else {
          set({ currentScreen: 'home' })
        }
      },

      // ============================================
      // MemryBox actions (modern naming - preferred)
      // ============================================
      addMemryBox: (memryBox) => {
        const { user } = get()
        const withOwner = {
          ...memryBox,
          ownerAddress: memryBox.ownerAddress || user?.address || user?.email
        }
        set((state) => {
          const updated = [...state.memryBoxes, withOwner]
          return {
            memryBoxes: updated,
            activeQRAssociations: updated, // Keep in sync
            memories: {
              ...state.memories,
              [memryBox.qrId]: []
            }
          }
        })
      },

      updateMemryBox: (id, updates) => {
        set((state) => {
          const updated = state.memryBoxes.map(box =>
            box.qrId === id ? { ...box, ...updates } : box
          )
          return {
            memryBoxes: updated,
            activeQRAssociations: updated // Keep in sync
          }
        })
      },

      removeMemryBox: (id) => {
        set((state) => {
          const updated = state.memryBoxes.filter(a => a.qrId !== id)
          const newMemories = { ...state.memories }
          delete newMemories[id]
          return {
            memryBoxes: updated,
            activeQRAssociations: updated, // Keep in sync
            memories: newMemories
          }
        })
      },

      getMemryBox: (id) => {
        return get().memryBoxes.find(a => a.qrId === id)
      },

      getOwnedMemryBoxes: () => {
        const { user, memryBoxes } = get()
        if (!user?.address) return []
        // Only return boxes where user is explicitly the owner
        // REMOVED: !a.ownerAddress fallback that incorrectly claimed orphaned boxes
        // Normalize to lowercase for comparison to handle case-sensitivity issues
        return memryBoxes.filter(a => {
          const normalizedOwner = a.ownerAddress?.toLowerCase()
          const normalizedUserAddr = user.address?.toLowerCase()
          const normalizedEmail = user.email?.toLowerCase()
          return normalizedOwner === normalizedUserAddr || normalizedOwner === normalizedEmail
        })
      },

      setCurrentMemryBoxId: (id) => set({
        currentMemryBoxId: id,
        currentQRId: id // Keep in sync
      }),

      syncMemryBoxesFromServer: (serverData) => {
        const { user, memryBoxes } = get()
        if (!user?.address) return

        const localMap = new Map(memryBoxes.map(a => [a.qrId, a]))
        const merged: QRCodeAssociation[] = []
        const seenIds = new Set<string>()

        for (const serverItem of serverData) {
          const local = localMap.get(serverItem.qrId)
          if (local) {
            merged.push({
              ...serverItem,
              ownerAddress: user.address,
              indexingComplete: local.indexingComplete ?? serverItem.indexingComplete,
              activatedAt: local.activatedAt ?? serverItem.activatedAt
            })
          } else {
            merged.push({
              ...serverItem,
              ownerAddress: user.address
            })
          }
          seenIds.add(serverItem.qrId)
        }

        for (const local of memryBoxes) {
          // Normalize to lowercase for case-insensitive comparison
          const normalizedLocalOwner = local.ownerAddress?.toLowerCase()
          const normalizedUserAddr = user.address?.toLowerCase()
          if (!seenIds.has(local.qrId) && normalizedLocalOwner === normalizedUserAddr) {
            merged.push(local)
          }
        }

        set({
          memryBoxes: merged,
          activeQRAssociations: merged // Keep in sync
        })
      },

      // ============================================
      // Shared MemryBox actions
      // ============================================
      setSharedMemryBoxes: (boxes) => {
        set({ sharedMemryBoxes: boxes })
      },

      getSharedMemryBoxes: () => {
        return get().sharedMemryBoxes
      },

      // ============================================
      // Shares sent actions (outgoing shares)
      // ============================================
      setSharesSent: (shares) => {
        set({ sharesSent: shares })
      },

      getSharesSent: () => {
        return get().sharesSent
      },

      // ============================================
      // Legacy aliases (deprecated - delegate to modern methods)
      // ============================================
      addQRAssociation: (association) => {
        get().addMemryBox(association)
      },

      updateQRAssociation: (qrId, updates) => {
        get().updateMemryBox(qrId, updates)
      },

      removeQRAssociation: (qrId) => {
        get().removeMemryBox(qrId)
      },

      getQRAssociation: (qrId) => {
        return get().getMemryBox(qrId)
      },

      getOwnedAssociations: () => {
        return get().getOwnedMemryBoxes()
      },

      setCurrentQRId: (qrId) => {
        get().setCurrentMemryBoxId(qrId)
      },

      syncFromServer: (serverAssociations) => {
        get().syncMemryBoxesFromServer(serverAssociations)
      },

      // Memory actions (works with memryboxId or legacy qrId)
      addMemory: (id, memory) => set((state) => {
        const updated = state.memryBoxes.map(box =>
          box.qrId === id
            ? { ...box, memoryCount: box.memoryCount + 1 }
            : box
        )
        return {
          memories: {
            ...state.memories,
            [id]: [...(state.memories[id] || []), memory]
          },
          memryBoxes: updated,
          activeQRAssociations: updated // Keep in sync
        }
      }),

      removeMemory: (id, memoryId) => set((state) => {
        const updated = state.memryBoxes.map(box =>
          box.qrId === id
            ? { ...box, memoryCount: Math.max(0, box.memoryCount - 1) }
            : box
        )
        return {
          memories: {
            ...state.memories,
            [id]: (state.memories[id] || []).filter(m => m.id !== memoryId)
          },
          memryBoxes: updated,
          activeQRAssociations: updated // Keep in sync
        }
      }),

      setMemories: (id, memories) => set((state) => ({
        memories: {
          ...state.memories,
          [id]: memories
        }
      })),

      getMemories: (id) => {
        return get().memories[id] || []
      },

      // UI state actions
      setLoading: (isLoading) => set({ isLoading }),
      setError: (error) => set({ error }),
      clearError: () => set({ error: undefined }),

      // Toast notification actions
      showToast: (message, type = 'info', duration = 5000) => {
        const id = Math.random().toString(36).substr(2, 9)
        const toast: ToastNotification = { id, message, type, duration }

        set((state) => ({
          toasts: [...state.toasts, toast]
        }))

        if (duration > 0) {
          setTimeout(() => {
            get().hideToast(id)
          }, duration)
        }
      },

      hideToast: (id) => set((state) => ({
        toasts: state.toasts.filter(toast => toast.id !== id)
      })),

      clearToasts: () => set({ toasts: [] }),

      // Giver Mode actions
      setGiverMode: (enabled) => set({ isGiverMode: enabled }),
      toggleGiverMode: () => set((state) => ({ isGiverMode: !state.isGiverMode })),
      // Explore ownership filter actions
      setExploreOwnershipFilter: (filter) => set({ exploreOwnershipFilter: filter }),
      // Create status filter actions
      setCreateStatusFilter: (filter) => set({ createStatusFilter: filter }),

      // Background upload completion actions
      setUploadCompletedMemory: (memory) => {
        set({ uploadCompletedMemory: memory })
      },
      clearUploadCompletedMemory: () => set({ uploadCompletedMemory: null }),

      // Active upload actions (for progress indicator)
      setActiveUpload: (upload) => {
        set({ activeUpload: upload })
      },
      clearActiveUpload: () => set({ activeUpload: null }),

      // Credits actions
      setCredits: (count) => {
        set({ credits: count, creditsLastFetched: Date.now() })
      },
      decrementCredits: () => {
        set((state) => {
          const newCount = state.credits !== null ? Math.max(0, state.credits - 1) : null
          return { credits: newCount }
        })
      },
      shouldRefreshCredits: () => {
        const { creditsLastFetched } = get()
        // Refresh if never fetched or if more than 30 seconds since last fetch
        if (!creditsLastFetched) return true
        return Date.now() - creditsLastFetched > 30000
      },
      invalidateCreditsCache: () => {
        set({ creditsLastFetched: null })
      },

      // User meta actions (per-user tags and favorites)
      setUserMemryBoxMeta: (meta) => {
        set({ userMemryBoxMeta: meta })
      },
      updateUserMemryBoxMeta: (qrId, updates) => {
        set((state) => {
          const existing = state.userMemryBoxMeta[qrId] || { tags: [], isFavorited: false }
          return {
            userMemryBoxMeta: {
              ...state.userMemryBoxMeta,
              [qrId]: { ...existing, ...updates }
            }
          }
        })
      },
      getUserMemryBoxMeta: (qrId) => {
        return get().userMemryBoxMeta[qrId]
      }
    }),
    {
      name: 'memrybox-storage-v5', // v5: Minimal persistence, data fetched from server
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        // Only persist essential auth and preferences - data is fetched from server
        isAuthenticated: state.isAuthenticated,
        user: state.user,
        isGiverMode: state.isGiverMode,
        exploreOwnershipFilter: state.exploreOwnershipFilter,
        createStatusFilter: state.createStatusFilter
        // NOTE: memryBoxes and memories are NOT persisted to reduce localStorage bloat
        // and ensure fresh data. They're fetched from server via syncFromServer()
      }),
      onRehydrateStorage: () => (state) => {
        // Restore API auth state from persisted user
        if (state?.isAuthenticated && state?.user?.address) {
          setApiUserAuth(state.user.address)
        } else {
          setApiUserAuth(null)
        }
      },
      // Migrate from old storage format
      migrate: (persistedState: any, _version: number) => {
        // v3 to v4: Add isGiverMode (defaults to false)
        if (persistedState && persistedState.isGiverMode === undefined) {
          persistedState.isGiverMode = false
        }
        // v4 to v5: Remove persisted memryBoxes/memories (now fetched from server)
        if (persistedState) {
          delete persistedState.memryBoxes
          delete persistedState.memories
          delete persistedState.activeQRAssociations
        }
        return persistedState
      },
      version: 5
    }
  )
)

export const useScannerStore = create<ScannerStore>((set) => ({
  isScanning: false,
  hasPermission: false,
  error: undefined,
  scannedQR: undefined,

  setScanning: (isScanning) => set({ isScanning }),
  setPermission: (hasPermission) => set({ hasPermission }),
  setScannerError: (error) => set({ error }),
  setScannedQR: (scannedQR) => set({ scannedQR: scannedQR ? { blobId: scannedQR, timestamp: '', isValid: true } : undefined }),
  clearScanner: () => set({
    isScanning: false,
    error: undefined,
    scannedQR: undefined
  })
}))
