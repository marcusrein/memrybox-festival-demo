/**
 * File utility functions for handling photos, videos, and thumbnails
 */

export type FileType = 'image' | 'video' | 'audio' | 'text' | 'document' | 'file'

export interface FileValidationResult {
  isValid: boolean
  error?: string
  fileSize?: number
  fileType?: FileType
}

// File size limits (in bytes) - Updated Jan 2026
export const FILE_LIMITS = {
  // Per-file limits (generous for premium experience)
  MAX_IMAGE_SIZE: 50 * 1024 * 1024, // 50MB - supports RAW/high-res
  MAX_VIDEO_SIZE: 2 * 1024 * 1024 * 1024, // 2GB - server auto-compresses >1GB to 1080p
  MAX_AUDIO_SIZE: 100 * 1024 * 1024, // 100MB - hour-long recordings
  MAX_TEXT_SIZE: 1 * 1024 * 1024, // 1MB - long journal entries
  MAX_DOCUMENT_SIZE: 100 * 1024 * 1024, // 100MB - PDFs, Word docs, etc.
  MAX_GENERIC_FILE_SIZE: 500 * 1024 * 1024, // 500MB - generic files

  // Per-MemryBox quota
  MEMRYBOX_QUOTA: 5 * 1024 * 1024 * 1024, // 5GB per MemryBox

  // Compression thresholds (server-side)
  VIDEO_COMPRESSION_THRESHOLD: 1024 * 1024 * 1024, // 1GB - videos over this get compressed to 1080p

  // Duration limits
  MAX_AUDIO_DURATION: 60 * 60, // 60 minutes in seconds (increased)

  // Thumbnail settings
  TARGET_IMAGE_SIZE: 1 * 1024 * 1024, // 1MB target for compressed images
  TARGET_VIDEO_SIZE: 10 * 1024 * 1024, // 10MB target for compressed videos
  THUMBNAIL_SIZE: 200, // 200px max dimension
  THUMBNAIL_QUALITY: 0.8,

  // Compression settings
  MAX_IMAGE_DIMENSION: 1920, // Max width/height for compressed images
  MAX_VIDEO_DIMENSION: 1920, // Max width/height for compressed videos (1080p)
  COMPRESSION_QUALITY: 0.85, // High quality compression
  MIN_COMPRESSION_QUALITY: 0.7, // Minimum quality if further compression needed
  VIDEO_COMPRESSION_QUALITY: 0.8, // Video compression quality
  MIN_VIDEO_COMPRESSION_QUALITY: 0.6 // Minimum video quality
} as const

// Supported file types
export const SUPPORTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic'
] as const

export const SUPPORTED_VIDEO_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/avi',
  'video/mov',
  'video/3gpp',
  'video/x-msvideo'
] as const

export const SUPPORTED_AUDIO_TYPES = [
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/m4a',
  'audio/aac',
  'audio/x-m4a'
] as const

export const SUPPORTED_TEXT_TYPES = [
  'text/plain'
] as const

// Document types (Jan 2026: Generic file upload support)
export const SUPPORTED_DOCUMENT_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
] as const

// Archive types
export const SUPPORTED_ARCHIVE_TYPES = [
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
] as const

// SECURITY: Dangerous file types that should be blocked (XSS/script risk)
export const BLOCKED_FILE_TYPES = [
  'image/svg+xml',
  'text/html',
  'text/xml',
  'application/xml',
  'text/javascript',
  'application/javascript',
  'text/css',
] as const

/**
 * Detect file type from MIME type or extension
 */
export function detectFileType(file: File): FileType | 'unknown' | 'blocked' {
  // SECURITY: Check for blocked types first
  if (BLOCKED_FILE_TYPES.includes(file.type as any)) {
    return 'blocked'
  }

  // Images (but not SVG - blocked above)
  if (file.type.startsWith('image/') || SUPPORTED_IMAGE_TYPES.includes(file.type as any)) {
    return 'image'
  }
  // Videos
  if (file.type.startsWith('video/') || SUPPORTED_VIDEO_TYPES.includes(file.type as any)) {
    return 'video'
  }
  // Audio
  if (file.type.startsWith('audio/') || SUPPORTED_AUDIO_TYPES.includes(file.type as any)) {
    return 'audio'
  }
  // Text notes
  if (file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
    return 'text'
  }
  // Documents (PDFs, Word, Excel, PowerPoint)
  if (SUPPORTED_DOCUMENT_TYPES.includes(file.type as any) ||
      file.name.match(/\.(pdf|doc|docx|xls|xlsx|ppt|pptx)$/i)) {
    return 'document'
  }
  // Archives
  if (SUPPORTED_ARCHIVE_TYPES.includes(file.type as any) ||
      file.name.match(/\.(zip|rar)$/i)) {
    return 'file'
  }
  // Generic files - accept any other type
  if (file.type || file.name) {
    return 'file'
  }
  return 'unknown'
}

