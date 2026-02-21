/**
 * API service for connecting to MemryBoxCore backend
 *
 * Updated Dec 2025: Added centralized error logging
 */

import type {
  ApiResponse,
  ActivateQRRequest,
  UploadMemoryRequest,
  QRCodeAssociation,
  Memory,
  UploadResult,
  RegisterObjectRequest,
  RegisterObjectResponse,
  Notification,
  Tag,
  RecipientInfo,
  GalleryNarration
} from '../types'
import { logger } from './logger'

// This will be the bridge to your MemryBoxCore system
// For now, we'll mock the API calls to match the expected interface

class MemryBoxAPI {
  private baseUrl: string
  private userAddress: string | null = null
  private userEmail: string | null = null  // For user deduplication across auth methods
  private jwtToken: string | null = null
  // Simple response cache for frequently accessed data (30 second TTL)
  private cache = new Map<string, { data: any; timestamp: number }>()
  private readonly CACHE_TTL = 30000 // 30 seconds
  // In-flight request deduplication - prevents duplicate simultaneous requests
  private inFlightRequests = new Map<string, Promise<any>>()

  constructor(baseUrl?: string) {
    // Dynamic API detection - try to find the API server automatically
    this.baseUrl = baseUrl || this.detectApiBaseUrl()
  }

  /**
   * Invalidate cache for a specific key or pattern
   */
  invalidateCache(keyOrPattern?: string) {
    if (!keyOrPattern) {
      this.cache.clear()
      return
    }
    // Delete specific key or all keys matching pattern
    for (const key of this.cache.keys()) {
      if (key === keyOrPattern || key.includes(keyOrPattern)) {
        this.cache.delete(key)
      }
    }
  }

  /**
   * Get cached data if valid
   * @param key Cache key
   * @param ttl Optional TTL in ms (default: 30s)
   */
  private getCached<T>(key: string, ttl?: number): T | null {
    const cached = this.cache.get(key)
    const cacheTtl = ttl ?? this.CACHE_TTL
    if (cached && Date.now() - cached.timestamp < cacheTtl) {
      return cached.data as T
    }
    if (cached) {
      this.cache.delete(key) // Clean up expired
    }
    return null
  }

  /**
   * Set cache data
   */
  private setCache(key: string, data: unknown) {
    this.cache.set(key, { data, timestamp: Date.now() })
  }

  /**
   * Set the current user's address for authentication
   * This can be a Dynamic userId, wallet address, or email
   */
  setUserAddress(address: string | null) {
    this.userAddress = address
  }

  /**
   * Set the user's email for deduplication across auth methods
   * When a user logs in with a new userId but previously used email,
   * the backend uses this to link the accounts
   */
  setUserEmail(email: string | null) {
    this.userEmail = email
  }

  /**
   * Convenience method to set both address and email at once
   */
  setUserAuth(address: string | null, email?: string | null) {
    this.setUserAddress(address)
    this.setUserEmail(email ?? null)
  }

  /**
   * Set the JWT token for authentication
   */
  setJwtToken(token: string | null) {
    this.jwtToken = token
  }

  /**
   * Get the current user's address (for debugging)
   */
  getUserAddress(): string | null {
    return this.userAddress
  }

