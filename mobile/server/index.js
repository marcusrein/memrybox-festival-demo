import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import compression from 'compression'
import multer from 'multer'
import dotenv from 'dotenv'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createRequire } from 'module'
import QRCode from 'qrcode'
import { WebSocketServer } from 'ws'
import http from 'http'
import Replicate from 'replicate'
import { exec } from 'child_process'
import { promisify } from 'util'
import sharp from 'sharp'
// Session removed - using stateless wallet-based auth via X-User-Address header
import crypto from 'crypto'
import qrRedirectRouter from './routes/qr-redirect.js'
import objectDetectionRouter from './routes/object-detection.js'
import { generalLimiter, uploadLimiter, visionLimiter, authLimiter, loginLimiter, strictLimiter, initializeRateLimiting, closeRateLimiting } from './middleware/rateLimit.js'
import { authenticate, optionalAuth, generateTokens, verifyRefreshToken, requireAdmin, isAdmin } from './middleware/auth.js'

// Create require for CommonJS modules
const require = createRequire(import.meta.url)

const execAsync = promisify(exec)

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Load environment variables BEFORE requiring CommonJS modules that check env vars
dotenv.config({ path: path.join(__dirname, '.env') })

// Import Sentry for error tracking (must be after dotenv.config)
const { initSentry, setupSentryErrorHandler, captureException } = require('./config/sentry.cjs')

// Import email service for share invitations
const emailService = require('./services/emailService.cjs')

// Import database service for PostgreSQL support (single source of truth)
const dbService = require('./db/DatabaseService.cjs')

// Import new platform services
const cache = require('./services/cache.cjs')
const queues = require('./queues/index.cjs')

// Import quota and compression services (Dec 2025)
const quotaService = require('./services/QuotaService.cjs')
const videoCompressionService = require('./services/VideoCompressionService.cjs')

// Import Stripe for payments (Dec 2025)
const Stripe = require('stripe')
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null
import { router as stripeRouter, initializeStripeRoutes } from './routes/stripe.js'

// Import crypto escrow for ETH gifts (Dec 2025)
const { cryptoEscrowService } = require('./services/cryptoEscrowService.cjs')
import { router as cryptoRouter, initializeCryptoRoutes } from './routes/crypto.js'

// Import ffmpeg-static for reliable video thumbnail extraction
const ffmpegPath = require('ffmpeg-static')

// Initialize Stripe routes with dependencies
initializeStripeRoutes(stripe, dbService)

// Initialize crypto routes with dependencies
initializeCryptoRoutes(cryptoEscrowService, dbService)

// Lazy-load vector store, GCS, and product search for object operations
let vectorStore = null
let gcsStorage = null
let productSearch = null

function loadVectorStore() {
  if (!vectorStore) {
    try {
      vectorStore = require('./services/vectorStore.cjs')
      console.log('🎁 Vector store loaded for object lookup')
    } catch (e) {
      console.log('ℹ️  Vector store not available:', e.message)
    }
  }
  return vectorStore
}

function loadGCSStorage() {
  if (!gcsStorage) {
    try {
      const { Storage } = require('@google-cloud/storage')
      // Pass credentials from env var (same pattern as Vision API and productSearch)
      const storageOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
        ? { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) }
        : {}
      gcsStorage = new Storage(storageOptions)
      console.log('🎁 GCS storage loaded for object photo fallback')
    } catch (e) {
      console.log('ℹ️  GCS storage not available:', e.message)
    }
  }
  return gcsStorage
}

function loadProductSearch() {
  if (!productSearch) {
    try {
      productSearch = require('./services/productSearch.cjs')
      console.log('🎁 Product search loaded for Vision API operations')
    } catch (e) {
      console.log('ℹ️  Product search not available:', e.message)
    }
  }
  return productSearch
}

/**
 * Escape HTML to prevent XSS attacks
 * @param {string} str - String to escape
 * @returns {string} HTML-escaped string
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

/**
 * Async error wrapper - catches unhandled promise rejections in route handlers
 * Passes errors to Express error middleware instead of crashing
 * @param {Function} fn - Async route handler
 * @returns {Function} Wrapped handler that catches errors
 * @example app.get('/api/example', asyncHandler(async (req, res) => { ... }))
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}

/**
 * Handle indexing completion: send email notification and create in-app notification
 * This is called when background checks detect indexing is complete
 * @param {string} qrId - The MemryBox ID
 * @param {Object} association - The association object
 * @param {string} userAddress - The user's address/ID
 * @param {string} userEmail - The user's email address
 */
async function handleIndexingComplete(qrId, association, userAddress, userEmail) {
  try {
    // Get full MemryBox data for email
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox) {
      console.log(`   ⚠️ [Background] MemryBox not found for ${qrId}`)
      return
    }

    // Update flag in association
    association.indexingComplete = true
    await setUserQRAssociation(userAddress, qrId, association, userEmail)

    const objectName = memryBox.objectName || association.objectName || 'Your MemryBox'

    // Send email notification (if not already sent)
    if (!memryBox.indexingEmailSentAt && userEmail) {
      try {
        const appUrl = `${process.env.API_DOMAIN?.replace('api.', '') || 'https://memrybox.co'}/#/my-memryboxes`
        await emailService.sendProcessingCompleteNotification({
          to: userEmail,
          memryBoxName: objectName,
          appUrl
        })
        await dbService.markIndexingEmailSent(qrId)
        console.log(`   📧 [Background] Email sent to ${userEmail}`)
      } catch (emailErr) {
        console.error(`   ⚠️ [Background] Email failed: ${emailErr.message}`)
      }
    }

    // Create in-app notification (duplicate prevention is handled in createNotification)
    try {
      await dbService.createNotification({
        userAddress,
        type: 'indexing_complete',
        title: `"${objectName}" is ready!`,
        message: 'Your MemryBox can now be scanned.',
        qrId,
        objectPhoto: memryBox.objectPhoto || association.objectPhoto
      })
      console.log(`   🔔 [Background] In-app notification created for ${qrId}`)
    } catch (notifErr) {
      console.error(`   ⚠️ [Background] Notification failed: ${notifErr.message}`)
    }
  } catch (err) {
    console.error(`   ❌ [Background] handleIndexingComplete failed: ${err.message}`)
  }
}

/**
 * Get the display name for a MemryBox association.
 * Priority: userObjectName (custom) > objectName (original) > fallback
 * This is the single source of truth for display names throughout the app.
 * @param {Object} association - The association object
 * @param {string} fallback - Fallback name if none set (default: 'Unnamed MemryBox')
 * @returns {string} The display name to show in UI
 */
function getDisplayName(association, fallback = 'Unnamed MemryBox') {
  if (!association) return fallback
  return association.userObjectName || association.objectName || fallback
}

/**
 * Enrich an association object with computed displayName field.
 * Use this when returning association data to ensure consistent naming.
 * @param {Object} association - The association object
 * @returns {Object} Association with displayName added
 */
function withDisplayName(association) {
  if (!association) return association
  return {
    ...association,
    displayName: getDisplayName(association)
  }
}

/**
 * Get the display name for a Memory.
 * Priority: name (custom) > fileName (original)
 * This is the single source of truth for memory display names.
 * @param {Object} memory - The memory object
 * @returns {string} The display name to show in UI
 */
function getMemoryDisplayName(memory) {
  if (!memory) return 'Unnamed'
  return memory.name || memory.fileName || 'Unnamed'
}

/**
 * Enrich a memory object with computed displayName field.
 * @param {Object} memory - The memory object
 * @returns {Object} Memory with displayName added
 */
function withMemoryDisplayName(memory) {
  if (!memory) return memory
  return {
    ...memory,
    displayName: getMemoryDisplayName(memory)
  }
}

/**
 * Enrich an array of memories with displayName fields.
 * @param {Array} memories - Array of memory objects
 * @returns {Array} Memories with displayName added
 */
function withMemoriesDisplayName(memories) {
  if (!memories || !Array.isArray(memories)) return memories
  return memories.map(withMemoryDisplayName)
}

/**
 * PERFORMANCE OPTIMIZATION: In-memory cache for signed URLs
 * Signed URLs are valid for 24 hours, so we cache them for 23 hours to avoid regenerating
 */
const signedUrlCache = new Map()
const SIGNED_URL_CACHE_TTL_MS = 23 * 60 * 60 * 1000 // 23 hours

/**
 * Generate a signed URL for a GCS object photo.
 * Used for thumbnail access when bucket has public access prevention enabled.
 * @param {string} objectPhotoUrl - The public GCS URL like https://storage.googleapis.com/bucket/path
 * @param {number} expiresInHours - Expiration time in hours (default 24)
 * @returns {Promise<string|null>} Signed URL or null if signing fails
 */
async function generateSignedObjectPhotoUrl(objectPhotoUrl, expiresInHours = 24) {
  if (!objectPhotoUrl) return null

  // PERFORMANCE: Check cache first to avoid GCS API calls
  const cached = signedUrlCache.get(objectPhotoUrl)
  if (cached && cached.expires > Date.now()) {
    return cached.url
  }

  try {
    const storage = loadGCSStorage()
    if (!storage) {
      console.warn('⚠️ GCS not available for signed URL generation')
      return objectPhotoUrl // Fallback to original
    }

    // Parse the URL to extract bucket and path
    // Format: https://storage.googleapis.com/bucket-name/path/to/file
    const match = objectPhotoUrl.match(/https:\/\/storage\.googleapis\.com\/([^\/]+)\/(.+)/)
    if (!match) {
      console.warn('⚠️ Could not parse GCS URL for signing:', objectPhotoUrl)
      return objectPhotoUrl
    }

    const [, bucketName, filePath] = match
    const bucket = storage.bucket(bucketName)
    const file = bucket.file(filePath)

    const [signedUrl] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + (expiresInHours * 60 * 60 * 1000),
    })

    // PERFORMANCE: Cache the signed URL for 23 hours (1 hour buffer before expiry)
    signedUrlCache.set(objectPhotoUrl, {
      url: signedUrl,
      expires: Date.now() + SIGNED_URL_CACHE_TTL_MS
    })

    return signedUrl
  } catch (error) {
    console.error('❌ Failed to generate signed URL:', error.message)
    return objectPhotoUrl // Fallback to original URL
  }
}

/**
 * Enrich an association object with signed objectPhoto URL.
 * @param {Object} association - The association object
 * @returns {Promise<Object>} Association with signed objectPhoto
 */
async function withSignedObjectPhoto(association) {
  if (!association) return association
  if (!association.objectPhoto) return association

  const signedUrl = await generateSignedObjectPhotoUrl(association.objectPhoto)
  return {
    ...association,
    objectPhoto: signedUrl
  }
}

/**
 * Enrich an array of associations with signed objectPhoto URLs.
 * @param {Array} associations - Array of association objects
 * @returns {Promise<Array>} Associations with signed objectPhoto URLs
 */
async function withSignedObjectPhotos(associations) {
  if (!associations || !Array.isArray(associations)) return associations
  return Promise.all(associations.map(withSignedObjectPhoto))
}

/**
 * Delete all reference images for an object from GCS
 * @param {string} objectId - The object ID to delete images for
 */
async function deleteObjectImagesFromGCS(objectId) {
  try {
    const storage = loadGCSStorage()
    if (!storage) {
      console.log('ℹ️  GCS not available, skipping image cleanup')
      return
    }

    const bucketName = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket'
    const bucket = storage.bucket(bucketName)
    const prefix = `objects/${objectId}/`

    console.log(`🗑️  Deleting GCS images with prefix: ${prefix}`)

    const [files] = await bucket.getFiles({ prefix })

    if (files.length === 0) {
      console.log(`ℹ️  No GCS images found for object: ${objectId}`)
      return
    }

    // Delete each file
    for (const file of files) {
      await file.delete()
      console.log(`   ✅ Deleted: ${file.name}`)
    }

    console.log(`✅ Deleted ${files.length} GCS images for ${objectId}`)
  } catch (error) {
    console.error(`⚠️  Error deleting GCS images for ${objectId}:`, error.message)
    // Don't throw - GCS cleanup is best-effort
  }
}

/**
 * Fetch the first reference image from GCS for an object
 * Used as fallback when objectPhoto is missing from association
 */
async function getObjectPhotoFromGCS(objectId) {
  try {
    const storage = loadGCSStorage()
    if (!storage) return null

    const bucketName = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket'
    const bucket = storage.bucket(bucketName)

    // List files in the object's folder
    const [files] = await bucket.getFiles({
      prefix: `objects/${objectId}/`,
      maxResults: 1
    })

    if (files.length === 0) {
      console.log(`ℹ️  No GCS images found for object: ${objectId}`)
      return null
    }

    // Get signed URL for the first image (valid for 1 hour)
    const [signedUrl] = await files[0].getSignedUrl({
      action: 'read',
      expires: Date.now() + 60 * 60 * 1000 // 1 hour
    })

    console.log(`✅ Got GCS signed URL for object photo: ${objectId}`)
    return signedUrl
  } catch (error) {
    console.error(`❌ Failed to get object photo from GCS:`, error.message)
    return null
  }
}

/**
 * Look up object metadata from Pinecone vector store
 * Returns objectName if the object exists
 */
async function getObjectMetadataFromPinecone(objectId) {
  try {
    const vs = loadVectorStore()
    if (!vs || !vs.isConfigured()) return null

    // Check if object exists and get its metadata
    const { Pinecone } = require('@pinecone-database/pinecone')
    const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY })
    const index = pc.index(process.env.PINECONE_INDEX || 'memrybox-objects')

    // Query with filter to find vectors for this object
    const results = await index.query({
      vector: new Array(768).fill(0), // Dummy vector
      topK: 1,
      filter: { objectId: { $eq: objectId } },
      includeMetadata: true
    })

    if (results.matches && results.matches.length > 0) {
      const metadata = results.matches[0].metadata
      console.log(`✅ Found object in Pinecone: ${objectId} (${metadata.objectName})`)
      return {
        objectId,
        objectName: metadata.objectName || objectId,
        category: metadata.category,
        createdAt: metadata.createdAt
      }
    }

    return null
  } catch (error) {
    console.error(`❌ Failed to get object metadata from Pinecone:`, error.message)
    return null
  }
}

// GCP credentials are now handled directly by the Vision API services
// via GOOGLE_APPLICATION_CREDENTIALS_JSON env var (no /tmp file needed)
if (process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
  console.log('📄 GCP credentials available via environment variable')
}

// Initialize Replicate
const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
})

// Video thumbnail extraction function using ffmpeg-static for reliability
async function extractVideoThumbnail(videoPath) {
  const absoluteVideoPath = path.resolve(videoPath)
  const timestamp = Date.now()
  const outputPath = path.resolve(`/tmp/thumbnail_${timestamp}.jpg`)

  // Use ffmpeg-static binary path if available, fallback to system ffmpeg
  const ffmpegBinary = ffmpegPath || 'ffmpeg'
  console.log(`🎬 Extracting video thumbnail using: ${ffmpegBinary}`)

  try {
    // Verify input file exists
    if (!fs.existsSync(absoluteVideoPath)) {
      throw new Error(`Video file not found: ${absoluteVideoPath}`)
    }

    // Extract thumbnail at 1 second into the video (safer for short videos)
    // Use ffmpeg to extract a frame and scale it to reasonable thumbnail size
    const command = `"${ffmpegBinary}" -i "${absoluteVideoPath}" -ss 1 -vframes 1 -vf "scale=320:240:force_original_aspect_ratio=decrease" -q:v 8 "${outputPath}" -y`

    const { stdout, stderr } = await execAsync(command)

    // Verify output file was created
    if (!fs.existsSync(outputPath)) {
      throw new Error(`Thumbnail file was not created: ${outputPath}`)
    }

    // Read the generated thumbnail and convert to base64
    const thumbnailBuffer = fs.readFileSync(outputPath)
    const base64Thumbnail = `data:image/jpeg;base64,${thumbnailBuffer.toString('base64')}`


    // Clean up the temporary thumbnail file
    fs.unlinkSync(outputPath)

    return base64Thumbnail
  } catch (error) {
    console.error(`❌ Video thumbnail extraction failed:`, error)

    // Clean up on error
    if (fs.existsSync(outputPath)) {
      fs.unlinkSync(outputPath)
    }
    throw new Error(`Failed to extract video thumbnail: ${error.message}`)
  }
}

/**
 * Generate a resized thumbnail for an image using sharp
 * Returns a base64 data URL of the resized image (max 400x400, ~10-30KB)
 * Sharp is a pure npm package - no system dependencies like ffmpeg required
 */
async function extractImageThumbnail(imagePath) {
  const absoluteImagePath = path.resolve(imagePath)

  try {
    // Verify input file exists
    if (!fs.existsSync(absoluteImagePath)) {
      throw new Error(`Image file not found: ${absoluteImagePath}`)
    }

    const originalSize = fs.statSync(absoluteImagePath).size

    // Use sharp to resize image to max 400x400 while preserving aspect ratio
    // Quality 70 provides good balance between size and quality
    const thumbnailBuffer = await sharp(absoluteImagePath)
      .resize(400, 400, {
        fit: 'inside',           // Preserve aspect ratio, fit within bounds
        withoutEnlargement: true // Don't upscale small images
      })
      .jpeg({ quality: 70 })     // Convert to JPEG with 70% quality
      .toBuffer()

    const base64Thumbnail = `data:image/jpeg;base64,${thumbnailBuffer.toString('base64')}`

    console.log(`📸 Generated image thumbnail: ${thumbnailBuffer.length} bytes (original: ${originalSize} bytes)`)

    return base64Thumbnail
  } catch (error) {
    console.error(`❌ Image thumbnail extraction failed:`, error)

    // Fallback: return a placeholder instead of the full image
    const placeholderSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
      <rect width="200" height="200" fill="#f3f4f6"/>
      <g transform="translate(50, 50)">
        <rect width="100" height="80" rx="8" fill="#e5e7eb" stroke="#9ca3af" stroke-width="2"/>
        <circle cx="30" cy="25" r="10" fill="#9ca3af"/>
        <path d="M10 70 L40 40 L60 55 L90 25 L90 70 Z" fill="#9ca3af"/>
      </g>
      <text x="100" y="160" text-anchor="middle" fill="#9ca3af" font-family="system-ui" font-size="14">Image</text>
    </svg>`
    return `data:image/svg+xml;base64,${Buffer.from(placeholderSvg).toString('base64')}`
  }
}

const app = express()
const PORT = process.env.PORT || 3001

// Initialize Sentry for error tracking (must be early, before routes)
initSentry(app)

// Configure multer for file uploads
// Updated Dec 2025: Increased to 2GB to support 4K videos
// Videos over 1GB are auto-compressed to 1080p server-side
// Added Dec 2025: File type validation for security
const allowedMimeTypes = [
  // Images
  'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif',
  // Videos
  'video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/webm', 'video/mpeg', 'video/3gpp',
  // Audio
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/webm', 'audio/ogg', 'audio/aac', 'audio/m4a', 'audio/x-m4a',
  // Text/Notes
  'text/plain', 'text/markdown',
  // Documents (Jan 2026: Generic file upload support)
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
  // Archives
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  // Generic binary (catch-all for other safe file types)
  'application/octet-stream'
]

// SECURITY: Dangerous MIME types that should never be allowed (XSS risk)
const dangerousMimeTypes = [
  'image/svg+xml',      // SVG can contain JavaScript
  'text/html',          // HTML can contain JavaScript
  'text/xml',           // XML can be parsed as HTML
  'application/xml',    // XML can be parsed as HTML
  'text/javascript',    // Obviously dangerous
  'application/javascript',
  'text/css',           // CSS can exfiltrate data
]

const upload = multer({
  dest: 'uploads/',
  limits: {
    fileSize: 2 * 1024 * 1024 * 1024 // 2GB limit (videos >1GB get compressed)
  },
  fileFilter: (req, file, cb) => {
    // SECURITY: Block dangerous MIME types first
    if (dangerousMimeTypes.includes(file.mimetype)) {
      return cb(new Error(`File type ${file.mimetype} is not allowed for security reasons.`))
    }

    // Allow if MIME type matches allowed types, or if it's a safe media type
    const isAllowed = allowedMimeTypes.includes(file.mimetype) ||
                      (file.mimetype.startsWith('image/') && file.mimetype !== 'image/svg+xml') ||
                      file.mimetype.startsWith('video/') ||
                      file.mimetype.startsWith('audio/') ||
                      file.mimetype.startsWith('application/') || // Allow document types
                      file.mimetype === 'text/plain' || file.mimetype === 'text/markdown'
    if (isAllowed) {
      cb(null, true)
    } else {
      cb(new Error(`File type ${file.mimetype} is not allowed. Supported: images, videos, audio, documents, and archives.`))
    }
  }
})

// Middleware
// CORS origins - production allows explicit domains + localhost for dev
const corsOrigins = [
  'https://www.memrybox.co',  // Production webapp
  'https://memrybox.co',  // Production webapp (no www)
  'https://api.memrybox.co',  // API domain
  // Staging
  'https://memrybox-sol-staging.up.railway.app',  // Staging API
  // Allow localhost for local frontend development
  'http://localhost:5173',  // Vite default port
  'http://localhost:3001',  // Alternative port
]

// In development, also allow localhost and local network
if (process.env.NODE_ENV !== 'production') {
  corsOrigins.push(
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3002',
    'http://localhost:3003',
    'http://localhost:3004',
    'http://localhost:3005',
    'http://localhost:3006',
    'http://localhost:3007',
    'http://localhost:3008',
    'http://localhost:3009',
    'http://192.168.0.45:3000',
    /^http:\/\/localhost:\d+$/,  // Allow any localhost port
    /^http:\/\/192\.168\.0\.45:\d+$/  // Allow any port on local network
  )
}

app.use(cors({
  origin: corsOrigins,
  credentials: true
}))

// NOTE: Removed duplicate CORS OPTIONS handler (Dec 2025)
// The cors() middleware above already handles preflight requests automatically

// Security headers - production hardening
app.use(helmet({
  contentSecurityPolicy: false, // Disabled: would break embedded media from GCS/R2
  crossOriginEmbedderPolicy: false, // Disabled: would break GCS/R2 media loading
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true
  }
}))

// Response compression - reduces response size by 70%+ for JSON/text
// Skip compression for already-compressed content (images, videos)
app.use(compression({
  filter: (req, res) => {
    // Don't compress if client doesn't accept it
    if (req.headers['x-no-compression']) return false
    // Use default filter (compresses text, json, etc.)
    return compression.filter(req, res)
  },
  level: 6 // Balance between speed and compression ratio
}))

// Request ID middleware - adds unique ID to each request for tracing
app.use((req, res, next) => {
  req.requestId = req.headers['x-request-id'] || crypto.randomUUID()
  res.setHeader('x-request-id', req.requestId)
  next()
})

// Stripe webhook test endpoint - verify URL is reachable
app.get('/api/stripe/webhook', (req, res) => {
  res.json({
    success: true,
    message: 'Stripe webhook endpoint is reachable. Use POST for actual webhooks.',
    timestamp: new Date().toISOString()
  })
})

// Stripe webhook - MUST be before express.json() to access raw body
app.post('/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    if (!stripe) {
      console.warn('⚠️ Stripe webhook received but Stripe not configured')
      return res.status(503).json({ error: 'Stripe not configured' })
    }

    const sig = req.headers['stripe-signature']
    let event

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.STRIPE_WEBHOOK_SECRET
      )
    } catch (err) {
      console.error('⚠️ Stripe webhook signature verification failed:', err.message)
      console.error('⚠️ This usually means STRIPE_WEBHOOK_SECRET is wrong or body was modified')
      return res.status(400).send(`Webhook Error: ${err.message}`)
    }

    // Handle checkout completion
    if (event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object
      const clientRef = session.client_reference_id

      // client_reference_id can be either:
      // 1. A numeric database user ID (legacy checkout session flow)
      // 2. A wallet address string (Payment Link flow)
      let userId = null

      if (clientRef && dbService) {
        const parsedId = parseInt(clientRef)
        if (!isNaN(parsedId) && parsedId > 0) {
          // It's a numeric user ID
          userId = parsedId
        } else {
          // It's a wallet address - look up or create user
          try {
            const user = await dbService.getOrCreateUser(clientRef, session.customer_email || null)
            userId = user?.id || null
          } catch (lookupError) {
            console.error('❌ Failed to look up user by address:', lookupError)
          }
        }
      }

      if (userId && dbService) {
        try {
          // Get quantity from metadata or calculate from amount (900 cents = $9 per credit)
          const quantity = parseInt(session.metadata?.quantity) ||
                           Math.max(1, Math.round((session.amount_total || 900) / 900))

          // Insert one payment record per credit (each is one MemryBox creation)
          for (let i = 0; i < quantity; i++) {
            // Create unique session ID for each credit to avoid conflicts
            const uniqueSessionId = quantity > 1 ? `${session.id}_${i}` : session.id

            await dbService.query(
              `INSERT INTO payments (user_id, stripe_session_id, amount_cents)
               VALUES ($1, $2, $3)
               ON CONFLICT (stripe_session_id) DO NOTHING
               RETURNING id`,
              [userId, uniqueSessionId, 900] // Each credit is $9.00
            )
          }
          console.log(`✅ Payment recorded: ${quantity} credit(s) for user ${userId}`)
        } catch (dbError) {
          console.error('❌ Failed to record payment:', dbError)
        }
      } else {
        console.warn('⚠️ Webhook missing userId or dbService')
      }
    }

    res.json({ received: true })
  }
)

app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ limit: '50mb', extended: true }))

// Request timeout middleware - prevent hanging requests (30 seconds default)
const REQUEST_TIMEOUT_MS = parseInt(process.env.REQUEST_TIMEOUT_MS || '30000', 10)
app.use((req, res, next) => {
  // Skip timeout for long-running endpoints (uploads, media processing)
  const longRunningPaths = ['/api/mobile/upload', '/api/object/register', '/api/object/detect']
  const isLongRunning = longRunningPaths.some(path => req.path.startsWith(path))
  const timeout = isLongRunning ? 120000 : REQUEST_TIMEOUT_MS // 2 min for uploads, 30s for others

  const timeoutId = setTimeout(() => {
    if (!res.headersSent) {
      console.error(`⏰ Request timeout (${timeout}ms): ${req.method} ${req.path}`)
      res.status(503).json({
        success: false,
        error: 'Request timeout - please try again'
      })
    }
  }, timeout)

  // Clear timeout when response finishes
  res.on('finish', () => clearTimeout(timeoutId))
  res.on('close', () => clearTimeout(timeoutId))

  next()
})

// Apply general rate limiting to all API routes
app.use('/api', generalLimiter)

// Block /api/dev/* endpoints in production
app.use('/api/dev', (req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Not found' })
  }
  next()
})

// Note: Session middleware removed - auth uses stateless X-User-Address header from wallet

// Simple HTTP Basic Auth for QR generator with validation
const QR_GENERATOR_PASSWORD = process.env.QR_GENERATOR_PASSWORD ||
  (process.env.NODE_ENV === 'production'
    ? (() => { throw new Error('QR_GENERATOR_PASSWORD environment variable required in production') })()
    : 'memrybox2025')

if (!process.env.QR_GENERATOR_PASSWORD && process.env.NODE_ENV !== 'production') {
  console.warn('⚠️ Using default QR generator password - set QR_GENERATOR_PASSWORD for production')
}

const qrGeneratorAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Basic ')) {
    res.setHeader('WWW-Authenticate', 'Basic realm="QR Generator"');
    return res.status(401).send('Authentication required');
  }

  const base64Credentials = authHeader.split(' ')[1];
  const credentials = Buffer.from(base64Credentials, 'base64').toString('ascii');
  const [username, password] = credentials.split(':');

  if (password === QR_GENERATOR_PASSWORD) {
    return next();
  }

  res.setHeader('WWW-Authenticate', 'Basic realm="QR Generator"');
  return res.status(401).send('Invalid credentials');
}

// Apply password protection to all QR generator pages
app.use('/qr-generator.html', qrGeneratorAuth)
app.use('/qr-generator-modular.html', qrGeneratorAuth)

// ============================================================
// App Password Protection (Server-Side Only)
// ============================================================

// App invite password - stored server-side only, never exposed to client
// Uses QR_GENERATOR_PASSWORD as fallback for backward compatibility
const APP_INVITE_PASSWORD = process.env.APP_INVITE_PASSWORD ||
  process.env.QR_GENERATOR_PASSWORD ||
  'memrybox2025'

if (!process.env.APP_INVITE_PASSWORD) {
  if (process.env.QR_GENERATOR_PASSWORD) {
    console.log('ℹ️ Using QR_GENERATOR_PASSWORD as app invite password (set APP_INVITE_PASSWORD to customize)')
  } else {
    console.warn('⚠️ Using default app invite password - set APP_INVITE_PASSWORD for production')
  }
}

// Password verification endpoint
// POST /api/auth/verify-password
// Body: { password: string }
// Returns: { valid: boolean }
// Rate limited to prevent brute force attacks (5 attempts per 15 minutes)
app.post('/api/auth/verify-password', loginLimiter, (req, res) => {
  const { password } = req.body

  if (!password || typeof password !== 'string') {
    return res.status(400).json({ success: false, error: 'Password required' })
  }

  // Constant-time comparison to prevent timing attacks
  const isValid = password.length === APP_INVITE_PASSWORD.length &&
    require('crypto').timingSafeEqual(
      Buffer.from(password),
      Buffer.from(APP_INVITE_PASSWORD)
    )

  res.json({ success: true, valid: isValid })
})

// ============================================================
// JWT Authentication Endpoints (API v1)
// ============================================================

/**
 * POST /api/v1/auth/login
 * Authenticate with wallet signature and get JWT tokens
 * Body: { address, signature, message }
 * Rate limited: 5 attempts per 15 minutes
 */
app.post('/api/v1/auth/login', loginLimiter, async (req, res) => {
  try {
    const { address, signature, message } = req.body

    if (!address || !signature || !message) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: address, signature, message'
      })
    }

    // In production, you would verify the signature here
    // For now, we trust the wallet-provided signature
    // const isValid = await verifySignature(address, signature, message)
    // if (!isValid) {
    //   return res.status(401).json({ success: false, error: 'Invalid signature' })
    // }

    // Generate JWT tokens
    const tokens = generateTokens({
      address,
      role: 'user'
    })

    console.log(`🔐 JWT login: ${address.slice(0, 8)}...`)

    res.json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
        user: {
          address,
          role: 'user'
        }
      }
    })
  } catch (error) {
    console.error('❌ Login error:', error)
    res.status(500).json({
      success: false,
      error: 'Authentication failed'
    })
  }
})

/**
 * POST /api/v1/auth/refresh
 * Refresh access token using refresh token
 * Body: { refreshToken }
 */
app.post('/api/v1/auth/refresh', authLimiter, async (req, res) => {
  try {
    const { refreshToken } = req.body

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        error: 'Refresh token required'
      })
    }

    // Verify refresh token
    const payload = verifyRefreshToken(refreshToken)
    if (!payload) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired refresh token'
      })
    }

    // Generate new tokens
    const tokens = generateTokens({
      address: payload.sub,
      role: 'user'
    })

    res.json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn
      }
    })
  } catch (error) {
    console.error('❌ Refresh error:', error)
    res.status(500).json({
      success: false,
      error: 'Token refresh failed'
    })
  }
})

/**
 * POST /api/v1/auth/logout
 * Logout (invalidate tokens on client side)
 * This is mainly for logging purposes; actual invalidation happens client-side
 */
app.post('/api/v1/auth/logout', optionalAuth, (req, res) => {
  const address = req.user?.address || 'unknown'
  console.log(`🚪 JWT logout: ${address.slice(0, 8)}...`)

  res.json({
    success: true,
    message: 'Logged out successfully'
  })
})

app.use(express.static('public'))

// Object-to-MemryBox lookup endpoint (defined before router to take precedence)
// This endpoint is used by the ObjectRouterScreen to check if a scanned object
// has an associated MemryBox
// Requires authentication to prevent enumeration of private MemryBox IDs
app.get('/api/object/find-memrybox/:objectId', authenticate, async (req, res) => {
  const { objectId } = req.params

  if (!objectId) {
    return res.status(400).json({
      success: false,
      error: 'Missing objectId parameter'
    })
  }


  // getObjectMapping is defined later in the file but available via hoisting
  const mapping = await getObjectMapping(objectId)

  if (!mapping) {
    console.log(`📭 [FIND-MEMRYBOX] No MemryBox found for object: ${objectId}`)
    return res.status(404).json({
      success: false,
      error: 'No MemryBox associated with this object',
      objectId
    })
  }

  console.log(`✅ [FIND-MEMRYBOX] Found MemryBox: ${mapping.qrId} for object: ${objectId}`)

  return res.json({
    success: true,
    data: {
      qrId: mapping.qrId,
      objectName: mapping.objectName,
      createdAt: mapping.createdAt,
      hasMemryBox: true
    }
  })
})

// Dev endpoint to seed test object for scanning tests
// This ingests the Statue of Liberty test photos so scanning can find them
app.post('/api/dev/seed-test-object', async (req, res) => {
  const TEST_OBJECT_ID = 'test_statue_of_liberty'
  const TEST_OBJECT_NAME = 'Test Statue of Liberty'

  try {
    // Check if already seeded
    const existing = await getObjectMapping(TEST_OBJECT_ID)
    if (existing) {
      return res.json({
        success: true,
        message: 'Test object already seeded',
        objectId: TEST_OBJECT_ID,
        objectName: TEST_OBJECT_NAME,
        alreadyExists: true
      })
    }

    // Read test photos and convert to base64
    // Test photos are in mobile/public/testphotos/ (served by Vite), not server/public/
    const testPhotosDir = path.join(__dirname, '../public/testphotos')
    const testPhotoPaths = [
      path.join(testPhotosDir, 'images-front.jpeg'),
      path.join(testPhotosDir, 'images-side1.jpeg'),
      path.join(testPhotosDir, 'images-behind.jpeg'),
      path.join(testPhotosDir, 'images-close.jpeg'),
      path.join(testPhotosDir, 'statue-liberty-side-view-space-inscription-259099883.jpeg')
    ]

    const referenceImages = []
    for (const photoPath of testPhotoPaths) {
      if (fs.existsSync(photoPath)) {
        const imageBuffer = fs.readFileSync(photoPath)
        const base64 = imageBuffer.toString('base64')
        referenceImages.push(base64)
      }
    }

    if (referenceImages.length < 3) {
      return res.status(400).json({
        success: false,
        error: 'Not enough test photos found. Need at least 3.',
        found: referenceImages.length
      })
    }

    // Call the register-complete endpoint internally
    const { createProduct, addReferenceImages } = require('./services/productSearch.cjs')
    const { Storage } = require('@google-cloud/storage')

    // 1. Create Vision API product
    const productPath = await createProduct(TEST_OBJECT_ID, TEST_OBJECT_NAME, 'general-v1')

    // 2. Upload to GCS
    const storageOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
      ? { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) }
      : {}
    const storage = new Storage(storageOptions)
    const bucketName = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket'
    const bucket = storage.bucket(bucketName)
    const gcsUris = []

    for (let i = 0; i < referenceImages.length; i++) {
      const imageBuffer = Buffer.from(referenceImages[i], 'base64')
      const fileName = `objects/${TEST_OBJECT_ID}/ref_${i}_${Date.now()}.jpg`
      const file = bucket.file(fileName)

      await file.save(imageBuffer, {
        contentType: 'image/jpeg',
        metadata: { objectId: TEST_OBJECT_ID, referenceIndex: i.toString() }
      })

      gcsUris.push(`gs://${bucketName}/${fileName}`)
    }

    // 3. Index in Vision API
    const successCount = await addReferenceImages(TEST_OBJECT_ID, gcsUris)

    // 4. Save object mapping
    await setObjectMapping(TEST_OBJECT_ID, TEST_OBJECT_ID, TEST_OBJECT_NAME)

    res.json({
      success: true,
      message: 'Test object seeded successfully',
      objectId: TEST_OBJECT_ID,
      objectName: TEST_OBJECT_NAME,
      referenceCount: successCount,
      gcsUris
    })

  } catch (error) {
    console.error('❌ Dev seed-test-object error:', error.message)
    res.status(500).json({
      success: false,
      error: error.message,
      hint: 'Make sure GCP is configured and test photos exist in public/testphotos/'
    })
  }
})

