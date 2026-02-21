/**
 * Media Worker
 *
 * Processes media jobs from the queue.
 * Handles thumbnail generation, video transcoding, and image optimization.
 *
 * This worker can be run as a separate process:
 *   node workers/mediaWorker.cjs
 *
 * Or imported and started within the main server.
 */

const { Worker } = require('bullmq');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');

// Get Redis connection config
const getRedisConnection = () => {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;

  const url = new URL(redisUrl);
  return {
    host: url.hostname,
    port: parseInt(url.port) || 6379,
    password: url.password || undefined,
    username: url.username || undefined,
    tls: url.protocol === 'rediss:' ? {} : undefined,
  };
};

// Storage service (lazy loaded)
let storageService = null;

function getStorageService() {
  if (!storageService) {
    try {
      storageService = require('../services/memryboxStorage.cjs');
    } catch (error) {
      console.error('❌ Failed to load storage service:', error.message);
      throw error;
    }
  }
  return storageService;
}

/**
 * Process media jobs
 */
async function processMediaJob(job) {
  const { type, memoryId, qrId, userId } = job.data;

  console.log(`🎬 Processing media job: ${job.name} for memory ${memoryId}`);

  switch (type) {
    case 'thumbnail':
      return await processThumbnailJob(job.data, job);

    case 'transcode':
      return await processTranscodeJob(job.data, job);

    case 'optimize':
      return await processOptimizeJob(job.data, job);

    case 'extract-metadata':
      return await processMetadataJob(job.data, job);

    default:
      throw new Error(`Unknown media job type: ${type}`);
  }
}

/**
 * Generate thumbnail for image/video
 */
async function processThumbnailJob(data, job) {
  const { memoryId, qrId, userId, mimeType, storageId } = data;

  // Check if sharp is available for image processing
  let sharp;
  try {
    sharp = require('sharp');
  } catch (error) {
    console.log('⚠️ Sharp not available - skipping thumbnail generation');
    return { skipped: true, reason: 'sharp not installed' };
  }

  const storage = getStorageService();

  // Download the original file
  const originalData = await storage.readBlob(storageId);
  if (!originalData || !originalData.data) {
    throw new Error(`Failed to read original file: ${storageId}`);
  }

  const buffer = Buffer.isBuffer(originalData.data) ? originalData.data : originalData;

  // Generate thumbnail based on mime type
  let thumbnailBuffer;

  if (mimeType.startsWith('image/')) {
    // Image thumbnail
    thumbnailBuffer = await sharp(buffer)
      .resize(300, 300, {
        fit: 'cover',
        position: 'center',
      })
      .jpeg({ quality: 80 })
      .toBuffer();
  } else if (mimeType.startsWith('video/')) {
    // For video thumbnails, we'd need ffmpeg
    // For now, skip video thumbnails in this worker
    console.log('⚠️ Video thumbnail generation requires ffmpeg');
    return { skipped: true, reason: 'video thumbnails require ffmpeg' };
  } else {
    return { skipped: true, reason: `unsupported mime type: ${mimeType}` };
  }

  // Store the thumbnail
  const thumbnailId = `thumb_${memoryId}_${Date.now()}`;
  await storage.storeBlob(thumbnailId, thumbnailBuffer, 'image/jpeg');

  // Update job progress
  await job.updateProgress(100);

  return {
    success: true,
    thumbnailId,
    size: thumbnailBuffer.length,
  };
}

/**
 * Transcode video to web-friendly format
 */
async function processTranscodeJob(data, job) {
  const { memoryId, storageId, targetFormat = 'mp4' } = data;

  // Video transcoding requires ffmpeg
  // This is a placeholder for future implementation
  console.log(`⚠️ Video transcoding for ${memoryId} - ffmpeg integration needed`);

  // In production, you would:
  // 1. Download the original video
  // 2. Use fluent-ffmpeg to transcode
  // 3. Upload the transcoded version
  // 4. Update the memory record with the new storage ID

  return {
    skipped: true,
    reason: 'ffmpeg integration not yet implemented',
    memoryId,
    targetFormat,
  };
}

/**
 * Optimize image (compression, format conversion)
 */
