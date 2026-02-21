/**
 * Email Worker
 *
 * Processes email jobs from the queue.
 * Handles invite emails, share notifications, and MemryBox reveals.
 *
 * This worker can be run as a separate process:
 *   node workers/emailWorker.cjs
 *
 * Or imported and started within the main server.
 */

const { Worker } = require('bullmq');
const path = require('path');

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

// Email service (lazy loaded)
let emailService = null;

function getEmailService() {
  if (!emailService) {
    try {
      emailService = require('../services/emailService.cjs');
    } catch (error) {
      console.error('❌ Failed to load email service:', error.message);
      throw error;
    }
  }
  return emailService;
}

/**
 * Process email jobs
 */
async function processEmailJob(job) {
  const { type, to, payload } = job.data;

  console.log(`📧 Processing email job: ${job.name} to ${to}`);

  const service = getEmailService();

  switch (type) {
    case 'invite':
      return await processInviteEmail(service, to, payload);

    case 'share-notification':
      return await processShareNotification(service, to, payload);

    case 'gift-reveal':
      return await processGiftReveal(service, to, payload);

    case 'memory-added':
      return await processMemoryAdded(service, to, payload);

    case 'unlock-expiring':
      return await processUnlockExpiring(service, to, payload);

    default:
      throw new Error(`Unknown email type: ${type}`);
  }
}

/**
 * Process invite email
 */
async function processInviteEmail(service, to, payload) {
  const { memryboxName, inviterName, accessLevel, inviteUrl, expiresAt } = payload;

  // Use the email service's existing sendInviteEmail function if available
  if (service.sendInviteEmail) {
    const result = await service.sendInviteEmail({
      to,
      memryboxName,
      inviterName,
      accessLevel,
      inviteUrl,
      expiresAt,
    });
    return { sent: true, messageId: result?.id };
  }

  // Fallback to generic send
  if (service.sendEmail) {
    const result = await service.sendEmail({
      to,
      subject: `${inviterName} shared a MemryBox with you`,
      html: generateInviteHtml({ memryboxName, inviterName, accessLevel, inviteUrl, expiresAt }),
    });
    return { sent: true, messageId: result?.id };
  }

  throw new Error('No email sending method available');
}

/**
 * Process share notification
 */
async function processShareNotification(service, to, payload) {
  const { memryboxName, sharerName, action } = payload;

  if (service.sendEmail) {
    const result = await service.sendEmail({
      to,
      subject: `${sharerName} ${action} your MemryBox`,
      html: generateShareNotificationHtml({ memryboxName, sharerName, action }),
    });
    return { sent: true, messageId: result?.id };
  }

  throw new Error('No email sending method available');
}

/**
 * Process MemryBox reveal email
 */
async function processGiftReveal(service, to, payload) {
  const { memryboxName, giftFromName, giftMessage, openUrl } = payload;

  if (service.sendEmail) {
    const result = await service.sendEmail({
      to,
      subject: `${giftFromName} shared a MemryBox with you!`,
      html: generateGiftRevealHtml({ memryboxName, giftFromName, giftMessage, openUrl }),
    });
    return { sent: true, messageId: result?.id };
  }

  throw new Error('No email sending method available');
}

/**
 * Process memory added notification
 */
async function processMemoryAdded(service, to, payload) {
  const { memryboxName, uploaderName, memoryType, viewUrl } = payload;

  if (service.sendEmail) {
    const result = await service.sendEmail({
      to,
      subject: `New memory added to "${memryboxName}"`,
      html: generateMemoryAddedHtml({ memryboxName, uploaderName, memoryType, viewUrl }),
    });
    return { sent: true, messageId: result?.id };
  }

  throw new Error('No email sending method available');
}

/**
 * Process unlock expiring notification
 */
async function processUnlockExpiring(service, to, payload) {
  const { memryboxName, expiresIn, reopenUrl } = payload;

  if (service.sendEmail) {
    const result = await service.sendEmail({
      to,
      subject: `Your access to "${memryboxName}" expires soon`,
      html: generateUnlockExpiringHtml({ memryboxName, expiresIn, reopenUrl }),
    });
    return { sent: true, messageId: result?.id };
  }

  throw new Error('No email sending method available');
}