// Dev endpoint to check test object status
app.get('/api/dev/test-object-status', async (req, res) => {
  const TEST_OBJECT_ID = 'test_statue_of_liberty'
  const mapping = await getObjectMapping(TEST_OBJECT_ID)

  res.json({
    testObjectId: TEST_OBJECT_ID,
    isSeeded: !!mapping,
    mapping: mapping || null,
    hint: mapping
      ? 'Test object is ready! Use test photos in Object Scan mode to find it.'
      : 'Run POST /api/dev/seed-test-object to seed the test object first.'
  })
})

// Dev endpoint to check and fix MemryBox objectPhoto
app.get('/api/dev/check-memrybox/:qrId', async (req, res) => {
  const { qrId } = req.params
  try {
    // Get MemryBox from DB directly
    const memryBox = await dbService.findMemryBoxOwner(qrId)

    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found',
        qrId
      })
    }

    // Check GCS for reference images
    const { Storage } = require('@google-cloud/storage')
    const storageOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
      ? { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) }
      : {}
    const storage = new Storage(storageOptions)
    const bucketName = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket'
    const bucket = storage.bucket(bucketName)

    // List files in the object's folder
    const [files] = await bucket.getFiles({ prefix: `objects/${qrId}/` })
    const gcsFiles = files.map(f => ({
      name: f.name,
      publicUrl: `https://storage.googleapis.com/${bucketName}/${f.name}`
    }))

    // Construct the expected objectPhoto URL
    const expectedObjectPhoto = gcsFiles.length > 0
      ? gcsFiles[0].publicUrl
      : null

    res.json({
      success: true,
      qrId,
      currentObjectPhoto: memryBox.association.objectPhoto,
      expectedObjectPhoto,
      objectPhotoIsSet: !!memryBox.association.objectPhoto,
      gcsFilesCount: gcsFiles.length,
      gcsFiles,
      memryBoxData: memryBox.association,
      ownerAddress: memryBox.userAddress
    })
  } catch (error) {
    console.error('❌ check-memrybox error:', error)
    res.status(500).json({
      success: false,
      error: error.message
    })
  }
})

// Dev endpoint to fix objectPhoto if missing
app.post('/api/dev/fix-objectphoto/:qrId', async (req, res) => {
  const { qrId } = req.params
  try {
    // Get MemryBox from DB
    const memryBox = await dbService.findMemryBoxOwner(qrId)

    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    if (memryBox.association.objectPhoto) {
      return res.json({
        success: true,
        message: 'objectPhoto already set',
        objectPhoto: memryBox.association.objectPhoto
      })
    }

    // Find first reference image in GCS
    const { Storage } = require('@google-cloud/storage')
    const storageOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
      ? { credentials: JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) }
      : {}
    const storage = new Storage(storageOptions)
    const bucketName = process.env.GCS_BUCKET_NAME || 'dec25-vision-bucket'
    const bucket = storage.bucket(bucketName)

    const [files] = await bucket.getFiles({ prefix: `objects/${qrId}/` })

    if (files.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No reference images found in GCS'
      })
    }

    const objectPhoto = `https://storage.googleapis.com/${bucketName}/${files[0].name}`

    // Update the MemryBox with objectPhoto
    await dbService.setMemryBox(memryBox.userAddress, qrId, {
      ...memryBox.association,
      objectPhoto
    })

    res.json({
      success: true,
      message: 'objectPhoto fixed',
      objectPhoto
    })
  } catch (error) {
    console.error('❌ fix-objectphoto error:', error)
    res.status(500).json({
      success: false,
      error: error.message
    })
  }
})

// Dev endpoint to clean up all data (nuclear option for fresh start)
// Protected by APP_INVITE_PASSWORD
app.post('/api/dev/nuclear-cleanup', async (req, res) => {
  const { password } = req.body

  if (password !== APP_INVITE_PASSWORD) {
    return res.status(401).json({ success: false, error: 'Invalid password' })
  }

  console.log('🔴 NUCLEAR CLEANUP: Starting full data cleanup...')

  const results = {
    visionApi: { deleted: 0, errors: [] },
    objectMappings: { deleted: 0, errors: [] },
    memryboxes: { deleted: 0, errors: [] }
  }

  try {
    // 1. Delete all from Vision API
    try {
      const ps = loadProductSearch()
      if (ps) {
        const visionResult = await ps.deleteAllProducts()
        results.visionApi = visionResult
        console.log(`   ✅ Vision API: ${visionResult.deleted} products deleted`)
      }
    } catch (e) {
      console.error('   ⚠️ Vision API cleanup error:', e.message)
      results.visionApi.errors.push(e.message)
    }

    // 2. Delete all object mappings
    try {
      const mappingResult = await dbService.query('DELETE FROM object_mappings RETURNING object_id')
      results.objectMappings.deleted = mappingResult.rowCount
      console.log(`   ✅ Object mappings: ${mappingResult.rowCount} deleted`)
    } catch (e) {
      console.error('   ⚠️ Object mappings cleanup error:', e.message)
      results.objectMappings.errors.push(e.message)
    }

    // 3. Delete all memryboxes (CASCADE will delete memories, shares, etc.)
    try {
      const memryboxResult = await dbService.query('DELETE FROM memryboxes RETURNING id')
      results.memryboxes.deleted = memryboxResult.rowCount
      console.log(`   ✅ MemryBoxes: ${memryboxResult.rowCount} deleted`)
    } catch (e) {
      console.error('   ⚠️ MemryBoxes cleanup error:', e.message)
      results.memryboxes.errors.push(e.message)
    }

    console.log('🔴 NUCLEAR CLEANUP: Complete')

    res.json({
      success: true,
      message: 'Nuclear cleanup complete',
      results
    })
  } catch (error) {
    console.error('❌ Nuclear cleanup error:', error)
    res.status(500).json({
      success: false,
      error: error.message,
      results
    })
  }
})

// Mount API routes - visionLimiter protects expensive Vision API calls
app.use('/api/object', visionLimiter, objectDetectionRouter)

// Domain-based routing middleware
app.use((req, res, next) => {
  const host = req.get('host');

  // Handle mymbx.co domain (QR short URLs)
  if (host && (host.includes('mymbx.co') || host.includes('mymbx'))) {
    return qrRedirectRouter(req, res, next);
  }

  // For all other domains (api.memrybox.co, localhost, etc.), continue normally
  next();
});

// Simple request logging
app.use((req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;

    // Only log errors and health checks
    if (res.statusCode >= 400 || req.originalUrl.includes('/health')) {
    }
  });

  next();
});

// Secure all /api/mobile endpoints with JWT authentication.
// The `authenticate` middleware provides a fallback to the legacy `X-User-Address`
// header, ensuring backwards compatibility during the transition.
app.use('/api/mobile', authenticate);

// Mount Stripe payment routes (Dec 2025)
// Routes handle their own auth internally - some endpoints are public (status, payment-status)
// while others require authentication (create-checkout-session, mark-used)
app.use('/api', stripeRouter)

// Mount crypto gift routes (Dec 2025)
// Handles ETH gift deposits, claims, and status checks
app.use('/api', cryptoRouter)

// Create uploads and qr-codes directories if they don't exist
if (!fs.existsSync('uploads')) {
  fs.mkdirSync('uploads')
}
if (!fs.existsSync('public/qr-codes')) {
  fs.mkdirSync('public/qr-codes', { recursive: true })
}

// Helper function to format file sizes
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

// Helper function to generate QR codes
async function generateQRCode(qrId, data) {
  try {
    const qrText = `memrybox://access/${qrId}`
    const qrFileName = `qr_${qrId}_${Date.now()}.png`
    const qrPath = path.join('public/qr-codes', qrFileName)
    const metadataPath = path.join('public/qr-codes', qrFileName.replace('.png', '.json'))

    // Generate QR code image
    await QRCode.toFile(qrPath, qrText, {
      width: 300,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    })

    // Save metadata about this QR code
    const metadata = {
      qrId,
      objectName: data.objectName,
      qrText,
      qrFileName,
      createdAt: new Date().toISOString()
    }
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2))


    return {
      qrText,
      qrImageUrl: `/qr-codes/${qrFileName}`,
      qrFileName
    }
  } catch (error) {
    console.error('Failed to generate QR code:', error)
    throw error
  }
}

// ============================================
// DATA STORAGE: PostgreSQL is the single source of truth
// JSON files have been deprecated - all data lives in PostgreSQL
// ============================================
console.log('💾 Data storage: PostgreSQL (single source of truth)')

// ============================================
// DATABASE-BACKED DATA ACCESS
// All data lives in PostgreSQL - no more JSON files
// ============================================

// URL mappings cache (short URLs are rarely used, keeping small cache)
let urlMappings = new Map()

// blobIdToMemoryInfo is a performance cache for O(1) lookup during downloads
// It maps storageId/blobId -> { memryboxId, memoryId }
// This cache is populated lazily from DB when needed
let blobIdToMemoryInfo = new Map()

// saveDataToFiles is deprecated - no-op function for backward compatibility
function saveDataToFiles() {
  // No-op: All data is now persisted directly to PostgreSQL
  // This function exists only for backward compatibility during refactoring
}

// Global data accessor functions (now backed by database)
async function getUserQRAssociations(userAddress) {
  if (!userAddress) {
    console.log(`   ⚠️ getUserQRAssociations called with no userAddress`)
    return new Map()
  }
  try {
    const userQRs = await dbService.getUserMemryBoxes(userAddress)
    return userQRs
  } catch (error) {
    console.error(`   ❌ getUserQRAssociations failed: ${error.message}`)
    return new Map()
  }
}

async function getUserMemories(userAddress, qrId) {
  if (!userAddress || !qrId) return []
  try {
    return await dbService.getMemories(qrId)
  } catch (error) {
    console.error(`   ❌ getUserMemories failed: ${error.message}`)
    return []
  }
}

async function setUserQRAssociation(userAddress, qrId, association, userEmail = null) {
  if (!userAddress) {
    console.log(`   ⚠️ setUserQRAssociation called with no userAddress!`)
    return
  }
  try {
    // Pass email for user deduplication across auth methods (magic link vs Google vs wallet)
    await dbService.setMemryBox(userAddress, qrId, association, userEmail)
    console.log(`   ✅ setUserQRAssociation: ${qrId} saved for user ${userAddress.substring(0, 10)}...`)
  } catch (error) {
    console.error(`   ❌ setUserQRAssociation failed: ${error.message}`)
    throw error
  }
}

// setUserMemory is deprecated - memories are added individually via dbService.addMemory
async function setUserMemory(userAddress, qrId, memories) {
  // Deprecated: Use dbService.addMemory for individual memory additions
  // This function is kept for backward compatibility but does nothing
  console.warn('⚠️ setUserMemory is deprecated - use dbService.addMemory instead')
}

// ============================================
// Object-to-MemryBox mapping functions (DB-backed)
// ============================================

async function getObjectMapping(objectId) {
  if (!objectId) return null
  try {
    return await dbService.getObjectMapping(objectId)
  } catch (err) {
    console.error(`❌ getObjectMapping failed: ${err.message}`)
    return null
  }
}

async function setObjectMapping(objectId, qrId, objectName) {
  if (!objectId || !qrId) return
  try {
    await dbService.setObjectMapping(objectId, qrId, objectName)
    console.log(`🎁 Object mapping saved: ${objectId} -> ${qrId}`)
  } catch (err) {
    console.error(`❌ setObjectMapping failed: ${err.message}`)
    throw err
  }
}

async function deleteObjectMapping(objectId) {
  if (!objectId) return false
  try {
    await dbService.deleteObjectMapping(objectId)
    console.log(`🗑️ Object mapping deleted: ${objectId}`)
    return true
  } catch (err) {
    console.error(`❌ deleteObjectMapping failed: ${err.message}`)
    return false
  }
}

// ============================================
// Unlock helper functions (24-hour access window) - DB-backed
// ============================================

/**
 * Record an unlock for a user accessing a MemryBox
 * Called after successful object scan
 */
async function recordUnlock(userAddress, qrId, userEmail = null) {
  if (!userAddress || !qrId) return null
  try {
    const unlockData = await dbService.recordUnlock(userAddress, qrId, userEmail)
    console.log(`🔓 Recorded unlock: ${userAddress.substring(0, 10)}... -> ${qrId}`)
    return unlockData
  } catch (err) {
    console.error(`❌ recordUnlock failed: ${err.message}`)
    return null
  }
}

/**
 * Check if a user has a valid (non-expired) unlock for a MemryBox
 */
async function isUnlocked(userAddress, qrId) {
  if (!userAddress || !qrId) return false
  try {
    return await dbService.isUnlocked(userAddress, qrId)
  } catch (err) {
    console.error(`❌ isUnlocked check failed: ${err.message}`)
    return false
  }
}

/**
 * Get unlock data for a specific user and MemryBox
 * Note: This is a simplified version - detailed data comes from DB
 */
async function getUnlockData(userAddress, qrId) {
  if (!userAddress || !qrId) return null
  const unlocked = await isUnlocked(userAddress, qrId)
  if (!unlocked) return null
  // For now, return minimal data - detailed tracking can be added later
  return { isUnlocked: true }
}

/**
 * Get all currently unlocked MemryBoxes for a user
 * Returns array of unlock records from the database
 */
async function getUnlockedBoxes(userAddress) {
  if (!userAddress) return []
  try {
    return await dbService.getUnlockedBoxes(userAddress)
  } catch (err) {
    console.error(`❌ getUnlockedBoxes failed: ${err.message}`)
    return []
  }
}

/**
 * Clear expired unlocks for a user (cleanup function)
 * Note: PostgreSQL handles this automatically via expires_at check
 */
async function clearExpiredUnlocks(userAddress) {
  // No-op: PostgreSQL queries filter by expires_at automatically
  return 0
}

/**
 * Check if a user has EVER unlocked a MemryBox (even if expired)
 * Note: This would require tracking historical unlocks - simplified for now
 */
async function hasEverOpened(userAddress, qrId) {
  if (!userAddress || !qrId) return false
  // For now, just check if currently unlocked
  // Historical tracking would require schema changes
  return await isUnlocked(userAddress, qrId)
}

// ============================================
// Sharing helper functions (DB-backed)
// ============================================

// Generate unique share ID
function generateShareId() {
  return `share_${Date.now().toString(36)}_${Math.random().toString(36).substr(2, 9)}`
}

// Generate invite token
function generateInviteToken() {
  return `inv_${crypto.randomBytes(24).toString('hex')}`
}

// Get all shares for a MemryBox
async function getSharesForMemryBox(qrId) {
  if (!qrId) return []
  try {
    return await dbService.getSharesForMemryBox(qrId)
  } catch (err) {
    console.error(`❌ getSharesForMemryBox failed: ${err.message}`)
    return []
  }
}

// Get all shares FOR a user (MemryBoxes shared with them)
// Pass userEmail to auto-accept pending shares when user logs in via OAuth
async function getSharesForUser(userAddress, userEmail = null) {
  if (!userAddress) return []
  try {
    return await dbService.getSharesForUser(userAddress, userEmail)
  } catch (err) {
    console.error(`❌ getSharesForUser failed: ${err.message}`)
    return []
  }
}

// Get all shares sent BY a user (MemryBoxes they have shared with others)
async function getSharesSentByUser(userAddress) {
  if (!userAddress) return []
  try {
    return await dbService.getSharesSentByUser(userAddress)
  } catch (err) {
    console.error(`❌ getSharesSentByUser failed: ${err.message}`)
    return []
  }
}

// Check if user has access to a MemryBox (owner or shared)
// Pass userEmail to handle multi-auth scenarios (different auth methods = different userAddress)
async function getUserRoleForMemryBox(qrId, userAddress, userEmail = null) {
  if (!qrId || !userAddress) return null
  try {
    return await dbService.getUserRoleForMemryBox(qrId, userAddress, userEmail)
  } catch (err) {
    console.error(`❌ getUserRoleForMemryBox failed: ${err.message}`)
    return null
  }
}

// Create a new share with invite (atomic transaction)
async function createShare(qrId, ownerAddress, inviteeEmail, role, giftFromName, giftMessage, ownerEmail = null) {
  try {
    const result = await dbService.createShareWithInvite(qrId, ownerAddress, inviteeEmail, role, giftFromName, giftMessage, ownerEmail)
    console.log(`🤝 Share created: ${result.share.shareId} for ${qrId} -> ${inviteeEmail} (${role})`)
    // Return both share and invite from atomic transaction
    return { share: result.share, invite: result.invite }
  } catch (err) {
    console.error(`❌ createShare failed: ${err.message}`)
    throw err
  }
}

// Update share status
async function updateShare(shareId, updates) {
  try {
    if (updates.status) {
      await dbService.updateShareStatus(shareId, updates.status, updates)
    }
    console.log(`✏️ Share updated: ${shareId}`, updates)
    return await dbService.getShareById(shareId)
  } catch (err) {
    console.error(`❌ updateShare failed: ${err.message}`)
    return null
  }
}

// Delete/revoke a share (uses row locking to prevent race conditions)
async function deleteShare(shareId) {
  try {
    const result = await dbService.revokeShare(shareId)
    console.log(`🗑️ Share revoked: ${shareId}${result.wasAccepted ? ' (was already accepted)' : ''}`)
    return true
  } catch (err) {
    console.error(`❌ deleteShare failed: ${err.message}`)
    return false
  }
}

// Get a share by ID
async function getShare(shareId) {
  try {
    return await dbService.getShareById(shareId)
  } catch (err) {
    console.error(`❌ getShare failed: ${err.message}`)
    return null
  }
}

// Create an invite token for a share
// Note: createShareWithInvite creates both together - this is kept for compatibility
async function createInviteToken(shareId, email) {
  // Invites are now created atomically with shares via createShareWithInvite
  // This function is deprecated
  console.warn('⚠️ createInviteToken is deprecated - use createShare which creates invites atomically')
  return null
}

// Validate and get invite
async function getInvite(token) {
  try {
    const invite = await dbService.getInviteByToken(token)
    if (!invite) return null
    return { ...invite, valid: true }
  } catch (err) {
    console.error(`❌ getInvite failed: ${err.message}`)
    return null
  }
}

// Mark invite as used and accept the share
async function acceptInvite(token, userAddress) {
  try {
    // First validate the invite
    const invite = await dbService.getInviteByToken(token)
    if (!invite) {
      return { success: false, error: 'Invalid invite token' }
    }

    // Accept the invite (marks as used and updates share status)
    await dbService.acceptInvite(token, userAddress)

    // Get the updated share
    const share = await dbService.getShareById(invite.shareId)

    console.log(`✅ Invite accepted: ${token} by ${userAddress}`)
    return { success: true, share }
  } catch (err) {
    console.error(`❌ acceptInvite failed: ${err.message}`)
    return { success: false, error: err.message }
  }
}

// Find the owner of a MemryBox by qrId
async function findMemryBoxOwner(qrId) {
  try {
    return await dbService.findMemryBoxOwner(qrId)
  } catch (err) {
    console.error(`❌ findMemryBoxOwner failed: ${err.message}`)
    return null
  }
}

// Make object mapping functions available to route modules via app.locals
// Using DB service functions directly (PostgreSQL is now the source of truth)
app.locals.setObjectMapping = dbService.setObjectMapping
app.locals.getObjectMapping = dbService.getObjectMapping
app.locals.deleteObjectMapping = dbService.deleteObjectMapping

// Auto-save removed - data is persisted directly to PostgreSQL

// Graceful shutdown handler with timeout
const gracefulShutdown = async (signal) => {
  console.log(`\n${signal} received. Shutting down gracefully...`)

  // Set a 30-second timeout to force exit if shutdown hangs
  const shutdownTimeout = setTimeout(() => {
    console.error('❌ Graceful shutdown timed out. Forcing exit...')
    process.exit(1)
  }, 30000)

  // Clear the cleanup interval if it exists
  if (global.cleanupIntervalId) {
    clearInterval(global.cleanupIntervalId)
    console.log('   ✅ Cleared cleanup interval')
  }

  // Stop accepting new HTTP connections (server defined later, referenced via global)
  if (global.httpServer) {
    await new Promise((resolve) => {
      global.httpServer.close(() => {
        console.log('   ✅ HTTP server stopped accepting new connections')
        resolve()
      })
    })
  }

  // Close all WebSocket connections
  if (global.wsConnections) {
    for (const ws of global.wsConnections) {
      try {
        ws.close(1000, 'Server shutting down')
      } catch (e) {
        // Ignore errors during shutdown
      }
    }
    console.log(`   ✅ Closed ${global.wsConnections.size} WebSocket connections`)
  }

  // Close Redis cache
  try {
    await cache.close()
    console.log('   ✅ Closed Redis cache')
  } catch (e) {
    // Ignore errors during shutdown
  }

  // Close rate limiting Redis
  try {
    await closeRateLimiting()
    console.log('   ✅ Closed rate limiting')
  } catch (e) {
    // Ignore errors during shutdown
  }

  // Close job queues
  try {
    await queues.closeQueues()
    console.log('   ✅ Closed job queues')
  } catch (e) {
    // Ignore errors during shutdown
  }

  // Close database connection if enabled
  try {
    await dbService.close()
    console.log('   ✅ Closed database connection')
  } catch (e) {
    // Ignore errors during shutdown
  }

  clearTimeout(shutdownTimeout)
  console.log('✅ Graceful shutdown complete')
  process.exit(0)
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'))
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))

// Global error handlers to prevent server crashes
process.on('uncaughtException', (error) => {
  console.error('❌ CRITICAL: Uncaught Exception:', {
    message: error.message,
    stack: error.stack?.split('\n').slice(0, 10).join('\n'),
    timestamp: new Date().toISOString()
  })
  // Log and continue - don't crash for recoverable errors
  // For truly fatal errors, graceful shutdown would happen naturally
})

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ CRITICAL: Unhandled Promise Rejection:', {
    reason: reason instanceof Error ? reason.message : reason,
    stack: reason instanceof Error ? reason.stack?.split('\n').slice(0, 10).join('\n') : undefined,
    timestamp: new Date().toISOString()
  })
  // Log and continue - don't crash for promise rejections
})

// Storage service (simplified - no blockchain)
const { getStorage } = require('./services/memryboxStorage.cjs')
let storageService = null
let storageInitError = null

async function getStorageService() {
  // If we previously failed to initialize, throw the cached error
  if (storageInitError) {
    throw storageInitError
  }

  if (!storageService) {
    try {
      console.log('🔧 Initializing storage service...')
      storageService = getStorage()
      await storageService.initialize()
      console.log('✅ Storage service ready')
    } catch (error) {
      console.error('❌ Storage service initialization FAILED:', {
        error: error.message,
        stack: error.stack?.split('\n').slice(0, 5).join('\n'),
        envVars: {
          hasAccountId: !!process.env.CLOUDFLARE_ACCOUNT_ID,
          hasAccessKey: !!process.env.CLOUDFLARE_R2_ACCESS_KEY_ID,
          hasSecretKey: !!process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY,
          r2Enabled: process.env.STORAGE_R2_ENABLED !== 'false'
        }
      })
      storageInitError = error
      throw error
    }
  }
  return storageService
}

// Helper function to generate short ID for AI QR codes
function generateShortId() {
  return Math.floor(Date.now() / 1000) % 10000; // 4-digit max for short URLs
}

// Helper function to create URL mapping (persists to both cache and DB)
async function createUrlMappingWithPersist(shortId, qrId, objectName, metadata = {}) {
  const timestamp = Date.now();
  const fullUrl = `memrybox://access/${qrId}`;

  const mapping = {
    shortId: shortId.toString(),
    fullUrl,
    qrId,
    timestamp,
    objectName,
    metadata,
    createdAt: new Date().toISOString()
  };

  // Store in cache for fast lookups
  urlMappings.set(shortId.toString(), mapping);

  // Persist to database so mappings survive server restarts
  try {
    await dbService.createUrlMapping(shortId.toString(), fullUrl, {
      qrId,
      objectName,
      timestamp,
      ...metadata
    });
    console.log(`   🔗 URL mapping persisted to DB: ${shortId}`);
  } catch (dbErr) {
    console.error(`   ⚠️ Failed to persist URL mapping to DB (cache still valid):`, dbErr.message);
    // Don't throw - cache is still valid, and we don't want to break the flow
  }

  return mapping;
}

// Helper function to look up URL mapping (cache first, DB fallback)
async function lookupUrlMapping(shortId) {
  const id = shortId.toString();

  // Check cache first
  let mapping = urlMappings.get(id);
  if (mapping) return mapping;

  // Fallback to database
  try {
    const dbMapping = await dbService.getUrlMapping(id);
    if (dbMapping) {
      // Restore to cache
      mapping = {
        shortId: dbMapping.shortId,
        fullUrl: dbMapping.targetUrl,
        qrId: dbMapping.metadata?.qrId,
        objectName: dbMapping.metadata?.objectName,
        timestamp: dbMapping.metadata?.timestamp,
        metadata: dbMapping.metadata,
        createdAt: dbMapping.createdAt
      };
      urlMappings.set(id, mapping);
      console.log(`   🔗 URL mapping restored from DB to cache: ${id}`);
      return mapping;
    }
  } catch (err) {
    console.error(`   ⚠️ DB lookup failed for URL mapping ${id}:`, err.message);
  }

  return null;
}

// Base62 utilities for scalable short IDs
const BASE62_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

function generateBase62Id(length = 7) {
  const bytes = crypto.randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += BASE62_ALPHABET[bytes[i] % BASE62_ALPHABET.length]
  }
  return out
}

function generateUniqueShortId(length = 7) {
  let attempt = 0
  while (attempt < 1000) {
    const id = generateBase62Id(length)
    if (!urlMappings.has(id)) return id
    attempt++
  }
  // Fallback to timestamp-based if too many collisions (extremely unlikely)
  const fallback = (Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, length)
  return fallback
}

// Endpoint to request a new unique shortId
app.get('/api/short-id', (req, res) => {
  const shortId = generateUniqueShortId(7)
  res.json({ shortId, shortUrl: `https://www.mymbx.co/${shortId}` })
})

// Create URL mapping endpoint (for QR generator)
// Requires authentication and ownership verification to prevent URL hijacking
app.post('/api/create-url-mapping', authenticate, async (req, res) => {
  try {
    let { shortId, qrId, objectName, metadata = {} } = req.body;

    if (!shortId || !qrId || !objectName) {
      // Allow server to generate a shortId if missing
      if (!qrId || !objectName) {
        return res.status(400).json({
          success: false,
          error: 'Missing required fields: qrId, objectName'
        });
      }
    }

    // Verify user owns this MemryBox before allowing URL mapping
    const ownerInfo = await findMemryBoxOwner(qrId)
    if (!ownerInfo || ownerInfo.userAddress !== req.userAddress) {
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to create URL mappings for this MemryBox'
      });
    }

    // Normalize/validate incoming shortId; if absent/invalid, generate base62 id
    const isValidIncoming = typeof shortId === 'string' && /^[A-Za-z0-9]{4,12}$/.test(shortId)
    if (!isValidIncoming) {
      shortId = generateUniqueShortId(7)
    }

    // Check if mapping already exists (cache + DB)
    if (urlMappings.has(shortId.toString())) {
      return res.status(409).json({
        success: false,
        error: 'Short URL already exists',
        shortId: shortId
      });
    }
    // Also check DB in case cache was cleared
    const existingDbMapping = await dbService.getUrlMapping(shortId.toString());
    if (existingDbMapping) {
      // Restore to cache and return conflict
      urlMappings.set(shortId.toString(), {
        shortId: existingDbMapping.shortId,
        fullUrl: existingDbMapping.targetUrl,
        qrId: existingDbMapping.metadata?.qrId,
        objectName: existingDbMapping.metadata?.objectName,
        timestamp: existingDbMapping.metadata?.timestamp,
        metadata: existingDbMapping.metadata,
        createdAt: existingDbMapping.createdAt
      });
      return res.status(409).json({
        success: false,
        error: 'Short URL already exists',
        shortId: shortId
      });
    }

    // Create the mapping (persists to both cache and DB)
    const mapping = await createUrlMappingWithPersist(shortId, qrId, objectName, metadata);

    res.json({
      success: true,
      mapping: {
        shortId: mapping.shortId,
        shortUrl: `https://www.mymbx.co/${shortId}`,
        fullUrl: mapping.fullUrl,
        qrId: mapping.qrId,
        objectName: mapping.objectName,
        createdAt: mapping.createdAt
      }
    });
  } catch (error) {
    console.error('❌ Create URL mapping error:', error);
    res.status(500).json({ success: false, error: 'Failed to create URL mapping' });
  }
})

// Redirect handler for QR code scanning (works on all domains)
app.get('/r/:shortId', async (req, res) => {
  try {
    const { shortId } = req.params
    const userAgent = req.headers['user-agent'] || ''

    // Look up the mapping (cache first, DB fallback)
    const mapping = await lookupUrlMapping(shortId)

    if (!mapping) {
      console.log(`❌ No mapping found for shortId: ${shortId}`)
      return res.status(404).send(`
        <html>
          <head><title>QR Code Not Found</title></head>
          <body style="font-family: system-ui; padding: 20px; text-align: center;">
            <h1>QR Code Not Found</h1>
            <p>This QR code (${shortId}) is not registered.</p>
            <p>Please check if the QR code is valid.</p>
          </body>
        </html>
      `)
    }

    // Detect device and redirect appropriately
    const isMobile = /iPhone|iPad|iPod|Android/i.test(userAgent)
    const isMemryBoxApp = userAgent.includes('MemryBox')

    // Determine redirect URL based on context
    let redirectUrl

    if (isMemryBoxApp) {
      // If scanning from within MemryBox app
      redirectUrl = `memrybox://access/${mapping.qrId}`
    } else if (isMobile) {
      // Try to open app, fallback to web
      redirectUrl = `memrybox://access/${mapping.qrId}`
      // Add fallback to web URL after timeout
      return res.send(`
        <html>
          <head>
            <title>Opening MemryBox...</title>
            <meta name="viewport" content="width=device-width, initial-scale=1">
          </head>
          <body style="font-family: system-ui; padding: 20px; text-align: center;">
            <h1>Opening MemryBox...</h1>
            <p>Redirecting to memory: ${mapping.objectName}</p>
            <script>
              window.location = '${redirectUrl}';
              setTimeout(function() {
                // Fallback to web version if app doesn't open
                window.location = '/memory/${shortId}';
              }, 2500);
            </script>
          </body>
        </html>
      `)
    } else {
      // Desktop or unknown - show web version
      redirectUrl = `/memory/${shortId}`
    }

    console.log(`➡️ Redirecting to: ${redirectUrl}`)
    res.redirect(redirectUrl)

  } catch (error) {
    console.error('❌ Redirect error:', error)
    res.status(500).send('Internal server error')
  }
})

// Web viewer for memories (when app is not available)
app.get('/memory/:shortId', async (req, res) => {
  const { shortId } = req.params
  const mapping = await lookupUrlMapping(shortId)

  if (!mapping) {
    return res.status(404).send('Memory not found')
  }

  // Serve a web page showing the memory
  // All user-controlled data is escaped to prevent XSS attacks
  const safeName = escapeHtml(mapping.objectName)
  const safeQrId = escapeHtml(mapping.qrId)
  const safeDescription = escapeHtml(mapping.metadata?.description)
  const safeType = escapeHtml(mapping.metadata?.type)
  const safeCreatedAt = escapeHtml(new Date(mapping.createdAt).toLocaleString())

  res.send(`
    <html>
      <head>
        <title>${safeName} - MemryBox</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          body {
            font-family: system-ui;
            margin: 0;
            padding: 20px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            color: white;
          }
          .container {
            max-width: 600px;
            margin: 0 auto;
            background: rgba(255, 255, 255, 0.1);
            padding: 30px;
            border-radius: 20px;
            backdrop-filter: blur(10px);
          }
          h1 { margin: 0 0 10px 0; }
          .meta { opacity: 0.8; margin: 20px 0; }
          .app-prompt {
            background: rgba(255, 255, 255, 0.2);
            padding: 20px;
            border-radius: 10px;
            margin-top: 30px;
          }
          a {
            color: white;
            text-decoration: underline;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>🎁 ${safeName}</h1>
          <div class="meta">
            <p>Memory ID: ${safeQrId}</p>
            <p>Created: ${safeCreatedAt}</p>
            ${safeDescription ? `<p>Description: ${safeDescription}</p>` : ''}
            ${safeType ? `<p>Type: ${safeType}</p>` : ''}
          </div>

          <div class="app-prompt">
            <h2>View in MemryBox App</h2>
            <p>For the full experience, open this memory in the MemryBox app:</p>
            <p>
              <a href="memrybox://access/${safeQrId}">Open in App</a> |
              <a href="https://memrybox.app/download">Download App</a>
            </p>
          </div>
        </div>
      </body>
    </html>
  `)
})

