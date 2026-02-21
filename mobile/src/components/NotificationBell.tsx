import { useState, useEffect, useCallback, useRef } from 'react'
import { Bell, Clock, X, Check, Sparkles, Unlock, Loader2, Users } from 'lucide-react'
import { api } from '../services/api'
import { useAppStore } from '../services/store'
import type { Screen, UnlockedBox, Notification } from '../types'

// Extended notification type with bypass-specific fields
interface BypassNotification extends Notification {
  shareId?: string
}

interface NotificationBellProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
}

/**
 * Format remaining time for display in dropdown
 */
function formatRemainingTime(remainingMs: number): string {
  const hours = Math.floor(remainingMs / (1000 * 60 * 60))
  const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60))

  if (hours > 0) {
    return `${hours}h ${minutes}m left`
  }
  return `${minutes} min left`
}

/**
 * Format time since notification was created
 */
function formatTimeAgo(isoDate: string): string {
  const now = Date.now()
  const created = new Date(isoDate).getTime()
  const diffMs = now - created

  const minutes = Math.floor(diffMs / (1000 * 60))
  const hours = Math.floor(diffMs / (1000 * 60 * 60))
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (minutes > 0) return `${minutes}m ago`
  return 'Just now'
}

/**
 * NotificationBell component - shows in header
 * Displays:
 * 1. MemryBoxes closing soon (<1hr remaining)
 * 2. Database notifications (indexing complete, etc.)
 */