export function validateFile(file: File): FileValidationResult {
  const fileType = detectFileType(file)

  // SECURITY: Block dangerous file types
  if (fileType === 'blocked') {
    console.warn('Blocked file type:', file.type)
    return {
      isValid: false,
      error: `File type ${file.type} is not allowed for security reasons.`
    }
  }

  if (fileType === 'unknown') {
    console.warn('Unsupported file type:', file.type)
    return {
      isValid: false,
      error: `Unsupported file type: ${file.type}. Please select a valid file.`
    }
  }

  // Determine max size based on file type
  let maxSize: number
  switch (fileType) {
    case 'image':
      maxSize = FILE_LIMITS.MAX_IMAGE_SIZE
      break
    case 'video':
      maxSize = FILE_LIMITS.MAX_VIDEO_SIZE
      break
    case 'audio':
      maxSize = FILE_LIMITS.MAX_AUDIO_SIZE
      break
    case 'text':
      maxSize = FILE_LIMITS.MAX_TEXT_SIZE
      break
    case 'document':
      maxSize = FILE_LIMITS.MAX_DOCUMENT_SIZE
      break
    case 'file':
    default:
      maxSize = FILE_LIMITS.MAX_GENERIC_FILE_SIZE
      break
  }

  if (file.size > maxSize) {
    const maxSizeFormatted = maxSize >= 1024 * 1024
      ? `${Math.round(maxSize / (1024 * 1024))}MB`
      : `${Math.round(maxSize / 1024)}KB`
    return {
      isValid: false,
      error: `File too large. Maximum ${fileType} size is ${maxSizeFormatted}.`
    }
  }

  return {
    isValid: true,
    fileSize: file.size,
    fileType
  }
}

export async function createThumbnail(file: File, maxDimension: number = FILE_LIMITS.THUMBNAIL_SIZE): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Thumbnails can only be created for images')
  }

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')

  if (!ctx) {
    throw new Error('Cannot create canvas context')
  }

  // Use createImageBitmap with imageOrientation to auto-apply EXIF rotation (iOS fix)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Fallback for older browsers that don't support imageOrientation option
    bitmap = await createImageBitmap(file)
  }

  // Calculate new dimensions maintaining aspect ratio
  let { width, height } = bitmap

  if (width > height) {
    if (width > maxDimension) {
      height = (height * maxDimension) / width
      width = maxDimension
    }
  } else {
    if (height > maxDimension) {
      width = (width * maxDimension) / height
      height = maxDimension
    }
  }

  canvas.width = width
  canvas.height = height

  // Draw and compress
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close() // Release memory

  const thumbnail = canvas.toDataURL('image/jpeg', FILE_LIMITS.THUMBNAIL_QUALITY)
  return thumbnail
}