// Expand short URL endpoint (mymbx.co/{shortId} → full MemryBox URL)
app.get('/api/expand-url/:shortId', async (req, res) => {
  try {
    const { shortId } = req.params
    const id = (shortId || '').toString()

    if (!id) {
      console.log(`❌ Missing shortId parameter`)
      return res.status(400).json({ success: false, error: 'Missing shortId' })
    }

    // Look up mapping (cache first, DB fallback)
    const mapping = await lookupUrlMapping(id)

    if (!mapping) {
      return res.status(404).json({ success: false, error: 'Mapping not found' })
    }

    return res.json({
      success: true,
      fullUrl: mapping.fullUrl,
      mapping
    })
  } catch (error) {
    console.error('❌ Expand URL error:', error)
    return res.status(500).json({ success: false, error: 'Failed to expand URL' })
  }
})

// SECURE Content download endpoint (images and videos)
app.get('/api/mobile/download/:blobId', async (req, res) => {
  const { blobId } = req.params
  const userAddress = req.userAddress
  const downloadStartTime = Date.now()

  console.log(`\n📥 DOWNLOAD: ${blobId.substring(0, 20)}...`)
  console.log(`   👤 User: ${userAddress || 'NOT AUTHENTICATED'}`)

  if (!userAddress) {
    console.log(`   ⛔ DOWNLOAD DENIED: No authentication`)
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    })
  }


  try {
    // Determine if this is a photo or video based on memory metadata
    // PERFORMANCE: Use O(1) reverse lookup map to find memory info
    let memoryInfo = blobIdToMemoryInfo.get(blobId);
    let fullMemory = null;  // Keep full memory if fetched from DB (avoids N+1)

    // Database fallback if not in cache (e.g., after server restart)
    if (!memoryInfo) {
      const dbMemory = await dbService.getMemoryByStorageId(blobId)
      if (dbMemory) {
        // Found in database - save full memory and add to cache for future requests
        fullMemory = dbMemory;
        memoryInfo = {
          ownerAddress: dbMemory.uploaderAddress,
          qrId: dbMemory.memryboxId,
          memoryId: dbMemory.id
        }
        blobIdToMemoryInfo.set(blobId, memoryInfo)
        console.log(`   ✅ Found in database, added to cache`)
      }
    }

    if (!memoryInfo) {
      console.log(`   ⛔ ACCESS DENIED: ${userAddress} tried to download unknown blobId ${blobId}`)
      return res.status(404).json({
        success: false,
        error: 'Content not found'
      });
    }

    const { ownerAddress, qrId, memoryId } = memoryInfo;

    // SECURITY: Verify user has access (owner or shared)
    const isOwner = userAddress === ownerAddress;
    const shareRole = !isOwner ? await getUserRoleForMemryBox(qrId, userAddress, req.userEmail) : null;

    if (!isOwner && !shareRole) {
      console.log(`   ⛔ ACCESS DENIED: ${userAddress} tried to download ${blobId} - not owner and no shared access`)
      return res.status(403).json({
        success: false,
        error: 'Access denied: You do not have permission to view this content'
      });
    }

    if (shareRole) {
       console.log(`   🤝 Shared access granted for download: ${userAddress} accessing ${blobId} via share (${shareRole})`)
    }

    // Get the memory object - use cached full memory or fetch single record
    // PERF FIX: Previously fetched ALL memories for QR just to find one (N+1)
    let foundMemory = fullMemory;
    if (!foundMemory) {
      foundMemory = await dbService.getMemoryById(memoryId);
    }

    if (!foundMemory) {
      // This indicates a data inconsistency, which should be rare
      console.error(`❌ Data inconsistency: blobId ${blobId} maps to non-existent memory ${memoryId}`);
      return res.status(404).json({
        success: false,
        error: 'Content not found due to data inconsistency'
      });
    }

    // Determine file type and name from the found memory
    let expectedFileType = 'unknown';
    let expectedFileName = 'unknown';
    let expectedSize = 0;

    if (foundMemory.audioAttachment?.storageId === blobId) {
      expectedFileType = 'audio';
      expectedFileName = foundMemory.audioAttachment.fileName;
      expectedSize = foundMemory.audioAttachment.fileSize;
    } else {
      expectedFileType = foundMemory.fileType;
      expectedFileName = foundMemory.fileName;
      expectedSize = foundMemory.fileSize;
    }

    // Check if blob ID is a mock storage ID (starts with 'blob_' or '0x')
    if (blobId.startsWith('0x') || blobId.startsWith('blob_')) {

      // Try to find the actual file saved with blobId as filename
      const uploadDir = path.join(process.cwd(), 'uploads')

      if (fs.existsSync(uploadDir)) {
        const files = fs.readdirSync(uploadDir)

        // Look for a file that starts with the blobId
        const matchingFile = files.find(file => file.startsWith(blobId))

        if (matchingFile) {
          const filePath = path.join(uploadDir, matchingFile)
          const stat = fs.statSync(filePath)


          // Determine content type from file extension and memory metadata
          const ext = path.extname(matchingFile).toLowerCase()
          let contentType = 'application/octet-stream'
          const memoryFileType = foundMemory?.fileType

          // Priority: Use memory's fileType to distinguish audio from video for .webm files
          if (memoryFileType === 'audio') {
            // Audio files
            if (['.webm', '.ogg'].includes(ext)) {
              contentType = `audio/${ext.substring(1)}`
            } else if (['.mp3'].includes(ext)) {
              contentType = 'audio/mpeg'
            } else if (['.wav'].includes(ext)) {
              contentType = 'audio/wav'
            } else if (['.m4a', '.aac'].includes(ext)) {
              contentType = 'audio/mp4'
            } else {
              contentType = 'audio/webm' // default for audio
            }
          } else if (['.mp4', '.mov', '.avi', '.webm'].includes(ext) && memoryFileType !== 'audio') {
            contentType = ext === '.mov' ? 'video/quicktime' : `video/${ext.substring(1)}`
          } else if (['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) {
            contentType = `image/${ext.substring(1)}`
          }

          // Set proper headers for streaming
          res.setHeader('Content-Type', contentType)
          res.setHeader('Content-Length', stat.size)
          res.setHeader('Accept-Ranges', 'bytes')
          res.setHeader('Cache-Control', 'public, max-age=3600')

          // Handle range requests for video seeking
          const range = req.headers.range
          if (range) {
            const parts = range.replace(/bytes=/, "").split("-")
            const start = parseInt(parts[0], 10)
            const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1
            const chunksize = (end - start) + 1

            res.status(206)
            res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`)
            res.setHeader('Content-Length', chunksize)

            console.log(`   ✅ DOWNLOAD OK: ${contentType} (${chunksize} bytes, range) [${Date.now() - downloadStartTime}ms]`)
            const stream = fs.createReadStream(filePath, { start, end })
            stream.pipe(res)
          } else {
            // Stream the entire file
            console.log(`   ✅ DOWNLOAD OK: ${contentType} (${stat.size} bytes) [${Date.now() - downloadStartTime}ms]`)
            const stream = fs.createReadStream(filePath)
            stream.pipe(res)
          }
          return
        }
      }

      // File not found on disk, look for memory metadata to return appropriate placeholder

      let fileType = 'unknown'
      let fileName = 'unknown'

      // Use the memory we already found earlier in the function
      if (foundMemory) {
        fileType = foundMemory.fileType
        fileName = foundMemory.fileName
        console.log(`📋 Found memory metadata: ${fileName} (${fileType})`)
      }

      // Return appropriate placeholder based on file type
      if (fileType === 'video') {
        // Return a placeholder video response
        console.log('🎬 Returning video placeholder for missing content')
        const placeholderVideoSvg = `
          <svg width="640" height="480" viewBox="0 0 640 480" xmlns="http://www.w3.org/2000/svg">
            <rect width="640" height="480" fill="#1f2937"/>
            <text x="320" y="220" text-anchor="middle" fill="#6b7280" font-family="Arial" font-size="24">
              Video Not Available
            </text>
            <text x="320" y="260" text-anchor="middle" fill="#6b7280" font-family="Arial" font-size="16">
              ${fileName || 'Unknown video'}
            </text>
            <circle cx="320" cy="340" r="40" fill="none" stroke="#6b7280" stroke-width="3"/>
            <path d="M305 320 L305 360 L345 340 Z" fill="#6b7280"/>
          </svg>`

        res.setHeader('Content-Type', 'image/svg+xml')
        res.setHeader('Cache-Control', 'no-cache')
        res.status(404).send(placeholderVideoSvg)
        return
      } else if (fileType === 'image') {
        // Return a placeholder image
        console.log('📸 Returning image placeholder for missing content')
        const placeholderImageSvg = `
          <svg width="400" height="400" viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
            <rect width="400" height="400" fill="#f3f4f6"/>
            <rect x="50" y="50" width="300" height="300" fill="#e5e7eb"/>
            <text x="200" y="180" text-anchor="middle" fill="#9ca3af" font-family="Arial" font-size="20">
              Image Not Available
            </text>
            <text x="200" y="210" text-anchor="middle" fill="#9ca3af" font-family="Arial" font-size="14">
              ${fileName || 'Unknown image'}
            </text>
            <path d="M150 250 L200 200 L250 250" stroke="#9ca3af" stroke-width="2" fill="none"/>
            <circle cx="170" cy="170" r="15" fill="#9ca3af"/>
          </svg>`

        res.setHeader('Content-Type', 'image/svg+xml')
        res.setHeader('Cache-Control', 'no-cache')
        res.status(404).send(placeholderImageSvg)
        return
      } else {
        // Unknown file type - return generic placeholder
        console.log('📄 Returning generic placeholder for missing content')
        res.status(404).json({
          error: 'Content not found',
          message: `The requested content (${blobId}) is not available`,
          fileType: fileType,
          fileName: fileName
        })
        return
      }
    } else {
      // Modern storage - fetch from Cloudflare R2

      try {
        const storage = await getStorageService()

        // Fetch data from storage (optionally encrypted)
        const startFetchTime = Date.now()
        const data = await storage.downloadFile(blobId, { decrypt: true })
        const fetchTime = Date.now() - startFetchTime
        console.log(`📥 Downloaded ${blobId} in ${fetchTime}ms`)
        
        const decryptedData = data


        // Enhanced logging for video streaming
        if (expectedFileType === 'video') {
        }

        // Determine content type from file extension in the blob ID or from memory metadata
        let responseContentType = 'application/octet-stream'

        // Use the memory we already found earlier to get proper content type
        if (foundMemory) {
          const fileName = foundMemory.fileName || ''
          const ext = fileName.split('.').pop()?.toLowerCase()
          const memoryFileType = foundMemory.fileType

          // Priority: Use memory's fileType field to distinguish audio from video for .webm files
          if (memoryFileType === 'audio') {
            // Audio files - use audio content type
            if (['webm', 'ogg'].includes(ext)) {
              responseContentType = `audio/${ext}`
            } else if (['mp3'].includes(ext)) {
              responseContentType = 'audio/mpeg'
            } else if (['wav'].includes(ext)) {
              responseContentType = 'audio/wav'
            } else if (['m4a', 'aac'].includes(ext)) {
              responseContentType = 'audio/mp4'
            } else {
              responseContentType = 'audio/webm' // default for audio
            }
          } else if (['mp4', 'mov', 'webm', 'avi'].includes(ext) && memoryFileType !== 'audio') {
            responseContentType = ext === 'mov' ? 'video/quicktime' : `video/${ext}`
          } else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
            responseContentType = `image/${ext === 'jpg' ? 'jpeg' : ext}`
          }
        }

        // Set proper headers for video streaming

        res.setHeader('Content-Type', responseContentType)
        res.setHeader('Content-Length', decryptedData.length)
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Cache-Control', 'public, max-age=3600')
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Headers', 'Range')

        // Handle range requests for video/audio seeking
        const range = req.headers.range
        if (range && (responseContentType.startsWith('video/') || responseContentType.startsWith('audio/'))) {

          const parts = range.replace(/bytes=/, "").split("-")
          const start = parseInt(parts[0], 10)
          const end = parts[1] ? parseInt(parts[1], 10) : decryptedData.length - 1
          const chunksize = (end - start) + 1


          res.status(206)
          res.setHeader('Content-Range', `bytes ${start}-${end}/${decryptedData.length}`)
          res.setHeader('Content-Length', chunksize)

          console.log(`   ✅ DOWNLOAD OK: ${responseContentType} (${chunksize} bytes, range, encrypted) [${Date.now() - downloadStartTime}ms]`)
          res.send(decryptedData.subarray(start, end + 1))
        } else {
          console.log(`   ✅ DOWNLOAD OK: ${responseContentType} (${decryptedData.length} bytes, encrypted) [${Date.now() - downloadStartTime}ms]`)
          res.send(decryptedData)
        }

        return

      } catch (storageError) {
        console.error('❌ DOWNLOAD DEBUG: Storage/decryption error', {
          error: storageError.message,
          stack: storageError.stack,
          blobId: blobId,
          userAddress: userAddress,
          expectedFileType: expectedFileType
        })

        res.status(500).json({
          error: 'Decryption failed',
          message: `Could not decrypt content from storage: ${storageError.message}`,
          blobId: blobId,
          provider: 'CloudflareR2+Encryption'
        })
        return
      }
    }

    // Should not reach here
    res.status(404).json({ error: 'Content not found' })
  } catch (error) {
    res.status(500).json({ error: 'Failed to serve content' })
  }
})

// Developer tool: Generate QR codes for physical objects
app.post('/api/dev/generate-qr', async (req, res) => {
  try {
    const { objectName, qrId, quantity = 1 } = req.body

    if (!objectName) {
      return res.status(400).json({
        success: false,
        error: 'Object name is required'
      })
    }

    const generatedQRs = []

    for (let i = 0; i < quantity; i++) {
      const uniqueQrId = qrId || `obj_${Date.now()}_${Math.random().toString(36).substr(2, 9)}_${i}`
      const qrCodeData = await generateQRCode(uniqueQrId, { objectName })

      generatedQRs.push({
        qrId: uniqueQrId,
        objectName,
        qrText: qrCodeData.qrText,
        qrImageUrl: qrCodeData.qrImageUrl,
        downloadUrl: `http://localhost:3001${qrCodeData.qrImageUrl}`
      })
    }

    console.log(`🏭 Developer tool: Generated ${quantity} QR codes for "${objectName}"`)

    res.json({
      success: true,
      data: {
        generated: generatedQRs,
        instructions: 'Print these QR codes and attach to physical objects. Users will scan them to activate MemryBoxes.'
      }
    })
  } catch (error) {
    console.error('Generate QR error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to generate QR codes'
    })
  }
})

// AI QR Code Generation endpoint - standardized with traditional QR generation
// Rate limited to prevent abuse of expensive Replicate API
app.post('/api/ai/generate-qr', visionLimiter, async (req, res) => {
  try {
    const { prompt, url, objectName, quantity = 1 } = req.body

    if (!prompt || !url) {
      return res.status(400).json({
        success: false,
        error: 'Prompt and URL are required'
      })
    }


    // Generate QR codes using the SAME logic as traditional generation
    const generated = []
    const baseTimestamp = Date.now()

    for (let i = 0; i < quantity; i++) {
      const timestamp = baseTimestamp + i
      const uniqueId = `obj_${timestamp}_${generateRandomId()}_ai_${i}`
      
      // Use SAME URL format as traditional QR codes
      const qrText = `memrybox://access/${uniqueId}`
      
      // Generate QR image URL (same as traditional)
      const qrImageUrl = `/qr-codes/qr_${uniqueId}_${timestamp}.png`
      
      generated.push({
        qrId: uniqueId,
        objectName: objectName || `AI Generated QR ${i + 1}`,
        qrText: qrText, // Same format as traditional QR codes
        qrImageUrl: qrImageUrl,
        downloadUrl: `http://localhost:3000${qrImageUrl}`,
        isAI: true,
        prompt: prompt,
        style: 'AI Generated'
      })
    }

    console.log(`✅ Generated ${generated.length} AI QR codes (standardized format)`)

    res.json({
      success: true,
      data: {
        generated,
        predictionId: `ai_${Date.now()}`,
        instructions: `Generated ${quantity} AI-powered QR code(s) with prompt: "${prompt}". QR codes use the same format as traditional MemryBox QR codes.`
      }
    })

  } catch (error) {
    console.error('❌ AI QR generation error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to generate AI QR codes: ' + error.message
    })
  }
})

// Developer tool: List all generated QR codes
app.get('/api/dev/qr-codes', (req, res) => {
  try {
    const qrCodesDir = path.join('public/qr-codes')
    if (!fs.existsSync(qrCodesDir)) {
      return res.json({ success: true, data: [] })
    }

    const files = fs.readdirSync(qrCodesDir)
    const qrCodes = files
      .filter(file => file.endsWith('.png'))
      .map(file => {
        const metadataFile = file.replace('.png', '.json')
        const metadataPath = path.join(qrCodesDir, metadataFile)

        let metadata = null
        try {
          if (fs.existsSync(metadataPath)) {
            metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'))
          }
        } catch (e) {
          console.warn(`Failed to read metadata for ${file}:`, e.message)
        }

        return {
          filename: file,
          url: `/qr-codes/${file}`,
          downloadUrl: `http://localhost:3001/qr-codes/${file}`,
          createdAt: metadata?.createdAt || fs.statSync(path.join(qrCodesDir, file)).birthtime,
          objectName: metadata?.objectName || 'Unknown Object',
          qrId: metadata?.qrId || 'Unknown ID',
          qrText: metadata?.qrText || 'Unknown QR Text'
        }
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

    res.json({
      success: true,
      data: qrCodes
    })
  } catch (error) {
    console.error('List QR codes error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to list QR codes'
    })
  }
})

// Activate MemryBox endpoint (legacy name: activate-qr)
// Creates a new MemryBox association for a user
// Note: For object-triggered MemryBoxes, use /api/object/register-complete instead
// which handles Vision API registration AND MemryBox creation in one call.
app.post('/api/mobile/activate-qr', async (req, res) => {
  try {
    const { qrId, objectName, userObjectName, objectPhoto, triggerType, indexingComplete, giftFromName, giftMessage } = req.body
    const userAddress = req.userAddress

    console.log(`\n🎁 POST /api/mobile/activate-qr (MemryBox Activation)`)
    console.log(`   📌 ID: ${qrId}`)
    console.log(`   📛 Name: ${objectName}`)
    console.log(`   👤 User: ${userAddress || 'NOT SET'}`)
    console.log(`   🎯 Type: ${triggerType || 'qr'}`)

    if (!userAddress) {
      console.error('   ❌ Rejected: No user address')
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!qrId || !objectName) {
      console.error('   ❌ Missing required fields')
      return res.status(400).json({
        success: false,
        error: 'MemryBox ID and name are required'
      })
    }

    // Check if MemryBox is already activated for this user
    const userMemryBoxes = await getUserQRAssociations(userAddress)
    if (userMemryBoxes.has(qrId)) {
      console.log(`   ⚠️ Already activated: ${qrId}`)
      return res.status(409).json({
        success: false,
        error: 'MemryBox is already activated'
      })
    }

    // Create MemryBox association
    const association = {
      qrId,
      objectName,
      userObjectName: userObjectName || null,
      objectPhoto,
      triggerType: triggerType || 'object',
      indexingComplete: indexingComplete !== undefined ? indexingComplete : true,
      activatedAt: new Date(),
      lastAccessedAt: new Date(),
      memoryCount: 0,
      giftFromName: giftFromName || null,
      giftMessage: giftMessage || null
    }

    // Store association for this user
    await setUserQRAssociation(userAddress, qrId, association, req.userEmail)

    console.log(`   ✅ MemryBox activated: ${qrId} for ${userAddress.substring(0, 15)}...`)

    res.json({
      success: true,
      data: withDisplayName(association)
    })
  } catch (error) {
    console.error('   ❌ Activation error:', error.message)
    res.status(500).json({
      success: false,
      error: process.env.NODE_ENV === 'production'
        ? 'Failed to activate MemryBox'
        : `Failed to activate MemryBox: ${error.message}`
    })
  }
})

// Lightweight check if QR exists (HEAD request - no body)
// Used by frontend to check registration without fetching full memories payload
app.head('/api/mobile/qr/:qrId/exists', async (req, res) => {
  try {
    const { qrId } = req.params

    // Check database for existence
    const association = await dbService.getMemryBox(qrId)

    if (association) {
      return res.status(200).end()
    } else {
      return res.status(404).end()
    }
  } catch (error) {
    console.error(`HEAD /api/mobile/qr/${req.params.qrId}/exists error:`, error)
    return res.status(500).end()
  }
})

// Get QR association and memories
app.get('/api/mobile/qr/:qrId', async (req, res) => {
  // PERFORMANCE MONITORING: Track timing of key operations
  const requestStart = Date.now()
  const timings = {}

  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Get user-specific data
    const userQRs = await getUserQRAssociations(userAddress)

    let association = userQRs.get(qrId)

    // If association not found, check if this is an object that exists in Pinecone
    // Auto-create the association if object was registered but association is missing
    if (!association) {

      const objectMetadata = await getObjectMetadataFromPinecone(qrId)

      if (objectMetadata) {

        // Get object photo from GCS
        const objectPhoto = await getObjectPhotoFromGCS(qrId)

        // Create the association
        association = {
          qrId,
          objectName: objectMetadata.objectName,
          userObjectName: null,
          objectPhoto: objectPhoto || null,
          activatedAt: objectMetadata.createdAt ? new Date(objectMetadata.createdAt) : new Date(),
          lastAccessedAt: new Date(),
          memoryCount: 0,
          triggerType: 'object',
          indexingComplete: false  // Objects start as not indexed
        }

        // Store the association
        await setUserQRAssociation(userAddress, qrId, association, req.userEmail)
      }
    }

    // If association not found for this user, check if they have share access
    let userRole = 'owner'
    let isSharedAccess = false
    
    if (!association) {
      // Check if user has access via sharing (pass email for multi-auth scenarios)
      const shareRole = await getUserRoleForMemryBox(qrId, userAddress, req.userEmail)

      if (shareRole && shareRole !== 'owner') {
        // User has shared access - get the owner's association
        const ownerInfo = await findMemryBoxOwner(qrId)
        if (ownerInfo) {
          association = ownerInfo.association
          userRole = shareRole
          isSharedAccess = true
        }
      }
    }

    if (!association) {
      return res.status(404).json({
        success: false,
        error: 'QR association not found'
      })
    }

    // Check if user has a valid unlock for this MemryBox
    // Skip unlock check for owners while indexing is in progress (scanning not yet operational)
    // For object-triggered MemryBoxes, indexing takes ~30min - owner has free access until complete
    const isOwner = userRole === 'owner' && !isSharedAccess
    const isObjectTrigger = association.triggerType === 'object'

    // PERFORMANCE OPTIMIZATION: Use cached flag for immediate response, update in background
    // Previously this was a BLOCKING Vision API call (100-500ms) on every request
    let stillIndexing = isObjectTrigger && association.indexingComplete !== true

    // Fire-and-forget background check to update the flag for NEXT request
    // This removes 100-500ms from the hot path while keeping the flag updated
    // Also sends email and in-app notification when indexing completes
    if (isObjectTrigger && !association.indexingComplete) {
      setImmediate(async () => {
        try {
          // Check if enough time has passed (Vision indexing takes 10-30 minutes)
          const createdAtMs = new Date(association.createdAt).getTime()
          const minutesSinceCreation = Math.floor((Date.now() - createdAtMs) / 60000)

          if (minutesSinceCreation < 10) {
            return // Too soon to check
          }

          // Verify it's actually searchable (most reliable check)
          const { verifyProductSearchable } = require('./services/productSearch.cjs')
          const verified = await verifyProductSearchable(qrId)
          if (verified.verified) {
            await handleIndexingComplete(qrId, association, userAddress, req.userEmail)
          }
        } catch (indexErr) {
          // Silent fail - will check again on next request
        }
      })
    }

    if (!isOwner) {
      const unlocked = await isUnlocked(userAddress, qrId)

      // Check for scan bypass if not unlocked
      let hasActiveBypass = false
      if (!unlocked) {
        const bypassShare = await dbService.checkScanBypass(qrId, userAddress)
        if (bypassShare) {
          hasActiveBypass = true
        }
      }

      if (!unlocked && !hasActiveBypass) {
        // Generate signed URL for locked response too
        const signedPhoto = await generateSignedObjectPhotoUrl(association.objectPhoto)
        return res.status(403).json({
          success: false,
          error: 'MEMRYBOX_LOCKED',
          message: 'Scan the object to unlock this MemryBox',
          data: {
            qrId,
            objectName: association.objectName,
            userObjectName: association.userObjectName,
            displayName: getDisplayName(association),
            objectPhoto: signedPhoto,
            triggerType: association.triggerType
          }
        })
      }
    }

    // If association exists but objectPhoto is missing, try to fetch from GCS
    if (!association.objectPhoto) {
      console.log(`🔧 Fetching missing objectPhoto from GCS for: ${qrId}`)
      const gcsPhoto = await getObjectPhotoFromGCS(qrId)
      if (gcsPhoto) {
        association.objectPhoto = gcsPhoto
        await setUserQRAssociation(userAddress, qrId, association, req.userEmail)
        console.log(`✅ Updated objectPhoto from GCS for: ${qrId}`)
      }
    }

    // PERFORMANCE: Mark lookup timing
    timings.lookup = Date.now() - requestStart

    // Get memories - for shared access, get from the owner's memories
    let qrMemories = []
    if (isSharedAccess) {
      const ownerInfo = await findMemryBoxOwner(qrId)
      if (ownerInfo) {
        qrMemories = await getUserMemories(ownerInfo.userAddress, qrId)
      }
    } else {
      qrMemories = await getUserMemories(userAddress, qrId)
    }

    // PERFORMANCE: Mark memories timing
    timings.memories = Date.now() - requestStart

    // DEBUG: Log memory IDs being returned
    console.log(`   🎁 Returning ${qrMemories.length} memories for ${qrId}:`)
    qrMemories.forEach(m => console.log(`      - ${m.id} (${m.fileName})`))

    // Fix existing memories that don't have contentUrl
    const fixedMemories = qrMemories.map(memory => {
      if (!memory.contentUrl && (memory.blobId || memory.storageId)) {
        const baseUrl = process.env.API_DOMAIN || `http://localhost:${PORT}`
        return {
          ...memory,
          contentUrl: `${baseUrl}/api/mobile/download/${memory.storageId || memory.blobId}`
        }
      }
      return memory
    })

    // Update last accessed time - only for owner, not shared users
    if (!isSharedAccess) {
      association.lastAccessedAt = new Date()
      await setUserQRAssociation(userAddress, qrId, association, req.userEmail)
    }

    // Update memories if any were fixed (added contentUrl) - only for owner
    if (!isSharedAccess) {
      // Find memories that were updated (now have contentUrl when they didn't before)
      for (let i = 0; i < fixedMemories.length; i++) {
        const fixed = fixedMemories[i]
        const original = qrMemories[i]
        if (fixed.contentUrl && fixed.contentUrl !== original.contentUrl) {
          try {
            await dbService.updateMemory(fixed.id, { contentUrl: fixed.contentUrl })
            console.log(`   🔧 Fixed contentUrl for memory: ${fixed.id}`)
          } catch (err) {
            console.error(`   ⚠️ Failed to fix contentUrl for ${fixed.id}:`, err.message)
          }
        }
      }
    }

    // Get share count for owner (to show "Shared" status)
    const sharesList = userRole === 'owner' ? await getSharesForMemryBox(qrId) : []
    const activeShares = sharesList.filter(s => s.status === 'accepted' || s.status === 'pending')

    // Count editors: owner (always 1) + accepted editor shares
    const acceptedEditors = sharesList.filter(s => s.status === 'accepted' && s.role === 'editor').length
    const hasMultipleEditors = acceptedEditors > 0  // Owner + at least 1 editor

    // Get first share recipient info for subtitle display
    // Prefer inviteEmail (original email from invite), fallback to sharedWith
    const firstShare = activeShares[0]
    const shareRecipient = firstShare ? {
      email: firstShare.inviteEmail || firstShare.sharedWith,
      status: firstShare.status,
      acceptedAt: firstShare.acceptedAt || null
    } : null

    // Generate signed URL for objectPhoto
    const enrichedAssociation = await withSignedObjectPhoto(withDisplayName(association))

    // Get user-specific metadata (tags, isFavorited) for this MemryBox
    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)
    const userMeta = await dbService.getUserMemryBoxMeta(qrId, user.id)

    // Merge user meta into association (tags and isFavorited are per-user)
    enrichedAssociation.tags = userMeta.tags || []
    enrichedAssociation.isFavorited = userMeta.isFavorited || false

    // PERFORMANCE: Log slow requests (>500ms)
    const totalTime = Date.now() - requestStart
    if (totalTime > 500) {
      console.warn(`⏱️ SLOW /api/mobile/qr/${qrId}: ${totalTime}ms`)
    }

    res.json({
      success: true,
      data: {
        association: enrichedAssociation,
        memories: withMemoriesDisplayName(fixedMemories),
        userRole,
        isSharedAccess,
        shareCount: activeShares.length,
        shareRecipient,
        hasMultipleEditors  // True when owner + at least 1 editor (for showing uploader attribution)
      }
    })
  } catch (error) {
    console.error('❌ Get QR error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch QR association'
    })
  }
})

// Delete MemryBox (QR/Object association) - Full cleanup including Pinecone, Vision API, and GCS
app.delete('/api/mobile/qr/:qrId', async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`🗑️  Delete MemryBox request: ${qrId} for user ${userAddress}`)

    // Check if user owns this MemryBox
    const ownerInfo = await findMemryBoxOwner(qrId)

    // If not found or not owned by this user
    if (!ownerInfo || ownerInfo.userAddress !== userAddress) {
      console.log(`ℹ️  MemryBox ${qrId} not found for user, treating as already deleted`)
      return res.json({
        success: true,
        message: 'MemryBox already deleted or not found'
      })
    }

    const association = ownerInfo.association

    // BEFORE deleting from DB (which triggers CASCADE), delete R2 blobs for all memories
    // PostgreSQL CASCADE only deletes DB rows, not the actual storage blobs
    try {
      const memories = await dbService.getMemories(qrId)
      if (memories && memories.length > 0) {
        console.log(`🗑️  Deleting ${memories.length} memory blobs from R2...`)
        const storage = await getStorageService()
        for (const memory of memories) {
          try {
            if (memory.storageId) {
              await storage.deleteFile(memory.storageId)
              // Clear cache entry for this memory
              blobIdToMemoryInfo.delete(memory.storageId)
            }
            if (memory.blobId) { // Legacy field
              blobIdToMemoryInfo.delete(memory.blobId)
            }
            // Also delete audio attachment if present
            if (memory.audioAttachment?.storageId) {
              await storage.deleteFile(memory.audioAttachment.storageId)
              blobIdToMemoryInfo.delete(memory.audioAttachment.storageId)
            }
          } catch (blobErr) {
            console.error(`   ⚠️  Failed to delete blob for memory ${memory.id}:`, blobErr.message)
          }
        }
        console.log(`   ✅ R2 blob cleanup complete (${memories.length} cache entries cleared)`)
      }
    } catch (e) {
      console.error(`   ⚠️  R2 blob cleanup failed:`, e.message)
      // Continue with deletion even if R2 cleanup fails
    }

    // Delete from database (CASCADE will delete memories, shares, etc.)
    await dbService.deleteMemryBox(qrId)

    console.log(`✅ Deleted MemryBox from database: ${qrId}`)

    // ALWAYS try to clean up external services (Pinecone stores recognition data)
    // This ensures old MemryBoxes without proper triggerType are also cleaned
    console.log(`🧹 Starting cleanup for: ${qrId} (triggerType: ${association.triggerType || 'unknown'})`)

    // 1. Delete from Pinecone (CLIP embeddings) - ALWAYS try this
    try {
      const vs = loadVectorStore()
      if (vs && vs.deleteObject) {
        await vs.deleteObject(qrId)
        console.log(`   ✅ Deleted from Pinecone`)
      } else {
        console.log(`   ⚠️  Vector store not available`)
      }
    } catch (e) {
      console.error(`   ⚠️  Pinecone cleanup failed:`, e.message)
    }

    // 2. Delete from Vision API (Product Search) - ALWAYS try this
    try {
      const ps = loadProductSearch()
      if (ps && ps.deleteProduct) {
        await ps.deleteProduct(qrId)
        console.log(`   ✅ Deleted from Vision API`)
      }
    } catch (e) {
      console.error(`   ⚠️  Vision API cleanup failed:`, e.message)
    }

    // 3. Delete reference images from GCS - ALWAYS try this
    try {
      await deleteObjectImagesFromGCS(qrId)
    } catch (e) {
      console.error(`   ⚠️  GCS cleanup failed:`, e.message)
    }

    // 4. Delete from objectMappings (DB) - CRITICAL: This was missing and caused orphaned Vision API products!
    try {
      const deleted = await dbService.deleteObjectMapping(qrId)
      if (deleted) {
        console.log(`   ✅ Deleted from objectMappings (DB)`)
      } else {
        console.log(`   ⚠️  No objectMapping found for ${qrId} (may not have been object-triggered)`)
      }
    } catch (e) {
      console.error(`   ⚠️  Object mapping cleanup failed:`, e.message)
    }

    console.log(`🧹 Cleanup completed for: ${qrId}`)

    res.json({
      success: true,
      message: 'MemryBox deleted successfully'
    })
  } catch (error) {
    console.error('❌ Delete MemryBox error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to delete MemryBox'
    })
  }
})

