/**
 * Centralized configuration constants for MemryBox
 * Replaces magic numbers and hardcoded values throughout the codebase
 */

// API Configuration
export const API_CONFIG = {
  BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api',
  // WebSocket URL (derived from API URL)
  getWsUrl: () => {
    const apiUrl = API_CONFIG.BASE_URL
    return apiUrl.replace(/^http/, 'ws').replace(/\/api$/, '')
  },
  // Health check endpoint
  HEALTH_ENDPOINT: '/health',
  // Default timeout for API requests (ms)
  REQUEST_TIMEOUT: 30000,
} as const

// Object Detection Configuration
export const DETECTION_CONFIG = {
  // Default confidence threshold for object detection (0-1)
  CONFIDENCE_THRESHOLD: 0.35,
  // Prefix for object-triggered MemryBoxes
  OBJECT_ID_PREFIX: 'obj_',
  // Minimum photos required for object registration
  MIN_REFERENCE_PHOTOS: 3,
  // Maximum photos allowed for object registration
  MAX_REFERENCE_PHOTOS: 5,
} as const

// Indexing Configuration
export const INDEXING_CONFIG = {
  // Expected indexing time for Vision API (ms)
  EXPECTED_DURATION_MS: 30 * 60 * 1000, // 30 minutes
  // Polling interval when checking if indexed (ms)
  POLL_INTERVAL_MS: 30 * 1000, // 30 seconds
  // Max time to wait for indexing before warning (ms)
  MAX_WAIT_TIME_MS: 45 * 60 * 1000, // 45 minutes
} as const

// File Upload Configuration
export const UPLOAD_CONFIG = {
  // Maximum file size (bytes)
  MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024, // 50MB
  // Maximum file size for display
  MAX_FILE_SIZE_MB: 50,
  // Supported image types
  IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const,
  // Supported video types
  VIDEO_TYPES: ['video/mp4', 'video/webm', 'video/quicktime'] as const,
  // Supported audio types
  AUDIO_TYPES: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm'] as const,
} as const

// UI Configuration
export const UI_CONFIG = {
  // Toast notification duration (ms)
  TOAST_DURATION_MS: 3000,
  // Debounce delay for search inputs (ms)
  SEARCH_DEBOUNCE_MS: 300,
  // Animation duration for modals (ms)
  MODAL_ANIMATION_MS: 200,
} as const

// Cache Configuration
export const CACHE_CONFIG = {
  // Default cache TTL (ms)
  DEFAULT_TTL_MS: 30 * 1000, // 30 seconds
  // Extended cache TTL for less frequently changing data (ms)
  EXTENDED_TTL_MS: 5 * 60 * 1000, // 5 minutes
} as const

// Network Configuration
export const NETWORK_CONFIG = {
  // Walrus network (testnet or mainnet)
  WALRUS_NETWORK: import.meta.env.VITE_WALRUS_NETWORK || 'mainnet',
  // Walrus explorer base URL
  getWalrusExplorerUrl: (blobId: string) =>
    `https://walruscan.com/${NETWORK_CONFIG.WALRUS_NETWORK}/blob/${blobId}`,
} as const

// Helper function to check if qrId is object-triggered
export function isObjectTriggered(qrId: string): boolean {
  return qrId.startsWith(DETECTION_CONFIG.OBJECT_ID_PREFIX)
}

// Helper function to check file size
export function isFileTooLarge(sizeBytes: number): boolean {
  return sizeBytes > UPLOAD_CONFIG.MAX_FILE_SIZE_BYTES
}

// Helper function to format file size for display
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`
}