export function createVideoThumbnail(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    console.log('🎬 Creating video thumbnail for:', file.name, file.type, file.size)

    const video = document.createElement('video')
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')

    if (!ctx) {
      console.error('❌ Cannot create canvas context')
      reject(new Error('Cannot create canvas context'))
      return
    }

    // iOS/WebKit requirements - must be set BEFORE setting src
    video.playsInline = true
    video.muted = true
    // Don't set crossOrigin for blob URLs - it can cause issues on iOS
    video.preload = 'auto' // Changed from 'metadata' to 'auto' for better iOS support

    let captured = false // Prevent double capture

    // Timeout for iOS which sometimes doesn't fire events
    const timeout = setTimeout(() => {
      if (!captured) {
        console.warn('⏱️ Video thumbnail timeout after 10s - using placeholder')
        cleanup()
        reject(new Error('Video thumbnail creation timed out'))
      }
    }, 10000) // 10 second timeout

    const cleanup = () => {
      clearTimeout(timeout)
      if (video.src) {
        URL.revokeObjectURL(video.src)
      }
    }

    const captureFrame = () => {
      if (captured) return // Already captured
      captured = true

      try {
        // Calculate thumbnail dimensions
        let { videoWidth: width, videoHeight: height } = video
        console.log('📐 Video dimensions:', width, 'x', height, 'readyState:', video.readyState)

        // Fallback dimensions if video dimensions aren't available
        if (!width || !height) {
          console.warn('⚠️ Video dimensions not available, using fallback')
          width = 320
          height = 240
        }

        const maxDimension = FILE_LIMITS.THUMBNAIL_SIZE

        if (width > height) {
          if (width > maxDimension) {
            height = (height * maxDimension) / width
            width = maxDimension
          }
        } else {
          if (height > maxDimension) {
            width = (width * maxDimension) / height
            height = maxDimension
          }
        }

        canvas.width = width
        canvas.height = height

        // Draw video frame to canvas
        ctx.drawImage(video, 0, 0, width, height)

        const thumbnail = canvas.toDataURL('image/jpeg', FILE_LIMITS.THUMBNAIL_QUALITY)
        console.log('✅ Video thumbnail created, size:', thumbnail.length, 'chars')
        cleanup()
        resolve(thumbnail)
      } catch (err) {
        console.error('❌ Failed to capture video frame:', err)
        cleanup()
        reject(new Error('Failed to capture video frame'))
      }
    }

    video.onloadedmetadata = () => {
      console.log('📹 Video metadata loaded, duration:', video.duration)
    }

    video.onloadeddata = () => {
      console.log('📹 Video data loaded, readyState:', video.readyState)
      // For iOS, try to seek to a specific time, otherwise capture first frame
      if (video.duration && video.duration > 0.5) {
        const seekTime = Math.min(0.5, video.duration * 0.1)
        console.log('⏩ Seeking to:', seekTime)
        video.currentTime = seekTime
      } else {
        // If duration is unknown or very short, capture first frame
        console.log('📸 Capturing first frame (short/unknown duration)')
        captureFrame()
      }
    }

    video.onseeked = () => {
      console.log('⏩ Seeked to:', video.currentTime)
      captureFrame()
    }

    // Fallback: if loadeddata fires but seeking doesn't work
    video.oncanplay = () => {
      console.log('▶️ Can play, readyState:', video.readyState)
      // Give a small delay for seeking to work, then capture
      setTimeout(() => {
        if (!captured && video.readyState >= 2) {
          console.log('📸 Fallback capture (oncanplay timeout)')
          captureFrame()
        }
      }, 1000)
    }

    video.onerror = (e) => {
      console.error('❌ Video error:', e, video.error)
      cleanup()
      reject(new Error('Failed to load video for thumbnail creation'))
    }

    // Set src last (after all event handlers and attributes are set)
    const blobUrl = URL.createObjectURL(file)
    console.log('🔗 Created blob URL:', blobUrl.substring(0, 50) + '...')
    video.src = blobUrl

    // iOS sometimes needs an explicit load() call
    video.load()
  })
}

/**
 * Compress an image file to reduce size while maintaining quality
 * Uses createImageBitmap with imageOrientation to auto-apply EXIF rotation (iOS fix)
 */
export async function compressImage(
  file: File,
  maxWidth: number = FILE_LIMITS.MAX_IMAGE_DIMENSION,
  maxHeight: number = FILE_LIMITS.MAX_IMAGE_DIMENSION,
  quality: number = FILE_LIMITS.COMPRESSION_QUALITY,
  targetSize?: number
): Promise<File> {
  if (!file.type.startsWith('image/')) {
    return file // Return original if not an image
  }

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')

  if (!ctx) {
    throw new Error('Cannot create canvas context')
  }

  // Use createImageBitmap with imageOrientation to auto-apply EXIF rotation (iOS fix)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Fallback for older browsers that don't support imageOrientation option
    bitmap = await createImageBitmap(file)
  }

  // Calculate new dimensions maintaining aspect ratio
  let { width, height } = bitmap

  // Only resize if image is larger than max dimensions
  if (width > maxWidth || height > maxHeight) {
    const ratio = Math.min(maxWidth / width, maxHeight / height)
    width = Math.floor(width * ratio)
    height = Math.floor(height * ratio)
  }

  canvas.width = width
  canvas.height = height

  // Use high-quality scaling
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // Draw image to canvas
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close() // Release memory

  // Convert to blob with compression
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Failed to compress image'))
          return
        }

        // If we have a target size and the compressed image is still too large, try lower quality
        if (targetSize && blob.size > targetSize && quality > FILE_LIMITS.MIN_COMPRESSION_QUALITY) {
          const newQuality = Math.max(FILE_LIMITS.MIN_COMPRESSION_QUALITY, quality - 0.1)

          // Recursively compress with lower quality
          const compressedFile = new File([blob], file.name, { type: 'image/jpeg' })
          try {
            const result = await compressImage(compressedFile, maxWidth, maxHeight, newQuality, targetSize)
            resolve(result)
          } catch (err) {
            reject(err)
          }
          return
        }

        // Create new file from compressed blob
        const compressedFile = new File([blob], file.name, {
          type: 'image/jpeg',
          lastModified: file.lastModified
        })

        resolve(compressedFile)
      },
      'image/jpeg',
      quality
    )
  })
}

