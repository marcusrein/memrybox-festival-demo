import { useState, useEffect, useCallback, useRef } from 'react'
import type { Memory } from '../types'
import { api } from '../services/api'
import { logger } from '../services/logger'

interface MediaDownloadState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  blobUrl?: string
  error?: string
}

// Global cache for blob URLs - persists across component remounts
// Key: memoryId, Value: blobUrl
const blobUrlCache = new Map<string, string>()
// Track which downloads are currently in progress globally
const downloadsInProgress = new Set<string>()
// Max cache size to prevent memory issues (revoke oldest when exceeded)
const MAX_CACHE_SIZE = 20

/**
 * Get the storage key for a memory (handles legacy blobId field)
 */
export const getStorageKey = (memory: Memory | undefined): string | undefined =>
  memory?.storageId || memory?.blobId

/**
 * Check if a memory type requires authenticated blob download
 * Only video/audio need this - native HTML elements can't send auth headers
 * Images use base64 thumbnails; documents/files use direct download links
 */
export const needsAuthDownload = (memory: Memory | undefined): boolean =>
  memory?.fileType === 'video' || memory?.fileType === 'audio'

/**
 * Hook for downloading authenticated media (video/audio)
 *
 * Native HTML media elements can't send custom headers like X-User-Address,
 * so we need to fetch via authenticated API and create a blob URL.
 *
 * Usage:
 * ```tsx
 * const { blobUrl, isLoading, isError, download } = useMediaDownload(memory)
 *
 * if (isLoading) return <Spinner />
 * if (isError) return <RetryButton onClick={download} />
 * return <video src={blobUrl} controls />
 * ```
 */
export function useMediaDownload(memory: Memory | undefined) {
  const [state, setState] = useState<MediaDownloadState>({ status: 'idle' })
  // Track which memoryId this hook instance is currently showing
  const currentMemoryId = useRef<string | null>(null)

  // Extract stable values for dependencies
  const memoryId = memory?.id
  const storageKey = getStorageKey(memory)
  const fileType = memory?.fileType
  const shouldDownload = memory && needsAuthDownload(memory) && storageKey

  // Manual download function for retry functionality
  const download = useCallback(async () => {
    if (!memory) return

    const key = getStorageKey(memory)
    if (!key) {
      setState({ status: 'error', error: 'No storage key available' })
      return
    }

    // Check cache first
    const cached = blobUrlCache.get(memory.id)
    if (cached) {
      setState({ status: 'ready', blobUrl: cached })
      return
    }

    setState({ status: 'loading' })

    try {
      logger.info('Media download started (manual)', {
        memoryId: memory.id,
        fileType: memory.fileType,
        storageKey: key
      })

      const result = await api.downloadMediaBlob(key)
      if (!result.success || !result.data) {
        throw new Error(result.error || 'Download failed')
      }

      const blobUrl = URL.createObjectURL(result.data as Blob)

      // Add to cache
      blobUrlCache.set(memory.id, blobUrl)

      setState({ status: 'ready', blobUrl })

      logger.info('Media download success (manual)', {
        memoryId: memory.id,
        fileType: memory.fileType
      })
    } catch (e: unknown) {
      const errorMessage = e instanceof Error ? e.message : 'Download failed'
      setState({ status: 'error', error: errorMessage })

      logger.error('Media download failed (manual)', {
        memoryId: memory.id,
        fileType: memory.fileType,
        storageKey: key,
        error: errorMessage
      })
    }
  }, [memory])

  // Auto-download when memory changes
  useEffect(() => {
    // Update which memory this hook is tracking
    currentMemoryId.current = memoryId || null

    if (!shouldDownload || !storageKey || !memoryId) {
      setState({ status: 'idle' })
      return
    }

    // Check cache first - instant load for previously-viewed media
    const cached = blobUrlCache.get(memoryId)
    if (cached) {
      setState({ status: 'ready', blobUrl: cached })
      return
    }

    // Check if this memory is already being downloaded (globally)
    if (downloadsInProgress.has(memoryId)) {
      setState({ status: 'loading' })
      return
    }

    // Start download
    setState({ status: 'loading' })
    downloadsInProgress.add(memoryId)

    const downloadForMemoryId = memoryId

    logger.info('Media download started', {
      memoryId: downloadForMemoryId,
      fileType,
      storageKey
    })

    api.downloadMediaBlob(storageKey)
      .then(result => {
        downloadsInProgress.delete(downloadForMemoryId)

        if (!result.success || !result.data) {
          throw new Error(result.error || 'Download failed')
        }

        const blobUrl = URL.createObjectURL(result.data as Blob)

        // Evict oldest cached URL if cache is full
        if (blobUrlCache.size >= MAX_CACHE_SIZE) {
          const oldestKey = blobUrlCache.keys().next().value
          if (oldestKey) {
            const oldUrl = blobUrlCache.get(oldestKey)
            if (oldUrl) URL.revokeObjectURL(oldUrl)
            blobUrlCache.delete(oldestKey)
          }
        }

        // Add to cache
        blobUrlCache.set(downloadForMemoryId, blobUrl)

        // Only update state if this hook is still showing this memory
        if (currentMemoryId.current === downloadForMemoryId) {
          setState({ status: 'ready', blobUrl })
        }

        logger.info('Media download success', {
          memoryId: downloadForMemoryId,
          fileType
        })
      })
      .catch((e: unknown) => {
        downloadsInProgress.delete(downloadForMemoryId)

        const errorMessage = e instanceof Error ? e.message : 'Download failed'

        // Only update state if this hook is still showing this memory
        if (currentMemoryId.current === downloadForMemoryId) {
          setState({ status: 'error', error: errorMessage })
        }

        logger.error('Media download failed', {
          memoryId: downloadForMemoryId,
          fileType,
          storageKey,
          error: errorMessage
        })
      })
  }, [memoryId, storageKey, fileType, shouldDownload])

  // No blob URL cleanup effect needed - cache handles lifecycle

  return {
    ...state,
    download,
    isLoading: state.status === 'loading',
    isReady: state.status === 'ready',
    isError: state.status === 'error',
  }
}