export default function NotificationBell({ onNavigate }: NotificationBellProps) {
  const { user } = useAppStore()
  const [closingSoonBoxes, setClosingSoonBoxes] = useState<UnlockedBox[]>([])
  const [notifications, setNotifications] = useState<BypassNotification[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [enablingBypassFor, setEnablingBypassFor] = useState<number | null>(null)
  // Persist dismissed box IDs in sessionStorage so they stay dismissed during navigation
  const [dismissedBoxIds, setDismissedBoxIds] = useState<Set<string>>(() => {
    try {
      const stored = sessionStorage.getItem('dismissedClosingSoonBoxes')
      return stored ? new Set(JSON.parse(stored)) : new Set()
    } catch {
      return new Set()
    }
  })
  const [failedImages, setFailedImages] = useState<Set<string | number>>(new Set())
  const hasFetched = useRef(false)

  // Fetch closing-soon boxes and database notifications
  const fetchNotifications = useCallback(async () => {
    try {
      // Fetch both in parallel
      const [unlockedResult, notificationResult] = await Promise.all([
        api.getUnlockedBoxes(),
        api.getNotifications()
      ])

      // Process closing-soon boxes
      if (unlockedResult.success && unlockedResult.data) {
        const oneHourMs = 60 * 60 * 1000
        const closingSoon = (unlockedResult.data as UnlockedBox[]).filter(
          box => box.remainingMs < oneHourMs
        )
        setClosingSoonBoxes(closingSoon)
      }

      // Process database notifications
      if (notificationResult.success && notificationResult.data) {
        setNotifications(notificationResult.data)
      }
    } catch (error) {
      console.error('NotificationBell: Failed to fetch notifications:', error)
    }
  }, [])

  // Fetch when user is authenticated and refresh every minute
  useEffect(() => {
    if (!user?.address) return
    if (hasFetched.current) return
    hasFetched.current = true

    fetchNotifications()
    const interval = setInterval(fetchNotifications, 60000)
    return () => clearInterval(interval)
  }, [user?.address])

  // Handle clicking on a closing-soon box
  const handleBoxClick = (qrId: string) => {
    setShowDropdown(false)
    onNavigate('memory-gallery', { qrId })
  }

  // Handle clicking on a notification (navigate to the MemryBox)
  const handleNotificationClick = async (notification: Notification) => {
    // Dismiss the notification
    await api.dismissNotification(notification.id)
    setNotifications(prev => prev.filter(n => n.id !== notification.id))

    setShowDropdown(false)

    // Navigate to the MemryBox if there's a qrId
    if (notification.qrId) {
      onNavigate('memory-gallery', { qrId: notification.qrId })
    }
  }

  // Handle dismissing a notification without navigating
  const handleDismissNotification = async (e: React.MouseEvent, notificationId: number) => {
    e.stopPropagation() // Prevent triggering the parent click
    await api.dismissNotification(notificationId)
    setNotifications(prev => prev.filter(n => n.id !== notificationId))
  }

  // Handle enabling bypass from a bypass_request notification
  const handleEnableBypass = async (e: React.MouseEvent, notification: BypassNotification) => {
    e.stopPropagation() // Prevent triggering the parent click

    // We need the shareId from the notification metadata - find shares for this qrId
    if (!notification.qrId) return

    setEnablingBypassFor(notification.id)

    try {
      // First, get the shares for this MemryBox to find the shareId
      const sharesResult = await api.getShares(notification.qrId)
      if (!sharesResult.success || !sharesResult.data?.shares?.length) {
        console.error('Could not find shares for bypass enable')
        setEnablingBypassFor(null)
        return
      }

      // Find the accepted share (should be the one having trouble scanning)
      const acceptedShare = sharesResult.data.shares.find(
        (s: any) => s.status === 'accepted' && s.role === 'viewer'
      )

      if (!acceptedShare) {
        console.error('Could not find accepted share for bypass enable')
        setEnablingBypassFor(null)
        return
      }

      // Enable bypass for 24 hours
      const result = await api.enableScanBypass(acceptedShare.shareId, 24)
      if (result.success) {
        // Dismiss the notification
        await api.dismissNotification(notification.id)
        setNotifications(prev => prev.filter(n => n.id !== notification.id))
      }
    } catch (err) {
      console.error('Failed to enable bypass:', err)
    } finally {
      setEnablingBypassFor(null)
    }
  }

  // Handle dismissing a closing-soon box (persists in sessionStorage until tab closes)
  const handleDismissClosingSoon = (e: React.MouseEvent, qrId: string) => {
    e.stopPropagation()
    setDismissedBoxIds(prev => {
      const updated = new Set([...prev, qrId])
      try {
        sessionStorage.setItem('dismissedClosingSoonBoxes', JSON.stringify([...updated]))
      } catch {
        // Ignore storage errors
      }
      return updated
    })
  }

  // Filter out dismissed closing-soon boxes
  const visibleClosingSoonBoxes = closingSoonBoxes.filter(box => !dismissedBoxIds.has(box.qrId))

  const totalCount = visibleClosingSoonBoxes.length + notifications.length
  const hasNotifications = totalCount > 0

  return (
    <div className="relative">
      {/* Bell button with badge */}
      <button
        onClick={() => setShowDropdown(!showDropdown)}
        className={`relative p-2 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2 ${
          hasNotifications
            ? 'text-warm-600 hover:text-warm-800 hover:bg-warm-100'
            : 'text-warm-400 hover:text-warm-600 hover:bg-warm-100'
        }`}
        aria-label={hasNotifications
          ? `${totalCount} notification${totalCount === 1 ? '' : 's'}`
          : 'No notifications'
        }
      >
        <Bell className="w-5 h-5" />

        {/* Badge - only show when there are notifications */}
        {hasNotifications && (
          <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-orange-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
            {totalCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {showDropdown && (
        <>
          {/* Backdrop - bg-black/5 ensures touch events register on mobile */}
          <div
            className="fixed inset-0 z-40 bg-black/5"
            onClick={() => setShowDropdown(false)}
            onTouchEnd={() => setShowDropdown(false)}
          />

          {/* Dropdown content */}
          <div className="absolute right-0 top-full mt-2 w-72 bg-warm-50 rounded-xl shadow-large border border-warm-200 overflow-hidden z-50">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-warm-200 bg-warm-100/50">
              <span className="font-semibold text-warm-800 text-sm">
                Notifications
              </span>
              <button
                onClick={() => setShowDropdown(false)}
                className="p-1 text-warm-400 hover:text-warm-600 rounded-full hover:bg-warm-200 transition-colors"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {hasNotifications ? (
              <div className="max-h-80 overflow-y-auto">
                {/* Database notifications (indexing complete, bypass requests, etc.) */}
                {notifications.map((notification) => (
                  <div
                    key={`notif-${notification.id}`}
                    className={`w-full px-4 py-3 text-left border-b border-warm-100 last:border-b-0 ${
                      notification.type === 'bypass_request'
                        ? 'bg-amber-50/50'
                        : notification.type === 'bypass_enabled'
                          ? 'bg-green-50/50'
                          : notification.type === 'permissions_changed'
                            ? 'bg-blue-50/50'
                            : ''
                    }`}
                  >
                    <button
                      onClick={() => handleNotificationClick(notification)}
                      className="w-full flex items-center gap-3 hover:opacity-80 transition-opacity"
                    >
                      {/* Thumbnail or icon */}
                      <div className={`w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 ${
                        notification.type === 'bypass_request'
                          ? 'bg-amber-100'
                          : notification.type === 'bypass_enabled'
                            ? 'bg-green-100'
                            : notification.type === 'permissions_changed'
                              ? 'bg-blue-100'
                              : 'bg-primary-100'
                      }`}>
                        {notification.objectPhoto && !failedImages.has(notification.id) ? (
                          <img
                            src={notification.objectPhoto}
                            alt=""
                            className="w-full h-full object-cover"
                            onError={() => setFailedImages(prev => new Set([...prev, notification.id]))}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            {notification.type === 'bypass_request' ? (
                              <span className="text-lg">📸❌</span>
                            ) : notification.type === 'bypass_enabled' ? (
                              <Unlock className="w-5 h-5 text-green-600" />
                            ) : notification.type === 'permissions_changed' ? (
                              <Users className="w-5 h-5 text-blue-600" />
                            ) : (
                              <Sparkles className="w-5 h-5 text-primary-500" />
                            )}
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-warm-800 truncate">
                          {notification.title}
                        </p>
                        {notification.message && (
                          <p className="text-xs text-warm-500 line-clamp-2">
                            {notification.message}
                          </p>
                        )}
                        <p className="text-xs text-warm-400 mt-0.5">
                          {formatTimeAgo(notification.createdAt)}
                        </p>
                      </div>

                      {/* Dismiss button (for non-bypass_request) */}
                      {notification.type !== 'bypass_request' && (
                        <button
                          onClick={(e) => handleDismissNotification(e, notification.id)}
                          className="p-1.5 text-warm-400 hover:text-warm-600 hover:bg-warm-200 rounded-full transition-colors flex-shrink-0"
                          aria-label="Dismiss notification"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                    </button>

                    {/* Action buttons for bypass_request */}
                    {notification.type === 'bypass_request' && (
                      <div className="flex gap-2 mt-2 pl-[52px]">
                        <button
                          onClick={(e) => handleEnableBypass(e, notification)}
                          disabled={enablingBypassFor === notification.id}
                          className="flex-1 py-1.5 px-3 bg-amber-500 hover:bg-amber-600 text-white text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          {enablingBypassFor === notification.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <>
                              <Unlock className="w-3 h-3" />
                              Open for 24h
                            </>
                          )}
                        </button>
                        <button
                          onClick={(e) => handleDismissNotification(e, notification.id)}
                          className="py-1.5 px-3 bg-warm-200 hover:bg-warm-300 text-warm-700 text-xs font-medium rounded-lg transition-colors"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {/* Closing-soon boxes section */}
                {visibleClosingSoonBoxes.length > 0 && notifications.length > 0 && (
                  <div className="px-4 py-2 bg-warm-100/50 border-t border-b border-warm-200">
                    <span className="text-xs font-medium text-warm-500 uppercase tracking-wide">
                      Closing Soon
                    </span>
                  </div>
                )}

                {visibleClosingSoonBoxes.map((box) => (
                  <button
                    key={`box-${box.qrId}`}
                    onClick={() => handleBoxClick(box.qrId)}
                    className="w-full px-4 py-3 flex items-center gap-3 hover:bg-warm-100 transition-colors text-left border-b border-warm-100 last:border-b-0"
                  >
                    {/* Object photo or placeholder */}
                    <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-warm-200">
                      {box.objectPhoto && !failedImages.has(box.qrId) ? (
                        <img
                          src={box.objectPhoto}
                          alt={box.objectName}
                          className="w-full h-full object-cover"
                          onError={() => setFailedImages(prev => new Set([...prev, box.qrId]))}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-warm-400">
                          🎁
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-warm-800 truncate">
                        {box.objectName}
                      </p>
                      <div className="flex items-center gap-1 text-orange-600 text-xs">
                        <Clock className="w-3 h-3" />
                        <span>{formatRemainingTime(box.remainingMs)}</span>
                      </div>
                    </div>

                    {/* Dismiss button */}
                    <button
                      onClick={(e) => handleDismissClosingSoon(e, box.qrId)}
                      className="p-1.5 text-warm-400 hover:text-warm-600 hover:bg-warm-200 rounded-full transition-colors flex-shrink-0"
                      aria-label="Dismiss notification"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </button>
                ))}

                {/* Footer info for closing soon */}
                {visibleClosingSoonBoxes.length > 0 && (
                  <div className="px-4 py-2 bg-warm-100/50 border-t border-warm-200">
                    <p className="text-xs text-warm-500 text-center">
                      Scan to extend access for 24 more hours
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* Empty state */
              <div className="px-4 py-8 text-center">
                <Bell className="w-8 h-8 text-warm-300 mx-auto mb-2" />
                <p className="text-sm text-warm-500">No notifications</p>
                <p className="text-xs text-warm-400 mt-1">
                  You'll see alerts here when MemryBoxes finish processing
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