/**
 * Smart image compression that normalizes EXIF orientation
 * Always processes images through canvas to bake rotation into pixels
 */
export async function smartCompressImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) {
    return file
  }

  // Always normalize orientation by processing through canvas
  // This bakes EXIF rotation into actual pixels, removing EXIF dependency
  // Use high quality (0.95) and large dimensions (4096px) to preserve quality
  try {
    return await compressImage(
      file,
      4096, // Very large max dimensions to preserve quality
      4096,
      0.95, // Very high quality to minimize compression artifacts
      undefined // No target size - preserve quality over file size
    )
  } catch (error) {
    console.warn('Failed to normalize image orientation, using original:', error)
    return file
  }
}

/**
 * Compress a video file using HTML5 Canvas and MediaRecorder API
 */
export function compressVideo(
  file: File,
  maxWidth: number = FILE_LIMITS.MAX_VIDEO_DIMENSION,
  maxHeight: number = FILE_LIMITS.MAX_VIDEO_DIMENSION,
  quality: number = FILE_LIMITS.VIDEO_COMPRESSION_QUALITY
): Promise<File> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('video/')) {
      resolve(file) // Return original if not a video
      return
    }

    const video = document.createElement('video')
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')

    if (!ctx) {
      reject(new Error('Cannot create canvas context'))
      return
    }

    // Check if MediaRecorder is supported
    if (!window.MediaRecorder) {
      resolve(file)
      return
    }

    const blobUrl = URL.createObjectURL(file)

    video.onloadedmetadata = () => {
      // Calculate new dimensions maintaining aspect ratio
      let { videoWidth: width, videoHeight: height } = video

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height)
        width = Math.floor(width * ratio)
        height = Math.floor(height * ratio)
      }

      canvas.width = width
      canvas.height = height

      // Create a stream from the canvas
      const stream = canvas.captureStream(30) // 30 FPS
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp9',
        videoBitsPerSecond: Math.floor(quality * 2000000) // Adjust bitrate based on quality
      })

      const chunks: BlobPart[] = []

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data)
        }
      }

      mediaRecorder.onstop = () => {
        URL.revokeObjectURL(blobUrl)
        const compressedBlob = new Blob(chunks, { type: 'video/webm' })

        const compressedFile = new File([compressedBlob], file.name.replace(/\.[^/.]+$/, '.webm'), {
          type: 'video/webm',
          lastModified: file.lastModified
        })

        resolve(compressedFile)
      }

      mediaRecorder.onerror = () => {
        URL.revokeObjectURL(blobUrl)
        reject(new Error('MediaRecorder error during video compression'))
      }

      // Start recording
      mediaRecorder.start()

      let frameCount = 0
      const maxFrames = Math.min(Math.floor(video.duration * 30), 5400) // Max 3 minutes (180 seconds) at 30fps

      const renderFrame = () => {
        if (frameCount >= maxFrames) {
          mediaRecorder.stop()
          return
        }

        ctx.drawImage(video, 0, 0, width, height)
        frameCount++

        // Continue to next frame
        requestAnimationFrame(renderFrame)
      }

      // Start the rendering process
      video.currentTime = 0
      video.play()
      renderFrame()
    }

    video.onerror = () => {
      URL.revokeObjectURL(blobUrl)
      reject(new Error('Failed to load video for compression'))
    }

    video.src = blobUrl
    video.muted = true // Mute to allow autoplay
  })
}

/**
 * Smart video compression that tries different strategies
 * NOTE: Currently disabled to support up to 100MB files without compression
 */