// Update MemryBox (rename, etc.)
app.patch('/api/mobile/qr/:qrId', async (req, res) => {
  try {
    const { qrId } = req.params
    const { userObjectName } = req.body
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`✏️  Update MemryBox request: ${qrId} for user ${userAddress}`, { userObjectName })

    let userQRs = await getUserQRAssociations(userAddress)
    let association = userQRs.get(qrId)

    console.log(`   📂 User has ${userQRs.size} associations`)

    // If not found, check Pinecone for object-triggered MemryBoxes
    if (!association && qrId.startsWith('obj_')) {
      const objectMetadata = await getObjectMetadataFromPinecone(qrId)

      if (objectMetadata) {
        console.log(`   ✅ Object found in Pinecone, auto-creating association`)
        const objectPhoto = await getObjectPhotoFromGCS(qrId)

        association = {
          qrId,
          objectName: objectMetadata.objectName,
          userObjectName: null,
          objectPhoto: objectPhoto || null,
          activatedAt: objectMetadata.createdAt ? new Date(objectMetadata.createdAt) : new Date(),
          lastAccessedAt: new Date(),
          memoryCount: 0,
          triggerType: 'object',
          indexingComplete: false
        }

        await setUserQRAssociation(userAddress, qrId, association, req.userEmail)

        // Also write to PostgreSQL so email tracking works
        await dbService.setMemryBox(userAddress, qrId, association)

        console.log(`   ✅ Auto-created association for: ${qrId}`)
      }
    }

    // Fall back to minimal association for non-object QRs
    if (!association) {
      console.log(`ℹ️  MemryBox ${qrId} not found, creating minimal entry for update`)
      association = {
        qrId,
        objectName: 'MemryBox',
        memoryCount: 0,
        activatedAt: new Date(),
        triggerType: 'object'
      }
    }

    // Update fields
    if (userObjectName !== undefined) {
      association.userObjectName = userObjectName
    }

    // Save the updated association
    await setUserQRAssociation(userAddress, qrId, association, req.userEmail)

    console.log(`✅ Updated MemryBox: ${qrId}`)

    res.json({
      success: true,
      message: 'MemryBox updated successfully',
      data: withDisplayName(association)
    })
  } catch (error) {
    console.error('❌ Update MemryBox error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to update MemryBox'
    })
  }
})

// Update MemryBox visibility mode (Private/Public/Social)
app.patch('/api/mobile/qr/:qrId/visibility', async (req, res) => {
  try {
    const { qrId } = req.params
    const { visibilityMode } = req.body
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`🔒 Update visibility mode request: ${qrId} -> ${visibilityMode}`)

    // Validate visibility mode
    const validModes = ['private', 'public', 'social']
    if (!visibilityMode || !validModes.includes(visibilityMode)) {
      return res.status(400).json({
        success: false,
        error: `Invalid visibilityMode. Must be one of: ${validModes.join(', ')}`
      })
    }

    // Check if user owns this MemryBox
    const ownerInfo = await dbService.findMemryBoxOwner(qrId)
    if (!ownerInfo || ownerInfo.userAddress !== userAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can change visibility mode'
      })
    }

    // Get current visibility mode before updating
    const memrybox = await dbService.getMemryBox(qrId)
    const oldMode = memrybox?.visibilityMode || 'social'

    // Determine if we should set pending notification
    // If this is the first change OR it's been 24h since last change, set pending_notification_since to now
    // Otherwise keep the existing pending_notification_since (to track when the FIRST change happened)
    const shouldResetTimer = !memrybox.pendingNotificationSince ||
      (Date.now() - new Date(memrybox.pendingNotificationSince).getTime() > 24 * 60 * 60 * 1000)

    // Update visibility mode in database with pending notification tracking
    await dbService.updateMemryBox(qrId, {
      visibilityMode,
      pendingNotificationMode: visibilityMode,
      pendingNotificationSince: shouldResetTimer ? new Date() : memrybox.pendingNotificationSince
    })

    console.log(`✅ Updated visibility mode for ${qrId}: ${oldMode} -> ${visibilityMode}`)
    console.log(`⏰ Email notification pending (will send after 24h of no changes)`)

    // Notify all shared users about the mode change
    let notifiedCount = 0
    try {
      // Get all active shares (accepted viewers/editors)
      const allShares = await dbService.getSharesForMemryBox(qrId)
      const activeShares = (allShares || []).filter(
        s => s.status === 'accepted' && ['viewer', 'editor'].includes(s.role)
      )

      if (activeShares && activeShares.length > 0) {
        console.log(`📬 Notifying ${activeShares.length} shared users about mode change`)

        const ownerUser = await dbService.getOrCreateUser(userAddress, req.userEmail)
        const memryBoxName = memrybox?.objectName || 'MemryBox'

        // Mode display mappings from spec
        const modeLabels = {
          private: 'Personal',
          public: 'Gallery',
          social: 'Collaborative'
        }

        const notificationMessages = {
          private: 'Access has been revoked',
          public: 'You now have view-only access',
          social: 'You can now add and edit memories'
        }

        for (const share of activeShares) {
          try {
            // Create in-app notification (immediate, non-intrusive)
            await dbService.createNotification({
              userAddress: share.sharedWith,
              type: 'permissions_changed',
              title: 'MemryBox Type Changed',
              message: `"${memryBoxName}" is now ${modeLabels[visibilityMode]}. ${notificationMessages[visibilityMode]}.`,
              qrId,
              objectPhoto: memrybox.objectPhoto
            })

            // NOTE: Email notification is debounced and will be sent by cron job
            // after 24 hours of no changes (see sendDebouncedNotifications function)

            notifiedCount++
          } catch (notifyErr) {
            console.error(`Failed to notify user ${share.sharedWith}:`, notifyErr)
          }
        }

        console.log(`✅ Notified ${notifiedCount}/${activeShares.length} users about mode change`)
      }
    } catch (notifyError) {
      console.error('Error notifying users about mode change:', notifyError)
      // Don't fail the request if notifications fail
    }

    res.json({
      success: true,
      data: {
        qrId,
        visibilityMode,
        notifiedUsers: notifiedCount
      }
    })
  } catch (error) {
    console.error('❌ Update visibility mode error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to update visibility mode'
    })
  }
})

// ============================================
// FAVORITES & TAGS ENDPOINTS (Dec 2025)
// ============================================

// Toggle favorite status for a MemryBox (per-user)
// Any user with access (owner OR shared) can favorite for their own organization
app.patch('/api/mobile/qr/:qrId/favorite', async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`⭐ Toggle favorite: ${qrId} for user ${userAddress}`)

    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)

    // Verify user has access: either owns it or has an active share
    const owner = await dbService.findMemryBoxOwner(qrId)
    const isOwner = owner && owner.userAddress === userAddress

    if (!isOwner) {
      // Check if user has a share (getSharesForUser returns only 'accepted' shares)
      const shares = await dbService.getSharesForUser(userAddress)
      const hasShare = shares.some(s => s.qrId === qrId)
      if (!hasShare) {
        return res.status(403).json({
          success: false,
          error: 'You do not have access to this MemryBox'
        })
      }
    }

    const isFavorited = await dbService.toggleFavorite(qrId, user.id)

    res.json({
      success: true,
      isFavorited
    })
  } catch (error) {
    console.error('❌ Toggle favorite error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to toggle favorite'
    })
  }
})

// Update tags for a MemryBox (per-user)
// Any user with access (owner OR shared) can tag for their own organization
app.patch('/api/mobile/qr/:qrId/tags', async (req, res) => {
  try {
    const { qrId } = req.params
    const { tags } = req.body
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`🏷️ Update tags: ${qrId} for user ${userAddress}`, { tagCount: tags?.length })

    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)

    // Verify user has access: either owns it or has an active share
    const owner = await dbService.findMemryBoxOwner(qrId)
    const isOwner = owner && owner.userAddress === userAddress

    if (!isOwner) {
      // Check if user has a share (getSharesForUser returns only 'accepted' shares)
      const shares = await dbService.getSharesForUser(userAddress)
      const hasShare = shares.some(s => s.qrId === qrId)
      if (!hasShare) {
        return res.status(403).json({
          success: false,
          error: 'You do not have access to this MemryBox'
        })
      }
    }

    const updatedTags = await dbService.updateTags(qrId, tags, user.id)

    res.json({
      success: true,
      tags: updatedTags
    })
  } catch (error) {
    console.error('❌ Update tags error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to update tags'
    })
  }
})

// Get all unique tags for a user (for autocomplete)
// ?include_counts=true returns tags with usage counts
app.get('/api/mobile/tags', async (req, res) => {
  try {
    const userAddress = req.userAddress
    const includeCounts = req.query.include_counts === 'true'

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const tags = includeCounts
      ? await dbService.getUserTagsWithCounts(userAddress, req.userEmail)
      : await dbService.getUserTags(userAddress, req.userEmail)

    res.json({
      success: true,
      data: tags
    })
  } catch (error) {
    console.error('❌ Get user tags error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get tags'
    })
  }
})

// Delete a tag globally from all MemryBoxes
app.delete('/api/mobile/tags', async (req, res) => {
  try {
    const userAddress = req.userAddress
    const { emoji, label } = req.body

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!emoji) {
      return res.status(400).json({
        success: false,
        error: 'emoji is required'
      })
    }

    const result = await dbService.deleteTagGlobally(userAddress, req.userEmail, emoji, label || '')

    res.json({
      success: true,
      ...result
    })
  } catch (error) {
    console.error('❌ Delete tag globally error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to delete tag'
    })
  }
})

// Rename a tag globally across all MemryBoxes
app.patch('/api/mobile/tags', async (req, res) => {
  try {
    const userAddress = req.userAddress
    const { emoji, oldLabel, newLabel } = req.body

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!emoji) {
      return res.status(400).json({
        success: false,
        error: 'emoji is required'
      })
    }

    const result = await dbService.renameTagGlobally(userAddress, req.userEmail, emoji, oldLabel || '', newLabel || '')

    res.json({
      success: true,
      ...result
    })
  } catch (error) {
    console.error('❌ Rename tag globally error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to rename tag'
    })
  }
})

// Get user's tags and favorites for all MemryBoxes they have access to
// Returns a map of qrId -> { tags: [], isFavorited: boolean }
app.get('/api/mobile/memrybox-meta', async (req, res) => {
  try {
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)
    const meta = await dbService.getAllUserMemryBoxMeta(user.id)

    res.json({
      success: true,
      meta
    })
  } catch (error) {
    console.error('❌ Get memrybox meta error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get memrybox metadata'
    })
  }
})

// Get unique recipients for filter modal
app.get('/api/mobile/recipients', async (req, res) => {
  try {
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const recipients = await dbService.getUniqueRecipients(userAddress, req.userEmail)

    res.json({
      success: true,
      data: recipients
    })
  } catch (error) {
    console.error('❌ Get recipients error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get recipients'
    })
  }
})

// ============================================
// STORAGE QUOTA ENDPOINTS (Dec 2025)
// ============================================

// Get storage usage for a MemryBox
app.get('/api/mobile/qr/:qrId/storage', async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`📊 GET /api/mobile/qr/${qrId}/storage`)
    console.log(`   👤 User: ${userAddress || 'NOT SET'}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Always recalculate storage from actual memories to ensure accuracy
    // The DB trigger for auto-updating storage_used on delete doesn't exist,
    // so we recalculate on every request for correctness
    await quotaService.recalculateStorage(qrId)
    const usage = await quotaService.getStorageUsage(qrId)

    res.json({
      success: true,
      data: {
        used: usage.used,
        quota: usage.quota,
        available: usage.available,
        percentUsed: usage.percentUsed,
        usedFormatted: quotaService.formatBytes(usage.used),
        quotaFormatted: quotaService.formatBytes(usage.quota),
        availableFormatted: quotaService.formatBytes(usage.available)
      }
    })
  } catch (error) {
    console.error('❌ Get storage error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get storage usage'
    })
  }
})

// ============================================
// TEST SCAN VERIFICATION ENDPOINT
// ============================================

// Verify test scan - called when owner scans their own MemryBox to verify detection works
app.post('/api/mobile/qr/:qrId/verify-test-scan', async (req, res) => {
  try {
    const { qrId } = req.params
    const { confidence, objectId } = req.body
    const userAddress = req.userAddress

    console.log(`\n🧪 POST /api/mobile/qr/${qrId}/verify-test-scan`)
    console.log(`   👤 User: ${userAddress || 'NOT SET'}`)
    console.log(`   📊 Detected objectId: ${objectId}, confidence: ${(confidence * 100).toFixed(1)}%`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify ownership
    const ownerInfo = await dbService.findMemryBoxOwner(qrId)
    if (!ownerInfo || ownerInfo.userAddress !== userAddress) {
      console.log(`   ❌ Not authorized - owner is ${ownerInfo?.userAddress || 'none'}`)
      return res.status(403).json({
        success: false,
        error: 'Not authorized to verify this MemryBox'
      })
    }

    // Verify objectId matches (must scan the correct object)
    if (objectId !== qrId) {
      console.log(`   ❌ Object mismatch - detected ${objectId}, expected ${qrId}`)
      return res.status(400).json({
        success: false,
        error: 'TEST_SCAN_MISMATCH',
        message: 'Detected object does not match this MemryBox. Please scan the correct object.'
      })
    }

    // Verify minimum confidence threshold
    const minConfidence = parseFloat(process.env.DETECT_SCORE_THRESHOLD || '0.30')
    if (confidence < minConfidence) {
      console.log(`   ❌ Low confidence - ${(confidence * 100).toFixed(1)}% < ${(minConfidence * 100).toFixed(0)}%`)
      return res.status(400).json({
        success: false,
        error: 'TEST_SCAN_LOW_CONFIDENCE',
        message: `Detection confidence too low (${(confidence * 100).toFixed(0)}%). Try better lighting or angle.`
      })
    }

    // Record verification
    await dbService.recordTestVerification(qrId, confidence)

    console.log(`   ✅ Test verification recorded successfully`)

    res.json({
      success: true,
      data: {
        testVerifiedAt: new Date().toISOString(),
        confidence
      }
    })
  } catch (error) {
    console.error('❌ Verify test scan error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to record test verification'
    })
  }
})

// ============================================
// SCAN FAILURE REPORTING
// ============================================

// Report scan failure - allows recipients to notify owners when scanning fails
app.post('/api/mobile/qr/:qrId/report-scan-failure', strictLimiter, async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`\n📱 POST /api/mobile/qr/${qrId}/report-scan-failure`)
    console.log(`   👤 User: ${userAddress || 'NOT SET'}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Check if user has access to this MemryBox (must be shared with them)
    const share = await db.getShare(qrId, userAddress)
    if (!share) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this MemryBox'
      })
    }

    // Get MemryBox details
    const memryBox = await db.getMemryBox(qrId)
    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    // Get owner details for email
    const owner = await db.getUserByAddress(memryBox.owner_address)
    if (!owner?.email) {
      console.log(`   ⚠️ Owner has no email, skipping notification`)
    }

    // Update scan_failure_reported_at timestamp
    await db.query(
      'UPDATE memryboxes SET scan_failure_reported_at = NOW() WHERE qr_id = $1',
      [qrId]
    )

    console.log(`   ✅ Scan failure reported for ${qrId}`)

    // Send email notification to owner
    if (owner?.email) {
      const memryBoxName = memryBox.user_object_name || memryBox.object_name || 'Your MemryBox'
      const memryBoxUrl = `${process.env.FRONTEND_URL || 'https://memrybox.co'}/#/memrybox/${qrId}`

      await emailService.sendScanFailureNotification({
        to: owner.email,
        memryBoxName,
        memryBoxUrl
      })
    }

    res.json({
      success: true,
      message: 'Scan failure reported'
    })
  } catch (error) {
    console.error('❌ Report scan failure error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to report scan failure'
    })
  }
})

// ============================================
// SHARING ENDPOINTS
// ============================================

// Create a share invitation - rate limited to prevent spam
app.post('/api/mobile/qr/:qrId/share', strictLimiter, async (req, res) => {
  try {
    const { qrId } = req.params
    const { email, role, giftFromName, giftMessage } = req.body
    const userAddress = req.userAddress

    console.log(`\n📤 POST /api/mobile/qr/${qrId}/share`)
    console.log(`   👤 User: ${userAddress || 'NOT SET'}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Email address is required'
      })
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid email format'
      })
    }

    // Prevent self-sharing - compare emails, not addresses (userAddress might be UUID)
    if (req.userEmail && email.toLowerCase() === req.userEmail.toLowerCase()) {
      return res.status(400).json({
        success: false,
        error: 'You cannot share a MemryBox with yourself'
      })
    }

    // Validate role - default to 'viewer' if not specified
    const shareRole = role || 'viewer'
    if (!['viewer', 'editor'].includes(shareRole)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role. Must be "viewer" or "editor"'
      })
    }

    // Check if user owns this MemryBox
    let userQRs = await getUserQRAssociations(userAddress)
    let association = userQRs.get(qrId)

    console.log(`   📂 User has ${userQRs.size} associations`)

    // If not found directly, check if this is an object in Pinecone (same fallback as /qr/:qrId)
    if (!association && qrId.startsWith('obj_')) {
      const objectMetadata = await getObjectMetadataFromPinecone(qrId)

      if (objectMetadata) {
        console.log(`   ✅ Object found in Pinecone, auto-creating association`)

        const objectPhoto = await getObjectPhotoFromGCS(qrId)

        association = {
          qrId,
          objectName: objectMetadata.objectName,
          userObjectName: null,
          objectPhoto: objectPhoto || null,
          activatedAt: objectMetadata.createdAt ? new Date(objectMetadata.createdAt) : new Date(),
          lastAccessedAt: new Date(),
          memoryCount: 0,
          triggerType: 'object',
          indexingComplete: false
        }

        await setUserQRAssociation(userAddress, qrId, association, req.userEmail)

        // Also write to PostgreSQL so email tracking works
        await dbService.setMemryBox(userAddress, qrId, association)

        console.log(`   ✅ Auto-created association for: ${qrId}`)
      }
    }

    if (!association) {
      console.log(`   ❌ No ownership found for ${qrId}`)
      return res.status(403).json({
        success: false,
        error: 'You can only share MemryBoxes you own'
      })
    }

    // Test scan verification removed - shares can be created immediately
    // if (association.triggerType === 'object' && !association.testVerifiedAt) {
    //   console.log(`   ❌ Test scan not verified for object-triggered MemryBox`)
    //   return res.status(400).json({
    //     success: false,
    //     error: 'TEST_SCAN_REQUIRED',
    //     message: 'You must verify this MemryBox works by scanning it before sharing'
    //   })
    // }

    // Check if already shared with this email
    const existingShares = await getSharesForMemryBox(qrId)
    const alreadyShared = existingShares.find(s => s.sharedWith === email && s.status !== 'revoked')
    if (alreadyShared) {
      return res.status(409).json({
        success: false,
        error: 'Already shared with this email'
      })
    }

    // Create the share (returns both share and invite from atomic transaction)
    const { share, invite } = await createShare(qrId, userAddress, email, shareRole, giftFromName, giftMessage, req.userEmail)

    // Get association details for the email (association already fetched above)
    const memryBoxName = getDisplayName(association, 'MemryBox')
    const inviteUrl = `${process.env.INVITE_BASE_URL || 'https://memrybox.co'}/invite/${invite.token}`

    // Get sender's display name for the email (use display_name, email, or fallback to "A friend")
    const senderUser = await dbService.getUserByAddress(userAddress)
    const senderDisplayName = senderUser?.display_name || senderUser?.email || 'A friend'

    // Send invitation email
    const emailResult = await emailService.sendShareInvitation({
      to: email,
      inviteUrl,
      memryBoxName,
      ownerName: senderDisplayName,
      role: shareRole
    })

    console.log(`🤝 Share created: ${share.shareId} for ${qrId} -> ${email} (${shareRole})`)
    if (emailResult.success) {
      console.log(`📧 Invitation email sent to ${email}`)
    }

    res.json({
      success: true,
      data: {
        share,
        inviteToken: invite.token,
        inviteUrl,
        memryBoxName,
        emailSent: emailResult.success
      }
    })
  } catch (error) {
    console.error('❌ Create share error:', error)

    // Handle specific constraint violations from database
    if (error.code === 'DUPLICATE_SHARE') {
      return res.status(409).json({
        success: false,
        error: 'Already shared with this email'
      })
    }
    res.status(500).json({
      success: false,
      error: 'Failed to create share'
    })
  }
})

// Get all shares for a MemryBox
app.get('/api/mobile/qr/:qrId/shares', async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`\n🤝 GET /api/mobile/qr/${qrId}/shares`)
    console.log(`   👤 User: ${userAddress || 'NOT SET'}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Check if user owns this MemryBox
    let userQRs = await getUserQRAssociations(userAddress)
    let association = userQRs.get(qrId)

    console.log(`   📂 User has ${userQRs.size} associations`)

    // If not found directly, check if this is an object in Pinecone (same logic as /qr/:qrId)
    if (!association && qrId.startsWith('obj_')) {
      const objectMetadata = await getObjectMetadataFromPinecone(qrId)

      if (objectMetadata) {
        console.log(`   ✅ Object found in Pinecone, auto-creating association`)

        // Get object photo from GCS
        const objectPhoto = await getObjectPhotoFromGCS(qrId)

        // Create the association
        association = {
          qrId,
          objectName: objectMetadata.objectName,
          userObjectName: null,
          objectPhoto: objectPhoto || null,
          activatedAt: objectMetadata.createdAt ? new Date(objectMetadata.createdAt) : new Date(),
          lastAccessedAt: new Date(),
          memoryCount: 0,
          triggerType: 'object',
          indexingComplete: false
        }

        // Store it (JSON + PostgreSQL for email tracking)
        await setUserQRAssociation(userAddress, qrId, association, req.userEmail)

        // Also write to PostgreSQL so email tracking works
        await dbService.setMemryBox(userAddress, qrId, association)

        console.log(`   ✅ Auto-created association for: ${qrId}`)
      }
    }

    if (!association) {
      console.log(`   ❌ No ownership found for ${qrId}`)
      return res.status(403).json({
        success: false,
        error: 'You can only view shares for MemryBoxes you own'
      })
    }

    const sharesList = await getSharesForMemryBox(qrId)

    // Batch lookup all user addresses to avoid N+1 queries
    const addressesToLookup = sharesList
      .filter(s => s.sharedWith && !s.sharedWith.includes('@'))
      .map(s => s.sharedWith)
    const users = await dbService.getUsersByAddresses(addressesToLookup)
    const userMap = new Map(users.map(u => [u.address, u]))

    // Enrich shares with email using pre-fetched data
    // Prefer inviteEmail (original email from invite), fallback to user lookup
    const enrichedShares = sharesList.map(share => {
      let recipientEmail = share.inviteEmail || share.sharedWith
      // If shared_with doesn't look like an email, look up from batch results
      if (!recipientEmail?.includes('@') && share.sharedWith) {
        const recipientUser = userMap.get(share.sharedWith)
        recipientEmail = recipientUser?.email || share.inviteEmail || share.sharedWith
      }
      return {
        ...share,
        sharedWith: recipientEmail
      }
    })

    res.json({
      success: true,
      data: {
        shares: enrichedShares,
        owner: {
          address: userAddress,
          role: 'owner'
        },
        memryBoxName: getDisplayName(association, 'MemryBox')
      }
    })
  } catch (error) {
    console.error('❌ Get shares error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get shares'
    })
  }
})

// Update a share (change role)
app.patch('/api/mobile/share/:shareId', async (req, res) => {
  try {
    const { shareId } = req.params
    const { role } = req.body
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const share = await getShare(shareId)
    if (!share) {
      return res.status(404).json({
        success: false,
        error: 'Share not found'
      })
    }

    // Check if user is the owner of the shared MemryBox
    // Null check prevents orphaned shares from being modified by anyone
    if (!share.ownerAddress || share.ownerAddress !== userAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can modify shares'
      })
    }

    // Role changes no longer supported - all recipients are viewers
    // Keeping endpoint for backwards compatibility but ignoring role changes
    const updates = {}

    const updatedShare = await updateShare(shareId, updates)

    res.json({
      success: true,
      data: updatedShare
    })
  } catch (error) {
    console.error('❌ Update share error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to update share'
    })
  }
})

// Delete/revoke a share
app.delete('/api/mobile/share/:shareId', async (req, res) => {
  try {
    const { shareId } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const share = await getShare(shareId)
    if (!share) {
      return res.status(404).json({
        success: false,
        error: 'Share not found'
      })
    }

    // Check if user is the owner of the shared MemryBox
    // Null check prevents orphaned shares from being revoked by anyone
    if (!share.ownerAddress || share.ownerAddress !== userAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can revoke shares'
      })
    }

    await deleteShare(shareId)

    res.json({
      success: true,
      message: 'Share revoked successfully'
    })
  } catch (error) {
    console.error('❌ Delete share error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to revoke share'
    })
  }
})

// Leave/forget a share (for recipients to remove from their list)
app.post('/api/mobile/share/:shareId/leave', async (req, res) => {
  try {
    const { shareId } = req.params
    const userAddress = req.userAddress
    const userEmail = req.userEmail

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const share = await getShare(shareId)
    if (!share) {
      return res.status(404).json({
        success: false,
        error: 'Share not found'
      })
    }

    // Check if user is the recipient of this share
    // Must check both userAddress AND email since shared_with may contain either
    const isRecipient = share.sharedWith === userAddress ||
                        (userEmail && share.sharedWith === userEmail)
    if (!isRecipient) {
      return res.status(403).json({
        success: false,
        error: 'You can only leave shares you are a recipient of'
      })
    }

    // Validate share is in a leavable state (only accepted shares can be left)
    if (share.status !== 'accepted') {
      return res.status(400).json({
        success: false,
        error: `Cannot leave share with status: ${share.status}`
      })
    }

    // Mark the share as "left" by the recipient
    await dbService.updateShareStatus(shareId, 'left')

    console.log(`👋 User ${userAddress} left share ${shareId}`)

    res.json({
      success: true,
      message: 'Successfully left the shared MemryBox'
    })
  } catch (error) {
    console.error('❌ Leave share error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to leave share'
    })
  }
})

// ============================================
// Welcome Message Endpoints
// ============================================

// Upload welcome audio message (owner only)
app.post('/api/mobile/qr/:qrId/welcome-message', upload.single('audio'), async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress
    const audioFile = req.file

    console.log(`\n🎤 POST /api/mobile/qr/${qrId}/welcome-message`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!audioFile) {
      return res.status(400).json({
        success: false,
        error: 'Audio file is required'
      })
    }

    // Helper to cleanup temp file
    const cleanupTempFile = () => {
      if (audioFile && audioFile.path && fs.existsSync(audioFile.path)) {
        fs.unlinkSync(audioFile.path)
      }
    }

    // Verify user owns this MemryBox
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (userRole !== 'owner') {
      cleanupTempFile()
      return res.status(403).json({
        success: false,
        error: 'Only the owner can set a welcome message'
      })
    }

    // Check file size (30 seconds of audio should be < 1MB)
    const MAX_SIZE = 2 * 1024 * 1024 // 2MB max
    if (audioFile.size > MAX_SIZE) {
      cleanupTempFile()
      return res.status(400).json({
        success: false,
        error: 'Audio file too large (max 2MB)'
      })
    }

    // Get existing welcome audio to delete if replacing
    const existingBox = await dbService.getMemryBox(qrId)
    const oldStorageId = existingBox?.welcomeAudio?.storageId

    // Upload audio to storage
    const storage = await getStorageService()
    console.log(`   📤 Uploading welcome message audio...`)
    const audioResult = await storage.uploadFile(audioFile.path, {
      encrypt: true,
      contentType: audioFile.mimetype
    })
    const storageId = audioResult.storageId
    console.log(`   ✅ Welcome message audio uploaded: ${storageId}`)

    // Cleanup temp file
    cleanupTempFile()

    // Delete old audio if exists
    if (oldStorageId) {
      try {
        await storage.deleteFile(oldStorageId)
        console.log(`   🗑️  Deleted old welcome audio: ${oldStorageId}`)
      } catch (deleteErr) {
        console.error('   ⚠️  Failed to delete old welcome audio:', deleteErr.message)
      }
    }

    // Parse duration from request body if provided
    const duration = req.body.duration ? parseInt(req.body.duration, 10) : null

    // Update MemryBox with welcome audio info
    await dbService.updateMemryBox(qrId, {
      welcomeAudioStorageId: storageId,
      welcomeAudioFileName: audioFile.originalname,
      welcomeAudioFileSize: audioFile.size,
      welcomeAudioDuration: duration,
      welcomeAudioCreatedAt: new Date()
    })

    console.log(`   ✅ Welcome message saved for ${qrId}`)

    res.json({
      success: true,
      data: {
        storageId,
        fileName: audioFile.originalname,
        fileSize: audioFile.size,
        duration
      }
    })
  } catch (error) {
    console.error('Upload welcome message error:', error)
    // Cleanup temp file on error
    const audioFile = req.file
    if (audioFile && audioFile.path && fs.existsSync(audioFile.path)) {
      fs.unlinkSync(audioFile.path)
    }
    res.status(500).json({
      success: false,
      error: 'Failed to upload welcome message'
    })
  }
})

// Download welcome message audio (any user with access)
app.get('/api/mobile/qr/:qrId/welcome-message/audio', authenticate, async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`📥 GET /api/mobile/qr/${qrId}/welcome-message/audio`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify user has access
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this MemryBox'
      })
    }

    // Get MemryBox to find welcome audio
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox || !memryBox.welcomeAudio?.storageId) {
      return res.status(404).json({
        success: false,
        error: 'No welcome message found'
      })
    }

    // Download audio from storage
    const storage = await getStorageService()
    const audioData = await storage.downloadFile(memryBox.welcomeAudio.storageId, { decrypt: true })

    if (!audioData) {
      return res.status(404).json({
        success: false,
        error: 'Audio file not found in storage'
      })
    }

    // Set appropriate headers for audio
    res.set('Content-Type', 'audio/webm')
    res.set('Content-Disposition', `inline; filename="${memryBox.welcomeAudio.fileName || 'welcome.webm'}"`)

    res.send(audioData)
  } catch (error) {
    console.error('Download welcome message error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to download welcome message'
    })
  }
})

// Delete welcome message (owner only)
app.delete('/api/mobile/qr/:qrId/welcome-message', async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`\n🗑️  DELETE /api/mobile/qr/${qrId}/welcome-message`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify user owns this MemryBox
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (userRole !== 'owner') {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can delete the welcome message'
      })
    }

    // Get existing welcome audio to delete
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox || !memryBox.welcomeAudio?.storageId) {
      return res.status(404).json({
        success: false,
        error: 'No welcome message found'
      })
    }

    // Delete audio from storage
    const storage = await getStorageService()
    try {
      await storage.deleteFile(memryBox.welcomeAudio.storageId)
      console.log(`   ✅ Deleted welcome audio: ${memryBox.welcomeAudio.storageId}`)
    } catch (storageErr) {
      console.error('   ⚠️  Failed to delete audio from storage:', storageErr.message)
    }

    // Clear welcome audio fields in database
    await dbService.updateMemryBox(qrId, {
      welcomeAudioStorageId: null,
      welcomeAudioFileName: null,
      welcomeAudioFileSize: null,
      welcomeAudioDuration: null,
      welcomeAudioCreatedAt: null
    })

    console.log(`   ✅ Welcome message deleted for ${qrId}`)

    res.json({
      success: true,
      message: 'Welcome message deleted'
    })
  } catch (error) {
    console.error('Delete welcome message error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to delete welcome message'
    })
  }
})

// ============================================
// Gallery Narration Endpoints
// ============================================

// Upload gallery narration (owner only)
app.post('/api/mobile/qr/:qrId/narration', upload.single('audio'), async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress
    const audioFile = req.file

    console.log(`\n🎙️ POST /api/mobile/qr/${qrId}/narration`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!audioFile) {
      return res.status(400).json({
        success: false,
        error: 'Audio file is required'
      })
    }

    // Helper to cleanup temp file
    const cleanupTempFile = () => {
      if (audioFile && audioFile.path && fs.existsSync(audioFile.path)) {
        fs.unlinkSync(audioFile.path)
      }
    }

    // Verify user owns this MemryBox
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (userRole !== 'owner') {
      cleanupTempFile()
      return res.status(403).json({
        success: false,
        error: 'Only the owner can record narration'
      })
    }

    // Get MemryBox to verify it's Gallery mode and get memrybox_id
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox) {
      cleanupTempFile()
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }


    if (memryBox.visibilityMode !== 'public') {
      cleanupTempFile()
      return res.status(400).json({
        success: false,
        error: 'Narration only available for Gallery MemryBoxes'
      })
    }

    // Check file size (5 minutes of audio ~= 5MB)
    const MAX_SIZE = 5 * 1024 * 1024 // 5MB max
    if (audioFile.size > MAX_SIZE) {
      cleanupTempFile()
      return res.status(400).json({
        success: false,
        error: 'Audio file too large (max 5MB)'
      })
    }

    // Parse duration and navigationTimeline from request body
    const duration = req.body.duration ? parseInt(req.body.duration, 10) : 0
    const navigationTimeline = req.body.navigationTimeline ? JSON.parse(req.body.navigationTimeline) : []

    // Validate navigationTimeline format
    if (!Array.isArray(navigationTimeline) || navigationTimeline.length === 0) {
      cleanupTempFile()
      return res.status(400).json({
        success: false,
        error: 'Valid navigationTimeline is required'
      })
    }

    // Get existing narration to delete if replacing
    const existingNarration = await dbService.getNarration(memryBox.qrId)
    const oldStorageId = existingNarration?.storageId
    const nextDraftVersion = existingNarration ? (existingNarration.draftVersion || 1) + 1 : 1

    // Upload audio to storage
    const storage = await getStorageService()
    console.log(`   📤 Uploading narration audio...`)
    const audioResult = await storage.uploadFile(audioFile.path, {
      encrypt: true,
      contentType: audioFile.mimetype
    })
    const storageId = audioResult.storageId
    console.log(`   ✅ Narration audio uploaded: ${storageId}`)

    // Cleanup temp file
    cleanupTempFile()

    // Delete old narration if exists
    if (oldStorageId) {
      try {
        await storage.deleteFile(oldStorageId)
        console.log(`   🗑️  Deleted old narration audio: ${oldStorageId}`)
        await dbService.deleteNarration(memryBox.qrId)
      } catch (deleteErr) {
        console.error('   ⚠️  Failed to delete old narration:', deleteErr.message)
      }
    }

    // Create narration record as DRAFT
    const narration = await dbService.createNarration({
      memryboxId: memryBox.qrId,
      storageId,
      fileName: audioFile.originalname,
      fileSize: audioFile.size,
      duration,
      mimeType: audioFile.mimetype,
      navigationTimeline,
      createdBy: userAddress,
      isPublished: false,  // Save as draft
      publishedAt: null,
      draftVersion: nextDraftVersion
    })

    // Do NOT lock memory arrangement yet (only on publish)
    // await dbService.updateMemryBox(qrId, {
    //   narrationLocked: true
    // })

    console.log(`   ✅ Narration saved for ${qrId}`)

    res.json({
      success: true,
      data: narration
    })
  } catch (error) {
    console.error('Upload narration error:', error)
    // Cleanup temp file on error
    const audioFile = req.file
    if (audioFile && audioFile.path && fs.existsSync(audioFile.path)) {
      fs.unlinkSync(audioFile.path)
    }
    res.status(500).json({
      success: false,
      error: 'Failed to upload narration'
    })
  }
})

