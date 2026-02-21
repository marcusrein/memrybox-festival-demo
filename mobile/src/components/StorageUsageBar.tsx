/**
 * Storage Usage Bar Component
 * Shows storage usage for a MemryBox with visual progress bar
 *
 * Created: Dec 2025
 */

import { useMemo } from 'react'

interface StorageUsageBarProps {
  used: number  // bytes
  quota: number // bytes
  className?: string
  compact?: boolean // compact mode for smaller displays
}

/**
 * Format bytes to human readable string
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

export default function StorageUsageBar({
  used,
  quota,
  className = '',
  compact = false
}: StorageUsageBarProps) {
  const { percentage, usedFormatted, quotaFormatted, status, statusText } = useMemo(() => {
    const pct = Math.min((used / quota) * 100, 100)
    let statusType: 'normal' | 'warning' | 'critical' = 'normal'
    let text = ''

    if (pct > 90) {
      statusType = 'critical'
      text = 'Storage almost full'
    } else if (pct > 75) {
      statusType = 'warning'
      text = 'Storage getting low'
    }

    return {
      percentage: pct,
      usedFormatted: formatBytes(used),
      quotaFormatted: formatBytes(quota),
      status: statusType,
      statusText: text
    }
  }, [used, quota])

  // Color based on status
  const barColor = status === 'critical'
    ? 'bg-red-500'
    : status === 'warning'
    ? 'bg-yellow-500'
    : 'bg-primary-500'

  const textColor = status === 'critical'
    ? 'text-red-600'
    : status === 'warning'
    ? 'text-yellow-600'
    : 'text-warm-600'

  if (compact) {
    // Text-only compact mode - just shows "148.1 KB / 5 GB"
    return (
      <span className={`text-xs text-warm-500 whitespace-nowrap ${className}`}>
        {usedFormatted} / {quotaFormatted}
      </span>
    )
  }

  return (
    <div className={`space-y-1 ${className}`}>
      <div className="flex justify-between items-center text-sm">
        <span className={textColor}>Storage</span>
        <span className="text-warm-800 font-medium">
          {usedFormatted} / {quotaFormatted}
        </span>
      </div>
      <div className="h-2 bg-warm-200 rounded-full overflow-hidden">
        <div
          className={`h-full ${barColor} transition-all duration-300`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      {statusText && (
        <p className={`text-xs ${textColor}`}>{statusText}</p>
      )}
    </div>
  )
}

// Named export for consistency
export { StorageUsageBar, formatBytes }
