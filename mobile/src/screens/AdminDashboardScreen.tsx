import { useState, useEffect, useCallback } from 'react'
import type { Screen } from '../types'
import { api } from '../services/api'
import { useAppStore } from '../services/store'
import Layout from '../components/Layout'
import {
  Users,
  Image,
  ChevronDown,
  ChevronRight,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Shield,
  Clock,
  Search,
  Zap,
  X,
  CheckCircle,
  XCircle
} from 'lucide-react'

interface AdminDashboardScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

interface UserData {
  userAddress: string
  email?: string
  qrCount: number
  memoryCount: number
  qrIds: string[]
}

interface AdminData {
  totalUsers: number
  totalMemryBoxes: number
  totalMemories: number
  users: UserData[]
  orphanedVectorCount: number
  testDataCount: number
  // New stats for recent features
  sharingStats?: {
    totalShares: number
    pendingShares: number
    acceptedShares: number
    revokedShares: number
    uniqueRecipients: number
    sharesWithMessage: number
  }
  mediaStats?: {
    images: number
    videos: number
    audio: number
    textNotes: number
  }
  unlockStats?: {
    totalUnlocks: number
    uniqueScanners: number
  }
}

interface CleanupResult {
  dryRun: boolean
  message: string
  results: Record<string, { deleted: number; errors: any[] }>
}

interface ProcessingQueueItem {
  id: string
  objectName: string
  triggerType: string
  objectPhoto?: string
  createdAt: string
  indexingComplete: boolean
  ownerEmail?: string
  ownerAddress?: string
  ageMinutes: number
}

interface IndexingCheckResult {
  id: string
  objectName: string
  visionApiStatus: 'indexed' | 'not_indexed' | 'error'
  searchable: boolean
  confidence?: number | null
  indexTime?: string | null
  message: string
}

