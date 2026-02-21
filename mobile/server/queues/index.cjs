/**
 * BullMQ Job Queue Configuration
 *
 * Provides background job processing for async operations.
 * Uses Redis as the message broker.
 *
 * Environment Variables:
 * - REDIS_URL: Redis connection string (required for production)
 * - QUEUE_ENABLED: Set to 'false' to disable (default: true if REDIS_URL set)
 *
 * Queues:
 * - email: Email delivery (invites, notifications)
 * - media: Thumbnail generation, video processing
 * - vision: Vision API status polling
 * - cleanup: Expired unlock cleanup, orphaned file removal
 *
 * Usage:
 *   const { emailQueue, addEmailJob } = require('./queues/index.cjs');
 *   await addEmailJob({ type: 'invite', to: 'user@example.com', ... });
 */

const { Queue, QueueEvents } = require('bullmq');

// Redis connection configuration
const getRedisConnection = () => {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  // Parse Redis URL
  const url = new URL(redisUrl);
  return {
    host: url.hostname,
    port: parseInt(url.port) || 6379,
    password: url.password || undefined,
    username: url.username || undefined,
    tls: url.protocol === 'rediss:' ? {} : undefined,
  };
};

// Queue configuration
const defaultJobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 1000,
  },
  removeOnComplete: {
    count: 100,
    age: 24 * 3600, // 24 hours
  },
  removeOnFail: {
    count: 500,
    age: 7 * 24 * 3600, // 7 days
  },
};

// Queue instances
let emailQueue = null;
let mediaQueue = null;
let visionQueue = null;
let cleanupQueue = null;
let queueEvents = {};
let initialized = false;

/**
 * Initialize all queues
 * @returns {Promise<boolean>} - Whether queues were initialized
 */
async function initializeQueues() {
  if (initialized) return true;

  if (process.env.QUEUE_ENABLED === 'false') {
    console.log('⚠️ Job queues disabled (QUEUE_ENABLED=false)');
    return false;
  }

  const connection = getRedisConnection();
  if (!connection) {
    console.log('⚠️ REDIS_URL not set - job queues disabled');
    return false;
  }

  try {
    // Create queues
    emailQueue = new Queue('email', {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        priority: 1, // High priority
      },
    });

    mediaQueue = new Queue('media', {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 2, // Media processing failures are often permanent
      },
    });

    visionQueue = new Queue('vision', {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 5, // Vision API can be flaky
        backoff: {
          type: 'exponential',
          delay: 5000, // Start with 5s delay
        },
      },
    });

    cleanupQueue = new Queue('cleanup', {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        priority: 10, // Low priority
      },
    });

    // Create queue event listeners
    queueEvents = {
      email: new QueueEvents('email', { connection }),
      media: new QueueEvents('media', { connection }),
      vision: new QueueEvents('vision', { connection }),
      cleanup: new QueueEvents('cleanup', { connection }),
    };

    // Log queue status
    console.log('✅ Job queues initialized');
    initialized = true;
    return true;
  } catch (error) {
    console.error('❌ Failed to initialize queues:', error.message);
    return false;
  }
}

// ============================================
// Email Queue Jobs
// ============================================

/**
 * Add an email job to the queue
 * @param {Object} data - Email job data
 * @param {string} data.type - Email type (invite, notification, gift-reveal)
 * @param {string} data.to - Recipient email
 * @param {Object} data.payload - Email-specific data
 * @param {Object} [options] - Job options
 */
async function addEmailJob(data, options = {}) {
  if (!emailQueue) {
    console.log('⚠️ Email queue not available - processing synchronously');
    return { queued: false, data };
  }

  const job = await emailQueue.add(`email:${data.type}`, data, {
    ...options,
    jobId: `email:${data.type}:${data.to}:${Date.now()}`,
  });

  return { queued: true, jobId: job.id };
}

/**
 * Email job types
 */
const EmailJobTypes = {
  INVITE: 'invite',
  SHARE_NOTIFICATION: 'share-notification',
  GIFT_REVEAL: 'gift-reveal',
  MEMORY_ADDED: 'memory-added',
  UNLOCK_EXPIRING: 'unlock-expiring',
};

// ============================================
// Media Queue Jobs
// ============================================

/**
 * Add a media processing job to the queue
 * @param {Object} data - Media job data
 * @param {string} data.type - Job type (thumbnail, transcode, optimize)
 * @param {string} data.memoryId - Memory ID
 * @param {string} data.qrId - MemryBox ID
 * @param {string} data.userId - User ID
 * @param {Object} [options] - Job options
 */
async function addMediaJob(data, options = {}) {
  if (!mediaQueue) {
    console.log('⚠️ Media queue not available - skipping job');
    return { queued: false, data };
  }

  const job = await mediaQueue.add(`media:${data.type}`, data, {
    ...options,
    jobId: `media:${data.type}:${data.memoryId}:${Date.now()}`,
  });

  return { queued: true, jobId: job.id };
}

/**
 * Media job types
 */
const MediaJobTypes = {
  THUMBNAIL: 'thumbnail',
  TRANSCODE: 'transcode',
  OPTIMIZE: 'optimize',
  EXTRACT_METADATA: 'extract-metadata',
};

// ============================================
// Vision Queue Jobs
// ============================================