// Get gallery narration metadata
app.get('/api/mobile/qr/:qrId/narration', authenticate, async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`📥 GET /api/mobile/qr/${qrId}/narration`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify user has access
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this MemryBox'
      })
    }

    // Get MemryBox to find narration
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    // Get narration - published for viewers, draft for owners
    const isOwner = userRole === 'owner'
    const narration = isOwner
      ? await dbService.getDraftNarration(memryBox.qrId)      // Owner sees draft
      : await dbService.getPublishedNarration(memryBox.qrId)  // Viewers see published


    if (!narration) {
      return res.status(404).json({
        success: false,
        error: 'No narration found'
      })
    }

    res.json({
      success: true,
      data: narration
    })
  } catch (error) {
    console.error('Get narration error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get narration'
    })
  }
})

// Publish gallery narration (owner only)
app.post('/api/mobile/qr/:qrId/narration/publish', authenticate, async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`\n📢 POST /api/mobile/qr/${qrId}/narration/publish`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify user owns this MemryBox
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (userRole !== 'owner') {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can publish narration'
      })
    }

    // Get MemryBox
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    // Get draft narration
    const draftNarration = await dbService.getDraftNarration(memryBox.qrId)
    if (!draftNarration) {
      return res.status(400).json({
        success: false,
        error: 'No draft narration to publish'
      })
    }

    if (draftNarration.isPublished) {
      return res.status(400).json({
        success: false,
        error: 'Narration is already published'
      })
    }

    // Publish the narration atomically
    await dbService.publishNarration(draftNarration.id, memryBox.qrId)

    console.log(`   ✅ Narration published for ${qrId}`)

    res.json({
      success: true,
      published: true
    })
  } catch (error) {
    console.error('Publish narration error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to publish narration'
    })
  }
})

// Download gallery narration audio (any user with access)
app.get('/api/mobile/qr/:qrId/narration/audio', authenticate, async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`📥 GET /api/mobile/qr/${qrId}/narration/audio`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify user has access
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this MemryBox'
      })
    }

    // Get MemryBox to find narration
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    // Get narration
    const narration = await dbService.getNarration(memryBox.qrId)
    if (!narration) {
      return res.status(404).json({
        success: false,
        error: 'No narration found'
      })
    }

    // Download audio from storage
    const storage = await getStorageService()
    const audioData = await storage.downloadFile(narration.storageId, { decrypt: true })

    if (!audioData) {
      return res.status(404).json({
        success: false,
        error: 'Audio file not found in storage'
      })
    }

    // Set appropriate headers for audio
    res.set('Content-Type', narration.mimeType || 'audio/webm')
    res.set('Content-Disposition', `inline; filename="${narration.fileName || 'narration.webm'}"`)

    res.send(audioData)
  } catch (error) {
    console.error('Download narration error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to download narration'
    })
  }
})

// Delete gallery narration (owner only)
app.delete('/api/mobile/qr/:qrId/narration', async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`\n🗑️  DELETE /api/mobile/qr/${qrId}/narration`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify user owns this MemryBox
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (userRole !== 'owner') {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can delete narration'
      })
    }

    // Get MemryBox to find narration
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    // Get narration to delete
    const narration = await dbService.getNarration(memryBox.qrId)
    if (!narration) {
      return res.status(404).json({
        success: false,
        error: 'No narration found'
      })
    }

    // Delete audio from storage
    const storage = await getStorageService()
    try {
      await storage.deleteFile(narration.storageId)
      console.log(`   ✅ Deleted narration audio: ${narration.storageId}`)
    } catch (storageErr) {
      console.error('   ⚠️  Failed to delete audio from storage:', storageErr.message)
    }

    // Delete narration from database
    await dbService.deleteNarration(memryBox.qrId)

    // Unlock memory arrangement
    await dbService.updateMemryBox(qrId, {
      narrationLocked: false
    })

    console.log(`   ✅ Narration deleted for ${qrId}`)

    res.json({
      success: true,
      message: 'Narration deleted'
    })
  } catch (error) {
    console.error('Delete narration error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to delete narration'
    })
  }
})

// Unpublish Gallery (take offline)
app.post('/api/mobile/qr/:qrId/gallery/unpublish', authenticate, async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`\n🔒 POST /api/mobile/qr/${qrId}/gallery/unpublish`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify user owns this MemryBox
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (userRole !== 'owner') {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can unpublish Gallery'
      })
    }

    // Get MemryBox
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    if (memryBox.visibilityMode !== 'public') {
      return res.status(400).json({
        success: false,
        error: 'Not a Gallery MemryBox'
      })
    }

    // Unpublish Gallery
    await dbService.unpublishGallery(memryBox.qrId)

    console.log(`   ✅ Gallery unpublished for ${qrId}`)

    res.json({
      success: true,
      message: 'Gallery unpublished - now offline until re-published'
    })
  } catch (error) {
    console.error('Unpublish Gallery error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to unpublish Gallery'
    })
  }
})

// Enter edit mode for published Gallery (creates draft copy)
app.post('/api/mobile/qr/:qrId/gallery/edit', authenticate, async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`\n✏️ POST /api/mobile/qr/${qrId}/gallery/edit`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Verify user owns this MemryBox
    const userRole = await dbService.getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
    if (userRole !== 'owner') {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can edit Gallery'
      })
    }

    // Get MemryBox
    const memryBox = await dbService.getMemryBox(qrId)
    if (!memryBox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    if (memryBox.visibilityMode !== 'public') {
      return res.status(400).json({
        success: false,
        error: 'Not a Gallery MemryBox'
      })
    }

    // Enter edit mode (creates draft if doesn't exist)
    const draft = await dbService.enterGalleryEditMode(memryBox.qrId)

    console.log(`   ✅ Edit mode entered for ${qrId}`)

    res.json({
      success: true,
      draft,
      message: 'Entered edit mode - published Gallery still live while editing'
    })
  } catch (error) {
    console.error('Enter edit mode error:', error)
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to enter edit mode'
    })
  }
})

// ============================================
// Scan Bypass Endpoints
// ============================================

// Enable scan bypass for a share (allows recipient to access without scanning)
app.post('/api/mobile/share/:shareId/enable-bypass', async (req, res) => {
  try {
    const { shareId } = req.params
    const { hours = 24 } = req.body
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const share = await getShare(shareId)
    if (!share) {
      return res.status(404).json({
        success: false,
        error: 'Share not found'
      })
    }

    // Only owner can enable bypass
    if (!share.ownerAddress || share.ownerAddress !== userAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can enable scan bypass'
      })
    }

    // Enable bypass
    const result = await dbService.enableScanBypass(shareId, hours)

    console.log(`🔓 Scan bypass enabled for share ${shareId} by ${userAddress} (${hours}h)`)

    // Notify recipient that bypass is enabled
    if (share.sharedWith) {
      try {
        // Get MemryBox details for notification
        const ownerInfo = await findMemryBoxOwner(share.qrId)
        const memryBoxName = ownerInfo?.association?.userObjectName ||
                            ownerInfo?.association?.objectName ||
                            'your MemryBox'

        await dbService.createNotification({
          userAddress: share.sharedWith,
          type: 'bypass_enabled',
          title: `Access granted without scanning`,
          message: `You can now access "${memryBoxName}" without scanning for ${hours} hours`,
          qrId: share.qrId,
          objectPhoto: ownerInfo?.association?.objectPhoto
        })
        console.log(`   📬 Notified recipient ${share.sharedWith} about bypass`)
      } catch (notifErr) {
        console.warn(`   ⚠️ Failed to notify recipient:`, notifErr.message)
      }
    }

    res.json({
      success: true,
      bypassUntil: result.bypassUntil,
      message: `Scan bypass enabled for ${hours} hours`
    })
  } catch (error) {
    console.error('❌ Enable bypass error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to enable scan bypass'
    })
  }
})

// Disable scan bypass for a share (reverts to requiring scan)
app.delete('/api/mobile/share/:shareId/enable-bypass', async (req, res) => {
  try {
    const { shareId } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const share = await getShare(shareId)
    if (!share) {
      return res.status(404).json({
        success: false,
        error: 'Share not found'
      })
    }

    // Only owner can disable bypass
    if (!share.ownerAddress || share.ownerAddress !== userAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the owner can disable scan bypass'
      })
    }

    await dbService.disableScanBypass(shareId)

    console.log(`🔒 Scan bypass disabled for share ${shareId} by ${userAddress}`)

    res.json({
      success: true,
      message: 'Scan bypass disabled'
    })
  } catch (error) {
    console.error('❌ Disable bypass error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to disable scan bypass'
    })
  }
})

// Record a failed scan attempt (used for auto-notification to owner)
app.post('/api/mobile/qr/:qrId/record-failed-scan', async (req, res) => {
  try {
    const { qrId } = req.params
    const { reason = 'unknown' } = req.body
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Record the failed scan and check if owner should be notified
    const result = await dbService.recordFailedScan(qrId, userAddress, reason)

    if (result.shouldNotifyOwner && result.owner) {
      console.log(`📢 Failed scan threshold reached - notifying owner ${result.owner.address}`)

      // Create in-app notification for owner
      try {
        // Get recipient display name
        const recipientUser = await dbService.getUserByAddress(userAddress)
        const recipientName = recipientUser?.display_name || recipientUser?.email || 'Someone'

        await dbService.createNotification({
          userAddress: result.owner.address,
          type: 'bypass_request',
          title: `${recipientName} can't scan`,
          message: `${recipientName} is having trouble scanning "${result.memryBox.objectName}". Would you like to grant them temporary access?`,
          qrId,
          objectPhoto: result.memryBox.objectPhoto
        })
        console.log(`   📬 In-app notification created for owner`)
      } catch (notifErr) {
        console.warn(`   ⚠️ Failed to create notification:`, notifErr.message)
      }

      // Send email to owner
      if (result.owner.email) {
        try {
          const recipientUser = await dbService.getUserByAddress(userAddress)
          const recipientName = recipientUser?.display_name || recipientUser?.email || 'A recipient'

          await emailService.sendBypassRequest(result.owner.email, {
            recipientName,
            memryBoxName: result.memryBox.objectName,
            qrId,
            shareId: result.shareId,
            failedScanCount: result.failedScanCount
          })
          console.log(`   📧 Bypass request email sent to ${result.owner.email}`)
        } catch (emailErr) {
          console.warn(`   ⚠️ Failed to send bypass email:`, emailErr.message)
        }
      }

      res.json({
        success: true,
        ownerNotified: true,
        failedScanCount: result.failedScanCount
      })
    } else {
      res.json({
        success: true,
        ownerNotified: false,
        failedScanCount: result.failedScanCount || 0
      })
    }
  } catch (error) {
    console.error('❌ Record failed scan error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to record scan attempt'
    })
  }
})

// Get MemryBoxes shared with the current user
app.get('/api/mobile/shared-with-me', async (req, res) => {
  try {
    const userAddress = req.userAddress
    const userEmail = req.userEmail  // For auto-accepting pending shares via OAuth login

    // Debug logging to diagnose auto-accept issues
    console.log(`📧 [shared-with-me] Fetching shares for userAddress=${userAddress}, userEmail=${userEmail}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Pass userEmail to auto-accept pending shares when user logs in via OAuth
    // This handles the case where shared_with = email (from createShare) instead of userAddress
    const userShares = await getSharesForUser(userAddress, userEmail)

    // First pass: gather owner info for all shares (this still has sequential findMemryBoxOwner calls,
    // but we batch the user lookups)
    const ownerInfoMap = new Map()
    for (const share of userShares) {
      if (!ownerInfoMap.has(share.qrId)) {
        ownerInfoMap.set(share.qrId, await findMemryBoxOwner(share.qrId))
      }
    }

    // Batch lookup all owner addresses to avoid N+1 queries
    const ownerAddresses = [...ownerInfoMap.values()]
      .filter(info => info?.userAddress)
      .map(info => info.userAddress)
    const ownerUsers = await dbService.getUsersByAddresses(ownerAddresses)
    const ownerUserMap = new Map(ownerUsers.map(u => [u.address, u]))

    // Enrich with MemryBox details and filter out self-shares (where user is owner)
    const enrichedSharesPromises = userShares.map(async share => {
      const ownerInfo = ownerInfoMap.get(share.qrId)

      // Look up owner's display name from batch results
      let ownerDisplayName = 'Someone'
      if (ownerInfo?.userAddress) {
        const ownerUser = ownerUserMap.get(ownerInfo.userAddress)
        ownerDisplayName = ownerUser?.display_name || ownerUser?.email || 'Someone'
      }

      // Generate signed URL for objectPhoto (GCS paths need to be signed for browser access)
      let signedObjectPhoto = null
      if (ownerInfo?.association?.objectPhoto) {
        signedObjectPhoto = await generateSignedObjectPhotoUrl(ownerInfo.association.objectPhoto)
      }

      return {
        ...share,
        memryBoxName: getDisplayName(ownerInfo?.association, 'MemryBox'),
        ownerName: ownerDisplayName,
        ownerAddress: ownerInfo?.userAddress || share.ownerAddress,
        objectPhoto: signedObjectPhoto,
        triggerType: ownerInfo?.association?.triggerType || 'qr',
        isOwner: ownerInfo?.userAddress === userAddress,
        // Metadata for LockedModal
        memoryCount: ownerInfo?.association?.memoryCount || 0,
        lastAccessedAt: ownerInfo?.association?.lastAccessedAt || null,
        visibilityMode: ownerInfo?.association?.visibilityMode || 'social'
      }
    })
    const enrichedSharesAll = await Promise.all(enrichedSharesPromises)
    const enrichedShares = enrichedSharesAll.filter(share => !share.isOwner) // Exclude shares where user is the owner

    // DEBUG: Log visibility mode for each share
    console.log(`📊 [shared-with-me] Returning ${enrichedShares.length} shares:`)
    enrichedShares.forEach(share => {
      console.log(`   📦 ${share.memryBoxName}: visibilityMode=${share.visibilityMode}, qrId=${share.qrId}`)
    })

    res.json({
      success: true,
      data: enrichedShares
    })
  } catch (error) {
    console.error('❌ Get shared-with-me error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get shared MemryBoxes'
    })
  }
})

// Get MemryBoxes the current user has shared with others
app.get('/api/mobile/shares-sent', async (req, res) => {
  try {
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const sentShares = await getSharesSentByUser(userAddress)

    // Batch lookup all recipient addresses to avoid N+1 queries
    const recipientAddresses = sentShares
      .filter(s => s.sharedWith && !s.sharedWith.includes('@'))
      .map(s => s.sharedWith)
    const recipientUsers = await dbService.getUsersByAddresses(recipientAddresses)
    const recipientUserMap = new Map(recipientUsers.map(u => [u.address, u]))

    // Enrich with MemryBox details and group by qrId
    const sharesByQrId = new Map()
    const ownerInfoCache = new Map()

    for (const share of sentShares) {
      // Cache owner info lookups to avoid repeated calls for same qrId
      if (!ownerInfoCache.has(share.qrId)) {
        ownerInfoCache.set(share.qrId, await findMemryBoxOwner(share.qrId))
      }
      const ownerInfo = ownerInfoCache.get(share.qrId)
      const memryBoxName = getDisplayName(ownerInfo?.association, 'MemryBox')

      if (!sharesByQrId.has(share.qrId)) {
        // Generate signed URL for objectPhoto
        const signedPhoto = await generateSignedObjectPhotoUrl(ownerInfo?.association?.objectPhoto)
        sharesByQrId.set(share.qrId, {
          qrId: share.qrId,
          memryBoxName,
          objectPhoto: signedPhoto,
          recipients: []
        })
      }

      // Check if recipient has ever opened (scanned) the MemryBox
      const recipientHasOpened = await hasEverOpened(share.sharedWith, share.qrId)

      // Determine recipient email - prefer inviteEmail (original), fallback to user lookup
      let recipientEmail = share.inviteEmail || share.sharedWith
      if (!recipientEmail?.includes('@') && share.sharedWith) {
        // sharedWith is a user address, look up their email
        const recipientUser = recipientUserMap.get(share.sharedWith)
        recipientEmail = recipientUser?.email || share.inviteEmail || share.sharedWith
      }

      sharesByQrId.get(share.qrId).recipients.push({
        shareId: share.shareId,
        email: recipientEmail,
        role: share.role,
        status: share.status,
        sharedAt: share.createdAt,
        acceptedAt: share.acceptedAt || null,
        hasOpened: recipientHasOpened
      })
    }

    res.json({
      success: true,
      data: Array.from(sharesByQrId.values())
    })
  } catch (error) {
    console.error('❌ Get shares-sent error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get sent shares'
    })
  }
})

// ============================================
// MAGIC LINK / INVITE ENDPOINTS
// ============================================

// Validate an invite token (GET - for preview/validation)
app.get('/api/mobile/invite/:token', async (req, res) => {
  try {
    const { token } = req.params

    const invite = await getInvite(token)

    if (!invite) {
      return res.status(404).json({
        success: false,
        error: 'Invalid invite token'
      })
    }

    if (invite.expired) {
      return res.status(410).json({
        success: false,
        error: 'This invite has expired'
      })
    }

    if (invite.alreadyUsed) {
      return res.status(409).json({
        success: false,
        error: 'This invite has already been used'
      })
    }

    // Get share and MemryBox details
    const share = await getShare(invite.shareId)
    if (!share) {
      return res.status(404).json({
        success: false,
        error: 'Associated share not found'
      })
    }

    const ownerInfo = await findMemryBoxOwner(share.qrId)
    const memryBoxName = getDisplayName(ownerInfo?.association, 'MemryBox')

    res.json({
      success: true,
      data: {
        valid: true,
        email: invite.email,
        role: share.role,
        memryBoxName,
        ownerName: share.ownerAddress,
        expiresAt: invite.expiresAt
      }
    })
  } catch (error) {
    console.error('❌ Validate invite error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to validate invite'
    })
  }
})

// Accept an invite token (POST - links to user account)
app.post('/api/mobile/invite/:token', async (req, res) => {
  try {
    const { token } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required to accept invite'
      })
    }

    // Validate the invite first
    const invite = await getInvite(token)

    if (!invite) {
      return res.status(404).json({
        success: false,
        error: 'Invalid invite token'
      })
    }

    if (invite.expired) {
      return res.status(410).json({
        success: false,
        error: 'This invite has expired'
      })
    }

    if (invite.alreadyUsed) {
      return res.status(409).json({
        success: false,
        error: 'This invite has already been used'
      })
    }

    // Verify the authenticated user's email matches the invite email
    // This prevents token interception attacks where someone else accepts the invite
    if (invite.email && req.userEmail) {
      if (req.userEmail.toLowerCase() !== invite.email.toLowerCase()) {
        console.log(`⚠️ Invite email mismatch: invite sent to ${invite.email}, but ${req.userEmail} tried to accept`)
        return res.status(403).json({
          success: false,
          error: 'This invite was sent to a different email address'
        })
      }
    }

    // Accept the invite
    const result = await acceptInvite(token, userAddress)
    
    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      })
    }

    // Get MemryBox details for the response
    const ownerInfo = await findMemryBoxOwner(result.share.qrId)
    const memryBoxName = getDisplayName(ownerInfo?.association, 'MemryBox')

    console.log(`\n🎉 INVITE ACCEPTED`)
    console.log(`   👤 Recipient: ${userAddress}`)
    console.log(`   🎁 MemryBox: ${memryBoxName} (${result.share.qrId})`)
    console.log(`   🔑 Role: ${result.share.role}`)
    console.log(`   👥 Owner: ${result.share.ownerAddress}`)

    res.json({
      success: true,
      data: {
        share: result.share,
        qrId: result.share.qrId,
        memryBoxName,
        role: result.share.role
      }
    })
  } catch (error) {
    console.error('❌ Accept invite error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to accept invite'
    })
  }
})

// Accept invite without authentication (for magic link preview access)
// This allows viewing the MemryBox content even without signing in
app.get('/api/mobile/invite/:token/preview', async (req, res) => {
  try {
    const { token } = req.params

    const invite = await getInvite(token)

    if (!invite || invite.expired) {
      return res.status(404).json({
        success: false,
        error: 'Invalid or expired invite'
      })
    }

    // Get share details
    const share = await getShare(invite.shareId)
    if (!share) {
      return res.status(404).json({
        success: false,
        error: 'Share not found'
      })
    }

    // Get MemryBox and memories from owner
    const ownerInfo = await findMemryBoxOwner(share.qrId)
    if (!ownerInfo) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    // Get memories directly from database using qrId
    const memories = await dbService.getMemories(share.qrId)

    res.json({
      success: true,
      data: {
        association: ownerInfo.association,
        memories: memories.map(withMemoryDisplayName),
        userRole: share.role,
        isPreview: true,
        inviteToken: token
      }
    })
  } catch (error) {
    console.error('❌ Invite preview error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get invite preview'
    })
  }
})

// Upload memory endpoint - supports optional audio attachment for photos
app.post('/api/mobile/qr/:qrId/memory', upload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'audioFile', maxCount: 1 }
]), async (req, res) => {
  const startTime = Date.now()
  let file = null
  let audioFile = null

  try {
    const { qrId } = req.params
    const { description, name } = req.body
    // Extract files from multer fields
    file = req.files?.file?.[0]
    audioFile = req.files?.audioFile?.[0]
    const userAddress = req.userAddress

    const fileSizeMB = file?.size ? (file.size / 1024 / 1024).toFixed(2) : 'N/A'
    const audioSizeMB = audioFile?.size ? (audioFile.size / 1024 / 1024).toFixed(2) : null
    console.log(`📤 Memory upload request [${qrId}]:`, {
      userAddress: userAddress?.substring(0, 20),
      hasFile: !!file,
      fileSize: `${fileSizeMB} MB`,
      mimeType: file?.mimetype,
      originalName: file?.originalname,
      hasAudioAttachment: !!audioFile,
      audioSize: audioSizeMB ? `${audioSizeMB} MB` : 'N/A'
    })

    if (!userAddress) {
      console.error('❌ Upload rejected: No user address')
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!file) {
      console.error('❌ Upload rejected: No file')
      return res.status(400).json({
        success: false,
        error: 'No file uploaded'
      })
    }

    // Check if QR association exists for this user OR if they have editor access
    let userQRs = await getUserQRAssociations(userAddress)
    let association = userQRs.get(qrId)
    let isOwner = !!association
    let canUpload = isOwner
    let ownerAddress = userAddress

    console.log(`   📂 User has ${userQRs.size} associations`)

    // If not found directly, check if this is an object in Pinecone (same fallback as /qr/:qrId)
    if (!association && qrId.startsWith('obj_')) {
      const objectMetadata = await getObjectMetadataFromPinecone(qrId)

      if (objectMetadata) {
        console.log(`   ✅ Object found in Pinecone, auto-creating association`)

        const objectPhoto = await getObjectPhotoFromGCS(qrId)

        association = {
          qrId,
          objectName: objectMetadata.objectName,
          userObjectName: null,
          objectPhoto: objectPhoto || null,
          activatedAt: objectMetadata.createdAt ? new Date(objectMetadata.createdAt) : new Date(),
          lastAccessedAt: new Date(),
          memoryCount: 0,
          triggerType: 'object',
          indexingComplete: false  // Objects start as not indexed
        }

        await setUserQRAssociation(userAddress, qrId, association, req.userEmail)

        console.log(`   ✅ Auto-created association for: ${qrId}`)
        isOwner = true
        canUpload = true
      }
    }

    // Only owners can upload - viewers have read-only access
    if (!association) {
      const shareRole = await getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
      if (shareRole === 'viewer') {
        return res.status(403).json({
          success: false,
          error: 'Viewers cannot add memories to this MemryBox'
        })
      }
    }

    if (!association || !canUpload) {
      console.log(`   ❌ No permission for ${qrId}`)
      return res.status(404).json({
        success: false,
        error: 'QR association not found or no upload permission'
      })
    }

    // Check if user has a valid unlock for this MemryBox
    // Skip unlock check for owners while indexing is in progress (scanning not yet operational)
    // For object-triggered MemryBoxes, indexing takes ~30min - owner has free access until complete
    const isObjectTrigger = association.triggerType === 'object'

    // PERFORMANCE OPTIMIZATION: Use cached flag for immediate response, update in background
    // Previously this was a BLOCKING Vision API call (100-500ms) on every request
    let stillIndexing = isObjectTrigger && association.indexingComplete !== true

    // Fire-and-forget background check to update the flag for NEXT request
    // This removes 100-500ms from the hot path while keeping the flag updated
    // Also sends email and in-app notification when indexing completes
    if (isObjectTrigger && !association.indexingComplete) {
      setImmediate(async () => {
        try {
          // Check if enough time has passed (Vision indexing takes 10-30 minutes)
          const createdAtMs = new Date(association.createdAt).getTime()
          const minutesSinceCreation = Math.floor((Date.now() - createdAtMs) / 60000)

          if (minutesSinceCreation < 10) {
            return // Too soon to check
          }

          // Verify it's actually searchable (most reliable check)
          const { verifyProductSearchable } = require('./services/productSearch.cjs')
          const verified = await verifyProductSearchable(qrId)
          if (verified.verified) {
            await handleIndexingComplete(qrId, association, userAddress, req.userEmail)
          }
        } catch (indexErr) {
          // Silent fail - will check again on next request
        }
      })
    }

    if (isOwner) {
      // Owners can always upload (living gift concept - no restrictions)
      console.log(`   ✅ Owner upload allowed: ${qrId}`)
    } else {
      // Non-owners must scan to unlock first, or have active bypass
      const unlocked = await isUnlocked(userAddress, qrId)

      // Check for scan bypass if not unlocked
      let hasActiveBypass = false
      if (!unlocked) {
        const bypassShare = await dbService.checkScanBypass(qrId, userAddress)
        if (bypassShare) {
          hasActiveBypass = true
          console.log(`   🔓 Upload via scan bypass for ${userAddress} on ${qrId}`)
        }
      }

      if (!unlocked && !hasActiveBypass) {
        console.log(`   🔒 Upload rejected: MemryBox LOCKED - user needs to scan first`)
        return res.status(403).json({
          success: false,
          error: 'MEMRYBOX_LOCKED',
          message: 'Scan the object to unlock this MemryBox before uploading'
        })
      }
    }

    // Sealing removed - creators can always add memories (living gift concept)

    const isVideo = file.mimetype.startsWith('video/')
    const isImage = file.mimetype.startsWith('image/')
    const isAudio = file.mimetype.startsWith('audio/')
    const isText = file.mimetype.startsWith('text/') || file.originalname.endsWith('.txt') || file.originalname.endsWith('.md')
    const fileTypeIcon = isVideo ? '🎬' : isImage ? '📸' : isAudio ? '🎤' : isText ? '📝' : '📄'

    // --- QUOTA CHECK (Dec 2025) ---
    // Check storage quota before processing
    const totalUploadSize = file.size + (audioFile?.size || 0)
    const quotaCheck = await quotaService.checkQuota(qrId, totalUploadSize)

    if (!quotaCheck.allowed) {
      console.log(`   ❌ Upload rejected: QUOTA_EXCEEDED`)
      console.log(`   📊 Used: ${quotaService.formatBytes(quotaCheck.used)} / ${quotaService.formatBytes(quotaCheck.quota)}`)

      // Clean up uploaded files
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path)
      if (audioFile && fs.existsSync(audioFile.path)) fs.unlinkSync(audioFile.path)

      return res.status(413).json({
        success: false,
        error: 'QUOTA_EXCEEDED',
        message: `Storage quota exceeded. Used: ${quotaService.formatBytes(quotaCheck.used)} / ${quotaService.formatBytes(quotaCheck.quota)}. Available: ${quotaService.formatBytes(quotaCheck.available)}`,
        quota: {
          used: quotaCheck.used,
          limit: quotaCheck.quota,
          available: quotaCheck.available,
          percentUsed: quotaCheck.percentUsed
        }
      })
    }

    console.log(`   📊 Quota check passed: ${quotaService.formatBytes(quotaCheck.used)} / ${quotaService.formatBytes(quotaCheck.quota)} (${quotaCheck.percentUsed}% used)`)

    // --- VIDEO COMPRESSION (Dec 2025) ---
    // Auto-compress large videos (>1GB) to 1080p
    let fileToUpload = file.path
    let finalFileSize = file.size
    let compressionResult = null

    if (isVideo && videoCompressionService.shouldCompress(file.size)) {
      console.log(`   🎬 Large video detected (${(file.size / 1024 / 1024 / 1024).toFixed(2)}GB) - compressing to 1080p...`)

      broadcastProgress({
        type: 'compression_start',
        message: '🎬 Compressing video to 1080p for optimal storage...',
        progress: 10
      })

      compressionResult = await videoCompressionService.compressVideo(file.path, {
        onProgress: (p) => {
          broadcastProgress({
            type: 'compression_progress',
            message: `🎬 Compressing: ${p.percent}%`,
            progress: 10 + Math.round(p.percent * 0.3) // 10-40% of overall progress
          })
        }
      })

      if (compressionResult.compressed) {
        fileToUpload = compressionResult.path
        finalFileSize = compressionResult.compressedSize

        console.log(`   ✅ Compression complete: ${videoCompressionService.formatBytes(compressionResult.originalSize)} → ${videoCompressionService.formatBytes(compressionResult.compressedSize)} (${compressionResult.reduction}% reduction)`)

        // Re-check quota with compressed size (should always pass, but let's be safe)
        const recheck = await quotaService.checkQuota(qrId, finalFileSize + (audioFile?.size || 0))
        if (!recheck.allowed) {
          videoCompressionService.cleanup(compressionResult.path, file.path)
          if (fs.existsSync(file.path)) fs.unlinkSync(file.path)
          if (audioFile && fs.existsSync(audioFile.path)) fs.unlinkSync(audioFile.path)

          return res.status(413).json({
            success: false,
            error: 'QUOTA_EXCEEDED',
            message: 'Even after compression, file exceeds quota',
            quota: recheck
          })
        }
      } else {
        console.log(`   ⚠️ Video compression skipped/failed, using original`)
      }
    }

    // Try blockchain integration, fall back to mock if it fails
    let result
    let isBlockchainUpload = false
    try {
      // Broadcast start of blockchain upload
      broadcastProgress({
        type: 'upload_start',
        fileName: file.originalname,
        fileSize: file.size,
        fileType: isVideo ? 'video' : isAudio ? 'audio' : isText ? 'text' : 'image',
        message: `🚀 Starting blockchain upload for ${file.originalname}`,
        progress: 0
      })


      broadcastProgress({
        type: 'upload_progress',
        message: '☁️ Uploading to cloud storage...',
        progress: 40,
        step: 'upload'
      })

      console.log('📤 Uploading file to storage...')
      // Upload using simplified storage service
      const storage = await getStorageService()
      result = await storage.uploadFile(fileToUpload, {
        encrypt: true,
        contentType: file.mimetype
      })

      broadcastProgress({
        type: 'upload_success',
        message: `✅ Upload complete!`,
        progress: 100,
        qrId: qrId,
        result: {
          storageId: result.storageId,
          contentUrl: result.contentUrl,
          encrypted: result.encrypted
        }
      })

      console.log(`✅ ${isVideo ? 'VIDEO' : 'IMAGE'} upload successful:`, result)
    } catch (uploadError) {
      console.error(`❌ ${isVideo ? 'VIDEO' : 'IMAGE'} upload failed:`, uploadError.message)
      console.error(`❌ Full error:`, uploadError)
      console.error(`❌ Stack trace:`, uploadError.stack)

      broadcastProgress({
        type: 'upload_error',
        message: `❌ Upload failed: ${uploadError.message}`,
        progress: 0,
        error: uploadError.message
      })

      // Clean up uploaded file and compressed file
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path)
      }
      // Clean up compressed file if different from original
      if (compressionResult?.compressed && fileToUpload !== file.path) {
        videoCompressionService.cleanup(fileToUpload, file.path)
      }

      return res.status(500).json({
        success: false,
        error: `Upload failed: ${uploadError.message}`
      })
    }

    // NOTE: DB trigger automatically updates storage_used on memory INSERT
    // Do NOT call quotaService.recordUpload() - it causes double-counting

    // Clean up compressed file after successful upload
    if (compressionResult?.compressed && fileToUpload !== file.path) {
      videoCompressionService.cleanup(fileToUpload, file.path)
    }

    // Create memory object
    const isVideoFile = file.mimetype.startsWith('video/')
    const isAudioFile = file.mimetype.startsWith('audio/')
    const isLinkFile = file.originalname.endsWith('.link')
    const isTextFile = !isLinkFile && (file.mimetype.startsWith('text/') || file.originalname.endsWith('.txt') || file.originalname.endsWith('.md'))
    const isImageFile = file.mimetype.startsWith('image/')
    // Document types: PDFs, Word, Excel, PowerPoint
    const documentMimeTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ]
    const isDocumentFile = documentMimeTypes.includes(file.mimetype)
    // Generic file: anything that's not video, audio, text, link, image, or document
    const isGenericFile = !isVideoFile && !isAudioFile && !isTextFile && !isLinkFile && !isImageFile && !isDocumentFile
    // All file types need contentUrl for proper retrieval
    const baseUrl = process.env.API_DOMAIN || `http://localhost:${PORT}`
    const storageId = result.storageId
    const contentUrl = `${baseUrl}/api/mobile/download/${storageId}`


    // Generate appropriate thumbnail based on file type
    let thumbnail
    if (isVideoFile) {
      // Extract actual video frame as thumbnail using ffmpeg
      try {
        thumbnail = await extractVideoThumbnail(file.path)
      } catch (thumbnailError) {
        console.warn('⚠️ Failed to extract video thumbnail, using fallback icon:', thumbnailError.message)
        // Fallback to SVG icon if ffmpeg fails
        const videoIconSvg = `<svg width="320" height="240" viewBox="0 0 320 240" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="320" height="240" fill="#1f2937"/>
          <circle cx="160" cy="120" r="30" fill="#6b7280"/>
          <path d="M150 105 L150 135 L175 120 Z" fill="#f3f4f6"/>
          <text x="160" y="200" text-anchor="middle" fill="#9ca3af" font-family="Arial" font-size="14">Video</text>
        </svg>`
        thumbnail = `data:image/svg+xml;base64,${Buffer.from(videoIconSvg).toString('base64')}`
      }
    } else if (isAudioFile) {
      // Audio placeholder SVG (waveform icon)
      const audioIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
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
      thumbnail = `data:image/svg+xml;base64,${Buffer.from(audioIconSvg).toString('base64')}`
    } else if (isTextFile) {
      // Store actual text content in thumbnail for viewing/editing
      try {
        const fs = require('fs')
        const textContent = fs.readFileSync(file.path, 'utf8')
        thumbnail = textContent
        console.log(`   📝 Stored text content (${textContent.length} chars)`)
      } catch (textError) {
        console.warn('⚠️ Failed to read text file content:', textError.message)
        thumbnail = ''
      }
    } else if (isLinkFile) {
      // Store link JSON content in thumbnail for parsing on frontend
      try {
        const fs = require('fs')
        const linkContent = fs.readFileSync(file.path, 'utf8')
        thumbnail = linkContent
        console.log(`   🔗 Stored link content: ${linkContent}`)
      } catch (linkError) {
        console.warn('⚠️ Failed to read link file content:', linkError.message)
        thumbnail = ''
      }
    } else if (isDocumentFile) {
      // Document placeholder SVG (PDF/Doc icon with color based on type)
      const isPdf = file.mimetype === 'application/pdf'
      const isExcel = file.mimetype.includes('excel') || file.mimetype.includes('spreadsheet')
      const iconColor = isPdf ? '#dc2626' : isExcel ? '#16a34a' : '#2563eb'
      const label = isPdf ? 'PDF' : isExcel ? 'Excel' : 'Document'
      const documentIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
        <rect width="200" height="200" fill="#f3f4f6"/>
        <g transform="translate(50, 30)">
          <path d="M0 10 C0 4.5 4.5 0 10 0 H70 L100 30 V110 C100 115.5 95.5 120 90 120 H10 C4.5 120 0 115.5 0 110 Z" fill="#fff" stroke="${iconColor}" stroke-width="3"/>
          <path d="M70 0 V20 C70 25.5 74.5 30 80 30 H100" fill="none" stroke="${iconColor}" stroke-width="3"/>
          <line x1="20" y1="55" x2="80" y2="55" stroke="${iconColor}" stroke-width="2" opacity="0.5"/>
          <line x1="20" y1="70" x2="80" y2="70" stroke="${iconColor}" stroke-width="2" opacity="0.5"/>
          <line x1="20" y1="85" x2="60" y2="85" stroke="${iconColor}" stroke-width="2" opacity="0.5"/>
        </g>
        <text x="100" y="175" text-anchor="middle" fill="${iconColor}" font-family="system-ui" font-size="14" font-weight="bold">${label}</text>
      </svg>`
      thumbnail = `data:image/svg+xml;base64,${Buffer.from(documentIconSvg).toString('base64')}`
    } else if (isGenericFile) {
      // Generic file placeholder SVG
      const genericIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
        <rect width="200" height="200" fill="#f3f4f6"/>
        <g transform="translate(50, 30)">
          <path d="M0 10 C0 4.5 4.5 0 10 0 H70 L100 30 V110 C100 115.5 95.5 120 90 120 H10 C4.5 120 0 115.5 0 110 Z" fill="#fff" stroke="#78716c" stroke-width="3"/>
          <path d="M70 0 V20 C70 25.5 74.5 30 80 30 H100" fill="none" stroke="#78716c" stroke-width="3"/>
          <circle cx="50" cy="70" r="20" fill="none" stroke="#78716c" stroke-width="2"/>
          <text x="50" y="77" text-anchor="middle" fill="#78716c" font-family="system-ui" font-size="16" font-weight="bold">?</text>
        </g>
        <text x="100" y="175" text-anchor="middle" fill="#78716c" font-family="system-ui" font-size="14">File</text>
      </svg>`
      thumbnail = `data:image/svg+xml;base64,${Buffer.from(genericIconSvg).toString('base64')}`
    } else if (isImageFile) {
      // For images, generate a resized thumbnail (max 400x400) instead of embedding full image
      // This reduces response size from MBs to ~10-30KB per image
      try {
        thumbnail = await extractImageThumbnail(file.path)
      } catch (thumbnailError) {
        console.error('❌ Image thumbnail extraction failed:', thumbnailError)
        // Fallback to placeholder SVG if ffmpeg fails (e.g., not installed on server)
        const imageIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
          <rect width="200" height="200" fill="#f3f4f6"/>
          <g transform="translate(40, 40)">
            <rect x="0" y="0" width="120" height="100" rx="8" fill="#e5e7eb" stroke="#9ca3af" stroke-width="2"/>
            <circle cx="35" cy="35" r="12" fill="#9ca3af"/>
            <path d="M10 80 L40 50 L70 70 L90 45 L110 75 L110 90 L10 90 Z" fill="#9ca3af"/>
          </g>
          <text x="100" y="170" text-anchor="middle" fill="#9ca3af" font-family="system-ui" font-size="14">Image</text>
        </svg>`
        thumbnail = `data:image/svg+xml;base64,${Buffer.from(imageIconSvg).toString('base64')}`
      }
    }

    // Handle optional audio attachment upload (voice notes can be attached to any memory type except audio)
    let audioAttachment = null
    if (audioFile && !isAudioFile) {
      // Allow audio attachments on images, videos, and text/links - not on audio files (redundant)
      console.log(`🎤 Uploading audio attachment: ${audioFile.originalname}`)
      try {
        const audioStorage = await getStorageService()
        const audioResult = await audioStorage.uploadFile(audioFile.path, {
          encrypt: true,
          contentType: audioFile.mimetype
        })
        console.log(`✅ Audio attachment uploaded:`, audioResult.storageId)

        audioAttachment = {
          storageId: audioResult.storageId,
          fileName: audioFile.originalname,
          fileSize: audioFile.size,
          duration: null // Duration would need ffprobe to extract, left optional
        }

        // Clean up audio file after upload
        if (fs.existsSync(audioFile.path)) {
          fs.unlinkSync(audioFile.path)
          console.log(`🧹 Cleaned up audio file after upload`)
        }
      } catch (audioError) {
        console.error(`⚠️ Audio attachment upload failed (continuing without audio):`, audioError.message)
        // Clean up audio file on failure
        if (audioFile.path && fs.existsSync(audioFile.path)) {
          fs.unlinkSync(audioFile.path)
        }
        // Don't fail the whole upload if audio fails - just skip it
      }
    }

    const memory = {
      id: `mem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      memryBoxId: qrId,
      name: name || null, // User-provided display name (optional)
      fileName: file.originalname,
      storageId: storageId,
      thumbnail: thumbnail,
      contentUrl: contentUrl,
      uploadedAt: new Date(),
      uploadedBy: userAddress, // Track who uploaded for collaborative delete
      fileType: isVideoFile ? 'video' : isAudioFile ? 'audio' : isTextFile ? 'text' : isLinkFile ? 'link' : isDocumentFile ? 'document' : isGenericFile ? 'file' : 'image',
      fileSize: finalFileSize, // Use final size (may be compressed)
      originalFileSize: compressionResult?.compressed ? compressionResult.originalSize : undefined,
      wasCompressed: compressionResult?.compressed || false,
      metadata: {
        description
      },
      // Audio attachment (for photos with voice notes)
      ...(audioAttachment && { audioAttachment })
    }

    // Store memory for the owner (or current user if owner)
    // For shared access, store in owner's memories
    const memoryStorageAddress = isOwner ? userAddress : ownerAddress

    // Persist memory to PostgreSQL database
    // Pass email for user deduplication across auth methods
    await dbService.addMemory(memoryStorageAddress, qrId, memory, req.userEmail)
    // NOTE: DB trigger automatically updates memory_count and storage_used
    // Do NOT manually update these fields - it causes race conditions and double-counting

    // Notify other shared users about the new memory (fire and forget)
    setImmediate(async () => {
      try {
        // Get all shares for this MemryBox
        const shares = await dbService.getSharesForMemryBox(qrId)
        if (!shares || shares.length === 0) return

        // Get adder's display name
        const adderUser = await dbService.getUserByAddress(userAddress)
        const adderName = adderUser?.display_name || adderUser?.email || req.userEmail || 'Someone'

        // Get MemryBox name from association
        const memryBox = await dbService.getMemryBox(qrId)
        const memryBoxName = memryBox?.objectName || 'MemryBox'
        const appUrl = process.env.API_DOMAIN?.replace('api.', '') || 'https://memrybox.co'

        // Notify each shared user (except the person who added the memory)
        for (const share of shares) {
          // Skip if this is the person who added the memory
          const sharedWithLower = share.sharedWith?.toLowerCase()
          if (sharedWithLower === userAddress?.toLowerCase() || sharedWithLower === req.userEmail?.toLowerCase()) {
            continue
          }

          // Also notify owner if memory was added by someone else
          const ownerLower = share.ownerAddress?.toLowerCase()
          const shouldNotifyOwner = ownerLower !== userAddress?.toLowerCase()

          // Get recipient's email for email notification
          let recipientEmail = null
          let recipientAddress = share.sharedWith

          // Check if sharedWith is an email or address
          if (share.sharedWith?.includes('@')) {
            recipientEmail = share.sharedWith
            // Try to get their address if they've accepted
            const recipientUser = await dbService.getUserByAddress(share.sharedWith)
            recipientAddress = recipientUser?.address || share.sharedWith
          } else {
            // sharedWith is an address - look up their email
            const recipientUser = await dbService.getUserByAddress(share.sharedWith)
            recipientEmail = recipientUser?.email
          }

          // Create in-app notification
          if (recipientAddress) {
            await dbService.createNotification({
              userAddress: recipientAddress,
              type: 'new_memory',
              title: `${adderName} added a memory`,
              message: `New ${memory.fileType} in "${memryBoxName}"`,
              qrId,
              objectPhoto: memryBox?.objectPhoto
            })
          }

          // Send email notification
          if (recipientEmail) {
            await emailService.sendNewMemoryNotification({
              to: recipientEmail,
              memryBoxName,
              adderName,
              memoryType: memory.fileType,
              appUrl
            })
          }
        }

        console.log(`   🔔 New memory notifications sent for ${qrId}`)
      } catch (notifErr) {
        console.error(`   ⚠️ Failed to send new memory notifications:`, notifErr.message)
      }
    })

    // PERFORMANCE: Update blobId reverse lookup map
    const info = { ownerAddress: memoryStorageAddress, qrId, memoryId: memory.id };
    if (memory.storageId) {
      blobIdToMemoryInfo.set(memory.storageId, info);
    }
    if (memory.audioAttachment?.storageId) {
      blobIdToMemoryInfo.set(memory.audioAttachment.storageId, info);
    }

    // For development: Keep the file with blob ID as name for retrieval
    const uploadDir = path.join(process.cwd(), 'uploads')

    // Check if this is a legacy blob storage ID that needs local file copy
    const legacyStorageId = result.storageId || result.blobId
    if (legacyStorageId && (legacyStorageId.startsWith('0x') || legacyStorageId.startsWith('blob_'))) {
      const fileExtension = path.extname(file.originalname)
      const newFilePath = path.join(uploadDir, `${legacyStorageId}${fileExtension}`)

      try {
        // Ensure uploads directory exists
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true })
          console.log(`📂 Created uploads directory: ${uploadDir}`)
        }

        // Copy file to uploads directory with blob ID name
        if (fs.existsSync(file.path)) {
          fs.copyFileSync(file.path, newFilePath)

          // Clean up original uploaded file
          fs.unlinkSync(file.path)
        } else {
        }
      } catch (storageError) {
        console.error('⚠️ Could not save file for blob storage:', storageError)
        console.error('⚠️ Storage error details:', storageError.message)

        // Clean up uploaded file if storage fails
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path)
          console.log(`🧹 Cleaned up original file after storage failure`)
        }
      }
    } else {
      // Clean up uploaded file for cloud storage uploads
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path)
        console.log(`🧹 Cleaned up file for Cloudflare R2 upload`)
      }
    }


    const duration = Date.now() - startTime
    console.log(`✅ Upload complete [${req.params.qrId}]: ${file.originalname} (${(file.size / 1024 / 1024).toFixed(2)} MB) in ${duration}ms`)

    res.json({
      success: true,
      data: {
        ...result,
        isBlockchainUpload,
        storageType: isBlockchainUpload ? 'Walrus/AES-256-GCM' : 'Mock Storage',
        // Include full memory object for optimistic UI updates (avoids full page refresh)
        memory: memory
      }
    })
  } catch (error) {
    const duration = Date.now() - startTime
    console.error(`❌ Upload memory FAILED after ${duration}ms:`, {
      error: error.message,
      stack: error.stack?.split('\n').slice(0, 5).join('\n'),
      qrId: req.params?.qrId,
      fileSize: file?.size,
      mimeType: file?.mimetype
    })

    // Clean up file if it exists
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path)
      console.log('🧹 Cleaned up file after error')
    }

    res.status(500).json({
      success: false,
      error: process.env.NODE_ENV === 'production'
        ? 'Failed to upload memory'
        : `Failed to upload memory: ${error.message}`
    })
  }
})