export default function AdminDashboardScreen({ onNavigate }: AdminDashboardScreenProps) {
  // Get auth state from store
  const { isAuthenticated, user } = useAppStore()

  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<AdminData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedUsers, setExpandedUsers] = useState<Set<string>>(new Set())

  // Cleanup states
  const [cleanupLoading, setCleanupLoading] = useState<string | null>(null)
  const [cleanupResult, setCleanupResult] = useState<CleanupResult | null>(null)

  // Nuclear cleanup modal
  const [showNuclearModal, setShowNuclearModal] = useState(false)
  const [nuclearPassword, setNuclearPassword] = useState('')
  const [nuclearConfirm, setNuclearConfirm] = useState('')
  const [nuclearError, setNuclearError] = useState<string | null>(null)

  // Processing queue states
  const [processingQueue, setProcessingQueue] = useState<ProcessingQueueItem[]>([])
  const [processingQueueLoading, setProcessingQueueLoading] = useState(false)
  const [checkingIndexId, setCheckingIndexId] = useState<string | null>(null)
  const [indexCheckResult, setIndexCheckResult] = useState<IndexingCheckResult | null>(null)

  // Confirmation modal states
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean
    type: 'force' | 'delete'
    item: ProcessingQueueItem | null
  }>({ show: false, type: 'force', item: null })
  const [confirmLoading, setConfirmLoading] = useState(false)

  // Fetch admin data
  const fetchData = useCallback(async () => {
    // Debug: Log auth state
    const apiUserAddress = api.getUserAddress()
    console.log('🛡️ [Admin] fetchData called:', {
      isAuthenticated,
      userAddress: user?.address,
      apiUserAddress
    })

    // Don't fetch if not authenticated
    if (!isAuthenticated || !apiUserAddress) {
      console.log('🛡️ [Admin] Skipping fetch - not authenticated yet')
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      console.log('🛡️ [Admin] Fetching admin data summary...')
      const result = await api.getAdminDataSummary()
      console.log('🛡️ [Admin] Result:', result)
      if (result.success && result.data) {
        setData(result.data)
      } else {
        setError(result.error || 'Failed to fetch admin data')
      }
    } catch (err) {
      console.error('🛡️ [Admin] Error:', err)
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated, user?.address])

  // Fetch admin data when authenticated
  useEffect(() => {
    console.log('🛡️ [Admin] useEffect triggered:', { isAuthenticated, userAddress: user?.address })
    if (isAuthenticated && user?.address) {
      // Small delay to ensure auth headers are set
      const timer = setTimeout(() => {
        fetchData()
      }, 100)
      return () => clearTimeout(timer)
    }
  }, [isAuthenticated, user?.address, fetchData])

  // Toggle user expansion
  const toggleUser = (address: string) => {
    const newExpanded = new Set(expandedUsers)
    if (newExpanded.has(address)) {
      newExpanded.delete(address)
    } else {
      newExpanded.add(address)
    }
    setExpandedUsers(newExpanded)
  }

  // Cleanup test data
  const handleCleanupTestData = async (dryRun: boolean) => {
    setCleanupLoading('test')
    setCleanupResult(null)

    try {
      const result = await api.adminCleanupTestData(dryRun)
      if (result.success && result.data) {
        setCleanupResult(result.data)
        if (!dryRun) {
          // Refresh data after actual cleanup
          await fetchData()
        }
      } else {
        setError(result.error || 'Cleanup failed')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cleanup error')
    } finally {
      setCleanupLoading(null)
    }
  }

  // Cleanup orphaned vectors
  const handleCleanupOrphaned = async (dryRun: boolean) => {
    setCleanupLoading('orphaned')
    setCleanupResult(null)

    try {
      const result = await api.adminCleanupOrphaned(dryRun)
      if (result.success && result.data) {
        setCleanupResult(result.data)
        if (!dryRun) {
          await fetchData()
        }
      } else {
        setError(result.error || 'Cleanup failed')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cleanup error')
    } finally {
      setCleanupLoading(null)
    }
  }

  // Nuclear cleanup
  const handleNuclearCleanup = async () => {
    setNuclearError(null)
    setCleanupLoading('nuclear')

    try {
      const result = await api.adminNuclearCleanup(nuclearPassword, nuclearConfirm)
      if (result.success) {
        setShowNuclearModal(false)
        setNuclearPassword('')
        setNuclearConfirm('')
        setCleanupResult({
          dryRun: false,
          message: 'Nuclear cleanup complete - all data wiped',
          results: result.data?.results || {}
        })
        await fetchData()
      } else {
        setNuclearError(result.error || 'Nuclear cleanup failed')
      }
    } catch (err) {
      setNuclearError(err instanceof Error ? err.message : 'Nuclear cleanup error')
    } finally {
      setCleanupLoading(null)
    }
  }

  // Fetch processing queue
  const fetchProcessingQueue = useCallback(async () => {
    const apiUserAddress = api.getUserAddress()
    console.log('🛡️ [Admin] fetchProcessingQueue called:', { isAuthenticated, apiUserAddress })

    if (!isAuthenticated || !apiUserAddress) {
      console.log('🛡️ [Admin] Skipping processing queue - not authenticated')
      return
    }

    setProcessingQueueLoading(true)
    try {
      const result = await api.adminGetProcessingQueue()
      if (result.success && result.data) {
        setProcessingQueue(result.data)
      } else {
        console.error('Failed to fetch processing queue:', result.error)
      }
    } catch (err) {
      console.error('Processing queue error:', err)
    } finally {
      setProcessingQueueLoading(false)
    }
  }, [isAuthenticated])

  // Check indexing status via Vision API
  const handleCheckIndexing = async (item: ProcessingQueueItem) => {
    setCheckingIndexId(item.id)
    setIndexCheckResult(null)
    try {
      const result = await api.adminCheckIndexing(item.id)
      if (result.success && result.data) {
        setIndexCheckResult(result.data)
      } else {
        setError(result.error || 'Failed to check indexing status')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check indexing error')
    } finally {
      setCheckingIndexId(null)
    }
  }

  // Force mark indexing complete
  const handleForceComplete = async () => {
    if (!confirmModal.item) return
    setConfirmLoading(true)
    try {
      const result = await api.adminForceComplete(confirmModal.item.id)
      if (result.success) {
        // Remove from queue and refresh
        setProcessingQueue(prev => prev.filter(i => i.id !== confirmModal.item?.id))
        setConfirmModal({ show: false, type: 'force', item: null })
        await fetchData()
      } else {
        setError(result.error || 'Failed to force complete')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Force complete error')
    } finally {
      setConfirmLoading(false)
    }
  }

  // Delete stuck MemryBox
  const handleDeleteStuck = async () => {
    if (!confirmModal.item) return
    setConfirmLoading(true)
    try {
      // Use existing delete endpoint
      const result = await api.deleteMemryBox(confirmModal.item.id)
      if (result.success) {
        setProcessingQueue(prev => prev.filter(i => i.id !== confirmModal.item?.id))
        setConfirmModal({ show: false, type: 'delete', item: null })
        await fetchData()
      } else {
        setError(result.error || 'Failed to delete MemryBox')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete error')
    } finally {
      setConfirmLoading(false)
    }
  }

  // Format age for display
  const formatAge = (minutes: number): string => {
    if (minutes < 60) return `${minutes}m`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours}h ${minutes % 60}m`
    const days = Math.floor(hours / 24)
    return `${days}d ${hours % 24}h`
  }

  // Fetch processing queue when authenticated
  useEffect(() => {
    if (isAuthenticated && user?.address) {
      const timer = setTimeout(() => {
        fetchProcessingQueue()
      }, 150) // Slightly longer delay than fetchData
      return () => clearTimeout(timer)
    }
  }, [isAuthenticated, user?.address, fetchProcessingQueue])

  return (
    <Layout
      showHeader={true}
      showNavigation={true}
      navigationTitle="Admin Dashboard"
      onBack={() => onNavigate('home')}
      onTitleClick={() => onNavigate('home', { mode: 'create' })}
      onNavigate={onNavigate}
      rightAction={
        <button
          onClick={fetchData}
          disabled={loading}
          className="p-2 hover:bg-warm-100 rounded-lg transition-colors"
        >
          <RefreshCw className={`w-5 h-5 text-warm-600 ${loading ? 'animate-spin' : ''}`} />
        </button>
      }
    >
      <div className="flex-1 overflow-auto px-4 py-4">
        {/* Admin Badge */}
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-5 h-5 text-violet-600" />
          <span className="text-sm font-medium text-violet-600">Admin Access</span>
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4">
            <p className="text-red-700 text-sm">{error}</p>
            <button
              onClick={() => setError(null)}
              className="text-red-600 text-xs mt-2 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && !data && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
          </div>
        )}

        {/* Stats Cards */}
        {data && (
          <>
            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="bg-warm-50 rounded-2xl p-4 border border-warm-200 shadow-soft">
                <div className="flex items-center justify-center mb-2">
                  <Users className="w-6 h-6 text-primary-500" />
                </div>
                <div className="text-2xl font-bold text-center text-warm-800">
                  {data.totalUsers}
                </div>
                <div className="text-xs text-center text-warm-500 font-medium">Users</div>
              </div>

              <div className="bg-warm-50 rounded-2xl p-4 border border-warm-200 shadow-soft">
                <div className="flex items-center justify-center mb-2">
                  <span className="text-2xl">🎁</span>
                </div>
                <div className="text-2xl font-bold text-center text-warm-800">
                  {data.totalMemryBoxes}
                </div>
                <div className="text-xs text-center text-warm-500 font-medium">MemryBoxes</div>
              </div>

              <div className="bg-warm-50 rounded-2xl p-4 border border-warm-200 shadow-soft">
                <div className="flex items-center justify-center mb-2">
                  <Image className="w-6 h-6 text-amber-500" />
                </div>
                <div className="text-2xl font-bold text-center text-warm-800">
                  {data.totalMemories}
                </div>
                <div className="text-xs text-center text-warm-500 font-medium">Memories</div>
              </div>
            </div>

            {/* Sharing & Engagement Stats */}
            {(data.sharingStats || data.unlockStats) && (
              <div className="grid grid-cols-4 gap-3 mb-6">
                {data.sharingStats && (
                  <>
                    <div className="bg-violet-50 rounded-2xl p-4 border border-violet-200 shadow-soft">
                      <div className="text-2xl font-bold text-center text-violet-700">
                        {data.sharingStats.totalShares}
                      </div>
                      <div className="text-xs text-center text-violet-500 font-medium">Shares</div>
                      <div className="text-[10px] text-center text-violet-400 mt-1">
                        {data.sharingStats.pendingShares} pending
                      </div>
                    </div>
                    <div className="bg-green-50 rounded-2xl p-4 border border-green-200 shadow-soft">
                      <div className="text-2xl font-bold text-center text-green-700">
                        {data.sharingStats.uniqueRecipients}
                      </div>
                      <div className="text-xs text-center text-green-500 font-medium">Recipients</div>
                      <div className="text-[10px] text-center text-green-400 mt-1">
                        {data.sharingStats.acceptedShares} accepted
                      </div>
                    </div>
                  </>
                )}
                {data.unlockStats && (
                  <>
                    <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200 shadow-soft">
                      <div className="text-2xl font-bold text-center text-amber-700">
                        {data.unlockStats.totalUnlocks}
                      </div>
                      <div className="text-xs text-center text-amber-500 font-medium">Unlocks</div>
                    </div>
                    <div className="bg-primary-50 rounded-2xl p-4 border border-primary-200 shadow-soft">
                      <div className="text-2xl font-bold text-center text-primary-700">
                        {data.unlockStats.uniqueScanners}
                      </div>
                      <div className="text-xs text-center text-primary-500 font-medium">Scanners</div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Media Type Breakdown */}
            {data.mediaStats && (
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-warm-700 mb-3 flex items-center gap-2">
                  <Image className="w-4 h-4" />
                  Media Breakdown
                </h3>
                <div className="grid grid-cols-4 gap-3">
                  <div className="bg-warm-50 rounded-xl p-3 border border-warm-200 text-center">
                    <div className="text-lg font-bold text-warm-700">{data.mediaStats.images}</div>
                    <div className="text-[10px] text-warm-500">Images</div>
                  </div>
                  <div className="bg-warm-50 rounded-xl p-3 border border-warm-200 text-center">
                    <div className="text-lg font-bold text-warm-700">{data.mediaStats.videos}</div>
                    <div className="text-[10px] text-warm-500">Videos</div>
                  </div>
                  <div className="bg-warm-50 rounded-xl p-3 border border-warm-200 text-center">
                    <div className="text-lg font-bold text-warm-700">{data.mediaStats.audio}</div>
                    <div className="text-[10px] text-warm-500">Audio</div>
                  </div>
                  <div className="bg-warm-50 rounded-xl p-3 border border-warm-200 text-center">
                    <div className="text-lg font-bold text-warm-700">{data.mediaStats.textNotes}</div>
                    <div className="text-[10px] text-warm-500">Notes</div>
                  </div>
                </div>
              </div>
            )}

            {/* Processing Queue Section */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-semibold text-warm-700">
                    Processing Queue
                    {processingQueue.length > 0 && (
                      <span className="ml-2 text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                        {processingQueue.length} stuck
                      </span>
                    )}
                  </h3>
                </div>
                <button
                  onClick={fetchProcessingQueue}
                  disabled={processingQueueLoading}
                  className="p-1.5 hover:bg-warm-100 rounded-lg transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 text-warm-500 ${processingQueueLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="bg-warm-50 rounded-2xl border border-warm-200 overflow-hidden">
                {processingQueueLoading && processingQueue.length === 0 ? (
                  <div className="p-4 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 text-warm-400 animate-spin" />
                  </div>
                ) : processingQueue.length === 0 ? (
                  <div className="p-4 text-center">
                    <CheckCircle className="w-6 h-6 text-green-500 mx-auto mb-2" />
                    <p className="text-sm text-warm-600">No stuck MemryBoxes</p>
                    <p className="text-xs text-warm-400">All objects processed successfully</p>
                  </div>
                ) : (
                  <div className="divide-y divide-warm-200">
                    {processingQueue.map(item => (
                      <div key={item.id} className="p-3">
                        {/* Item header */}
                        <div className="flex items-start gap-3 mb-2">
                          {item.objectPhoto ? (
                            <img
                              src={item.objectPhoto}
                              alt={item.objectName}
                              className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-warm-200 flex items-center justify-center flex-shrink-0">
                              <span className="text-2xl">🎁</span>
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-warm-800 truncate">
                              {item.objectName}
                            </p>
                            <p className="text-xs text-warm-500 truncate">
                              {item.ownerEmail || item.ownerAddress?.slice(0, 16) + '...'}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">
                                {formatAge(item.ageMinutes)} ago
                              </span>
                              <span className="text-xs text-warm-400">
                                {new Date(item.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleCheckIndexing(item)}
                            disabled={checkingIndexId === item.id}
                            className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                          >
                            {checkingIndexId === item.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Search className="w-3 h-3" />
                            )}
                            Check
                          </button>
                          <button
                            onClick={() => setConfirmModal({ show: true, type: 'force', item })}
                            className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg text-xs font-medium transition-colors"
                          >
                            <Zap className="w-3 h-3" />
                            Force
                          </button>
                          <button
                            onClick={() => setConfirmModal({ show: true, type: 'delete', item })}
                            className="flex items-center justify-center gap-1 py-1.5 px-3 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-xs font-medium transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Show check result inline if this item was checked */}
                        {indexCheckResult && indexCheckResult.id === item.id && (
                          <div className={`mt-2 p-2 rounded-lg text-xs ${
                            indexCheckResult.visionApiStatus === 'indexed'
                              ? 'bg-green-50 border border-green-200'
                              : indexCheckResult.visionApiStatus === 'not_indexed'
                                ? 'bg-amber-50 border border-amber-200'
                                : 'bg-red-50 border border-red-200'
                          }`}>
                            <div className="flex items-center gap-1 mb-1">
                              {indexCheckResult.visionApiStatus === 'indexed' ? (
                                <CheckCircle className="w-3 h-3 text-green-600" />
                              ) : indexCheckResult.visionApiStatus === 'not_indexed' ? (
                                <Clock className="w-3 h-3 text-amber-600" />
                              ) : (
                                <XCircle className="w-3 h-3 text-red-600" />
                              )}
                              <span className={`font-medium ${
                                indexCheckResult.visionApiStatus === 'indexed'
                                  ? 'text-green-700'
                                  : indexCheckResult.visionApiStatus === 'not_indexed'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                              }`}>
                                {indexCheckResult.visionApiStatus === 'indexed'
                                  ? 'Ready'
                                  : indexCheckResult.visionApiStatus === 'not_indexed'
                                    ? 'Still Processing'
                                    : 'Error'}
                              </span>
                            </div>
                            <p className="text-warm-600">{indexCheckResult.message}</p>
                            {indexCheckResult.confidence !== undefined && indexCheckResult.confidence !== null && (
                              <p className="text-warm-500 mt-1">
                                Confidence: {Math.round(indexCheckResult.confidence * 100)}%
                              </p>
                            )}
                            <button
                              onClick={() => setIndexCheckResult(null)}
                              className="mt-1 text-warm-400 underline"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* User Breakdown Section */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-warm-700 mb-3">User Breakdown</h3>
              <div className="bg-warm-50 rounded-2xl border border-warm-200 overflow-hidden">
                {data.users.length === 0 ? (
                  <div className="p-4 text-center text-warm-500 text-sm">No users yet</div>
                ) : (
                  data.users.map((user, idx) => (
                    <div
                      key={user.userAddress}
                      className={idx > 0 ? 'border-t border-warm-200' : ''}
                    >
                      <button
                        onClick={() => toggleUser(user.userAddress)}
                        className="w-full flex items-center justify-between p-3 hover:bg-warm-100 transition-colors"
                      >
                        <div className="flex-1 min-w-0 text-left">
                          <p className="text-sm font-medium text-warm-800 truncate">
                            {user.email || user.userAddress.slice(0, 12) + '...'}
                          </p>
                          <p className="text-xs text-warm-500">
                            {user.qrCount} boxes · {user.memoryCount} memories
                          </p>
                        </div>
                        {expandedUsers.has(user.userAddress) ? (
                          <ChevronDown className="w-4 h-4 text-warm-400 flex-shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-warm-400 flex-shrink-0" />
                        )}
                      </button>

                      {/* Expanded Details */}
                      {expandedUsers.has(user.userAddress) && user.qrIds.length > 0 && (
                        <div className="px-3 pb-3 bg-warm-100/50">
                          <div className="space-y-1">
                            {user.qrIds.map(qrId => (
                              <button
                                key={qrId}
                                onClick={() => onNavigate('memory-gallery', { qrId })}
                                className="w-full text-left px-3 py-2 bg-white rounded-lg text-xs text-warm-600 hover:bg-primary-50 transition-colors"
                              >
                                {qrId}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Maintenance Section */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-warm-700 mb-3">Maintenance</h3>

              <div className="space-y-3">
                {/* Cleanup Test Data */}
                <div className="bg-warm-50 rounded-2xl border border-warm-200 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-warm-700">Cleanup Test Data</span>
                    <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                      {data.testDataCount} items
                    </span>
                  </div>
                  <p className="text-xs text-warm-500 mb-3">
                    Remove MemryBoxes with "test" in name/ID
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleCleanupTestData(true)}
                      disabled={cleanupLoading === 'test'}
                      className="flex-1 py-2 bg-warm-200 hover:bg-warm-300 text-warm-700 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                    >
                      {cleanupLoading === 'test' ? 'Running...' : 'Dry Run'}
                    </button>
                    <button
                      onClick={() => handleCleanupTestData(false)}
                      disabled={cleanupLoading === 'test' || data.testDataCount === 0}
                      className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {/* Cleanup Orphaned Vectors */}
                <div className="bg-warm-50 rounded-2xl border border-warm-200 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-warm-700">Cleanup Orphaned Vectors</span>
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                      {data.orphanedVectorCount} items
                    </span>
                  </div>
                  <p className="text-xs text-warm-500 mb-3">
                    Remove vector embeddings without matching database records
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleCleanupOrphaned(true)}
                      disabled={cleanupLoading === 'orphaned'}
                      className="flex-1 py-2 bg-warm-200 hover:bg-warm-300 text-warm-700 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                    >
                      {cleanupLoading === 'orphaned' ? 'Running...' : 'Dry Run'}
                    </button>
                    <button
                      onClick={() => handleCleanupOrphaned(false)}
                      disabled={cleanupLoading === 'orphaned' || data.orphanedVectorCount === 0}
                      className="flex-1 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {/* Nuclear Cleanup */}
                <div className="bg-red-50 rounded-2xl border border-red-200 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    <span className="text-sm font-medium text-red-700">Nuclear Cleanup</span>
                  </div>
                  <p className="text-xs text-red-600 mb-3">
                    Permanently delete ALL data from Vision API, Pinecone, and database.
                    This cannot be undone!
                  </p>
                  <button
                    onClick={() => setShowNuclearModal(true)}
                    disabled={cleanupLoading === 'nuclear'}
                    className="w-full py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    {cleanupLoading === 'nuclear' ? 'Processing...' : 'Nuclear Wipe'}
                  </button>
                </div>
              </div>
            </div>

            {/* Cleanup Result */}
            {cleanupResult && (
              <div className={`rounded-2xl border p-4 mb-4 ${
                cleanupResult.dryRun
                  ? 'bg-blue-50 border-blue-200'
                  : 'bg-green-50 border-green-200'
              }`}>
                <h4 className={`text-sm font-medium mb-2 ${
                  cleanupResult.dryRun ? 'text-blue-700' : 'text-green-700'
                }`}>
                  {cleanupResult.dryRun ? 'Dry Run Results' : 'Cleanup Complete'}
                </h4>
                <p className={`text-xs mb-2 ${
                  cleanupResult.dryRun ? 'text-blue-600' : 'text-green-600'
                }`}>
                  {cleanupResult.message}
                </p>
                <div className="text-xs space-y-1">
                  {Object.entries(cleanupResult.results).map(([key, value]) => (
                    <div key={key} className="flex justify-between">
                      <span className="text-warm-600">{key}:</span>
                      <span className={cleanupResult.dryRun ? 'text-blue-700' : 'text-green-700'}>
                        {value.deleted} {cleanupResult.dryRun ? 'would be' : ''} deleted
                        {value.errors?.length > 0 && ` (${value.errors.length} errors)`}
                      </span>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => setCleanupResult(null)}
                  className="mt-3 text-xs underline text-warm-500"
                >
                  Dismiss
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Nuclear Cleanup Modal */}
      {showNuclearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setShowNuclearModal(false)}
          />
          <div className="relative bg-warm-50 rounded-2xl p-6 max-w-sm w-full shadow-elevated">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="w-6 h-6 text-red-600" />
              <h3 className="text-lg font-bold text-red-700">Nuclear Cleanup</h3>
            </div>

            <p className="text-sm text-warm-600 mb-4">
              This will permanently delete <strong>ALL</strong> data:
            </p>

            <ul className="text-xs text-warm-500 mb-4 space-y-1 list-disc list-inside">
              <li>All Vision API products</li>
              <li>All Pinecone vectors</li>
              <li>All MemryBoxes and memories</li>
              <li>All shares and invites</li>
            </ul>

            {nuclearError && (
              <div className="bg-red-100 border border-red-200 rounded-lg p-3 mb-4">
                <p className="text-xs text-red-700">{nuclearError}</p>
              </div>
            )}

            <div className="space-y-3 mb-4">
              <div>
                <label className="block text-xs font-medium text-warm-600 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={nuclearPassword}
                  onChange={(e) => setNuclearPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full px-3 py-2 border border-warm-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-warm-600 mb-1">
                  Type "DELETE ALL" to confirm
                </label>
                <input
                  type="text"
                  value={nuclearConfirm}
                  onChange={(e) => setNuclearConfirm(e.target.value)}
                  placeholder="DELETE ALL"
                  className="w-full px-3 py-2 border border-warm-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500"
                />
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowNuclearModal(false)
                  setNuclearPassword('')
                  setNuclearConfirm('')
                  setNuclearError(null)
                }}
                className="flex-1 py-3 bg-warm-200 hover:bg-warm-300 text-warm-700 rounded-xl text-sm font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleNuclearCleanup}
                disabled={
                  cleanupLoading === 'nuclear' ||
                  !nuclearPassword ||
                  nuclearConfirm !== 'DELETE ALL'
                }
                className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
              >
                {cleanupLoading === 'nuclear' ? 'Deleting...' : 'Delete Everything'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Force Complete / Delete */}
      {confirmModal.show && confirmModal.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !confirmLoading && setConfirmModal({ show: false, type: 'force', item: null })}
          />
          <div className="relative bg-warm-50 rounded-2xl p-6 max-w-sm w-full shadow-elevated">
            <button
              onClick={() => !confirmLoading && setConfirmModal({ show: false, type: 'force', item: null })}
              className="absolute top-4 right-4 p-1 hover:bg-warm-200 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-warm-500" />
            </button>

            <div className="flex items-center gap-2 mb-4">
              {confirmModal.type === 'force' ? (
                <>
                  <Zap className="w-6 h-6 text-violet-600" />
                  <h3 className="text-lg font-bold text-warm-800">Force Complete</h3>
                </>
              ) : (
                <>
                  <Trash2 className="w-6 h-6 text-red-600" />
                  <h3 className="text-lg font-bold text-red-700">Delete MemryBox</h3>
                </>
              )}
            </div>

            {/* Item info */}
            <div className="bg-white rounded-xl p-3 mb-4 border border-warm-200">
              <div className="flex items-center gap-3">
                {confirmModal.item.objectPhoto ? (
                  <img
                    src={confirmModal.item.objectPhoto}
                    alt={confirmModal.item.objectName}
                    className="w-10 h-10 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-warm-200 flex items-center justify-center">
                    <span className="text-xl">🎁</span>
                  </div>
                )}
                <div>
                  <p className="text-sm font-medium text-warm-800">{confirmModal.item.objectName}</p>
                  <p className="text-xs text-warm-500">
                    {confirmModal.item.ownerEmail || confirmModal.item.id.slice(0, 16) + '...'}
                  </p>
                </div>
              </div>
            </div>

            {confirmModal.type === 'force' ? (
              <p className="text-sm text-warm-600 mb-4">
                This will mark the MemryBox as ready for scanning, even if Vision API indexing hasn't completed.
                <span className="text-amber-600 font-medium"> Object detection may not work correctly.</span>
              </p>
            ) : (
              <p className="text-sm text-warm-600 mb-4">
                This will permanently delete this MemryBox and all its memories.
                <span className="text-red-600 font-medium"> This cannot be undone!</span>
              </p>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => setConfirmModal({ show: false, type: 'force', item: null })}
                disabled={confirmLoading}
                className="flex-1 py-3 bg-warm-200 hover:bg-warm-300 text-warm-700 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmModal.type === 'force' ? handleForceComplete : handleDeleteStuck}
                disabled={confirmLoading}
                className={`flex-1 py-3 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2 ${
                  confirmModal.type === 'force'
                    ? 'bg-violet-600 hover:bg-violet-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {confirmLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : confirmModal.type === 'force' ? (
                  <>
                    <Zap className="w-4 h-4" />
                    Force Complete
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