export async function smartCompressVideo(file: File): Promise<File> {
  if (!file.type.startsWith('video/')) {
    return file
  }

  // COMPRESSION DISABLED: Return original file to support up to 100MB without compression
  return file

  // COMPRESSION CODE COMMENTED OUT BELOW (can be re-enabled if needed)
  /*
  // If video is already small enough, don't compress
  if (originalSize <= FILE_LIMITS.TARGET_VIDEO_SIZE) {
    // Video within target size
    return file
  }

  try {
    // Strategy 1: Standard compression
    let compressed = await compressVideo(
      file,
      FILE_LIMITS.MAX_VIDEO_DIMENSION,
      FILE_LIMITS.MAX_VIDEO_DIMENSION,
      FILE_LIMITS.VIDEO_COMPRESSION_QUALITY
    )

    // Strategy 2: If still too large, reduce quality further
    if (compressed.size > FILE_LIMITS.TARGET_VIDEO_SIZE) {
      // Applying additional compression
      compressed = await compressVideo(
        file,
        1080, // 1080p resolution
        1080,
        FILE_LIMITS.MIN_VIDEO_COMPRESSION_QUALITY
      )
    }

    const finalReduction = Math.round((1 - compressed.size / originalSize) * 100)
    // Video compression completed

    return compressed
  } catch (error) {
    console.warn('Video compression failed, using original:', error)
    return file
  }
  */
}