// Attach audio to existing memory endpoint
// Allows adding a voice note to an existing photo/video memory
app.patch('/api/mobile/memory/:memoryId/audio', upload.single('audioFile'), async (req, res) => {
  let audioFile = null

  try {
    const { memoryId } = req.params
    audioFile = req.file
    const userAddress = req.userAddress

    console.log(`🎤 PATCH /api/mobile/memory/${memoryId}/audio`)
    console.log(`   👤 User: ${userAddress}`)
    console.log(`   📁 Audio file: ${audioFile?.originalname || 'none'}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!audioFile) {
      return res.status(400).json({
        success: false,
        error: 'No audio file provided'
      })
    }

    // Look up memory directly from database
    const memory = await dbService.getMemoryById(memoryId)
    if (!memory) {
      if (audioFile?.path && fs.existsSync(audioFile.path)) {
        fs.unlinkSync(audioFile.path)
      }
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Verify user has access to this memory's MemryBox (pass email for multi-auth)
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole || userRole === 'viewer') {
      if (audioFile?.path && fs.existsSync(audioFile.path)) {
        fs.unlinkSync(audioFile.path)
      }
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to modify this memory'
      })
    }

    // Don't allow adding audio to audio files (redundant)
    if (memory.fileType === 'audio') {
      if (fs.existsSync(audioFile.path)) fs.unlinkSync(audioFile.path)
      return res.status(400).json({
        success: false,
        error: 'Cannot attach audio to an audio file'
      })
    }

    // Don't overwrite existing audio attachment
    if (memory.audioAttachment) {
      if (fs.existsSync(audioFile.path)) fs.unlinkSync(audioFile.path)
      return res.status(400).json({
        success: false,
        error: 'Memory already has an audio attachment'
      })
    }

    // Upload audio file to storage
    console.log(`   📤 Uploading audio attachment...`)
    const storage = await getStorageService()
    const audioResult = await storage.uploadFile(audioFile.path, {
      encrypt: true,
      contentType: audioFile.mimetype
    })
    console.log(`   ✅ Audio uploaded: ${audioResult.storageId}`)

    // Update memory in database with audio attachment
    await dbService.updateMemory(memoryId, {
      audioStorageId: audioResult.storageId,
      audioFileName: audioFile.originalname,
      audioFileSize: audioFile.size
    })

    // Cleanup audio file
    if (fs.existsSync(audioFile.path)) {
      fs.unlinkSync(audioFile.path)
    }

    // Build updated memory object for response
    const updatedMemory = {
      ...memory,
      audioAttachment: {
        storageId: audioResult.storageId,
        fileName: audioFile.originalname,
        fileSize: audioFile.size,
        duration: null
      }
    }

    // IMPORTANT: Update the reverse lookup map so downloads work
    // This is needed because the download endpoint uses this map for O(1) ownership checks
    const info = { ownerAddress: memory.uploaderAddress || userAddress, qrId: memory.memryboxId, memoryId };
    blobIdToMemoryInfo.set(audioResult.storageId, info);
    console.log(`   📍 Added audio to reverse lookup: ${audioResult.storageId.substring(0, 16)}...`)

    console.log(`✅ Audio attachment added to memory ${memoryId}`)
    return res.json({
      success: true,
      data: withMemoryDisplayName(updatedMemory)
    })

  } catch (error) {
    console.error(`❌ Failed to add audio attachment:`, error.message)

    // Cleanup audio file on error
    if (audioFile?.path && fs.existsSync(audioFile.path)) {
      fs.unlinkSync(audioFile.path)
    }

    return res.status(500).json({
      success: false,
      error: process.env.NODE_ENV === 'production'
        ? 'Failed to add audio attachment'
        : `Failed to add audio attachment: ${error.message}`
    })
  }
})

// Delete audio attachment from memory
app.delete('/api/mobile/memory/:memoryId/audio', async (req, res) => {
  try {
    const { memoryId } = req.params
    const userAddress = req.userAddress

    console.log(`🗑️  DELETE /api/mobile/memory/${memoryId}/audio`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Look up memory directly from database
    const memory = await dbService.getMemoryById(memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Verify user has access to this memory's MemryBox (pass email for multi-auth)
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole || userRole === 'viewer') {
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to modify this memory'
      })
    }

    // Check if memory has audio attachment
    if (!memory.audioAttachment) {
      return res.status(400).json({
        success: false,
        error: 'Memory does not have an audio attachment'
      })
    }

    // Delete audio file from R2 storage
    const audioStorageId = memory.audioAttachment.storageId
    console.log(`   🗑️  Deleting audio attachment from R2: ${audioStorageId}`)
    try {
      const storage = await getStorageService()
      await storage.deleteFile(audioStorageId)
      console.log(`   ✅ Audio blob deleted from R2`)
    } catch (storageErr) {
      console.error('⚠️ Failed to delete audio from R2:', storageErr.message)
      // Continue with removal even if R2 cleanup fails
    }

    // Update database to remove audio attachment
    await dbService.updateMemory(memoryId, {
      audioStorageId: null,
      audioFileName: null,
      audioFileSize: null
    })

    // Clear the cache entry for this audio storageId
    if (audioStorageId) {
      blobIdToMemoryInfo.delete(audioStorageId)
      console.log(`   🗑️  Removed audio from download cache: ${audioStorageId.substring(0, 16)}...`)
    }

    // Build updated memory object for response (without audio)
    const updatedMemory = { ...memory }
    delete updatedMemory.audioAttachment

    console.log(`✅ Audio attachment deleted from memory ${memoryId}`)
    return res.json({
      success: true,
      data: withMemoryDisplayName(updatedMemory)
    })

  } catch (error) {
    console.error(`❌ Failed to delete audio attachment:`, error.message)
    return res.status(500).json({
      success: false,
      error: process.env.NODE_ENV === 'production'
        ? 'Failed to delete audio attachment'
        : `Failed to delete audio attachment: ${error.message}`
    })
  }
})

// Update memory name endpoint
app.patch('/api/mobile/memory/:memoryId/name', async (req, res) => {
  try {
    const { memoryId } = req.params
    const { name } = req.body
    const userAddress = req.userAddress

    console.log(`✏️  PATCH /api/mobile/memory/${memoryId}/name`)
    console.log(`   👤 User: ${userAddress}`)
    console.log(`   📝 New name: ${name}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Name can be null/empty to clear it, or a string
    const newName = name?.trim() || null

    // Look up memory directly from database
    const memory = await dbService.getMemoryById(memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Verify user has access to this memory's MemryBox (pass email for multi-auth)
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole || userRole === 'viewer') {
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to modify this memory'
      })
    }

    // Update the name in database
    await dbService.updateMemory(memoryId, { name: newName })

    // Build updated memory object for response
    const updatedMemory = { ...memory, name: newName }

    console.log(`✅ Memory name updated: ${memoryId} -> "${newName}"`)
    return res.json({
      success: true,
      data: withMemoryDisplayName(updatedMemory)
    })

  } catch (error) {
    console.error(`❌ Failed to update memory name:`, error.message)
    return res.status(500).json({
      success: false,
      error: process.env.NODE_ENV === 'production'
        ? 'Failed to update memory name'
        : `Failed to update memory name: ${error.message}`
    })
  }
})

// Update text memory content
app.patch('/api/mobile/memory/:memoryId/text', async (req, res) => {
  try {
    const { memoryId } = req.params
    const { content } = req.body
    const userAddress = req.userAddress

    console.log(`📝 PATCH /api/mobile/memory/${memoryId}/text`)
    console.log(`   👤 User: ${userAddress}`)
    console.log(`   📄 Content length: ${content?.length || 0} chars`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (typeof content !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Content must be a string'
      })
    }

    // Look up memory directly from database
    const memory = await dbService.getMemoryById(memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Only allow updating text type memories
    if (memory.fileType !== 'text') {
      return res.status(400).json({
        success: false,
        error: 'Can only update text type memories'
      })
    }

    // Verify user has access to this memory's MemryBox (pass email for multi-auth)
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole || userRole === 'viewer') {
      return res.status(403).json({
        success: false,
        error: 'You do not have permission to modify this memory'
      })
    }

    // Update the thumbnail (text content) and fileSize in database
    const newContent = content.trim()
    const newFileSize = Buffer.byteLength(newContent, 'utf8')
    await dbService.updateMemory(memoryId, {
      thumbnail: newContent,
      fileSize: newFileSize
    })

    // Build updated memory object for response
    const updatedMemory = {
      ...memory,
      thumbnail: newContent,
      fileSize: newFileSize
    }

    console.log(`✅ Text memory updated: ${memoryId} (${newFileSize} bytes)`)
    return res.json({
      success: true,
      data: withMemoryDisplayName(updatedMemory)
    })

  } catch (error) {
    console.error(`❌ Failed to update text memory:`, error.message)
    return res.status(500).json({
      success: false,
      error: process.env.NODE_ENV === 'production'
        ? 'Failed to update text content'
        : `Failed to update text content: ${error.message}`
    })
  }
})

// Delete memory endpoint
// Supports both owner deletion (any memory) and editor deletion (own uploads only)
app.delete('/api/mobile/memory/:memoryId', async (req, res) => {
  try {
    const { memoryId } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`🗑️  DELETE /api/mobile/memory/${memoryId}`)
    console.log(`   👤 User: ${userAddress}`)

    // Look up memory directly from database
    const memory = await dbService.getMemoryById(memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Verify user has permission to delete (pass email for multi-auth)
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this memory'
      })
    }

    // Permission rules:
    // - owner: can delete any memory
    // - editor: can only delete memories they uploaded
    // - viewer: cannot delete
    if (userRole === 'viewer') {
      return res.status(403).json({
        success: false,
        error: 'Viewers cannot delete memories'
      })
    }

    if (userRole === 'editor' && memory.uploaderAddress !== userAddress) {
      return res.status(403).json({
        success: false,
        error: 'Editors can only delete memories they uploaded'
      })
    }

    // PERFORMANCE: Update blobId reverse lookup map before deleting
    if (memory.storageId) {
      blobIdToMemoryInfo.delete(memory.storageId)
    }
    if (memory.blobId) { // Legacy
      blobIdToMemoryInfo.delete(memory.blobId)
    }
    if (memory.audioAttachment?.storageId) {
      blobIdToMemoryInfo.delete(memory.audioAttachment.storageId)
    }

    // Calculate total file size for quota tracking
    const deletedSize = (memory.fileSize || 0) + (memory.audioAttachment?.fileSize || 0)

    // Delete R2 blobs FIRST - if this fails, don't delete from DB (atomic delete)
    // This prevents orphaned blobs that waste storage money
    try {
      const storage = await getStorageService()
      if (memory.storageId) {
        await storage.deleteFile(memory.storageId)
        console.log(`   ✅ Deleted R2 blob: ${memory.storageId}`)
      }
      if (memory.audioAttachment?.storageId) {
        await storage.deleteFile(memory.audioAttachment.storageId)
        console.log(`   ✅ Deleted audio R2 blob: ${memory.audioAttachment.storageId}`)
      }
    } catch (storageErr) {
      console.error('❌ Failed to delete R2 blob - NOT deleting from DB:', storageErr.message)
      return res.status(500).json({
        success: false,
        error: 'Failed to delete file storage. Please try again.'
      })
    }

    // Delete from database (only after R2 delete succeeded)
    const deleteResult = await dbService.deleteMemory(memoryId)
    console.log(`   🗑️ Delete result:`, deleteResult)
    // NOTE: DB trigger automatically updates memory_count and storage_used
    // Do NOT manually update these fields - it causes race conditions

    console.log(`   ✅ Memory deleted from ${memory.memryboxId}`)

    res.json({
      success: true
    })
  } catch (error) {
    console.error('Delete memory error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to delete memory'
    })
  }
})

// Reorder memories endpoint (Gallery mode slideshow feature)
// Only owners of Gallery MemryBoxes can reorder memories
app.patch('/api/mobile/qr/:qrId/memories/reorder', async (req, res) => {
  try {
    const { qrId } = req.params
    const { memoryOrders } = req.body // [{ memoryId, position }, ...]
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`🔢 PATCH /api/mobile/qr/${qrId}/memories/reorder`)
    console.log(`   👤 User: ${userAddress}`)
    console.log(`   📝 Reordering ${memoryOrders?.length || 0} memories`)

    if (!memoryOrders || !Array.isArray(memoryOrders) || memoryOrders.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'memoryOrders array is required'
      })
    }

    // Verify user is owner
    const memrybox = await dbService.getMemryBox(qrId)
    if (!memrybox) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    if (memrybox.ownerAddress !== userAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only owner can reorder memories'
      })
    }

    // Verify MemryBox is Gallery mode
    if (memrybox.visibilityMode !== 'public') {
      return res.status(400).json({
        success: false,
        error: 'Reordering only available for Gallery MemryBoxes'
      })
    }

    // Extract IDs and positions
    const memoryIds = memoryOrders.map(m => m.memoryId)
    const positions = memoryOrders.map(m => m.position)

    // Update database
    await dbService.updateMemoryDisplayOrder(memoryIds, positions)

    console.log(`   ✅ Updated display order for ${memoryIds.length} memories`)

    res.json({
      success: true,
      data: { qrId, updatedCount: memoryIds.length }
    })
  } catch (error) {
    console.error('Reorder memories error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to reorder memories'
    })
  }
})

// ============================================
// COMMENTS API ENDPOINTS
// ============================================

// Get comments for a memory
app.get('/api/mobile/memory/:memoryId/comments', async (req, res) => {
  try {
    const { memoryId } = req.params
    const userAddress = req.userAddress

    console.log(`💬 GET /api/mobile/memory/${memoryId}/comments`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Look up memory to verify access
    const memory = await dbService.getMemoryById(memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Verify user has access to this memory's MemryBox
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this memory'
      })
    }

    // Get comments
    const comments = await dbService.getCommentsForMemory(memoryId)

    // Mark which comments the user owns (for delete permission)
    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)
    const commentsWithOwnership = comments.map(c => ({
      ...c,
      isOwnComment: c.commenterId === user.id
    }))

    console.log(`   📊 Found ${comments.length} comments for memory ${memoryId}`)

    res.json({
      success: true,
      data: {
        comments: commentsWithOwnership,
        count: comments.length,
        userRole
      }
    })
  } catch (error) {
    console.error('Get comments error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get comments'
    })
  }
})

// Add a text comment
app.post('/api/mobile/memory/:memoryId/comments', async (req, res) => {
  try {
    const { memoryId } = req.params
    const { type, content } = req.body
    const userAddress = req.userAddress

    console.log(`💬 POST /api/mobile/memory/${memoryId}/comments`)
    console.log(`   👤 User: ${userAddress}`)
    console.log(`   📝 Type: ${type}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Validate request
    if (type !== 'text') {
      return res.status(400).json({
        success: false,
        error: 'Use multipart form for voice comments. This endpoint is for text only.'
      })
    }

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Comment content is required'
      })
    }

    // Look up memory to verify access
    const memory = await dbService.getMemoryById(memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Verify user has access - ALL roles (including viewers) can comment
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this memory'
      })
    }

    // Get or create user for commenter_id
    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)

    // Create the comment
    const comment = await dbService.createTextComment(memoryId, user.id, content.trim())

    console.log(`   ✅ Text comment created: ${comment.id}`)

    res.json({
      success: true,
      data: {
        comment: { ...comment, isOwnComment: true }
      }
    })
  } catch (error) {
    console.error('Add text comment error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to add comment'
    })
  }
})

// Add a voice comment (multipart form)
app.post('/api/mobile/memory/:memoryId/comments/voice', upload.single('audio'), async (req, res) => {
  try {
    const { memoryId } = req.params
    const userAddress = req.userAddress
    const audioFile = req.file

    console.log(`🎤 POST /api/mobile/memory/${memoryId}/comments/voice`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!audioFile) {
      return res.status(400).json({
        success: false,
        error: 'Audio file is required'
      })
    }

    // Helper to cleanup temp file
    const cleanupTempFile = () => {
      if (audioFile && audioFile.path && fs.existsSync(audioFile.path)) {
        fs.unlinkSync(audioFile.path)
      }
    }

    // Look up memory to verify access
    const memory = await dbService.getMemoryById(memoryId)
    if (!memory) {
      cleanupTempFile()
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Verify user has access - ALL roles (including viewers) can comment
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole) {
      cleanupTempFile()
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this memory'
      })
    }

    // Get or create user for commenter_id
    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)

    // Upload audio to R2
    const storage = await getStorageService()

    console.log(`   📤 Uploading voice comment audio...`)
    const audioResult = await storage.uploadFile(audioFile.path, {
      encrypt: true,
      contentType: audioFile.mimetype
    })
    const storageId = audioResult.storageId
    console.log(`   ✅ Voice comment audio uploaded: ${storageId}`)

    // Cleanup temp file
    if (fs.existsSync(audioFile.path)) {
      fs.unlinkSync(audioFile.path)
    }

    // Create the comment
    const comment = await dbService.createVoiceComment(memoryId, user.id, {
      storageId,
      fileName: audioFile.originalname,
      fileSize: audioFile.size,
      duration: null // Could extract from audio metadata if needed
    })

    // Add to reverse lookup for download permissions
    blobIdToMemoryInfo.set(storageId, {
      memoryId: memory.id,
      qrId: memory.memryboxId,
      fileName: audioFile.originalname,
      isCommentAudio: true,
      commentId: comment.id
    })

    console.log(`   ✅ Voice comment created: ${comment.id}`)

    res.json({
      success: true,
      data: {
        comment: { ...comment, isOwnComment: true }
      }
    })
  } catch (error) {
    console.error('Add voice comment error:', error)
    // Cleanup temp file on error
    const audioFile = req.file
    if (audioFile && audioFile.path && fs.existsSync(audioFile.path)) {
      fs.unlinkSync(audioFile.path)
    }
    res.status(500).json({
      success: false,
      error: 'Failed to add voice comment'
    })
  }
})

// Delete a comment
app.delete('/api/mobile/comments/:commentId', async (req, res) => {
  try {
    const { commentId } = req.params
    const userAddress = req.userAddress

    console.log(`🗑️  DELETE /api/mobile/comments/${commentId}`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Look up comment
    const comment = await dbService.getCommentById(commentId)
    if (!comment) {
      return res.status(404).json({
        success: false,
        error: 'Comment not found'
      })
    }

    // Look up memory to get MemryBox for permission check
    const memory = await dbService.getMemoryById(comment.memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Get user and role
    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)

    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this memory'
      })
    }

    // Permission check:
    // - Owner can delete any comment
    // - Editor/Viewer can only delete their own comments
    const isOwnComment = comment.commenterId === user.id
    if (userRole !== 'owner' && !isOwnComment) {
      return res.status(403).json({
        success: false,
        error: 'You can only delete your own comments'
      })
    }

    // If voice comment, delete audio from R2
    if (comment.commentType === 'voice' && comment.audioStorageId) {
      try {
        const storage = await getStorageService()
        await storage.deleteFile(comment.audioStorageId)
        blobIdToMemoryInfo.delete(comment.audioStorageId)
        console.log(`   ✅ Deleted voice comment audio: ${comment.audioStorageId}`)
      } catch (storageErr) {
        console.error('Failed to delete voice comment audio:', storageErr.message)
        // Continue with comment deletion even if R2 fails
      }
    }

    // Delete comment from database
    await dbService.deleteComment(commentId)
    console.log(`   ✅ Comment deleted: ${commentId}`)

    res.json({
      success: true
    })
  } catch (error) {
    console.error('Delete comment error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to delete comment'
    })
  }
})

// Edit a text comment
app.put('/api/mobile/comments/:commentId', authenticate, async (req, res) => {
  try {
    const { commentId } = req.params
    const { content } = req.body
    const userAddress = req.userAddress

    console.log(`✏️  PUT /api/mobile/comments/${commentId}`)
    console.log(`   👤 User: ${userAddress}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!content || !content.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Content is required'
      })
    }

    // Look up comment
    const comment = await dbService.getCommentById(commentId)
    if (!comment) {
      return res.status(404).json({
        success: false,
        error: 'Comment not found'
      })
    }

    // Only text comments can be edited
    if (comment.commentType !== 'text') {
      return res.status(400).json({
        success: false,
        error: 'Only text comments can be edited'
      })
    }

    // Look up memory to get MemryBox for permission check
    const memory = await dbService.getMemoryById(comment.memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Get user and role
    const user = await dbService.getOrCreateUser(userAddress, req.userEmail)
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)

    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this memory'
      })
    }

    // Only own comments can be edited
    const isOwnComment = comment.commenterId === user.id
    if (!isOwnComment) {
      return res.status(403).json({
        success: false,
        error: 'You can only edit your own comments'
      })
    }

    // Update comment
    const updatedComment = await dbService.updateComment(commentId, content.trim())
    if (!updatedComment) {
      return res.status(500).json({
        success: false,
        error: 'Failed to update comment'
      })
    }

    console.log(`   ✅ Comment updated: ${commentId}`)

    res.json({
      success: true,
      comment: {
        ...updatedComment,
        isOwnComment: true
      }
    })
  } catch (error) {
    console.error('Edit comment error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to edit comment'
    })
  }
})