/**
 * Add a Vision API polling job to the queue
 * @param {Object} data - Vision job data
 * @param {string} data.type - Job type (poll-status, reindex)
 * @param {string} data.objectId - Object ID
 * @param {string} data.qrId - MemryBox ID
 * @param {Object} [options] - Job options
 */
async function addVisionJob(data, options = {}) {
  if (!visionQueue) {
    console.log('⚠️ Vision queue not available - skipping job');
    return { queued: false, data };
  }

  const job = await visionQueue.add(`vision:${data.type}`, data, {
    ...options,
    jobId: `vision:${data.type}:${data.objectId}:${Date.now()}`,
  });

  return { queued: true, jobId: job.id };
}

/**
 * Vision job types
 */
const VisionJobTypes = {
  POLL_STATUS: 'poll-status',
  REINDEX: 'reindex',
  DELETE_PRODUCT: 'delete-product',
};

// ============================================
// Cleanup Queue Jobs
// ============================================

/**
 * Add a cleanup job to the queue
 * @param {Object} data - Cleanup job data
 * @param {string} data.type - Job type (expired-unlocks, orphaned-files, old-logs)
 * @param {Object} [options] - Job options
 */
async function addCleanupJob(data, options = {}) {
  if (!cleanupQueue) {
    console.log('⚠️ Cleanup queue not available - skipping job');
    return { queued: false, data };
  }

  const job = await cleanupQueue.add(`cleanup:${data.type}`, data, {
    ...options,
    jobId: `cleanup:${data.type}:${Date.now()}`,
  });

  return { queued: true, jobId: job.id };
}

/**
 * Cleanup job types
 */
const CleanupJobTypes = {
  EXPIRED_UNLOCKS: 'expired-unlocks',
  ORPHANED_FILES: 'orphaned-files',
  OLD_LOGS: 'old-logs',
  STALE_CACHE: 'stale-cache',
};

/**
 * Schedule recurring cleanup jobs
 */
async function scheduleRecurringJobs() {
  if (!cleanupQueue) return;

  // Clean up expired unlocks every hour
  await cleanupQueue.add(
    'cleanup:expired-unlocks',
    { type: 'expired-unlocks' },
    {
      repeat: {
        pattern: '0 * * * *', // Every hour
      },
      jobId: 'recurring:expired-unlocks',
    }
  );

  // Clean up orphaned files daily
  await cleanupQueue.add(
    'cleanup:orphaned-files',
    { type: 'orphaned-files' },
    {
      repeat: {
        pattern: '0 3 * * *', // 3 AM daily
      },
      jobId: 'recurring:orphaned-files',
    }
  );

  // Clean up old logs weekly
  await cleanupQueue.add(
    'cleanup:old-logs',
    { type: 'old-logs' },
    {
      repeat: {
        pattern: '0 4 * * 0', // 4 AM every Sunday
      },
      jobId: 'recurring:old-logs',
    }
  );

  console.log('📅 Scheduled recurring cleanup jobs');
}

// ============================================
// Queue Statistics & Management
// ============================================

/**
 * Get queue statistics
 * @returns {Promise<Object>} - Queue stats
 */
async function getQueueStats() {
  if (!initialized) {
    return { initialized: false };
  }

  const stats = {};

  for (const [name, queue] of Object.entries({ email: emailQueue, media: mediaQueue, vision: visionQueue, cleanup: cleanupQueue })) {
    if (!queue) continue;

    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
    ]);

    stats[name] = { waiting, active, completed, failed, delayed };
  }

  return { initialized: true, queues: stats };
}

/**
 * Pause all queues
 */
async function pauseAll() {
  const queues = [emailQueue, mediaQueue, visionQueue, cleanupQueue].filter(Boolean);
  await Promise.all(queues.map(q => q.pause()));
  console.log('⏸️ All queues paused');
}

/**
 * Resume all queues
 */
async function resumeAll() {
  const queues = [emailQueue, mediaQueue, visionQueue, cleanupQueue].filter(Boolean);
  await Promise.all(queues.map(q => q.resume()));
  console.log('▶️ All queues resumed');
}

/**
 * Close all queue connections
 */
async function closeQueues() {
  console.log('🎁 Closing queue connections...');

  // Close queue events first
  for (const events of Object.values(queueEvents)) {
    if (events) await events.close();
  }

  // Close queues
  const queues = [emailQueue, mediaQueue, visionQueue, cleanupQueue].filter(Boolean);
  await Promise.all(queues.map(q => q.close()));

  initialized = false;
  console.log('✅ Queue connections closed');
}

// ============================================
// Exports
// ============================================

module.exports = {
  // Initialization
  initializeQueues,
  closeQueues,
  scheduleRecurringJobs,

  // Queue instances (for workers)
  get emailQueue() { return emailQueue; },
  get mediaQueue() { return mediaQueue; },
  get visionQueue() { return visionQueue; },
  get cleanupQueue() { return cleanupQueue; },

  // Job helpers
  addEmailJob,
  addMediaJob,
  addVisionJob,
  addCleanupJob,

  // Job type constants
  EmailJobTypes,
  MediaJobTypes,
  VisionJobTypes,
  CleanupJobTypes,

  // Management
  getQueueStats,
  pauseAll,
  resumeAll,
};