// ============================================
// Email HTML Templates
// ============================================

function generateInviteHtml({ memryboxName, inviterName, accessLevel, inviteUrl, expiresAt }) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>🎁 You've been invited to a MemryBox!</h2>
      <p><strong>${inviterName}</strong> has shared "${memryboxName}" with you.</p>
      <p style="color: #666;">Scan to discover the memories inside.</p>
      <p>
        <a href="${inviteUrl}" style="display: inline-block; padding: 12px 24px; background: #10b981; color: white; text-decoration: none; border-radius: 6px;">
          Open MemryBox
        </a>
      </p>
      ${expiresAt ? `<p style="color: #666; font-size: 14px;">This invitation expires on ${new Date(expiresAt).toLocaleDateString()}.</p>` : ''}
    </div>
  `;
}

function generateShareNotificationHtml({ memryboxName, sharerName, action }) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>MemryBox Update</h2>
      <p><strong>${sharerName}</strong> ${action} your MemryBox "${memryboxName}".</p>
    </div>
  `;
}

function generateGiftRevealHtml({ memryboxName, giftFromName, giftMessage, openUrl }) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>🎁 A MemryBox is Waiting for You!</h2>
      <p><strong>${giftFromName}</strong> has shared a special MemryBox with you: "${memryboxName}"</p>
      ${giftMessage ? `<blockquote style="border-left: 4px solid #7C3AED; padding-left: 16px; margin: 16px 0; color: #555;">${giftMessage}</blockquote>` : ''}
      <p>
        <a href="${openUrl}" style="display: inline-block; padding: 12px 24px; background: #7C3AED; color: white; text-decoration: none; border-radius: 6px;">
          Open MemryBox
        </a>
      </p>
    </div>
  `;
}

function generateMemoryAddedHtml({ memryboxName, uploaderName, memoryType, viewUrl }) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>New Memory Added!</h2>
      <p><strong>${uploaderName}</strong> added a new ${memoryType} to "${memryboxName}".</p>
      <p>
        <a href="${viewUrl}" style="display: inline-block; padding: 12px 24px; background: #7C3AED; color: white; text-decoration: none; border-radius: 6px;">
          View Memory
        </a>
      </p>
    </div>
  `;
}

function generateUnlockExpiringHtml({ memryboxName, expiresIn, reopenUrl }) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>Access Expiring Soon</h2>
      <p>Your access to "${memryboxName}" will expire in <strong>${expiresIn}</strong>.</p>
      <p>To keep access, you'll need to scan the physical object again.</p>
      ${reopenUrl ? `<p><a href="${reopenUrl}">Learn more</a></p>` : ''}
    </div>
  `;
}

// ============================================
// Worker Setup
// ============================================

let worker = null;

/**
 * Start the email worker
 */
function startWorker() {
  const connection = getRedisConnection();
  if (!connection) {
    console.log('⚠️ Cannot start email worker - no Redis connection');
    return null;
  }

  worker = new Worker('email', processEmailJob, {
    connection,
    concurrency: 5, // Process 5 emails at a time
    limiter: {
      max: 10,
      duration: 1000, // Max 10 emails per second (rate limit for email providers)
    },
  });

  worker.on('completed', (job) => {
    console.log(`✅ Email job completed: ${job.name}`);
  });

  worker.on('failed', (job, error) => {
    console.error(`❌ Email job failed: ${job?.name}`, error.message);
  });

  worker.on('error', (error) => {
    console.error('❌ Email worker error:', error.message);
  });

  console.log('📧 Email worker started');
  return worker;
}

/**
 * Stop the email worker
 */
async function stopWorker() {
  if (worker) {
    await worker.close();
    worker = null;
    console.log('📧 Email worker stopped');
  }
}

// ============================================
// Standalone Mode
// ============================================

// Run as standalone worker if executed directly
if (require.main === module) {
  console.log('🚀 Starting email worker in standalone mode...');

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
  processEmailJob,
};