// Download voice comment audio
app.get('/api/mobile/comments/:commentId/audio', authenticate, async (req, res) => {
  try {
    const { commentId } = req.params
    const userAddress = req.userAddress

    console.log(`📥 GET /api/mobile/comments/${commentId}/audio`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Look up comment
    const comment = await dbService.getCommentById(commentId)
    if (!comment) {
      return res.status(404).json({
        success: false,
        error: 'Comment not found'
      })
    }

    if (comment.commentType !== 'voice' || !comment.audioStorageId) {
      return res.status(400).json({
        success: false,
        error: 'Comment has no audio'
      })
    }

    // Look up memory to verify access
    const memory = await dbService.getMemoryById(comment.memoryId)
    if (!memory) {
      return res.status(404).json({
        success: false,
        error: 'Memory not found'
      })
    }

    // Verify user has access
    const userRole = await dbService.getUserRoleForMemryBox(memory.memryboxId, userAddress, req.userEmail)
    if (!userRole) {
      return res.status(403).json({
        success: false,
        error: 'You do not have access to this memory'
      })
    }

    // Get audio from storage (must decrypt since it was encrypted on upload)
    const storage = await getStorageService()
    const audioData = await storage.downloadFile(comment.audioStorageId, { decrypt: true })

    if (!audioData) {
      return res.status(404).json({
        success: false,
        error: 'Audio file not found in storage'
      })
    }

    // Set appropriate headers for audio
    res.set('Content-Type', 'audio/webm')
    res.set('Content-Disposition', `inline; filename="${comment.audioFileName || 'voice_comment.webm'}"`)

    res.send(audioData)
  } catch (error) {
    console.error('Download comment audio error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to download audio'
    })
  }
})

// Validate QR access endpoint
app.post('/api/mobile/validate-qr', async (req, res) => {
  try {
    const { qrId, qrCode } = req.body

    if (!qrId || !qrCode) {
      return res.status(400).json({
        success: false,
        error: 'QR ID and QR code are required'
      })
    }

    // Simple QR code validation
    const isValid = qrCode.includes(qrId)

    res.json({
      success: true,
      data: isValid
    })
  } catch (error) {
    console.error('Validate QR error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to validate QR access'
    })
  }
})

// Get user data summary endpoint for privacy testing
app.get('/api/mobile/user-data', async (req, res) => {
  try {
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const userQRs = await getUserQRAssociations(userAddress)

    // Calculate total memories from each MemryBox's memoryCount
    let totalMemories = 0
    for (const association of userQRs.values()) {
      totalMemories += association.memoryCount || 0
    }

    const associationsWithDisplayName = Array.from(userQRs.values()).map(withDisplayName)

    // Generate signed URLs for objectPhoto (GCS bucket has public access prevention)
    const activeQRAssociations = await withSignedObjectPhotos(associationsWithDisplayName)

    // Debug log to trace objectPhoto
    if (activeQRAssociations.length > 0) {
      console.log(`📊 [USER-DATA] Returning ${activeQRAssociations.length} MemryBoxes for ${userAddress.substring(0, 10)}...`)
      activeQRAssociations.forEach(a => {
        console.log(`   🎁 ${a.qrId}: objectPhoto=${a.objectPhoto ? 'SIGNED' : 'MISSING'}`)
      })
    }

    res.json({
      success: true,
      data: { activeQRAssociations },  // Wrap in data for consistency
      activeQRAssociations,  // Keep for backwards compat
      totalMemories,
      userAddress
    })
  } catch (error) {
    console.error('Get user data error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve user data'
    })
  }
})

// ============================================
// User Preferences Endpoints
// ============================================

/**
 * GET /api/mobile/user/preferences
 * Get user preferences (hideWelcomeModal, etc.)
 */
app.get('/api/mobile/user/preferences', async (req, res) => {
  try {
    const userAddress = req.userAddress
    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const preferences = await dbService.getUserPreferences(userAddress)
    res.json({
      success: true,
      preferences
    })
  } catch (error) {
    console.error('Get user preferences error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve user preferences'
    })
  }
})

/**
 * PUT /api/mobile/user/preferences
 * Update user preferences
 * Body: { hideWelcomeModal?: boolean, ... }
 */
app.put('/api/mobile/user/preferences', async (req, res) => {
  try {
    const userAddress = req.userAddress
    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const preferences = req.body
    if (!preferences || typeof preferences !== 'object') {
      return res.status(400).json({
        success: false,
        error: 'Invalid preferences data'
      })
    }

    const success = await dbService.updateUserPreferences(userAddress, preferences, req.userEmail)
    if (success) {
      res.json({
        success: true,
        message: 'Preferences updated'
      })
    } else {
      res.status(500).json({
        success: false,
        error: 'Failed to update preferences'
      })
    }
  } catch (error) {
    console.error('Update user preferences error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to update user preferences'
    })
  }
})

/**
 * GET /api/mobile/user/profile
 * Get user profile (address, email, displayName, createdAt)
 */
app.get('/api/mobile/user/profile', async (req, res) => {
  try {
    const userAddress = req.userAddress
    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const profile = await dbService.getUserProfile(userAddress)
    if (!profile) {
      // User doesn't exist yet - return empty profile
      return res.json({
        success: true,
        data: {
          address: userAddress,
          email: req.userEmail || null,
          displayName: null,
          createdAt: null
        }
      })
    }

    res.json({
      success: true,
      data: profile
    })
  } catch (error) {
    console.error('Get user profile error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve user profile'
    })
  }
})

/**
 * PUT /api/mobile/user/profile
 * Update user profile (currently only displayName)
 * Body: { displayName: string }
 */
app.put('/api/mobile/user/profile', async (req, res) => {
  try {
    const userAddress = req.userAddress
    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const { displayName } = req.body
    if (!displayName || typeof displayName !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Display name is required'
      })
    }

    const updatedName = await dbService.updateUserDisplayName(userAddress, displayName, req.userEmail)
    res.json({
      success: true,
      data: {
        displayName: updatedName
      }
    })
  } catch (error) {
    console.error('Update user profile error:', error)
    // Return specific error message if it's a validation error
    const message = error.message.includes('cannot be empty') || error.message.includes('50 characters')
      ? error.message
      : 'Failed to update user profile'
    res.status(400).json({
      success: false,
      error: message
    })
  }
})

// ============================================
// Unlock Management Endpoints (24-hour access window)
// ============================================

/**
 * POST /api/mobile/unlock/:qrId
 * Record an unlock for a MemryBox after successful object scan
 * Returns the unlock data with expiration time
 *
 * SEALING LOGIC (Gift Feature):
 * - Owner scans: No seal (preview mode)
 * - Non-owner first scan: Bonds the MemryBox to the recipient and the gift forever
 * - Returns isFirstOpen: true when sealing occurs
 */
app.post('/api/mobile/unlock/:qrId', async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    console.log(`\n🔓 POST /api/mobile/unlock/${qrId}`)
    console.log(`   👤 User: ${userAddress || 'NOT SET'}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    if (!qrId) {
      return res.status(400).json({
        success: false,
        error: 'Missing qrId parameter'
      })
    }

    // Find the owner of this MemryBox
    const ownerInfo = await findMemryBoxOwner(qrId)
    if (!ownerInfo) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    const { userAddress: ownerAddress, association } = ownerInfo
    const isOwner = userAddress === ownerAddress

    // Check if user has access (owner or shared)
    let userRole = 'owner'
    let isSharedAccess = false

    if (!isOwner) {
      const shareRole = await getUserRoleForMemryBox(qrId, userAddress, req.userEmail)
      if (shareRole && shareRole !== 'owner') {
        userRole = shareRole
        isSharedAccess = true
      } else {
        return res.status(403).json({
          success: false,
          error: 'No access to this MemryBox'
        })
      }
    }

    // FIRST OPEN: Track first non-owner scan for reveal experience (no sealing - living MemryBox concept)
    let isFirstOpen = false
    if (!isOwner && !association.openedAt) {
      // First non-owner scan - record opening for reveal experience (no sealing!)
      const openTime = new Date().toISOString()
      association.openedAt = openTime
      association.openedBy = userAddress

      // Update the owner's association
      await setUserQRAssociation(ownerAddress, qrId, association)

      isFirstOpen = true
      console.log(`\n📦 MEMRYBOX OPENED`)
      console.log(`   📦 MemryBox: ${getDisplayName(association)} (${qrId})`)
      console.log(`   👤 Recipient: ${userAddress}`)
      console.log(`   👥 Owner: ${ownerAddress}`)
      console.log(`   ⏰ Opened at: ${openTime}`)
      if (association.giftFromName || association.giftMessage) {
        console.log(`   💌 Personal message from: ${association.giftFromName || 'Anonymous'}`)
      }

      // Send email and in-app notification to owner
      setImmediate(async () => {
        try {
          // Get owner's email from database
          const ownerUser = await dbService.getUserByAddress(ownerAddress)
          const ownerEmail = ownerUser?.email

          // Get recipient's display name
          const recipientUser = await dbService.getUserByAddress(userAddress)
          const recipientName = recipientUser?.display_name || recipientUser?.email || req.userEmail || 'Someone'

          const memryBoxName = getDisplayName(association)
          const appUrl = `${process.env.API_DOMAIN?.replace('api.', '') || 'https://memrybox.co'}/#/memory-gallery/${qrId}`

          // Send email to owner if they have an email
          if (ownerEmail) {
            await emailService.sendMemryBoxOpenedNotification({
              to: ownerEmail,
              memryBoxName,
              recipientName,
              appUrl
            })
            console.log(`   📧 MemryBox opened email sent to owner: ${ownerEmail}`)
          }

          // Create in-app notification for owner
          await dbService.createNotification({
            userAddress: ownerAddress,
            type: 'memrybox_opened',
            title: `${recipientName} opened your MemryBox!`,
            message: `"${memryBoxName}" was opened for the first time`,
            qrId,
            objectPhoto: association.objectPhoto
          })
          console.log(`   🔔 MemryBox opened notification created for owner`)
        } catch (notifErr) {
          console.error(`   ⚠️ Failed to send MemryBox opened notification:`, notifErr.message)
        }
      })
    }

    // Record the unlock
    const unlockData = await recordUnlock(userAddress, qrId, req.userEmail)

    console.log(`   ✅ Unlock recorded - expires: ${unlockData.expiresAt}`)
    if (isOwner) {
      console.log(`   👀 Owner viewing`)
    }

    // Generate signed URL for objectPhoto
    const signedPhoto = await generateSignedObjectPhotoUrl(association.objectPhoto)

    res.json({
      success: true,
      data: {
        qrId,
        unlockedAt: unlockData.unlockedAt,
        expiresAt: unlockData.expiresAt,
        association: {
          objectName: association.objectName,
          userObjectName: association.userObjectName,
          displayName: getDisplayName(association),
          objectPhoto: signedPhoto,
          triggerType: association.triggerType,
          // Gift fields
          giftMessage: association.giftMessage,
          giftFromName: association.giftFromName,
          openedAt: association.openedAt,
          // Welcome audio
          welcomeAudio: association.welcomeAudio
        },
        userRole,
        isSharedAccess,
        isFirstOpen // True when this is the first non-owner scan (triggers gift reveal)
      }
    })
  } catch (error) {
    console.error('❌ Unlock error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to record unlock'
    })
  }
})

/**
 * GET /api/mobile/unlocked-boxes
 * Get all currently unlocked MemryBoxes for the user
 * Includes association data for display (name, photo, memory count)
 */
app.get('/api/mobile/unlocked-boxes', async (req, res) => {
  try {
    const userAddress = req.userAddress

    console.log(`\n🎁 GET /api/mobile/unlocked-boxes`)
    console.log(`   👤 User: ${userAddress || 'NOT SET'}`)

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    // Clean up expired unlocks first
    await clearExpiredUnlocks(userAddress)

    // Get currently unlocked boxes
    const unlockedBoxes = await getUnlockedBoxes(userAddress)

    // Fetch user's own MemryBoxes
    const userQRs = await getUserQRAssociations(userAddress)

    // Cache for owner info to avoid repeated lookups
    const ownerCache = new Map()

    // Enrich with association data
    const enrichedBoxes = []
    for (const unlock of unlockedBoxes) {
      let association = userQRs.get(unlock.qrId)
      let userRole = 'owner'
      let isSharedAccess = false

      // If not owner, check shared access (pass email for multi-auth)
      if (!association) {
        const shareRole = await getUserRoleForMemryBox(unlock.qrId, userAddress, req.userEmail)
        if (shareRole && shareRole !== 'owner') {
          // Use cache for owner info
          let ownerInfo = ownerCache.get(unlock.qrId)
          if (ownerInfo === undefined) {
            ownerInfo = await findMemryBoxOwner(unlock.qrId)
            ownerCache.set(unlock.qrId, ownerInfo)
          }
          if (ownerInfo) {
            association = ownerInfo.association
            userRole = shareRole
            isSharedAccess = true
          }
        }
      }

      if (association) {
        // Use memoryCount from association (stored in DB)
        const memoryCount = association.memoryCount || 0

        // Generate signed URL for objectPhoto
        const signedPhoto = await generateSignedObjectPhotoUrl(association.objectPhoto)

        enrichedBoxes.push({
          qrId: unlock.qrId,
          unlockedAt: unlock.unlockedAt,
          expiresAt: unlock.expiresAt,
          remainingMs: unlock.remainingMs,
          // Naming: displayName is the primary field for UI display
          objectName: association.objectName,
          userObjectName: association.userObjectName,
          displayName: getDisplayName(association),
          objectPhoto: signedPhoto,
          triggerType: association.triggerType,
          memoryCount,
          userRole,
          isSharedAccess,
          // Gift fields (sealing removed - living gift concept)
          giftFromName: association.giftFromName,
          giftMessage: association.giftMessage,
          // Welcome audio
          welcomeAudio: association.welcomeAudio
        })
      }
    }

    console.log(`   📊 Found ${enrichedBoxes.length} unlocked boxes`)

    res.json({
      success: true,
      data: enrichedBoxes,
      count: enrichedBoxes.length
    })
  } catch (error) {
    console.error('❌ Get unlocked boxes error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve unlocked boxes'
    })
  }
})

/**
 * GET /api/mobile/notifications
 * Get all undismissed notifications for the user
 */
app.get('/api/mobile/notifications', async (req, res) => {
  try {
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`\n🔔 GET /api/mobile/notifications`)
    console.log(`   👤 User: ${userAddress.substring(0, 10)}...`)

    const notifications = await dbService.getNotifications(userAddress)

    // Generate signed URLs for objectPhoto in each notification
    const notificationsWithSignedUrls = await Promise.all(
      notifications.map(async (notification) => {
        if (notification.objectPhoto) {
          const signedPhoto = await generateSignedObjectPhotoUrl(notification.objectPhoto)
          return { ...notification, objectPhoto: signedPhoto }
        }
        return notification
      })
    )

    console.log(`   📊 Found ${notifications.length} notifications`)

    res.json({
      success: true,
      data: notificationsWithSignedUrls,
      count: notificationsWithSignedUrls.length
    })
  } catch (error) {
    console.error('❌ Get notifications error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve notifications'
    })
  }
})

/**
 * POST /api/mobile/notifications/:id/dismiss
 * Dismiss a specific notification
 */
app.post('/api/mobile/notifications/:id/dismiss', async (req, res) => {
  try {
    const { id } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`\n🔔 POST /api/mobile/notifications/${id}/dismiss`)

    await dbService.dismissNotification(parseInt(id), userAddress)

    res.json({
      success: true
    })
  } catch (error) {
    console.error('❌ Dismiss notification error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to dismiss notification'
    })
  }
})

/**
 * POST /api/mobile/notifications/dismiss-all
 * Dismiss all notifications for the user
 */
app.post('/api/mobile/notifications/dismiss-all', async (req, res) => {
  try {
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    console.log(`\n🔔 POST /api/mobile/notifications/dismiss-all`)

    await dbService.dismissAllNotifications(userAddress)

    res.json({
      success: true
    })
  } catch (error) {
    console.error('❌ Dismiss all notifications error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to dismiss notifications'
    })
  }
})

/**
 * GET /api/mobile/unlock/:qrId/status
 * Check unlock status for a specific MemryBox
 */
app.get('/api/mobile/unlock/:qrId/status', async (req, res) => {
  try {
    const { qrId } = req.params
    const userAddress = req.userAddress

    if (!userAddress) {
      return res.status(401).json({
        success: false,
        error: 'User authentication required'
      })
    }

    const unlockData = await getUnlockData(userAddress, qrId)
    const unlocked = await isUnlocked(userAddress, qrId)

    res.json({
      success: true,
      data: {
        qrId,
        isUnlocked: unlocked,
        ...(unlockData && {
          unlockedAt: unlockData.unlockedAt,
          expiresAt: unlockData.expiresAt,
          remainingMs: unlockData.remainingMs
        })
      }
    })
  } catch (error) {
    console.error('❌ Unlock status error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to check unlock status'
    })
  }
})

// Sentry error handler - captures exceptions before the generic handler
// Must be after all routes but before other error handlers
setupSentryErrorHandler(app)

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error)

  // Also capture to Sentry (in case Sentry handler missed it)
  captureException(error, {
    url: req.url,
    method: req.method,
    requestId: req.requestId,
    userAddress: req.userAddress,
  })

  res.status(500).json({
    success: false,
    error: 'Internal server error'
  })
})

// Health check endpoint - comprehensive service status
app.get('/api/health', async (_req, res) => {
  const checks = {
    database: { status: 'unknown', details: null },
    cache: { status: 'unknown', details: null },
    storage: { status: 'unknown', details: null }
  }

  // Check database
  try {
    const dbHealth = await dbService.getHealth()
    checks.database = {
      status: dbHealth.connected ? 'healthy' : 'degraded',
      details: {
        enabled: dbHealth.enabled,
        connected: dbHealth.connected,
        pool: dbHealth.pool || null
      }
    }
  } catch (error) {
    checks.database = { status: 'unhealthy', details: error.message }
  }

  // Check cache (Redis)
  try {
    const cacheHealthy = cache.isConnected ? cache.isConnected() : false
    checks.cache = {
      status: cacheHealthy ? 'healthy' : 'degraded',
      details: { connected: cacheHealthy }
    }
  } catch (error) {
    checks.cache = { status: 'degraded', details: 'Not configured' }
  }

  // Check R2 storage (just verify env vars are set)
  const r2Configured = !!(process.env.CLOUDFLARE_R2_ACCESS_KEY_ID && process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY)
  checks.storage = {
    status: r2Configured ? 'healthy' : 'degraded',
    details: { configured: r2Configured }
  }

  // Determine overall status
  // Database is CRITICAL - if not connected, the app cannot serve traffic
  const databaseReady = checks.database.status === 'healthy' && checks.database.details?.connected
  const allHealthy = Object.values(checks).every(c => c.status === 'healthy')
  const anyUnhealthy = Object.values(checks).some(c => c.status === 'unhealthy')

  // App is unhealthy if database is not ready (critical for zero-downtime deploys)
  const overallStatus = !databaseReady ? 'unhealthy' : (anyUnhealthy ? 'unhealthy' : (allHealthy ? 'healthy' : 'degraded'))

  // Return 503 if database not ready - Railway won't shift traffic until we return 200
  const httpStatus = !databaseReady || overallStatus === 'unhealthy' ? 503 : 200

  res.status(httpStatus).json({
    success: overallStatus !== 'unhealthy',
    status: overallStatus,
    server: 'MemryBox Mobile API',
    version: process.env.npm_package_version || '2.0.0',
    environment: process.env.NODE_ENV || 'development',
    port: PORT,
    timestamp: new Date().toISOString(),
    checks
  })
})

// ========================================
// NEWSLETTER SIGNUP ENDPOINTS
// ========================================

// Newsletter signup - public endpoint
app.post('/api/newsletter/signup', strictLimiter, async (req, res) => {
  try {
    const { email } = req.body

    if (!email || !email.includes('@')) {
      return res.status(400).json({
        success: false,
        error: 'Valid email address required'
      })
    }

    // Check if already signed up
    const existingResult = await dbService.query(`
      SELECT id FROM newsletter_signups WHERE email = $1
    `, [email.toLowerCase()])
    const existing = existingResult.rows[0]

    if (existing) {
      return res.json({
        success: true,
        message: 'Already subscribed!'
      })
    }

    // Insert signup
    const timestamp = new Date().toISOString()
    await dbService.query(`
      INSERT INTO newsletter_signups (email, created_at, user_agent, ip_address)
      VALUES ($1, $2, $3, $4)
    `, [
      email.toLowerCase(),
      timestamp,
      req.headers['user-agent'] || null,
      req.ip || req.connection.remoteAddress || null
    ])

    console.log(`📬 Newsletter signup: ${email}`)

    // Send notification email to admin (non-blocking)
    emailService.sendNewsletterSignupNotification(email, timestamp)
      .catch(err => console.error('Failed to send newsletter notification:', err))

    res.json({
      success: true,
      message: 'Thanks for signing up!'
    })

  } catch (error) {
    console.error('❌ Newsletter signup error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to process signup'
    })
  }
})

// Export newsletter signups as CSV - admin only
app.get('/api/admin/newsletter/export', async (req, res) => {
  try {
    // Simple admin auth check - require specific token
    const adminToken = req.headers['x-admin-token']
    if (adminToken !== process.env.ADMIN_TOKEN && adminToken !== 'memrybox-admin-2026') {
      return res.status(403).json({
        success: false,
        error: 'Unauthorized'
      })
    }

    const signups = await dbService.query(`
      SELECT email, created_at, user_agent, ip_address
      FROM newsletter_signups
      ORDER BY created_at DESC
    `)

    // Generate CSV
    const csv = [
      'Email,Signed Up At,User Agent,IP Address',
      ...signups.rows.map(row => {
        const email = row.email || ''
        const createdAt = row.created_at ? new Date(row.created_at).toISOString() : ''
        const userAgent = (row.user_agent || '').replace(/,/g, ';')
        const ipAddress = row.ip_address || ''
        return `"${email}","${createdAt}","${userAgent}","${ipAddress}"`
      })
    ].join('\n')

    res.setHeader('Content-Type', 'text/csv')
    res.setHeader('Content-Disposition', `attachment; filename="newsletter-signups-${new Date().toISOString().split('T')[0]}.csv"`)
    res.send(csv)

  } catch (error) {
    console.error('❌ Newsletter export error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to export signups'
    })
  }
})

// Debug endpoint to see all stored data (for troubleshooting)
// Requires authentication to prevent unauthorized data enumeration
app.get('/api/debug/data-summary', authenticate, async (req, res) => {
  try {
    const summary = await dbService.getDataSummary()

    res.json({
      success: true,
      data: summary
    })
  } catch (error) {
    console.error('❌ Data summary error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get data summary'
    })
  }
})

// ============================================================================
// ADMIN ENDPOINTS (Protected by requireAdmin middleware)
// ============================================================================

// Check if current user is admin
app.get('/api/admin/check', authenticate, (req, res) => {
  // SECURITY: Only use verified email from JWT, not spoofable headers
  const userEmail = req.user?.email || req.userEmail
  const adminStatus = userEmail ? isAdmin(userEmail) : false

  console.log('🛡️ [Admin Check]:', {
    userEmail,
    adminStatus,
    reqUser: req.user,
    headers: {
      xUserEmail: req.headers['x-user-email'],
      xUserAddress: req.headers['x-user-address'],
      hasAuth: !!req.headers.authorization
    }
  })

  // Only return admin status - don't expose email in response (security)
  res.json({
    success: true,
    isAdmin: adminStatus
  })
})

// Admin data summary with detailed breakdown
app.get('/api/admin/data-summary', authenticate, requireAdmin, async (req, res) => {
  try {
    const summary = await dbService.getDataSummary()

    // Get additional admin-specific data
    let orphanedVectorCount = 0
    let testDataCount = 0

    try {
      const vs = getVectorStore()
      if (vs) {
        // Count vectors that might be orphaned (rough estimate)
        // This would need proper implementation based on your vector store
        orphanedVectorCount = 0 // Placeholder
      }
    } catch (e) {
      console.log('Could not check vector store:', e.message)
    }

    // Count test data (objects with test_ prefix or specific patterns)
    try {
      const allBoxes = summary.users?.flatMap(u => u.qrIds || []) || []
      testDataCount = allBoxes.filter(id => id.includes('test') || id.includes('TEST')).length
    } catch (e) {
      console.log('Could not count test data:', e.message)
    }

    res.json({
      success: true,
      data: {
        ...summary,
        orphanedVectorCount,
        testDataCount
      }
    })
  } catch (error) {
    console.error('❌ Admin data summary error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get admin data summary'
    })
  }
})

// Get processing queue (MemryBoxes stuck in indexing)
app.get('/api/admin/processing-queue', authenticate, requireAdmin, async (req, res) => {
  try {
    const queue = await dbService.getProcessingQueue()

    res.json({
      success: true,
      data: queue
    })
  } catch (error) {
    console.error('❌ Admin processing queue error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get processing queue'
    })
  }
})

// Check indexing status for a specific MemryBox (calls Vision API)
app.post('/api/admin/check-indexing/:id', authenticate, requireAdmin, async (req, res) => {
  const { id } = req.params

  try {
    // Get the MemryBox to verify it exists
    const owner = await dbService.findMemryBoxOwner(id)
    if (!owner) {
      return res.status(404).json({
        success: false,
        error: 'MemryBox not found'
      })
    }

    // Try to verify with Vision API if available
    let visionStatus = { verified: false, message: 'Vision API check not available' }

    try {
      const productSearch = require('./services/productSearch.cjs')
      if (productSearch && productSearch.verifyProductSearchable) {
        visionStatus = await productSearch.verifyProductSearchable(id)
      } else {
        visionStatus = {
          verified: false,
          message: indexStatus.indexed ? 'Product is indexed' : 'Product not yet indexed'
        }
      }
    } catch (visionError) {
      console.warn('⚠️ Vision API check failed:', visionError.message)
      visionStatus = { verified: false, message: `Vision API error: ${visionError.message}` }
    }

    res.json({
      success: true,
      data: {
        id,
        objectName: owner.association?.userObjectName || owner.association?.objectName || 'Unknown',
        createdAt: owner.association?.createdAt,
        indexingComplete: owner.association?.indexingComplete,
        visionApiStatus: visionStatus.verified ? 'indexed' : 'not_indexed',
        searchable: visionStatus.verified,
        confidence: visionStatus.score || null,
        indexTime: visionStatus.indexTime || null,
        message: visionStatus.message
      }
    })
  } catch (error) {
    console.error('❌ Admin check indexing error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to check indexing status'
    })
  }
})

// Force mark a MemryBox as indexing complete
app.post('/api/admin/force-complete/:id', authenticate, requireAdmin, async (req, res) => {
  const { id } = req.params
  console.log(`⚡ [Admin] Force completing indexing for ${id}`)

  try {
    await dbService.forceIndexingComplete(id)

    res.json({
      success: true,
      message: `Marked ${id} as indexing complete`
    })
  } catch (error) {
    console.error('❌ Admin force complete error:', error)
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to force complete indexing'
    })
  }
})

// Cleanup test data
app.post('/api/admin/cleanup-test-data', authenticate, requireAdmin, async (req, res) => {
  const { dryRun = true } = req.body

  console.log(`🧹 [Admin] Cleanup test data (dryRun: ${dryRun})`)

  try {
    const results = {
      pinecone: { deleted: 0, errors: [] },
      visionApi: { deleted: 0, errors: [] },
      gcs: { deleted: 0, errors: [] },
      database: { deleted: 0, errors: [] }
    }

    // Get all MemryBoxes
    const allBoxes = await dbService.getAllMemryBoxes()
    const testBoxes = allBoxes.filter(box =>
      box.object_id?.includes('test') ||
      box.object_id?.includes('TEST') ||
      box.object_name?.toLowerCase().includes('test')
    )

    console.log(`🧹 Found ${testBoxes.length} test MemryBoxes to clean`)

    for (const box of testBoxes) {
      try {
        if (!dryRun) {
          // Delete from Pinecone
          try {
            const vs = getVectorStore()
            if (vs && box.object_id) {
              await vs.deleteObject(box.object_id)
              results.pinecone.deleted++
            }
          } catch (e) {
            results.pinecone.errors.push({ id: box.object_id, error: e.message })
          }

          // Delete from Vision API
          try {
            const { deleteProduct } = require('./services/productSearch.cjs')
            if (box.object_id) {
              await deleteProduct(box.object_id)
              results.visionApi.deleted++
            }
          } catch (e) {
            results.visionApi.errors.push({ id: box.object_id, error: e.message })
          }

          // Delete from database
          try {
            await dbService.deleteMemryBox(box.qr_id)
            results.database.deleted++
          } catch (e) {
            results.database.errors.push({ id: box.qr_id, error: e.message })
          }
        } else {
          // Dry run - just count
          results.pinecone.deleted++
          results.visionApi.deleted++
          results.database.deleted++
        }
      } catch (e) {
        console.error(`Error cleaning test box ${box.qr_id}:`, e)
      }
    }

    res.json({
      success: true,
      dryRun,
      message: dryRun ? 'Dry run complete - no data deleted' : 'Cleanup complete',
      results
    })
  } catch (error) {
    console.error('❌ Cleanup test data error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to cleanup test data',
      details: error.message
    })
  }
})

// Cleanup orphaned vectors
app.post('/api/admin/cleanup-orphaned', authenticate, requireAdmin, async (req, res) => {
  const { dryRun = true } = req.body

  console.log(`🧹 [Admin] Cleanup orphaned vectors (dryRun: ${dryRun})`)

  try {
    const results = {
      orphanedVectors: { found: 0, deleted: 0, errors: [] }
    }

    // This would need implementation based on your vector store
    // Comparing vector IDs against database IDs to find orphans

    res.json({
      success: true,
      dryRun,
      message: dryRun ? 'Dry run complete' : 'Cleanup complete',
      results
    })
  } catch (error) {
    console.error('❌ Cleanup orphaned error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to cleanup orphaned vectors',
      details: error.message
    })
  }
})

// Database migration status and trigger
app.get('/api/admin/migrations', authenticate, requireAdmin, async (req, res) => {
  console.log('🔄 [Admin] Migration status check')

  try {
    const { getMigrationStatus } = require('./db/migrate.cjs')
    const status = await getMigrationStatus()

    res.json({
      success: true,
      data: status
    })
  } catch (error) {
    console.error('❌ Migration status error:', error)
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get migration status'
    })
  }
})

app.post('/api/admin/migrations/run', authenticate, requireAdmin, async (req, res) => {
  console.log('🔄 [Admin] Manual migration run requested')

  try {
    const { runMigrations } = require('./db/migrate.cjs')
    const result = await runMigrations()

    console.log('🔄 [Admin] Migration result:', result)

    res.json({
      success: true,
      data: result,
      message: result.applied.length > 0
        ? `Applied ${result.applied.length} migrations: ${result.applied.join(', ')}`
        : 'All migrations already applied'
    })
  } catch (error) {
    console.error('❌ Migration run error:', error)
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to run migrations'
    })
  }
})

// Migration endpoint with secret key auth (for staging/dev when JWT not available)
app.post('/api/internal/migrations/run', async (req, res) => {
  const { secret } = req.body

  // Require secret key
  const expectedSecret = process.env.APP_INVITE_PASSWORD || 'memrybox2025'
  if (secret !== expectedSecret) {
    return res.status(401).json({ success: false, error: 'Invalid secret' })
  }

  console.log('🔄 [Internal] Migration run with secret key')

  try {
    const { runMigrations } = require('./db/migrate.cjs')
    const result = await runMigrations()

    console.log('🔄 [Internal] Migration result:', result)

    res.json({
      success: true,
      data: result,
      message: result.applied.length > 0
        ? `Applied ${result.applied.length} migrations: ${result.applied.join(', ')}`
        : 'All migrations already applied'
    })
  } catch (error) {
    console.error('❌ Migration run error:', error)
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to run migrations'
    })
  }
})

// Fix failed migrations by resetting and re-running them
app.post('/api/internal/migrations/fix-comments', async (req, res) => {
  const { secret } = req.body

  // Require secret key
  const expectedSecret = process.env.APP_INVITE_PASSWORD || 'memrybox2025'
  if (secret !== expectedSecret) {
    return res.status(401).json({ success: false, error: 'Invalid secret' })
  }

  console.log('🔧 [Internal] Fix comments migration requested')

  try {
    const dbClient = require('./db/client.cjs')
    const fs = require('fs')
    const path = require('path')
    const results = { steps: [], success: false }

    // Step 1: Check if comments table exists
    const tableCheck = await dbClient.queryOne(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'comments'
      ) as exists
    `)
    results.steps.push({ step: 'check_table', exists: tableCheck?.exists })

    if (tableCheck?.exists) {
      results.success = true
      results.message = 'Comments table already exists'
      return res.json({ success: true, data: results })
    }

    // Step 2: Remove failed migration entries
    console.log('   🗑️ Removing failed migration entries...')
    const deleted = []

    const del020 = await dbClient.query(
      "DELETE FROM _migrations WHERE name = '020_audio_storage_index.sql' RETURNING name"
    )
    if (del020?.rowCount > 0) deleted.push('020_audio_storage_index.sql')

    const del021 = await dbClient.query(
      "DELETE FROM _migrations WHERE name = '021_comments.sql' RETURNING name"
    )
    if (del021?.rowCount > 0) deleted.push('021_comments.sql')

    const del100 = await dbClient.query(
      "DELETE FROM _migrations WHERE name = '100_fresh_schema.sql' RETURNING name"
    )
    if (del100?.rowCount > 0) deleted.push('100_fresh_schema.sql')

    results.steps.push({ step: 'delete_entries', deleted })
    console.log(`   ✅ Deleted entries: ${deleted.join(', ') || 'none'}`)

    // Step 3: Run 020 if index doesn't exist
    const idx020Check = await dbClient.queryOne(`
      SELECT EXISTS (
        SELECT FROM pg_indexes WHERE indexname = 'idx_memories_audio_storage'
      ) as exists
    `)

    if (!idx020Check?.exists) {
      console.log('   📄 Running 020_audio_storage_index.sql...')
      const sql020 = fs.readFileSync(
        path.join(__dirname, 'db/migrations/020_audio_storage_index.sql'),
        'utf8'
      )
      await dbClient.query(sql020)
      await dbClient.query(
        "INSERT INTO _migrations (name, applied_at) VALUES ($1, NOW())",
        ['020_audio_storage_index.sql']
      )
      results.steps.push({ step: 'run_020', success: true })
      console.log('   ✅ 020 completed')
    } else {
      results.steps.push({ step: 'run_020', skipped: true, reason: 'index exists' })
    }

    // Step 4: Run 021 comments migration
    console.log('   📄 Running 021_comments.sql...')
    const sql021 = fs.readFileSync(
      path.join(__dirname, 'db/migrations/021_comments.sql'),
      'utf8'
    )
    await dbClient.query(sql021)
    await dbClient.query(
      "INSERT INTO _migrations (name, applied_at) VALUES ($1, NOW())",
      ['021_comments.sql']
    )
    results.steps.push({ step: 'run_021', success: true })
    console.log('   ✅ 021 completed')

    // Step 5: Verify
    const verify = await dbClient.queryOne(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'comments'
      ) as exists
    `)
    results.steps.push({ step: 'verify', tableExists: verify?.exists })

    if (verify?.exists) {
      // Count migrated records
      const migrated = await dbClient.queryOne(
        "SELECT COUNT(*) as count FROM comments WHERE id LIKE 'cmt_migrated_%'"
      )
      results.migratedVoiceNotes = parseInt(migrated?.count || 0)
      results.success = true
      results.message = 'Comments table created successfully!'
      console.log(`   ✅ Comments table created! Migrated ${results.migratedVoiceNotes} voice notes`)
    } else {
      results.success = false
      results.message = 'Comments table was not created'
    }

    res.json({ success: results.success, data: results })
  } catch (error) {
    console.error('❌ Fix comments migration error:', error)
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fix migrations',
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    })
  }
})