  /**
   * Get authentication headers for API requests
   * Includes email for user deduplication across auth methods
   */
  private getAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    }

    if (this.jwtToken) {
      headers['Authorization'] = `Bearer ${this.jwtToken}`
    } else if (this.userAddress) {
      headers['X-User-Address'] = this.userAddress
    }

    // Include email for user deduplication (linking accounts across auth methods)
    if (this.userEmail) {
      headers['X-User-Email'] = this.userEmail
    }

    return headers
  }

  /**
   * Get authentication headers for FormData requests (no Content-Type)
   */
  private getAuthHeadersForFormData(): Record<string, string> {
    const headers: Record<string, string> = {}

    if (this.jwtToken) {
      headers['Authorization'] = `Bearer ${this.jwtToken}`
    } else if (this.userAddress) {
      headers['X-User-Address'] = this.userAddress
    }

    // Include email for user deduplication (linking accounts across auth methods)
    if (this.userEmail) {
      headers['X-User-Email'] = this.userEmail
    }

    return headers
  }

  private detectApiBaseUrl(): string {
    // If environment variable is set, use it (required for production)
    if (import.meta.env.VITE_API_BASE_URL) {
      return import.meta.env.VITE_API_BASE_URL
    }

    // Fallback for local development only
    console.warn('⚠️ VITE_API_BASE_URL not set, using localhost fallback')
    return `http://localhost:3001/api`
  }

  /**
   * Default timeout for API requests (30 seconds)
   * Prevents hanging on slow/failed network connections
   */
  private readonly DEFAULT_TIMEOUT = 30000

  /**
   * Fetch wrapper with timeout support
   * @param url - URL to fetch
   * @param options - Fetch options
   * @param timeout - Timeout in ms (default: 30000)
   */
  private async fetchWithTimeout(
    url: string,
    options: RequestInit,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<Response> {
    return fetch(url, {
      ...options,
      signal: AbortSignal.timeout(timeout)
    })
  }

  // Method to test and update API base URL if needed (development only)
  async validateAndUpdateApiUrl(): Promise<boolean> {
    // In production, always use the configured URL
    if (import.meta.env.VITE_API_BASE_URL) {
      return true
    }

    // Local development port detection
    const testPorts = [3001, 3000]

    for (const port of testPorts) {
      try {
        const testUrl = `http://localhost:${port}/api/health`
        const response = await fetch(testUrl, {
          method: 'GET',
          signal: AbortSignal.timeout(2000)
        })

        if (response.ok) {
          const contentType = response.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            this.baseUrl = `http://localhost:${port}/api`
            return true
          }
        }
      } catch (error) {
        continue
      }
    }

    return false
  }

  /**
   * Activate a new QR code association
   */
  async activateQR(request: ActivateQRRequest): Promise<ApiResponse<QRCodeAssociation>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/activate-qr`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(request)
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to activate QR code'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to activate QR code'
      }
    }
  }

  /**
   * Lightweight check if a QR/Object exists (HEAD request - no payload)
   * Use this instead of getQRAssociation when you only need to check existence
   */
  async checkQRExists(qrId: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/mobile/qr/${qrId}/exists`, {
        method: 'HEAD',
        headers: this.getAuthHeaders()
      })
      return response.ok
    } catch {
      return false
    }
  }

  /**
   * Get QR code association and its memories (with 30s cache + in-flight deduplication)
   */
  async getQRAssociation(qrId: string): Promise<ApiResponse<{
    association: QRCodeAssociation
    memories: Memory[]
    userRole?: string
    isSharedAccess?: boolean
    shareCount?: number
    hasMultipleEditors?: boolean
    shareRecipient?: {
      email: string
      status: string
      acceptedAt: string | null
    }
  }>> {
    const cacheKey = `qr:${qrId}`
    const inFlightKey = `getQR:${qrId}`

    // Check cache first
    const cached = this.getCached<{ association: QRCodeAssociation; memories: Memory[] }>(cacheKey)
    if (cached) {
      return { success: true, data: cached }
    }

    // Check for in-flight request for the same QR ID (deduplication)
    const inFlight = this.inFlightRequests.get(inFlightKey)
    if (inFlight) {
      return inFlight
    }

    // Create and store the request promise
    const requestPromise = this._fetchQRAssociation(qrId, cacheKey)
    this.inFlightRequests.set(inFlightKey, requestPromise)

    try {
      return await requestPromise
    } finally {
      // Clean up in-flight tracking
      this.inFlightRequests.delete(inFlightKey)
    }
  }

  /**
   * Internal fetch implementation for getQRAssociation
   */
  private async _fetchQRAssociation(
    qrId: string,
    cacheKey: string
  ): Promise<ApiResponse<any>> {
    try {
      // Auto-detect API server if first call fails
      let response;
      let fullUrl = `${this.baseUrl}/mobile/qr/${qrId}`;

      try {
        response = await fetch(fullUrl, {
          headers: this.getAuthHeaders()
        });

        // If we get HTML instead of JSON, try to find the correct API server
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          await this.validateAndUpdateApiUrl();
          fullUrl = `${this.baseUrl}/mobile/qr/${qrId}`;
          response = await fetch(fullUrl, {
            headers: this.getAuthHeaders()
          });
        }
      } catch (error) {
        await this.validateAndUpdateApiUrl();
        fullUrl = `${this.baseUrl}/mobile/qr/${qrId}`;
        response = await fetch(fullUrl, {
          headers: this.getAuthHeaders()
        });
      }

      let result;
      const responseText = await response.text();

      try {
        result = JSON.parse(responseText);
      } catch (parseError) {
        return {
          success: false,
          error: `Invalid JSON response: ${parseError instanceof Error ? parseError.message : 'Parse failed'}`
        }
      }

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'QR association not found',
          // Include data for MEMRYBOX_LOCKED responses (objectName, objectPhoto, etc.)
          data: result.data
        }
      }

      // Cache successful response
      this.setCache(cacheKey, result.data)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch QR association'
      }
    }
  }

  /**
   * Delete a QR/Object association (MemryBox)
   */
  async deleteQRAssociation(qrId: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to delete MemryBox'
        }
      }

      // Clear from cache
      this.invalidateCache(`qr:${qrId}`)

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete MemryBox'
      }
    }
  }

  /**
   * Update a QR/Object association (rename, etc.)
   */
  async updateQRAssociation(qrId: string, updates: { userObjectName?: string }): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(updates)
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to update MemryBox'
        }
      }

      // Clear from cache so next fetch gets updated data
      this.invalidateCache(`qr:${qrId}`)

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update MemryBox'
      }
    }
  }

  // ============================================
  // FAVORITES & TAGS API METHODS
  // ============================================

  /**
   * Toggle favorite status for a MemryBox
   */
  async toggleFavorite(qrId: string): Promise<ApiResponse<{ isFavorited: boolean }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/favorite`, {
        method: 'PATCH',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to toggle favorite'
        }
      }

      // Clear cache so next fetch gets updated data
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: { isFavorited: result.isFavorited }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to toggle favorite'
      }
    }
  }

  /**
   * Update tags for a MemryBox
   */
  async updateTags(qrId: string, tags: Tag[]): Promise<ApiResponse<{ tags: Tag[] }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/tags`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ tags })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to update tags'
        }
      }

      // Clear cache so next fetch gets updated data
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: { tags: result.tags }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update tags'
      }
    }
  }

  /**
   * Change the visibility mode of a MemryBox (Private/Public/Social)
   */
  async changeMemryBoxVisibility(
    qrId: string,
    visibilityMode: 'private' | 'public' | 'social'
  ): Promise<ApiResponse<{ qrId: string; visibilityMode: string }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/visibility`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ visibilityMode })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to update visibility mode'
        }
      }

      // Clear cache so next fetch gets updated data
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update visibility mode'
      }
    }
  }

  /**
   * Get all unique tags used by the current user (for autocomplete/suggestions)
   */
  async getUserTags(): Promise<ApiResponse<Tag[]>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/tags`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get user tags'
        }
      }

      return {
        success: true,
        data: result.data || []
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get user tags'
      }
    }
  }

  /**
   * Get all unique tags with usage counts (for tag management)
   */
  async getUserTagsWithCounts(): Promise<ApiResponse<Array<{ emoji: string; label: string; usageCount: number }>>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/tags?include_counts=true`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get user tags with counts'
        }
      }

      return {
        success: true,
        data: result.data || []
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get user tags with counts'
      }
    }
  }

  /**
   * Delete a tag globally (remove from all MemryBoxes)
   */
  async deleteTagGlobally(emoji: string, label: string): Promise<ApiResponse<{ deleted: boolean; affectedCount: number }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/tags`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ emoji, label })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to delete tag'
        }
      }

      return {
        success: true,
        data: { deleted: result.deleted, affectedCount: result.affectedCount }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete tag'
      }
    }
  }

  /**
   * Rename a tag globally (update on all MemryBoxes)
   */
  async renameTagGlobally(emoji: string, oldLabel: string, newLabel: string): Promise<ApiResponse<{ renamed: boolean; affectedCount: number }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/tags`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ emoji, oldLabel, newLabel })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to rename tag'
        }
      }

      return {
        success: true,
        data: { renamed: result.renamed, affectedCount: result.affectedCount }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to rename tag'
      }
    }
  }

  /**
   * Get unique recipients for filter modal (people user has shared with)
   */
  async getRecipients(): Promise<ApiResponse<RecipientInfo[]>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/recipients`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get recipients'
        }
      }

      return {
        success: true,
        data: result.data || []
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get recipients'
      }
    }
  }

  /**
   * Get user's tags and favorites for all MemryBoxes they have access to
   * Returns a map of qrId -> { tags: Tag[], isFavorited: boolean }
   */
  async getMemryBoxMeta(): Promise<ApiResponse<Record<string, { tags: Tag[], isFavorited: boolean }>>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memrybox-meta`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get memrybox metadata'
        }
      }

      return {
        success: true,
        data: result.meta || {}
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get memrybox metadata'
      }
    }
  }

  /**
   * Get storage usage for a MemryBox (cached for 5 minutes)
   * Storage rarely changes between page visits, so longer cache is appropriate
   */
  async getStorageUsage(qrId: string): Promise<ApiResponse<{
    used: number
    quota: number
    available: number
    percentUsed: number
    usedFormatted: string
    quotaFormatted: string
    availableFormatted: string
  }>> {
    const cacheKey = `storage:${qrId}`
    const STORAGE_CACHE_TTL = 300000 // 5 minutes

    // Check cache first
    const cached = this.getCached<{
      used: number
      quota: number
      available: number
      percentUsed: number
      usedFormatted: string
      quotaFormatted: string
      availableFormatted: string
    }>(cacheKey, STORAGE_CACHE_TTL)
    if (cached) {
      return { success: true, data: cached }
    }

    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/storage`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get storage usage'
        }
      }

      // Only cache if storage is non-zero (0 might mean server needs to recalculate)
      if (result.data?.used > 0) {
        this.setCache(cacheKey, result.data)
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get storage usage'
      }
    }
  }

  /**
   * Rename a MemryBox
   */
  async renameMemryBox(qrId: string, newName: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ userObjectName: newName })
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to rename MemryBox'
        }
      }

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to rename MemryBox'
      }
    }
  }

  /**
   * Delete a MemryBox and all its contents
   */
  async deleteMemryBox(qrId: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to delete MemryBox'
        }
      }

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete MemryBox'
      }
    }
  }

  /**
   * Upload a new memory file
   */
  async uploadMemory(request: UploadMemoryRequest): Promise<ApiResponse<UploadResult>> {
    try {
      // Create FormData for file upload
      const formData = new FormData()
      formData.append('file', request.file)
      if (request.name) {
        formData.append('name', request.name)
      }
      if (request.metadata?.description) {
        formData.append('description', request.metadata.description)
      }

      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${request.qrId}/memory`, {
        method: 'POST',
        headers: this.getAuthHeadersForFormData(),
        body: formData
      })

      const result = await response.json()

      if (!response.ok) {
        // Log API error response (Dec 2025)
        logger.logApiError('uploadMemory', result.error || 'Failed to upload memory', {
          qrId: request.qrId,
          fileName: request.file.name,
          fileSize: request.file.size,
          httpStatus: response.status
        })
        return {
          success: false,
          error: result.error || 'Failed to upload memory'
        }
      }

      // Invalidate cache for this QR after upload
      this.invalidateCache(`qr:${request.qrId}`)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      // Log network/exception error (Dec 2025)
      logger.logApiError('uploadMemory', error instanceof Error ? error : 'Network error', {
        qrId: request.qrId,
        fileName: request.file.name,
        fileSize: request.file.size,
        errorType: 'exception'
      })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to upload memory'
      }
    }
  }

  /**
   * Upload a memory file with optional audio attachment and name
   * Used for photo + voice note uploads
   */
  async uploadMemoryWithAudio(request: UploadMemoryRequest & { audioFile?: File; name?: string }): Promise<ApiResponse<UploadResult>> {
    try {
      // Create FormData for file upload
      const formData = new FormData()
      formData.append('file', request.file)
      if (request.metadata?.description) {
        formData.append('description', request.metadata.description)
      }
      // Append audio file if present
      if (request.audioFile) {
        formData.append('audioFile', request.audioFile)
      }
      // Append memory name if present
      if (request.name) {
        formData.append('name', request.name)
      }

      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${request.qrId}/memory`, {
        method: 'POST',
        headers: this.getAuthHeadersForFormData(),
        body: formData
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to upload memory'
        }
      }

      // Invalidate cache for this QR after upload
      this.invalidateCache(`qr:${request.qrId}`)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to upload memory'
      }
    }
  }

  /**
   * Attach audio to an existing memory (photo/video)
   * @param memoryId The memory ID
   * @param audioFile The audio file to attach
   * @param qrId Optional - the MemryBox ID to invalidate cache for
   */
  async attachAudioToMemory(memoryId: string, audioFile: File, qrId?: string): Promise<ApiResponse<any>> {
    try {
      const formData = new FormData()
      formData.append('audioFile', audioFile)

      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${memoryId}/audio`, {
        method: 'PATCH',
        headers: this.getAuthHeadersForFormData(),
        body: formData
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to attach audio'
        }
      }

      // Invalidate cache for this MemryBox so next fetch gets fresh data
      if (qrId) {
        this.invalidateCache(`qr:${qrId}`)
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to attach audio'
      }
    }
  }

  /**
   * Delete audio attachment from a memory
   * @param memoryId The memory ID
   * @param qrId Optional - the MemryBox ID to invalidate cache for
   */
  async deleteAudioAttachment(memoryId: string, qrId?: string): Promise<ApiResponse<any>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${memoryId}/audio`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to delete audio attachment'
        }
      }

      // Invalidate cache for this MemryBox so next fetch gets fresh data
      if (qrId) {
        this.invalidateCache(`qr:${qrId}`)
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete audio attachment'
      }
    }
  }

  // ============================================
  // Comments API
  // ============================================

  /**
   * Get comments for a memory
   * @param memoryId The memory ID
   */
  async getComments(memoryId: string): Promise<ApiResponse<{ comments: any[]; count: number; userRole: string }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${memoryId}/comments`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get comments'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get comments'
      }
    }
  }

  /**
   * Add a text comment to a memory
   * @param memoryId The memory ID
   * @param content The comment text
   */
  async addTextComment(memoryId: string, content: string): Promise<ApiResponse<{ comment: any }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${memoryId}/comments`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ type: 'text', content })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to add comment'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add comment'
      }
    }
  }

  /**
   * Add a voice comment to a memory
   * @param memoryId The memory ID
   * @param audioFile The audio file
   */
  async addVoiceComment(memoryId: string, audioFile: File): Promise<ApiResponse<{ comment: any }>> {
    try {
      const formData = new FormData()
      formData.append('audio', audioFile)

      const headers = this.getAuthHeaders()
      // Remove Content-Type for FormData - browser will set it with boundary
      delete (headers as Record<string, string>)['Content-Type']

      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${memoryId}/comments/voice`, {
        method: 'POST',
        headers,
        body: formData
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to add voice comment'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add voice comment'
      }
    }
  }

  /**
   * Delete a comment
   * @param commentId The comment ID
   */
  async deleteComment(commentId: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/comments/${commentId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to delete comment'
        }
      }

      return {
        success: true
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete comment'
      }
    }
  }

  /**
   * Edit a text comment
   * @param commentId The comment ID
   * @param content The new text content
   */
  async editComment(commentId: string, content: string): Promise<ApiResponse<{ comment: Comment }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/comments/${commentId}`, {
        method: 'PUT',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ content })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to edit comment'
        }
      }

      return {
        success: true,
        data: { comment: result.comment }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to edit comment'
      }
    }
  }

  /**
   * Download voice comment audio as blob
   * @param commentId The comment ID
   */
  async downloadCommentAudio(commentId: string): Promise<ApiResponse<Blob>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/comments/${commentId}/audio`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          error: result.error || 'Failed to download audio'
        }
      }

      const blob = await response.blob()
      return {
        success: true,
        data: blob
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to download audio'
      }
    }
  }

  // ============================================
  // Welcome Message API
  // ============================================

  /**
   * Upload welcome audio message for a MemryBox (owner only)
   * @param qrId The MemryBox ID
   * @param audioFile The audio file
   * @param duration Optional duration in seconds
   */
  async uploadWelcomeMessage(qrId: string, audioFile: File, duration?: number): Promise<ApiResponse<{
    storageId: string;
    fileName: string;
    fileSize: number;
    duration: number | null;
  }>> {
    try {
      const formData = new FormData()
      formData.append('audio', audioFile)
      if (duration !== undefined) {
        formData.append('duration', String(Math.round(duration)))
      }

      const headers = this.getAuthHeaders()
      // Remove Content-Type for FormData - browser will set it with boundary
      delete (headers as Record<string, string>)['Content-Type']

      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/welcome-message`, {
        method: 'POST',
        headers,
        body: formData
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to upload welcome message'
        }
      }

      // Invalidate cache so next fetch gets updated welcomeAudio
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to upload welcome message'
      }
    }
  }

  /**
   * Download welcome message audio as blob
   * @param qrId The MemryBox ID
   */
  async downloadWelcomeMessage(qrId: string): Promise<ApiResponse<Blob>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/welcome-message/audio`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          error: result.error || 'Failed to download welcome message'
        }
      }

      const blob = await response.blob()
      return {
        success: true,
        data: blob
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to download welcome message'
      }
    }
  }

  /**
   * Delete welcome message (owner only)
   * @param qrId The MemryBox ID
   */
  async deleteWelcomeMessage(qrId: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/welcome-message`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to delete welcome message'
        }
      }

      // Invalidate cache so next fetch reflects the deleted welcomeAudio
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete welcome message'
      }
    }
  }

  // ============================================
  // Gallery Narration Methods
  // ============================================

  /**
   * Upload gallery narration with navigation timeline
   * @param qrId The MemryBox ID
   * @param audioFile The narration audio file
   * @param duration Duration in seconds
   * @param navigationTimeline Array of navigation events
   */
  async uploadNarration(
    qrId: string,
    audioFile: File,
    duration: number,
    navigationTimeline: Array<{ timestamp: number; slideIndex: number }>
  ): Promise<ApiResponse<{
    id: number;
    storageId: string;
    fileName: string;
    fileSize: number;
    duration: number;
    mimeType: string;
    navigationTimeline: Array<{ timestamp: number; slideIndex: number }>;
    createdBy: string;
    createdAt: string;
  }>> {
    console.log('🌐 [API] uploadNarration - Uploading narration to server')
    console.log('   QR ID:', qrId)
    console.log('   Audio file:', audioFile.name, 'Type:', audioFile.type, `Size: ${(audioFile.size / 1024 / 1024).toFixed(2)} MB`)
    console.log('   Duration:', duration, 'seconds')
    console.log('   Timeline events:', navigationTimeline.length)

    try {
      const formData = new FormData()
      formData.append('audio', audioFile)
      formData.append('duration', String(Math.round(duration)))
      formData.append('navigationTimeline', JSON.stringify(navigationTimeline))
      console.log('📦 [API] FormData prepared, sending POST request...')

      const headers = this.getAuthHeaders()
      // Remove Content-Type for FormData - browser will set it with boundary
      delete (headers as Record<string, string>)['Content-Type']

      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/narration`, {
        method: 'POST',
        headers,
        body: formData
      })

      const result = await response.json()

      if (!response.ok) {
        console.error('❌ [API] uploadNarration - Server error:', response.status, result.error)
        return {
          success: false,
          error: result.error || 'Failed to upload narration'
        }
      }

      console.log('✅ [API] uploadNarration - Upload successful!')
      console.log('   Server response:', result.data)

      // Invalidate cache so next fetch gets updated narration
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      console.error('❌ [API] uploadNarration - Request failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to upload narration'
      }
    }
  }

  /**
   * Get gallery narration metadata
   * @param qrId The MemryBox ID
   */
  async getNarration(qrId: string): Promise<ApiResponse<GalleryNarration>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/narration`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          error: result.error || 'Failed to get narration'
        }
      }

      const result = await response.json()

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get narration'
      }
    }
  }

  /**
   * Download gallery narration audio as blob
   * @param qrId The MemryBox ID
   */
  async downloadNarration(qrId: string): Promise<ApiResponse<Blob>> {
    console.log('🌐 [API] downloadNarration - Downloading narration audio for qrId:', qrId)

    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/narration/audio`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        console.error('❌ [API] downloadNarration - Server error:', response.status, result.error)
        return {
          success: false,
          error: result.error || 'Failed to download narration'
        }
      }

      const blob = await response.blob()
      console.log('✅ [API] downloadNarration - Audio blob downloaded')
      console.log('   Blob size:', `${(blob.size / 1024 / 1024).toFixed(2)} MB`)
      console.log('   Blob type:', blob.type)

      return {
        success: true,
        data: blob
      }
    } catch (error) {
      console.error('❌ [API] downloadNarration - Request failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to download narration'
      }
    }
  }

  /**
   * Delete gallery narration (owner only)
   * @param qrId The MemryBox ID
   */
  async deleteNarration(qrId: string): Promise<ApiResponse<void>> {
    console.log('🌐 [API] deleteNarration - Deleting narration for qrId:', qrId)

    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/narration`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        console.error('❌ [API] deleteNarration - Server error:', response.status, result.error)
        return {
          success: false,
          error: result.error || 'Failed to delete narration'
        }
      }

      console.log('✅ [API] deleteNarration - Narration deleted successfully')

      // Invalidate cache so next fetch reflects the deleted narration
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true
      }
    } catch (error) {
      console.error('❌ [API] deleteNarration - Request failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete narration'
      }
    }
  }

  /**
   * Publish gallery narration (owner only)
   * Makes the draft narration live for all viewers
   * @param qrId The MemryBox ID
   */
  async publishNarration(qrId: string): Promise<ApiResponse<{ published: boolean }>> {
    console.log('🌐 [API] publishNarration - Publishing narration for qrId:', qrId)

    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/narration/publish`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        console.error('❌ [API] publishNarration - Server error:', response.status, result.error)
        return {
          success: false,
          error: result.error || 'Failed to publish narration'
        }
      }

      console.log('✅ [API] publishNarration - Narration published successfully')

      // Invalidate cache so next fetch reflects the published state
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: { published: true }
      }
    } catch (error) {
      console.error('❌ [API] publishNarration - Request failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to publish narration'
      }
    }
  }

  /**
   * Unpublish a Gallery (take offline)
   * @param qrId The MemryBox QR ID
   */
  async unpublishGallery(qrId: string): Promise<ApiResponse<{ message: string }>> {
    console.log('🌐 [API] unpublishGallery - Unpublishing Gallery for qrId:', qrId)

    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/gallery/unpublish`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        console.error('❌ [API] unpublishGallery - Server error:', response.status, result.error)
        return {
          success: false,
          error: result.error || 'Failed to unpublish Gallery'
        }
      }

      console.log('✅ [API] unpublishGallery - Gallery unpublished successfully')

      // Invalidate cache so next fetch reflects the unpublished state
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: { message: result.message }
      }
    } catch (error) {
      console.error('❌ [API] unpublishGallery - Request failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to unpublish Gallery'
      }
    }
  }

  /**
   * Enter edit mode for a published Gallery (creates draft copy)
   * @param qrId The MemryBox QR ID
   */
  async enterGalleryEditMode(qrId: string): Promise<ApiResponse<{ draft: any; message: string }>> {
    console.log('🌐 [API] enterGalleryEditMode - Entering edit mode for qrId:', qrId)

    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/gallery/edit`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        console.error('❌ [API] enterGalleryEditMode - Server error:', response.status, result.error)
        return {
          success: false,
          error: result.error || 'Failed to enter edit mode'
        }
      }

      console.log('✅ [API] enterGalleryEditMode - Edit mode entered successfully')

      // Invalidate cache so next fetch reflects the draft state
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: { draft: result.draft, message: result.message }
      }
    } catch (error) {
      console.error('❌ [API] enterGalleryEditMode - Request failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to enter edit mode'
      }
    }
  }

  /**
   * Update memory name
   * @param memoryId The memory ID
   * @param name The new name (or null to clear)
   * @param qrId Optional - the MemryBox ID to invalidate cache for
   */
  async updateMemoryName(memoryId: string, name: string | null, qrId?: string): Promise<ApiResponse<any>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${memoryId}/name`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ name })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to update memory name'
        }
      }

      // Invalidate cache for this MemryBox so next fetch gets fresh data
      if (qrId) {
        this.invalidateCache(`qr:${qrId}`)
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update memory name'
      }
    }
  }

  /**
   * Update text memory content
   * @param memoryId The memory ID to update
   * @param content The new text content
   * @param qrId Optional - the MemryBox ID to invalidate cache for
   */
  async updateTextMemory(memoryId: string, content: string, qrId?: string): Promise<ApiResponse<any>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${memoryId}/text`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ content })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to update text content'
        }
      }

      // Invalidate cache for this MemryBox so next fetch gets fresh data
      if (qrId) {
        this.invalidateCache(`qr:${qrId}`)
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update text content'
      }
    }
  }

  /**
   * Delete a memory
   * @param memoryId The memory ID to delete
   * @param qrId Optional - the MemryBox ID to invalidate cache for
   */
  async deleteMemory(memoryId: string, qrId?: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${memoryId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to delete memory'
        }
      }

      // Invalidate cache for this MemryBox so next fetch gets fresh data
      if (qrId) {
        this.invalidateCache(`qr:${qrId}`)
      }

      return {
        success: true
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete memory'
      }
    }
  }

  /**
   * Reorder memories for slideshow feature (Gallery mode only)
   * Only owners of Gallery MemryBoxes can reorder memories
   */
  async reorderMemories(
    qrId: string,
    memoryOrders: { memoryId: string; position: number }[]
  ): Promise<ApiResponse<{ qrId: string; updatedCount: number }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/memories/reorder`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ memoryOrders })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to reorder memories'
        }
      }

      // Invalidate cache for this MemryBox so next fetch gets fresh order
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to reorder memories'
      }
    }
  }

  /**
   * Download authenticated media blob for local playback
   * Used for video, audio, and any content requiring auth headers
   */
  async downloadMediaBlob(blobId: string): Promise<ApiResponse<Blob>> {
    try {

      if (!this.userAddress) {
        return {
          success: false,
          error: 'User not authenticated - please log in'
        }
      }

      // Auto-detect API server if first call fails
      let response;
      let fullUrl = `${this.baseUrl}/mobile/download/${blobId}`;

      const headers = this.getAuthHeadersForFormData();


      try {
        response = await fetch(fullUrl, { headers });

        // If we get HTML instead of video data, try to find the correct API server
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          await this.validateAndUpdateApiUrl();
          fullUrl = `${this.baseUrl}/mobile/download/${blobId}`;
          response = await fetch(fullUrl, { headers });
        }
      } catch (error) {
        await this.validateAndUpdateApiUrl();
        fullUrl = `${this.baseUrl}/mobile/download/${blobId}`;
        response = await fetch(fullUrl, { headers });
      }


      if (!response.ok) {
        return {
          success: false,
          error: `Video download failed: ${response.status} ${response.statusText}`
        }
      }

      const videoBlob = await response.blob()

      return {
        success: true,
        data: videoBlob
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to download video'
      }
    }
  }

  /**
   * Get memory download URL
   */
  async getMemoryUrl(_memoryId: string): Promise<ApiResponse<string>> {
    try {
      // Mock implementation - replace with actual API call
      // This should integrate with your retrieveMemory function
      // const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/memory/${_memoryId}`)

      return {
        success: false,
        error: 'Memory retrieval not implemented yet'
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get memory URL'
      }
    }
  }

  /**
   * Validate QR code access
   */
  async validateQRAccess(qrId: string, qrCode: string): Promise<ApiResponse<boolean>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/validate-qr`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ qrId, qrCode })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to validate QR access'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to validate QR access'
      }
    }
  }

  /**
   * Process a single image: remove background and analyze quality
   * Used during photo capture to show user the cleaned image before registration
   */
  async processImage(imageBase64: string, skipBgRemoval?: boolean): Promise<ApiResponse<{
    original: string;
    cleaned: string;
    bgRemovalEnabled: boolean;
    bgRemovalApplied: boolean;
    processingTimeMs: number;
    quality: {
      estimatedSizeKB: number;
      warnings: string[];
      suggestions: string[];
      isAcceptable: boolean;
    };
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/object/process-image`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          image: imageBase64,
          skipBgRemoval
        })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to process image'
        }
      }

      return {
        success: true,
        data: result
      }
    } catch (error) {
      console.error('❌ processImage error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to process image'
      }
    }
  }

  /**
   * Register an object trigger for a new MemryBox
   * This handles the complete flow: upload to GCS, register with Vision API, create MemryBox
   * Note: The backend /register-complete endpoint creates the MemryBox record directly,
   * so no separate activation call is needed.
   */
  async registerObjectTrigger(request: RegisterObjectRequest & { cleanedImages?: string[] }): Promise<ApiResponse<RegisterObjectResponse>> {
    try {

      // Register with Vision API (uploads to GCS, indexes, and creates MemryBox in DB)
      const registerResponse = await this.fetchWithTimeout(`${this.baseUrl}/object/register-complete`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          objectId: request.objectId,
          objectName: request.objectName,
          description: request.description,
          referenceImages: request.referenceImages,
          cleanedImages: request.cleanedImages,  // Pre-processed BG-removed images
          category: request.category || 'general-v1',
          visibilityMode: request.visibilityMode || 'social'
        })
      })

      const registerResult = await registerResponse.json()

      if (!registerResponse.ok) {
        console.error('❌ [REGISTER] Object registration failed:', registerResult)
        return {
          success: false,
          error: registerResult.error || 'Failed to register object'
        }
      }


      // Note: /register-complete already creates the MemryBox record in the database,
      // so we don't need to call /activate-qr separately (that would cause "already activated" error)

      const response = {
        success: true,
        data: {
          success: true,
          objectId: request.objectId,
          productPath: registerResult.productPath,
          memryBoxId: request.objectId,
          objectPhoto: registerResult.objectPhoto,  // Thumbnail URL from GCS
          objectName: registerResult.objectName || request.objectName  // Display name
        }
      }
      return response
    } catch (error) {
      console.error('❌ registerObjectTrigger error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to register object trigger'
      }
    }
  }

  /**
   * Re-register an existing object with new reference images
   * Used when object detection consistently fails and user needs to take new photos.
   * This replaces the old reference images and resets verification status.
   */
  async reregisterObject(request: {
    objectId: string;
    referenceImages: string[];
    cleanedImages?: string[];
    skipBgRemoval?: boolean;
  }): Promise<ApiResponse<RegisterObjectResponse & { verificationReset?: boolean }>> {
    try {

      const response = await this.fetchWithTimeout(`${this.baseUrl}/object/reregister`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(request)
      })

      const result = await response.json()

      if (!response.ok) {
        console.error(`❌ [REREGISTER] Failed: ${result.error}`)
        return {
          success: false,
          error: result.error || 'Re-registration failed'
        }
      }

      return {
        success: true,
        data: result
      }
    } catch (error) {
      console.error('❌ reregisterObject error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to re-register object'
      }
    }
  }

  /**
   * Check if an object is actually indexed in Vision API
   * Uses ProductSet's indexTime compared to product creation time
   */
  async checkIndexStatus(objectId: string): Promise<ApiResponse<{
    indexed: boolean;
    productExists: boolean;
    productName?: string;
    indexTime?: string;
    productCreatedAt?: string;
    minutesSinceCreation?: number;
    reindexTriggered?: boolean;
    message: string;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/object/status/${objectId}`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to check index status'
        }
      }

      return {
        success: true,
        data: result
      }
    } catch (error) {
      console.error('❌ checkIndexStatus error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to check index status'
      }
    }
  }

  /**
   * Find a MemryBox associated with a scanned object
   * Used by ObjectRouterScreen to determine if object is ingested and has memories
   */
  async findMemryBoxByObject(objectId: string): Promise<ApiResponse<{
    qrId: string;
    objectName: string;
    createdAt: string;
    hasMemryBox: boolean;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/object/find-memrybox/${objectId}`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        // 404 means object not ingested yet - not an error, just no mapping
        if (response.status === 404) {
          return {
            success: false,
            error: 'Object not ingested'
          }
        }
        return {
          success: false,
          error: result.error || 'Object lookup failed'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Object lookup failed'
      }
    }
  }

  // ============================================
  // TEST SCAN VERIFICATION
  // ============================================

  /**
   * Verify test scan - records that owner successfully scanned their MemryBox
   * Required before sharing object-triggered MemryBoxes
   */
  async verifyTestScan(
    qrId: string,
    confidence: number,
    objectId: string
  ): Promise<ApiResponse<{
    testVerifiedAt: string;
    confidence: number;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/verify-test-scan`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ confidence, objectId })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || result.message || 'Test verification failed'
        }
      }

      // Invalidate cache so gallery loads fresh data with testVerifiedAt
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Test verification failed'
      }
    }
  }

  /**
   * Report scan failure to MemryBox owner
   * Called by recipients when they have trouble scanning a shared object
   */
  async reportScanFailure(qrId: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/report-scan-failure`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || result.message || 'Failed to report scan failure'
        }
      }

      return {
        success: true,
        data: undefined
      }
    } catch (error) {
      console.error('❌ reportScanFailure error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to report scan failure'
      }
    }
  }

  // ============================================
  // SHARING API METHODS
  // ============================================

  /**
   * Create a share invitation for a MemryBox
   * Role can be 'viewer' (read-only) or 'editor' (can add/edit/delete own memories)
   */
  async createShare(
    qrId: string,
    email: string,
    role: 'viewer' | 'editor' = 'viewer',
    giftFromName?: string,
    giftMessage?: string
  ): Promise<ApiResponse<{
    share: any;
    inviteToken: string;
    inviteUrl: string;
    memryBoxName: string;
    emailSent: boolean;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/share`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ email, role, giftFromName, giftMessage })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to create share'
        }
      }

      // Invalidate cache so gallery shows updated share status
      this.invalidateCache(`qr:${qrId}`)

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create share'
      }
    }
  }

  /**
   * Get all shares for a MemryBox
   */
  async getShares(qrId: string): Promise<ApiResponse<{
    shares: any[];
    owner: { address: string; role: string };
    memryBoxName: string;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/shares`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get shares'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get shares'
      }
    }
  }

  /**
   * Update a share - role changes no longer supported (kept for backwards compat)
   * @deprecated Role is always viewer now
   */
  async updateShareRole(shareId: string, role: 'viewer' = 'viewer'): Promise<ApiResponse<any>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/share/${shareId}`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ role })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to update share'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update share'
      }
    }
  }

  /**
   * Revoke/delete a share
   */
  async revokeShare(shareId: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/share/${shareId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to revoke share'
        }
      }

      // Invalidate all cache since we don't know which qrId this share belongs to
      this.invalidateCache()

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to revoke share'
      }
    }
  }

  /**
   * Leave/forget a shared MemryBox (for recipients)
   */
  async leaveShare(shareId: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/share/${shareId}/leave`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to leave share'
        }
      }

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to leave share'
      }
    }
  }

  /**
   * Enable scan bypass for a share (allows recipient access without scanning)
   * @param shareId - The share ID
   * @param hours - Duration in hours (default 24)
   */
  async enableScanBypass(shareId: string, hours: number = 24): Promise<ApiResponse<{ bypassUntil: string }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/share/${shareId}/enable-bypass`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ hours })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to enable scan bypass'
        }
      }

      return {
        success: true,
        data: { bypassUntil: result.bypassUntil }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to enable scan bypass'
      }
    }
  }

  /**
   * Disable scan bypass for a share (reverts to requiring scan)
   * @param shareId - The share ID
   */
  async disableScanBypass(shareId: string): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/share/${shareId}/enable-bypass`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to disable scan bypass'
        }
      }

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to disable scan bypass'
      }
    }
  }

  /**
   * Record a failed scan attempt (used for auto-notification to owner)
   * @param qrId - The MemryBox ID
   * @param reason - Reason for failure
   */
  async recordFailedScan(qrId: string, reason: string = 'unknown'): Promise<ApiResponse<{ ownerNotified: boolean; failedScanCount: number }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/qr/${qrId}/record-failed-scan`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ reason })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to record failed scan'
        }
      }

      return {
        success: true,
        data: {
          ownerNotified: result.ownerNotified,
          failedScanCount: result.failedScanCount
        }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to record failed scan'
      }
    }
  }

  /**
   * Get MemryBoxes shared with the current user
   */
  async getSharedWithMe(): Promise<ApiResponse<any[]>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/shared-with-me`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get shared MemryBoxes'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get shared MemryBoxes'
      }
    }
  }

  /**
   * Get MemryBoxes the current user has shared with others (outgoing shares)
   */
  async getSharesSent(): Promise<ApiResponse<import('../types').SharesSentGroup[]>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/shares-sent`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get sent shares'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get sent shares'
      }
    }
  }

  /**
   * Get all user data (MemryBoxes, memories) from server
   * Used to sync localStorage with server on app load
   */
  async getUserData(): Promise<ApiResponse<{
    activeQRAssociations: any[];
    totalMemories: number;
    userAddress: string;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/user-data`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get user data'
        }
      }

      return {
        success: true,
        data: {
          activeQRAssociations: result.activeQRAssociations || [],
          totalMemories: result.totalMemories || 0,
          userAddress: result.userAddress
        }
      }
    } catch (error) {
      console.error('getUserData error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get user data'
      }
    }
  }

  /**
   * Get user preferences (hideWelcomeModal, hideUnlockSuccess, hideGalleryBanner, hasSeenGalleryTooltip, etc.)
   */
  async getUserPreferences(): Promise<ApiResponse<{ hideWelcomeModal?: boolean; hideUnlockSuccess?: boolean; hideGalleryBanner?: boolean; hasSeenGalleryTooltip?: boolean }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/user/preferences`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get user preferences'
        }
      }

      return {
        success: true,
        data: result.preferences || {}
      }
    } catch (error) {
      console.error('getUserPreferences error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get user preferences'
      }
    }
  }

  /**
   * Update user preferences
   */
  async updateUserPreferences(preferences: { hideWelcomeModal?: boolean; hideUnlockSuccess?: boolean; hideGalleryBanner?: boolean; hasSeenGalleryTooltip?: boolean }): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/user/preferences`, {
        method: 'PUT',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(preferences)
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to update user preferences'
        }
      }

      return { success: true }
    } catch (error) {
      console.error('updateUserPreferences error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update user preferences'
      }
    }
  }

  /**
   * Get user profile (address, email, displayName)
   */
  async getUserProfile(): Promise<ApiResponse<{
    address: string;
    email: string | null;
    displayName: string | null;
    createdAt: string | null;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/user/profile`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get user profile'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      console.error('getUserProfile error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get user profile'
      }
    }
  }

  /**
   * Update user profile (displayName)
   */
  async updateUserProfile(displayName: string): Promise<ApiResponse<{ displayName: string }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/user/profile`, {
        method: 'PUT',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ displayName })
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to update profile'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      console.error('updateUserProfile error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update profile'
      }
    }
  }

  /**
   * Verify app access password (server-side verification)
   */
  async verifyPassword(password: string): Promise<ApiResponse<{ valid: boolean }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/auth/verify-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ password })
      })
      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Password verification failed'
        }
      }

      return {
        success: true,
        data: { valid: result.valid }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to verify password'
      }
    }
  }

  /**
   * Validate an invite token
   */
  async validateInvite(token: string): Promise<ApiResponse<{
    valid: boolean;
    email: string;
    role: string;
    memryBoxName: string;
    ownerName: string;
    expiresAt: string;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/invite/${token}`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })
      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Invalid invite'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to validate invite'
      }
    }
  }

  /**
   * Accept an invite token
   */
  async acceptInvite(token: string): Promise<ApiResponse<{
    share: any;
    qrId: string;
    memryBoxName: string;
    role: string;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/invite/${token}`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to accept invite'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to accept invite'
      }
    }
  }

  // ============================================
  // Unlock Management (24-hour access window)
  // ============================================

  /**
   * Record an unlock for a MemryBox after successful object scan
   * Opens the box for 24 hours
   *
   * SEALING: When a non-owner first opens, isFirstOpen=true and the box is sealed forever
   */
  async unlockMemryBox(qrId: string): Promise<ApiResponse<{
    qrId: string;
    unlockedAt: string;
    expiresAt: string;
    association: {
      objectName: string;
      objectPhoto?: string;
      triggerType?: string;
      // Gift fields
      giftMessage?: string;
      giftFromName?: string;
      isSealed?: boolean;
      sealedAt?: string;
      openedAt?: string;
    };
    userRole: string;
    isSharedAccess: boolean;
    isFirstOpen?: boolean; // True when this scan sealed the gift
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/unlock/${qrId}`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to unlock MemryBox'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to unlock MemryBox'
      }
    }
  }

  /**
   * Get all currently unlocked MemryBoxes for the user
   * Used to display "Open MemryBoxes" section on HomeScreen
   */
  async getUnlockedBoxes(): Promise<ApiResponse<{
    qrId: string;
    unlockedAt: string;
    expiresAt: string;
    remainingMs: number;
    objectName: string;
    objectPhoto?: string;
    triggerType?: string;
    memoryCount: number;
    userRole: string;
    isSharedAccess: boolean;
  }[]>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/unlocked-boxes`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get unlocked boxes'
        }
      }

      return {
        success: true,
        data: result.data || []
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get unlocked boxes'
      }
    }
  }

  /**
   * Check unlock status for a specific MemryBox
   */
  async getUnlockStatus(qrId: string): Promise<ApiResponse<{
    qrId: string;
    isUnlocked: boolean;
    unlockedAt?: string;
    expiresAt?: string;
    remainingMs?: number;
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/unlock/${qrId}/status`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get unlock status'
        }
      }

      return {
        success: true,
        data: result.data
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get unlock status'
      }
    }
  }

  // ============================================
  // NOTIFICATION API METHODS
  // ============================================

  /**
   * Get all undismissed notifications for the current user
   */
  async getNotifications(): Promise<ApiResponse<Notification[]>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/notifications`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to get notifications'
        }
      }

      return {
        success: true,
        data: result.data || []
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get notifications'
      }
    }
  }

  /**
   * Dismiss a single notification
   */
  async dismissNotification(notificationId: number): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/notifications/${notificationId}/dismiss`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to dismiss notification'
        }
      }

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to dismiss notification'
      }
    }
  }

  /**
   * Dismiss all notifications for the current user
   */
  async dismissAllNotifications(): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/mobile/notifications/dismiss-all`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          error: result.error || 'Failed to dismiss all notifications'
        }
      }

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to dismiss all notifications'
      }
    }
  }

  // ============================================================================
  // PAYMENT API METHODS (Stripe)
  // ============================================================================

  /**
   * Check if Stripe payments are available
   */
  async checkStripeStatus(): Promise<ApiResponse<{ available: boolean; price: number }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/stripe/status`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      return result
    } catch (error) {
      logger.error('Stripe status check failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to check Stripe status'
      }
    }
  }

  /**
   * Check if user has unused payments (with count for credits badge)
   * Also returns isFreeFirst flag if user has no MemryBoxes (first one is free)
   */
  async checkPayment(): Promise<ApiResponse<{ hasUnusedPurchase: boolean; unusedCredits: number; isFreeFirst?: boolean }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/payments/check`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      return result
    } catch (error) {
      logger.error('Payment check failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to check payment status'
      }
    }
  }

  /**
   * Get full credits info for profile screen (purchase history)
   */
  async getCreditsInfo(): Promise<ApiResponse<{ unusedCredits: number; purchaseHistory: Array<{ id: number; purchasedAt: string; amountCents: number; status: 'unused' | 'used'; usedAt: string | null }> }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/payments/credits`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      return result
    } catch (error) {
      logger.error('Get credits info failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get credits info'
      }
    }
  }

  /**
   * Create a Stripe checkout session
   * @param successUrl - URL to redirect to after successful payment
   * @param cancelUrl - URL to redirect to if payment is cancelled
   * @param quantity - Number of MemryBox credits to purchase (1-20, default 1)
   */
  async createCheckoutSession(successUrl?: string, cancelUrl?: string, quantity: number = 1): Promise<ApiResponse<{ sessionId: string; url: string }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/stripe/create-checkout-session`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ successUrl, cancelUrl, quantity })
      })

      const result = await response.json()
      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to create checkout session'
        }
      }

      return result
    } catch (error) {
      logger.error('Create checkout session failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create checkout session'
      }
    }
  }

  /**
   * Mark a payment as used (after successful MemryBox creation)
   */
  async markPaymentUsed(): Promise<ApiResponse<void>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/payments/mark-used`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to mark payment as used'
        }
      }

      return result
    } catch (error) {
      logger.error('Mark payment used failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to mark payment as used'
      }
    }
  }

  /**
   * Check payment status by session ID (for polling after redirect)
   */
  async checkPaymentStatus(sessionId: string): Promise<ApiResponse<{ status: 'pending' | 'completed' | 'unknown'; completedAt?: string }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/stripe/payment-status/${sessionId}`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      return result
    } catch (error) {
      logger.error('Payment status check failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to check payment status'
      }
    }
  }

  // ============================================================================
  // ADMIN API METHODS
  // ============================================================================

  /**
   * Check if current user is an admin
   */
  async checkAdminStatus(): Promise<ApiResponse<{ isAdmin: boolean; email: string }>> {
    try {
      const headers = this.getAuthHeaders()
      const response = await this.fetchWithTimeout(`${this.baseUrl}/admin/check`, { headers })
      const result = await response.json()
      return result
    } catch (error) {
      logger.error('Admin check failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to check admin status'
      }
    }
  }

  /**
   * Admin: Get detailed data summary
   */
  async getAdminDataSummary(): Promise<ApiResponse<{
    totalUsers: number
    totalMemryBoxes: number
    totalMemories: number
    users: Array<{
      userAddress: string
      email?: string
      qrCount: number
      memoryCount: number
      qrIds: string[]
    }>
    orphanedVectorCount: number
    testDataCount: number
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/admin/data-summary`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to fetch admin data'
        }
      }

      return result
    } catch (error) {
      logger.error('Admin data summary failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch admin data'
      }
    }
  }

  /**
   * Admin: Cleanup test data
   */
  async adminCleanupTestData(dryRun: boolean = true): Promise<ApiResponse<{
    dryRun: boolean
    message: string
    results: {
      pinecone: { deleted: number; errors: Array<{ id: string; error: string }> }
      visionApi: { deleted: number; errors: Array<{ id: string; error: string }> }
      gcs: { deleted: number; errors: Array<{ id: string; error: string }> }
      database: { deleted: number; errors: Array<{ id: string; error: string }> }
    }
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/admin/cleanup-test-data`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ dryRun })
      })

      const result = await response.json()
      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to cleanup test data'
        }
      }

      return result
    } catch (error) {
      logger.error('Admin cleanup test data failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cleanup test data'
      }
    }
  }

  /**
   * Admin: Cleanup orphaned vectors
   */
  async adminCleanupOrphaned(dryRun: boolean = true): Promise<ApiResponse<{
    dryRun: boolean
    message: string
    results: {
      orphanedVectors: { found: number; deleted: number; errors: string[] }
    }
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/admin/cleanup-orphaned`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ dryRun })
      })

      const result = await response.json()
      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to cleanup orphaned data'
        }
      }

      return result
    } catch (error) {
      logger.error('Admin cleanup orphaned failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cleanup orphaned data'
      }
    }
  }

  /**
   * Admin: Nuclear cleanup (wipe everything)
   */
  async adminNuclearCleanup(password: string, confirmPhrase: string): Promise<ApiResponse<{
    message: string
    results: {
      visionApi: { deleted: number; errors: string[] }
      pinecone: { deleted: number; errors: string[] }
      database: { deleted: number; errors: string[] }
    }
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/admin/nuclear-cleanup`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ password, confirmPhrase })
      })

      const result = await response.json()
      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to execute nuclear cleanup'
        }
      }

      return result
    } catch (error) {
      logger.error('Admin nuclear cleanup failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to execute nuclear cleanup'
      }
    }
  }

  /**
   * Get processing queue (MemryBoxes stuck in indexing)
   */
  async adminGetProcessingQueue(): Promise<ApiResponse<Array<{
    id: string
    objectName: string
    triggerType: string
    objectPhoto?: string
    createdAt: string
    indexingComplete: boolean
    ownerEmail?: string
    ownerAddress?: string
    ageMinutes: number
  }>>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/admin/processing-queue`, {
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      return result
    } catch (error) {
      logger.error('Admin get processing queue failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get processing queue'
      }
    }
  }

  /**
   * Check indexing status for a specific MemryBox (calls Vision API)
   */
  async adminCheckIndexing(id: string): Promise<ApiResponse<{
    id: string
    objectName: string
    createdAt?: string
    indexingComplete: boolean
    visionApiStatus: 'indexed' | 'not_indexed' | 'error'
    searchable: boolean
    confidence?: number | null
    indexTime?: string | null
    message: string
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/admin/check-indexing/${id}`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      return result
    } catch (error) {
      logger.error('Admin check indexing failed', { error, id })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to check indexing status'
      }
    }
  }

  /**
   * Force mark a MemryBox as indexing complete
   */
  async adminForceComplete(id: string): Promise<ApiResponse<{ message: string }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/admin/force-complete/${id}`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      const result = await response.json()
      return result
    } catch (error) {
      logger.error('Admin force complete failed', { error, id })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to force complete indexing'
      }
    }
  }

  // ========================
  // Crypto Gift Methods
  // ========================

  /**
   * Get crypto service status and escrow address
   */
  async getCryptoStatus(): Promise<ApiResponse<{
    enabled: boolean
    devMode?: boolean
    escrowAddress: string | null
    contractAddress?: string | null
    network: string
    feePercent: number
    minimumEth: string
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/crypto/status`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })
      return await response.json()
    } catch (error) {
      logger.error('Get crypto status failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get crypto status'
      }
    }
  }

  /**
   * Calculate fees for a crypto gift amount
   */
  async calculateCryptoFees(amountWei: string): Promise<ApiResponse<{
    amountWei: string
    feeWei: string
    totalWei: string
    amountEth: string
    feeEth: string
    totalEth: string
  }>> {
    try {
      const response = await this.fetchWithTimeout(
        `${this.baseUrl}/crypto/calculate-fees?amount=${amountWei}`,
        {
          method: 'GET',
          headers: this.getAuthHeaders()
        }
      )
      return await response.json()
    } catch (error) {
      logger.error('Calculate crypto fees failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to calculate fees'
      }
    }
  }

  /**
   * Record a crypto gift deposit
   */
  async recordCryptoDeposit(params: {
    qrId: string
    amountWei: string
    txHash: string
    memoryId?: string
    giftId?: string
    chainId?: number
  }): Promise<ApiResponse<{
    memoryId: string
    txHash: string
    amount: string
    fee: string
    total: string
    expiresAt: string
    explorerUrl: string
    chainId?: number
    network?: string
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/crypto/deposit`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(params)
      })
      const result = await response.json()

      // Invalidate cache so gallery shows the new crypto memory
      if (result.success && params.qrId) {
        this.invalidateCache(`qr:${params.qrId}`)
      }

      return result
    } catch (error) {
      logger.error('Record crypto deposit failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to record deposit'
      }
    }
  }

  /**
   * Claim a crypto gift (send ETH to recipient)
   * @param qrId Optional - the MemryBox ID to invalidate cache for
   */
  async claimCryptoGift(params: {
    memoryId: string
    recipientAddress: string
    qrId?: string
  }): Promise<ApiResponse<{
    memoryId: string
    txHash: string
    amount: string
    recipientAddress: string
    explorerUrl: string
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/crypto/claim`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ memoryId: params.memoryId, recipientAddress: params.recipientAddress })
      })
      const result = await response.json()

      // Invalidate cache so gallery shows updated crypto status
      if (result.success && params.qrId) {
        this.invalidateCache(`qr:${params.qrId}`)
      }

      return result
    } catch (error) {
      logger.error('Claim crypto gift failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to claim gift'
      }
    }
  }

  /**
   * Get crypto gift status for a memory
   */
  async getCryptoGiftStatus(memoryId: string): Promise<ApiResponse<{
    memoryId: string
    status: 'pending' | 'deposited' | 'claimed' | 'refunded' | 'expired'
    amountWei: string
    amountEth: string | null
    senderAddress: string
    recipientAddress: string | null
    depositTxHash: string | null
    claimTxHash: string | null
    depositedAt: string | null
    claimedAt: string | null
    expiresAt: string | null
    isExpired: boolean
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/crypto/status/${memoryId}`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })
      return await response.json()
    } catch (error) {
      logger.error('Get crypto gift status failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get crypto gift status'
      }
    }
  }

  /**
   * Get all crypto gifts for a MemryBox
   */
  async getCryptoGiftsForMemryBox(qrId: string): Promise<ApiResponse<{
    gifts: Array<{
      memoryId: string
      status: string
      amountWei: string
      amountEth: string | null
      senderAddress: string
      recipientAddress: string | null
      depositedAt: string | null
      claimedAt: string | null
      expiresAt: string | null
      isExpired: boolean
    }>
  }>> {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/crypto/memrybox/${qrId}`, {
        method: 'GET',
        headers: this.getAuthHeaders()
      })
      return await response.json()
    } catch (error) {
      logger.error('Get crypto gifts for memrybox failed', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get crypto gifts'
      }
    }
  }
}

// Export singleton instance
export const api = new MemryBoxAPI()

/**
 * Helper function to set user authentication for API calls
 * Should be called whenever user logs in or authentication state changes
 */
export const setApiUserAuth = (userAddress: string | null) => {
  api.setUserAddress(userAddress)
}

// Export class for testing
export { MemryBoxAPI }