async function processOptimizeJob(data, job) {
  const { memoryId, storageId, mimeType, targetQuality = 85 } = data;

  let sharp;
  try {
    sharp = require('sharp');
  } catch (error) {
    console.log('⚠️ Sharp not available - skipping optimization');
    return { skipped: true, reason: 'sharp not installed' };
  }

  if (!mimeType.startsWith('image/')) {
    return { skipped: true, reason: 'not an image' };
  }

  const storage = getStorageService();

  // Download original
  const originalData = await storage.readBlob(storageId);
  if (!originalData || !originalData.data) {
    throw new Error(`Failed to read original file: ${storageId}`);
  }

  const buffer = Buffer.isBuffer(originalData.data) ? originalData.data : originalData;
  const originalSize = buffer.length;

  // Optimize
  const optimizedBuffer = await sharp(buffer)
    .jpeg({ quality: targetQuality, progressive: true })
    .toBuffer();

  const optimizedSize = optimizedBuffer.length;

  // Only save if we achieved meaningful compression (>10%)
  if (optimizedSize < originalSize * 0.9) {
    const optimizedId = `opt_${memoryId}_${Date.now()}`;
    await storage.storeBlob(optimizedId, optimizedBuffer, 'image/jpeg');

    return {
      success: true,
      optimizedId,
      originalSize,
      optimizedSize,
      savings: Math.round((1 - optimizedSize / originalSize) * 100) + '%',
    };
  }

  return {
    skipped: true,
    reason: 'optimization did not achieve significant savings',
    originalSize,
    optimizedSize,
  };
}

/**
 * Extract metadata from media file
 */
async function processMetadataJob(data, job) {
  const { memoryId, storageId, mimeType } = data;

  let sharp;
  try {
    sharp = require('sharp');
  } catch (error) {
    return { skipped: true, reason: 'sharp not installed' };
  }

  if (!mimeType.startsWith('image/')) {
    return { skipped: true, reason: 'metadata extraction only for images' };
  }

  const storage = getStorageService();

  // Download original
  const originalData = await storage.readBlob(storageId);
  if (!originalData || !originalData.data) {
    throw new Error(`Failed to read file: ${storageId}`);
  }

  const buffer = Buffer.isBuffer(originalData.data) ? originalData.data : originalData;

  // Extract metadata
  const metadata = await sharp(buffer).metadata();

  return {
    success: true,
    memoryId,
    metadata: {
      format: metadata.format,
      width: metadata.width,
      height: metadata.height,
      space: metadata.space,
      channels: metadata.channels,
      depth: metadata.depth,
      density: metadata.density,
      hasAlpha: metadata.hasAlpha,
      orientation: metadata.orientation,
    },
  };
}

// ============================================
// Worker Setup
// ============================================

let worker = null;

/**
 * Start the media worker
 */
function startWorker() {
  const connection = getRedisConnection();
  if (!connection) {
    console.log('⚠️ Cannot start media worker - no Redis connection');
    return null;
  }

  worker = new Worker('media', processMediaJob, {
    connection,
    concurrency: 2, // Media processing is CPU intensive
    limiter: {
      max: 5,
      duration: 60000, // Max 5 jobs per minute
    },
  });

  worker.on('completed', (job, result) => {
    console.log(`✅ Media job completed: ${job.name}`, result?.success ? '- success' : '- skipped');
  });

  worker.on('failed', (job, error) => {
    console.error(`❌ Media job failed: ${job?.name}`, error.message);
  });

  worker.on('progress', (job, progress) => {
    console.log(`📊 Media job progress: ${job.name} - ${progress}%`);
  });

  worker.on('error', (error) => {
    console.error('❌ Media worker error:', error.message);
  });

  console.log('🎬 Media worker started');
  return worker;
}

/**
 * Stop the media worker
 */
async function stopWorker() {
  if (worker) {
    await worker.close();
    worker = null;
    console.log('🎬 Media worker stopped');
  }
}

// ============================================
// Standalone Mode
// ============================================

// Run as standalone worker if executed directly
if (require.main === module) {
  console.log('🚀 Starting media worker in standalone mode...');

  // Load environment variables
  require('dotenv').config({ path: path.join(__dirname, '../.env') });

  startWorker();

  // Graceful shutdown
  process.on('SIGTERM', async () => {
    console.log('SIGTERM received, shutting down...');
    await stopWorker();
    process.exit(0);
  });

  process.on('SIGINT', async () => {
    console.log('SIGINT received, shutting down...');
    await stopWorker();
    process.exit(0);
  });
}

module.exports = {
  startWorker,
  stopWorker,
  processMediaJob,
};