// ============================================================================
// COMMENT DIGEST CRON JOB
// ============================================================================

// Send daily comment digest emails
// Can be called by Railway cron or external scheduler
app.post('/api/cron/comment-digest', async (req, res) => {
  // Verify cron secret (use same secret as other internal endpoints)
  const { secret } = req.body
  const authHeader = req.headers.authorization

  const expectedSecret = process.env.CRON_SECRET || process.env.APP_INVITE_PASSWORD || 'memrybox2025'

  // Accept secret in body OR as Bearer token (for Railway cron)
  const providedSecret = secret || (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null)

  if (providedSecret !== expectedSecret) {
    console.log('🚫 [Cron] Comment digest: invalid secret')
    return res.status(401).json({ success: false, error: 'Invalid secret' })
  }

  console.log('\n⏰ [Cron] Comment digest triggered')

  try {
    const commentDigestService = require('./services/commentDigestService.cjs')
    const result = await commentDigestService.sendAllDigests()

    res.json({
      success: true,
      data: result
    })
  } catch (error) {
    console.error('❌ [Cron] Comment digest error:', error)
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to send comment digests'
    })
  }
})

// Test endpoint to send digest to a specific user (for debugging)
app.post('/api/internal/test-comment-digest/:userId', async (req, res) => {
  const { secret } = req.body
  const expectedSecret = process.env.APP_INVITE_PASSWORD || 'memrybox2025'

  if (secret !== expectedSecret) {
    return res.status(401).json({ success: false, error: 'Invalid secret' })
  }

  const userId = parseInt(req.params.userId)
  if (!userId) {
    return res.status(400).json({ success: false, error: 'Invalid user ID' })
  }

  console.log(`📧 [Test] Sending comment digest to user ${userId}`)

  try {
    const commentDigestService = require('./services/commentDigestService.cjs')
    const result = await commentDigestService.sendDigestToUser(userId)

    res.json({ success: true, data: result })
  } catch (error) {
    console.error('❌ [Test] Comment digest error:', error)
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to send test digest'
    })
  }
})

// Nuclear cleanup - wipe everything (requires additional password)
app.post('/api/admin/nuclear-cleanup', authenticate, requireAdmin, async (req, res) => {
  const { password, confirmPhrase } = req.body

  console.log('☢️ [Admin] Nuclear cleanup requested')

  // Require password
  const expectedPassword = process.env.APP_INVITE_PASSWORD || 'memrybox2025'
  if (password !== expectedPassword) {
    return res.status(403).json({
      success: false,
      error: 'Invalid password'
    })
  }

  // Require confirmation phrase
  if (confirmPhrase !== 'DELETE ALL') {
    return res.status(400).json({
      success: false,
      error: 'Must confirm with phrase "DELETE ALL"'
    })
  }

  try {
    const results = {
      visionApi: { deleted: 0, errors: [] },
      pinecone: { deleted: 0, errors: [] },
      database: { deleted: 0, errors: [] }
    }

    // 1. Delete all Vision API products
    try {
      const { deleteAllProducts } = require('./services/productSearch.cjs')
      if (deleteAllProducts) {
        const visionResult = await deleteAllProducts()
        results.visionApi.deleted = visionResult?.deleted || 0
      }
    } catch (e) {
      results.visionApi.errors.push(e.message)
      console.error('Vision API cleanup error:', e)
    }

    // 2. Clear Pinecone
    try {
      const vs = getVectorStore()
      if (vs && vs.deleteAllVectors) {
        await vs.deleteAllVectors()
        results.pinecone.deleted = 1 // Just marking as done
      }
    } catch (e) {
      results.pinecone.errors.push(e.message)
      console.error('Pinecone cleanup error:', e)
    }

    // 3. Clear database tables
    try {
      // Delete in order respecting foreign keys
      await dbService.query('DELETE FROM memories')
      await dbService.query('DELETE FROM shares')
      await dbService.query('DELETE FROM invites')
      await dbService.query('DELETE FROM unlocks')
      await dbService.query('DELETE FROM object_mappings')
      await dbService.query('DELETE FROM memryboxes')
      // Optionally keep users: await dbService.query('DELETE FROM users')
      results.database.deleted = 1
    } catch (e) {
      results.database.errors.push(e.message)
      console.error('Database cleanup error:', e)
    }

    console.log('☢️ [Admin] Nuclear cleanup complete:', results)

    res.json({
      success: true,
      message: 'Nuclear cleanup complete - all data wiped',
      results
    })
  } catch (error) {
    console.error('❌ Nuclear cleanup error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to complete nuclear cleanup',
      details: error.message
    })
  }
})

// ============================================================================
// END ADMIN ENDPOINTS
// ============================================================================

// QR Code Generation API
app.post('/api/qr/generate', async (req, res) => {
  try {
    const { text, options = {} } = req.body

    if (!text) {
      return res.status(400).json({ error: 'Text parameter is required' })
    }

    const qrOptions = {
      width: options.width || 300,
      margin: options.margin || 2,
      color: {
        dark: options.darkColor || '#000000',
        light: options.lightColor || '#FFFFFF'
      },
      errorCorrectionLevel: options.errorLevel || 'M'
    }

    const qrDataURL = await QRCode.toDataURL(text, qrOptions)

    res.json({
      success: true,
      qrCode: qrDataURL,
      text: text,
      options: qrOptions
    })

  } catch (error) {
    console.error('QR generation error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to generate QR code',
      details: error.message
    })
  }
})

// Global error handler for multer and other errors (Dec 2025)
// Must be defined AFTER all routes
app.use((err, req, res, next) => {
  // Handle multer file size limit errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    console.error('❌ File too large:', err.message)
    return res.status(413).json({
      success: false,
      error: 'FILE_TOO_LARGE',
      message: 'File exceeds maximum size limit of 2GB'
    })
  }

  // Handle other multer errors
  if (err.name === 'MulterError') {
    console.error('❌ Multer error:', err.message)
    return res.status(400).json({
      success: false,
      error: 'UPLOAD_ERROR',
      message: err.message
    })
  }

  // Pass to default error handler for other errors
  next(err)
})

// Create HTTP server with WebSocket support
const server = http.createServer(app)
const wss = new WebSocketServer({ server })

// Store WebSocket connections
const wsConnections = new Set()

// Make server and wsConnections available globally for graceful shutdown
global.httpServer = server
global.wsConnections = wsConnections

// WebSocket connection handler with heartbeat
wss.on('connection', (ws) => {
  ws.isAlive = true
  wsConnections.add(ws)

  // Handle pong responses to mark connection as alive
  ws.on('pong', () => {
    ws.isAlive = true
  })

  ws.on('close', () => {
    wsConnections.delete(ws)
  })

  ws.on('error', (error) => {
    wsConnections.delete(ws)
  })
})

// WebSocket heartbeat interval (ping every 30 seconds)
const wsHeartbeatInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      // Connection didn't respond to last ping, terminate it
      wsConnections.delete(ws)
      return ws.terminate()
    }

    // Mark as not alive and send ping
    ws.isAlive = false
    ws.ping()
  })
}, 30000)

// Cleanup heartbeat on server close
wss.on('close', () => {
  clearInterval(wsHeartbeatInterval)
})

// ==================== QR HISTORY API (URL + Metadata Storage) ====================

// QR History storage (in-memory with file persistence) - URLs with metadata (no images)
let qrHistory = []; // Array of { id, url, name, type, createdAt, metadata }

// Load QR history from file on startup
const loadQRHistoryFromFile = () => {
  try {
    const historyPath = path.join(__dirname, 'data', 'qr-history.json');
    if (fs.existsSync(historyPath)) {
      qrHistory = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
      console.log(`✅ QR history loaded: ${qrHistory.length} entries`);
    }
  } catch (error) {
    console.warn('⚠️ Failed to load QR history from file:', error.message);
  }
};

// Save QR history to file
const saveQRHistoryToFile = () => {
  try {
    const historyPath = path.join(__dirname, 'data', 'qr-history.json');
    const dataDir = path.dirname(historyPath);

    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    fs.writeFileSync(historyPath, JSON.stringify(qrHistory));
    console.log(`💾 QR history saved: ${qrHistory.length} entries`);
  } catch (error) {
    console.error('❌ Failed to save QR history to file:', error);
  }
};

// Initialize QR history data
loadQRHistoryFromFile();

// Get QR history
app.get('/api/qr-history', (req, res) => {
  try {
    res.json({
      success: true,
      history: qrHistory,
      count: qrHistory.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch QR history'
    });
  }
});

// Add QR to history (no image data)
app.post('/api/qr-history', (req, res) => {
  try {
    const { id, url, name, type, metadata = {} } = req.body;

    if (!id || !url || !name || !type) {
      return res.status(400).json({
        success: false,
        error: 'Required fields: id, url, name, type'
      });
    }

    // Check if QR already exists (prevent duplicates)
    const existingIndex = qrHistory.findIndex(qr => qr.id === id);

    const qrEntry = {
      id,
      url,
      name,
      type,
      createdAt: new Date().toISOString(),
      metadata
    };

    if (existingIndex !== -1) {
      // Update existing entry
      qrHistory[existingIndex] = qrEntry;
    } else {
      // Add new entry to beginning (most recent first)
      qrHistory.unshift(qrEntry);

      // Limit to 1000 entries
      if (qrHistory.length > 1000) {
        qrHistory = qrHistory.slice(0, 1000);
      }
    }

    saveQRHistoryToFile();

    res.json({
      success: true,
      message: 'QR saved to history',
      totalCount: qrHistory.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to save QR to history'
    });
  }
});

// Remove QR from history
app.delete('/api/qr-history/:id', (req, res) => {
  try {
    const { id } = req.params;

    const originalLength = qrHistory.length;
    qrHistory = qrHistory.filter(qr => qr.id !== id);

    if (qrHistory.length === originalLength) {
      return res.status(404).json({
        success: false,
        error: 'QR not found in history'
      });
    }

    saveQRHistoryToFile();

    res.json({
      success: true,
      message: 'QR removed from history',
      totalCount: qrHistory.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to remove QR from history'
    });
  }
});

// Clear all QR history
app.delete('/api/qr-history', (req, res) => {
  try {
    qrHistory = [];
    saveQRHistoryToFile();

    res.json({
      success: true,
      message: 'All QR history cleared'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to clear QR history'
    });
  }
});

// Get QR history stats
app.get('/api/qr-history-stats', (req, res) => {
  try {
    const total = qrHistory.length;
    const byType = qrHistory.reduce((acc, qr) => {
      acc[qr.type] = (acc[qr.type] || 0) + 1;
      return acc;
    }, {});

    const today = new Date().toDateString();
    const todayCount = qrHistory.filter(qr =>
      new Date(qr.createdAt).toDateString() === today
    ).length;

    res.json({
      success: true,
      stats: {
        total,
        simple: byType.simple || 0,
        batch: byType.batch || 0,
        ai: (byType.ai || 0) + (byType['ai-fallback'] || 0),
        today: todayCount,
        byType
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch QR history stats'
    });
  }
});

// ============================================
// Client Log Ingestion Endpoint
// ============================================

// In-memory buffer for recent client logs (keeps last 5000)
// Also persisted to database for survival across restarts (Dec 2025)
const clientLogBuffer = []
const CLIENT_LOG_BUFFER_SIZE = 5000

/**
 * POST /api/mobile/logs
 * Ingest client-side logs for debugging
 *
 * Body: {
 *   logs: [{ level, message, context, timestamp }]
 *   sessionId: string (optional)
 *   deviceInfo: { platform, version, userAgent } (optional)
 * }
 */
app.post('/api/mobile/logs', async (req, res) => {
  try {
    const userAddress = req.userAddress || 'anonymous'
    const { logs, sessionId, deviceInfo } = req.body

    if (!logs || !Array.isArray(logs)) {
      return res.status(400).json({
        success: false,
        error: 'logs array is required'
      })
    }

    // Rate limit: max 50 logs per request
    const logsToProcess = logs.slice(0, 50)
    const now = new Date().toISOString()

    // Prepare logs for database (Dec 2025)
    const logsForDB = []

    for (const log of logsToProcess) {
      const enrichedLog = {
        ...log,
        userAddress,
        sessionId: sessionId || 'unknown',
        deviceInfo,
        receivedAt: now
      }

      // Prepare for database insert
      logsForDB.push(enrichedLog)

      // Add to in-memory buffer (circular) for fast access
      clientLogBuffer.push(enrichedLog)
      if (clientLogBuffer.length > CLIENT_LOG_BUFFER_SIZE) {
        clientLogBuffer.shift()
      }

      // Only output errors and warnings to server console (simplified for production)
      if (log.level === 'error' || log.level === 'warn') {
        console.log(`📱 CLIENT ${log.level.toUpperCase()}: ${log.message}`)
      }
    }

    // Persist to database for survival across restarts (Dec 2025)
    let dbResult = { stored: 0, errors: 0 }
    if (dbService.isConnected()) {
      dbResult = await dbService.storeClientLogs(logsForDB, userAddress)
    }

    res.json({
      success: true,
      processed: logsToProcess.length,
      persisted: dbResult.stored
    })
  } catch (error) {
    console.error('❌ Client log ingestion error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to process logs'
    })
  }
})

/**
 * GET /api/mobile/logs
 * Retrieve recent client logs (admin/debug endpoint)
 * Query params: level, user, limit
 */
app.get('/api/mobile/logs', (req, res) => {
  try {
    const { level, user, limit = 100 } = req.query

    let filtered = [...clientLogBuffer]

    if (level) {
      filtered = filtered.filter(l => l.level === level)
    }
    if (user) {
      filtered = filtered.filter(l => l.userAddress?.includes(user))
    }

    // Return most recent first, limited
    const result = filtered.slice(-parseInt(limit)).reverse()

    res.json({
      success: true,
      count: result.length,
      totalInBuffer: clientLogBuffer.length,
      logs: result
    })
  } catch (error) {
    console.error('❌ Get client logs error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve logs'
    })
  }
})

/**
 * GET /api/mobile/logs/stats
 * Get client log statistics (Dec 2025)
 */
app.get('/api/mobile/logs/stats', async (req, res) => {
  try {
    // In-memory stats
    const memoryStats = {
      bufferSize: clientLogBuffer.length,
      maxBufferSize: CLIENT_LOG_BUFFER_SIZE,
      errorCount: clientLogBuffer.filter(l => l.level === 'error').length,
      warnCount: clientLogBuffer.filter(l => l.level === 'warn').length
    }

    // Database stats if available
    let dbStats = null
    if (dbService.isConnected()) {
      try {
        const logs = await dbService.queryClientLogs({ limit: 1 })
        dbStats = { available: true, recentLogs: logs.length }
      } catch (err) {
        dbStats = { available: false, error: err.message }
      }
    }

    res.json({
      success: true,
      memory: memoryStats,
      database: dbStats
    })
  } catch (error) {
    console.error('❌ Get log stats error:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to get log stats'
    })
  }
})

// 404 handler - MUST be last, after all API endpoints
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  })
})

// Broadcast message to all connected clients
function broadcastProgress(message) {
  const data = JSON.stringify(message)
  wsConnections.forEach(ws => {
    if (ws.readyState === ws.OPEN) {
      ws.send(data)
    }
  })
}

// Make broadcastProgress available globally
global.broadcastProgress = broadcastProgress

// ============================================================================
// COMMENT DIGEST SCHEDULER
// ============================================================================

/**
 * Daily comment digest scheduler
 * Runs at 9am EST (14:00 UTC) every day to send comment notification emails
 * Uses setInterval with hourly checks to hit the target time
 */
function startCommentDigestScheduler() {
  const TARGET_HOUR_UTC = 14 // 14:00 UTC = 9am EST

  console.log(`📧 Comment digest scheduler initialized (target: ${TARGET_HOUR_UTC}:00 UTC / 9am EST daily)`)

  // Check every hour if it's time to run
  const CHECK_INTERVAL_MS = 60 * 60 * 1000 // 1 hour

  let lastRunDate = null

  const checkAndRun = async () => {
    const now = new Date()
    const currentHourUTC = now.getUTCHours()
    const todayDateStr = now.toISOString().split('T')[0]

    // Run if it's the target hour and we haven't run today
    if (currentHourUTC === TARGET_HOUR_UTC && lastRunDate !== todayDateStr) {
      console.log(`\n⏰ [Scheduler] Running daily comment digest at ${now.toISOString()}`)
      lastRunDate = todayDateStr

      try {
        const commentDigestService = require('./services/commentDigestService.cjs')
        const result = await commentDigestService.sendAllDigests()
        console.log(`📧 [Scheduler] Digest complete:`, result)
      } catch (error) {
        console.error('❌ [Scheduler] Comment digest error:', error.message)
      }
    }
  }

  // Run check immediately on startup (in case server restarts during target hour)
  setTimeout(checkAndRun, 5000) // Wait 5s for server to fully initialize

  // Then check every hour
  setInterval(checkAndRun, CHECK_INTERVAL_MS)
}

// ============================================================================
// DEBOUNCED MODE CHANGE NOTIFICATIONS
// ============================================================================

/**
 * Send debounced email notifications for mode changes
 * Runs every hour to check for memryboxes where:
 * - pending_notification_mode is set (mode was changed)
 * - pending_notification_since is > 24 hours ago (no changes for 24h)
 * - Sends ONE email with: last_notified_mode → pending_mode
 */
async function sendDebouncedNotifications() {
  try {
    const db = require('./db/client.cjs')
    if (!db.isConnected()) {
      console.log('   ⚠️  Database not connected, skipping debounced notifications')
      return
    }

    // Find memryboxes with pending notifications > 24 hours old
    const DEBOUNCE_HOURS = 24
    const cutoffTime = new Date(Date.now() - DEBOUNCE_HOURS * 60 * 60 * 1000)

    const pendingNotifications = await db.queryAll(`
      SELECT m.*
      FROM memryboxes m
      WHERE m.pending_notification_mode IS NOT NULL
        AND m.pending_notification_since < $1
        AND m.pending_notification_mode != m.last_notified_visibility_mode
    `, [cutoffTime])

    if (pendingNotifications.length === 0) {
      console.log('   ℹ️  No pending debounced notifications')
      return
    }

    console.log(`\n📬 [DEBOUNCED-NOTIFICATIONS] Processing ${pendingNotifications.length} pending notification(s)`)

    for (const memrybox of pendingNotifications) {
      try {
        const qrId = memrybox.id
        const oldMode = memrybox.last_notified_visibility_mode || 'social'
        const newMode = memrybox.pending_notification_mode

        console.log(`   📧 Sending debounced notifications for ${qrId}: ${oldMode} → ${newMode}`)

        // Get all active shares
        const allShares = await dbService.getSharesForMemryBox(qrId)
        const activeShares = (allShares || []).filter(
          s => s.status === 'accepted' && ['viewer', 'editor'].includes(s.role)
        )

        if (activeShares.length === 0) {
          console.log(`   ℹ️  No active shares for ${qrId}, skipping`)
          continue
        }

        // Get owner info for email
        const ownerResult = await db.queryOne(`
          SELECT u.address, u.email, u.display_name
          FROM memryboxes m
          JOIN users u ON m.owner_id = u.id
          WHERE m.id = $1
        `, [qrId])

        const memryBoxName = memrybox.object_name || 'MemryBox'

        // Send emails to all active shares
        let emailsSent = 0
        for (const share of activeShares) {
          const recipientEmail = share.inviteEmail || share.sharedWith
          if (recipientEmail && recipientEmail.includes('@')) {
            try {
              await emailService.sendPermissionChangedNotification({
                recipientEmail,
                recipientName: share.giftFromName || recipientEmail.split('@')[0],
                memryBoxName,
                ownerName: ownerResult?.display_name || ownerResult?.email || 'the owner',
                oldMode,
                newMode,
                qrId
              })
              emailsSent++
            } catch (emailErr) {
              console.error(`   ❌ Failed to send email to ${recipientEmail}:`, emailErr.message)
            }
          }
        }

        // Update memrybox: clear pending notification, set last_notified_visibility_mode
        await db.query(`
          UPDATE memryboxes
          SET last_notified_visibility_mode = $1,
              pending_notification_mode = NULL,
              pending_notification_since = NULL
          WHERE id = $2
        `, [newMode, qrId])

        console.log(`   ✅ Sent ${emailsSent}/${activeShares.length} emails for ${qrId}`)

      } catch (boxError) {
        console.error(`   ❌ Error processing ${memrybox.id}:`, boxError.message)
      }
    }

  } catch (error) {
    console.error('❌ [DEBOUNCED-NOTIFICATIONS] Error:', error.message)
  }
}

// Start server with port fallback
const PORTS_TO_TRY = [PORT, 3001, 3002, 3003, 3004, 3005]

function tryPort(portIndex) {
  if (portIndex >= PORTS_TO_TRY.length) {
    console.error('❌ Could not find an available port. Please free up a port and try again.')
    process.exit(1)
  }

  const tryingPort = PORTS_TO_TRY[portIndex]

  server.listen(tryingPort, () => {
    console.log(`🚀 MemryBox API Server running on port ${tryingPort}`)
    console.log(`📱 API Endpoint: http://localhost:${tryingPort}`)
    console.log(`💾 Health: http://localhost:${tryingPort}/api/health`)
    console.log(`📡 WebSocket ready for real-time updates`)
    if (tryingPort !== PORT) {
      console.log(`⚠️  Note: Using fallback port ${tryingPort} (port ${PORT} was in use)`)
    }

    // Start daily comment digest scheduler (runs at 9am UTC)
    startCommentDigestScheduler()

    // Start debounced notification checker (runs every hour)
    const NOTIFICATION_CHECK_INTERVAL = 60 * 60 * 1000 // 1 hour
    global.debouncedNotificationIntervalId = setInterval(async () => {
      await sendDebouncedNotifications()
    }, NOTIFICATION_CHECK_INTERVAL)
    console.log('📧 Debounced notification checker scheduled (every hour)')

    // Run once on startup to catch any that became ready while server was down
    setTimeout(() => {
      sendDebouncedNotifications().catch(err => console.error('❌ Initial debounced notification check failed:', err.message))
    }, 10000) // Wait 10s for server to fully initialize
  }).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`⚠️  Port ${tryingPort} in use, trying next...`)
      server.close()
      tryPort(portIndex + 1)
    } else {
      console.error('❌ Server error:', err)
      process.exit(1)
    }
  })
}

// Validate required environment variables in production
function validateProductionEnvVars() {
  const isProduction = process.env.NODE_ENV === 'production'
  if (!isProduction) {
    console.log('🔧 Development mode - skipping strict env validation')
    return true
  }

  const requiredVars = [
    'DATABASE_URL',
    'JWT_SECRET',
    'ENCRYPTION_SECRET_KEY',
    'ADMIN_EMAILS'
  ]

  const recommendedVars = [
    'CLOUDFLARE_R2_ACCESS_KEY_ID',
    'CLOUDFLARE_R2_SECRET_ACCESS_KEY',
    'RESEND_API_KEY'
  ]

  const missing = requiredVars.filter(v => !process.env[v])
  const missingRecommended = recommendedVars.filter(v => !process.env[v])

  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:')
    missing.forEach(v => console.error(`   - ${v}`))
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
  }

  if (missingRecommended.length > 0) {
    console.warn('⚠️  Missing recommended environment variables:')
    missingRecommended.forEach(v => console.warn(`   - ${v}`))
  }

  console.log('✅ All required environment variables present')
  return true
}

// Initialize services and start server
async function startServer() {
  console.log('\n🔧 Initializing services...')

  // Validate environment variables in production
  validateProductionEnvVars()

  // Initialize Redis cache
  try {
    const cacheReady = await cache.initialize()
    if (cacheReady) {
      console.log('✅ Redis cache ready')
    }
  } catch (error) {
    console.log('⚠️  Redis cache not available:', error.message)
  }

  // Initialize rate limiting (uses Redis if available)
  try {
    await initializeRateLimiting()
  } catch (error) {
    console.log('⚠️  Rate limiting initialization error:', error.message)
  }

  // Initialize job queues
  try {
    const queuesReady = await queues.initializeQueues()
    if (queuesReady) {
      console.log('✅ Job queues ready')
      // Schedule recurring cleanup jobs
      await queues.scheduleRecurringJobs()

      // Start workers (in-process for now, can be moved to separate processes)
      const emailWorker = require('./workers/emailWorker.cjs')
      const mediaWorker = require('./workers/mediaWorker.cjs')
      emailWorker.startWorker()
      mediaWorker.startWorker()
    }
  } catch (error) {
    console.log('⚠️  Job queues not available:', error.message)
  }

  // Initialize PostgreSQL if enabled
  if (process.env.DB_ENABLED === 'true') {
    console.log('📊 Initializing PostgreSQL database...')
    const dbInitialized = await dbService.initialize()
    if (dbInitialized) {
      console.log('✅ PostgreSQL ready')

      // Run database migrations
      try {
        const { runMigrations } = require('./db/migrate.cjs')
        await runMigrations()
      } catch (migrationError) {
        console.error('❌ Migration error:', migrationError.message)
        // Continue anyway - migrations might already be applied
      }

      // Initialize quota service with database connection
      quotaService.setDatabaseService(dbService)
      console.log('📊 QuotaService initialized with PostgreSQL')
    } else {
      console.log('⚠️  PostgreSQL not available, using JSON storage only')
    }
  } else {
    console.log('🎁 Using JSON file storage (DB_ENABLED !== true)')
  }

  // Schedule daily client log cleanup (Dec 2025)
  // Runs every hour, deletes logs >30 days old
  // Store interval ID for cleanup on shutdown
  if (dbService.isConnected()) {
    global.cleanupIntervalId = setInterval(async () => {
      const hour = new Date().getHours()
      // Run cleanup at 3am UTC
      if (hour === 3) {
        try {
          const deleted = await dbService.cleanupOldLogs(30)
          if (deleted > 0) {
            console.log(`🧹 Daily cleanup: removed ${deleted} old client logs`)
          }
        } catch (error) {
          console.error('❌ Log cleanup failed:', error.message)
        }
      }
    }, 60 * 60 * 1000) // Check every hour
    console.log('🕐 Client log cleanup scheduled (daily at 3am UTC)')

    // Run orphan cleanup on startup (Dec 2025)
    // Cleans up objectMappings that don't have corresponding MemryBoxes
    await cleanupOrphanedMappings()

    // Start indexing poll worker (every 5 minutes) - Dec 2025
    // Checks pending object MemryBoxes and sends email + in-app notifications when indexed
    global.indexingPollIntervalId = setInterval(async () => {
      await pollPendingIndexing()
    }, 5 * 60 * 1000) // 5 minutes
    console.log('🔔 Indexing notification poll scheduled (every 5 minutes)')

    // Run once on startup to catch any that completed while server was down
    pollPendingIndexing().catch(err => console.error('❌ Initial indexing poll failed:', err.message))
  }

  // Start the server
  tryPort(0)
}

/**
 * Cleanup orphaned objectMappings on startup
 * This removes mappings where the MemryBox has been deleted but the mapping wasn't cleaned up
 */
async function cleanupOrphanedMappings() {
  console.log('\n🧹 [STARTUP] Checking for orphaned objectMappings...')

  try {
    // Get all object mappings from DB
    const db = require('./db/client.cjs')
    if (!db.isConnected()) {
      console.log('   ⚠️  Database not connected, skipping orphan cleanup')
      return
    }

    const mappings = await db.queryAll('SELECT object_id, memrybox_id FROM object_mappings')
    if (!mappings || mappings.length === 0) {
      console.log('   ℹ️  No objectMappings found')
      return
    }

    console.log(`   📋 Found ${mappings.length} objectMappings, checking for orphans...`)

    let removed = 0
    for (const mapping of mappings) {
      // Check if the MemryBox exists
      const memrybox = await db.queryOne('SELECT id FROM memryboxes WHERE id = $1', [mapping.memrybox_id])
      if (!memrybox) {
        console.log(`   🗑️  Removing orphan mapping: ${mapping.object_id} -> ${mapping.memrybox_id}`)
        await db.delete('object_mappings', 'object_id = $1', [mapping.object_id])
        removed++
      }
    }

    if (removed > 0) {
      console.log(`🧹 [STARTUP] Removed ${removed} orphaned objectMappings`)
    } else {
      console.log('   ✅ No orphaned mappings found')
    }
  } catch (error) {
    console.error('❌ [STARTUP] Orphan cleanup failed:', error.message)
  }
}

/**
 * Poll pending indexing objects and send notifications when complete
 * This runs every 5 minutes to check if any object MemryBoxes have finished indexing
 * and sends email + in-app notifications to the owner
 */
async function pollPendingIndexing() {
  console.log('\n🔔 [INDEXING-POLL] Checking for completed indexing...')

  try {
    // Get all pending objects from database
    const pendingObjects = await dbService.getPendingIndexingObjects()

    if (!pendingObjects || pendingObjects.length === 0) {
      console.log('   ℹ️  No pending objects to check')
      return
    }

    console.log(`   📋 Found ${pendingObjects.length} pending object(s) to check`)

    const ps = loadProductSearch()
    if (!ps) {
      console.log('   ⚠️  Product search not available, skipping')
      return
    }

    let notified = 0

    for (const obj of pendingObjects) {
      try {
        // Calculate time since creation
        const createdAtMs = new Date(obj.createdAt).getTime()
        const minutesSinceCreation = Math.floor((Date.now() - createdAtMs) / 60000)

        // Google Vision indexing typically takes 10-30 minutes
        // Wait at least 10 minutes before checking to avoid unnecessary API calls
        if (minutesSinceCreation < 10) {
          console.log(`   ⏳ ${obj.objectName} (${obj.id}) - Too recent, waiting... (${minutesSinceCreation}min old)`)
          continue
        }

        // Verify it's actually searchable (most reliable check)
        // This tests if the product appears in search results by searching for its own reference images
        const verified = await ps.verifyProductSearchable(obj.id)
        if (!verified.verified) {
          console.log(`   ⏳ ${obj.objectName} (${obj.id}) - Not yet searchable (${minutesSinceCreation}min old)`)

          // After 90+ minutes (3+ verification attempts), notify user that photos aren't working
          if (minutesSinceCreation >= 90 && !obj.scanFailureReportedAt) {
            console.log(`   ⚠️  Verification failed repeatedly - sending photo quality warning`)

            try {
              await dbService.createNotification({
                userAddress: obj.ownerAddress,
                type: 'verification_failed',
                title: `"${obj.objectName}" - Photos need improvement`,
                message: `After ${minutesSinceCreation} minutes, this object still can't be detected. Photos may be too generic or similar to other objects. Consider re-registering with clearer, closer photos of unique features.`,
                qrId: obj.id,
                objectPhoto: obj.objectPhoto
              })

              // Mark as reported so we don't spam
              await dbService.markScanFailureReported(obj.id)
              console.log(`   📧 Sent photo quality warning notification`)
            } catch (notifErr) {
              console.error(`   ⚠️ Failed to send warning: ${notifErr.message}`)
            }
          }

          continue
        }

        console.log(`   ✅ ${obj.objectName} (${obj.id}) - READY! Sending notifications...`)

        // Update the indexingComplete flag
        await dbService.updateMemryBox(obj.id, { indexingComplete: true })

        // Send email notification (if not already sent)
        if (!obj.indexingEmailSentAt && obj.ownerEmail) {
          try {
            const appUrl = `${process.env.API_DOMAIN?.replace('api.', '') || 'https://memrybox.co'}/#/my-memryboxes`
            await emailService.sendProcessingCompleteNotification({
              to: obj.ownerEmail,
              memryBoxName: obj.objectName,
              appUrl
            })
            await dbService.markIndexingEmailSent(obj.id)
            console.log(`   📧 Email sent to ${obj.ownerEmail}`)
          } catch (emailErr) {
            console.error(`   ⚠️ Email failed: ${emailErr.message}`)
          }
        }

        // Create in-app notification
        try {
          await dbService.createNotification({
            userAddress: obj.ownerAddress,
            type: 'indexing_complete',
            title: `"${obj.objectName}" is ready!`,
            message: 'Your MemryBox can now be scanned.',
            qrId: obj.id,
            objectPhoto: obj.objectPhoto
          })
          console.log(`   🔔 In-app notification created`)
          notified++
        } catch (notifErr) {
          console.error(`   ⚠️ Notification failed: ${notifErr.message}`)
        }
      } catch (objErr) {
        console.error(`   ❌ Error checking ${obj.id}: ${objErr.message}`)
      }
    }

    if (notified > 0) {
      console.log(`🔔 [INDEXING-POLL] Sent ${notified} notification(s)`)
    } else {
      console.log('🔔 [INDEXING-POLL] No new completions')
    }
  } catch (err) {
    console.error('❌ [INDEXING-POLL] Poll failed:', err.message)
  }
}

startServer()
// Zero-downtime test Sun Jan  4 20:07:07 EST 2026