export async function processFile(file: File): Promise<{
  file: File
  thumbnail: string | null
  preview: string
  fileType: FileType
}> {
  const validation = validateFile(file)

  if (!validation.isValid) {
    throw new Error(validation.error)
  }

  const fileType = validation.fileType!

  // Apply smart compression for images and videos (audio/text don't need compression)
  let processedFile = file
  if (fileType === 'image') {
    try {
      processedFile = await smartCompressImage(file)
    } catch (error) {
      console.warn('Failed to compress image, using original:', error)
      processedFile = file
    }
  } else if (fileType === 'video') {
    try {
      processedFile = await smartCompressVideo(file)
    } catch (error) {
      console.warn('Failed to compress video, using original:', error)
      processedFile = file
    }
  }

  let preview: string
  let thumbnail: string | null = null

  switch (fileType) {
    case 'image':
      preview = URL.createObjectURL(processedFile)
      try {
        thumbnail = await createThumbnail(processedFile)
      } catch (error) {
        console.warn('Failed to create image thumbnail:', error)
        thumbnail = preview
      }
      break

    case 'video':
      preview = URL.createObjectURL(processedFile)
      try {
        thumbnail = await createVideoThumbnail(processedFile)
      } catch (error) {
        console.warn('Failed to create video thumbnail, using placeholder:', error)
        thumbnail = getVideoPlaceholder()
      }
      break

    case 'audio':
      preview = URL.createObjectURL(processedFile)
      thumbnail = getAudioPlaceholder()
      break

    case 'text':
      // For text, preview is the content itself
      preview = await processedFile.text()
      thumbnail = getTextPlaceholder()
      break

    case 'document':
      // For documents, use placeholder with colored icon based on type
      preview = getDocumentPlaceholder(processedFile.name)
      thumbnail = preview
      break

    case 'file':
    default:
      // For generic files, use placeholder with extension
      preview = getGenericFilePlaceholder(processedFile.name)
      thumbnail = preview
      break
  }

  return {
    file: processedFile,
    thumbnail,
    preview,
    fileType
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'

  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

export function getFileExtension(filename: string): string {
  return filename.slice((filename.lastIndexOf('.') - 1 >>> 0) + 2)
}

export function generateFileName(originalName: string, qrId: string): string {
  const timestamp = Date.now()
  const extension = getFileExtension(originalName)
  const baseName = originalName.replace(/\.[^/.]+$/, '') // Remove extension

  return `${qrId}_${timestamp}_${baseName}.${extension}`
}

/**
 * Create a text file from content string
 */
export function createTextFile(content: string, filename?: string): File {
  const blob = new Blob([content], { type: 'text/plain' })
  return new File([blob], filename || `note_${Date.now()}.txt`, { type: 'text/plain' })
}

/**
 * Create a link file from URL and optional metadata
 */
export function createLinkFile(url: string, title?: string, description?: string): File {
  const content = JSON.stringify({ url, title, description }, null, 2)
  const filename = title
    ? `${title.replace(/[^a-zA-Z0-9\s-]/g, '')}.link`
    : `link_${Date.now()}.link`
  const blob = new Blob([content], { type: 'application/json' })
  return new File([blob], filename, { type: 'application/json' })
}

/**
 * SVG placeholder for video files (play icon)
 */
export function getVideoPlaceholder(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
    <rect width="200" height="200" fill="#1f2937"/>
    <circle cx="100" cy="90" r="35" fill="none" stroke="#9ca3af" stroke-width="3"/>
    <polygon points="90,75 90,105 115,90" fill="#9ca3af"/>
    <text x="100" y="155" text-anchor="middle" fill="#9ca3af" font-family="system-ui" font-size="14">Video</text>
  </svg>`
  return `data:image/svg+xml;base64,${btoa(svg)}`
}

/**
 * SVG placeholder for audio files (waveform icon)
 */
export function getAudioPlaceholder(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
    <rect width="200" height="200" fill="#f3f4f6"/>
    <g fill="#6b7280" transform="translate(50, 60)">
      <rect x="0" y="30" width="12" height="20" rx="2"/>
      <rect x="18" y="20" width="12" height="40" rx="2"/>
      <rect x="36" y="10" width="12" height="60" rx="2"/>
      <rect x="54" y="0" width="12" height="80" rx="2"/>
      <rect x="72" y="10" width="12" height="60" rx="2"/>
      <rect x="90" y="20" width="12" height="40" rx="2"/>
    </g>
    <text x="100" y="170" text-anchor="middle" fill="#9ca3af" font-family="system-ui" font-size="14">Audio</text>
  </svg>`
  return `data:image/svg+xml;base64,${btoa(svg)}`
}

/**
 * SVG placeholder for text files (document icon)
 */
export function getTextPlaceholder(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
    <rect width="200" height="200" fill="#f3f4f6"/>
    <g transform="translate(50, 40)">
      <path d="M0 10 C0 4.5 4.5 0 10 0 H70 L100 30 V110 C100 115.5 95.5 120 90 120 H10 C4.5 120 0 115.5 0 110 Z" fill="#e5e7eb" stroke="#9ca3af" stroke-width="2"/>
      <path d="M70 0 V20 C70 25.5 74.5 30 80 30 H100" fill="none" stroke="#9ca3af" stroke-width="2"/>
      <line x1="20" y1="50" x2="80" y2="50" stroke="#9ca3af" stroke-width="2"/>
      <line x1="20" y1="65" x2="80" y2="65" stroke="#9ca3af" stroke-width="2"/>
      <line x1="20" y1="80" x2="60" y2="80" stroke="#9ca3af" stroke-width="2"/>
    </g>
    <text x="100" y="180" text-anchor="middle" fill="#9ca3af" font-family="system-ui" font-size="14">Note</text>
  </svg>`
  return `data:image/svg+xml;base64,${btoa(svg)}`
}

/**
 * SVG placeholder for document files (PDF, Word, Excel, etc.)
 */
export function getDocumentPlaceholder(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || ''
  // Color based on file extension
  const iconColor = ext === 'pdf' ? '#dc2626' : // red for PDF
                    ext.match(/xlsx?/) ? '#059669' : // green for Excel
                    ext.match(/pptx?/) ? '#ea580c' : // orange for PowerPoint
                    '#3b82f6' // blue for Word/default

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
    <rect width="200" height="200" fill="#f3f4f6"/>
    <g transform="translate(50, 30)">
      <path d="M0 10 C0 4.5 4.5 0 10 0 H70 L100 30 V110 C100 115.5 95.5 120 90 120 H10 C4.5 120 0 115.5 0 110 Z" fill="#e5e7eb" stroke="${iconColor}" stroke-width="3"/>
      <path d="M70 0 V20 C70 25.5 74.5 30 80 30 H100" fill="none" stroke="${iconColor}" stroke-width="3"/>
      <text x="50" y="80" text-anchor="middle" fill="${iconColor}" font-family="system-ui" font-size="20" font-weight="bold">${ext.toUpperCase()}</text>
    </g>
  </svg>`
  return `data:image/svg+xml;base64,${btoa(svg)}`
}

/**
 * SVG placeholder for generic files (archives, misc files)
 */
export function getGenericFilePlaceholder(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || 'file'

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
    <rect width="200" height="200" fill="#f3f4f6"/>
    <g transform="translate(50, 30)">
      <path d="M0 10 C0 4.5 4.5 0 10 0 H70 L100 30 V110 C100 115.5 95.5 120 90 120 H10 C4.5 120 0 115.5 0 110 Z" fill="#e5e7eb" stroke="#6b7280" stroke-width="2"/>
      <path d="M70 0 V20 C70 25.5 74.5 30 80 30 H100" fill="none" stroke="#6b7280" stroke-width="2"/>
      <text x="50" y="80" text-anchor="middle" fill="#374151" font-family="system-ui" font-size="16">.${ext}</text>
    </g>
  </svg>`
  return `data:image/svg+xml;base64,${btoa(svg)}`
}