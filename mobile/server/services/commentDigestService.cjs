/**
 * Comment Digest Service
 * Handles daily email digests for new comments on MemryBoxes
 */

const pool = require('../db/client.cjs');
const emailService = require('./emailService.cjs');

const APP_URL = process.env.APP_URL || 'https://memrybox.co';

/**
 * Get all users who need a comment digest
 * Returns users with:
 * - comment_notifications_enabled = true
 * - have an email address
 * - own at least one MemryBox with new comments since last digest
 */
async function getUsersNeedingDigest() {
  const query = `
    SELECT DISTINCT
      u.id as user_id,
      u.email,
      u.display_name,
      u.last_comment_digest_at
    FROM users u
    INNER JOIN memryboxes mb ON mb.owner_id = u.id
    INNER JOIN memories m ON m.qr_id = mb.id
    INNER JOIN comments c ON c.memory_id = m.id
    WHERE u.email IS NOT NULL
      AND u.email != ''
      AND (u.comment_notifications_enabled IS NULL OR u.comment_notifications_enabled = TRUE)
      AND c.created_at > COALESCE(u.last_comment_digest_at, NOW() - INTERVAL '1 day')
      AND c.commenter_id != u.id  -- Don't notify for own comments
    ORDER BY u.id
  `;

  const result = await pool.query(query);
  return result.rows;
}

/**
 * Get comment digest data for a specific user
 * Groups comments by MemryBox with preview comments
 */
async function getDigestForUser(userId, sinceDate) {
  const query = `
    SELECT
      mb.id as memrybox_id,
      COALESCE(mb.user_object_name, mb.object_name, 'Unnamed MemryBox') as memrybox_name,
      mb.object_photo,
      c.id as comment_id,
      c.comment_type,
      c.text_content,
      c.created_at as comment_created_at,
      commenter.display_name as commenter_name,
      commenter.email as commenter_email
    FROM comments c
    INNER JOIN memories m ON m.id = c.memory_id
    INNER JOIN memryboxes mb ON mb.id = m.qr_id
    INNER JOIN users commenter ON commenter.id = c.commenter_id
    WHERE mb.owner_id = $1
      AND c.created_at > $2
      AND c.commenter_id != $1  -- Exclude own comments
    ORDER BY mb.id, c.created_at DESC
  `;

  const result = await pool.query(query, [userId, sinceDate]);

  // Group by MemryBox
  const memryBoxMap = new Map();

  for (const row of result.rows) {
    if (!memryBoxMap.has(row.memrybox_id)) {
      memryBoxMap.set(row.memrybox_id, {
        id: row.memrybox_id,
        name: row.memrybox_name,
        objectPhoto: row.object_photo,
        comments: []
      });
    }

    memryBoxMap.get(row.memrybox_id).comments.push({
      id: row.comment_id,
      type: row.comment_type,
      text: row.text_content || '',
      commenterName: row.commenter_name || row.commenter_email?.split('@')[0] || 'Someone',
      createdAt: row.comment_created_at
    });
  }

  // Transform to digest format
  const digests = [];
  for (const [id, mb] of memryBoxMap) {
    digests.push({
      name: mb.name,
      objectPhoto: mb.objectPhoto,
      totalComments: mb.comments.length,
      previewComments: mb.comments.slice(0, 2).map(c => ({
        commenterName: c.commenterName,
        text: c.text,
        isVoice: c.type === 'voice'
      })),
      viewUrl: `${APP_URL}/#/gallery/${id}`
    });
  }

  return digests;
}

/**
 * Update user's last digest timestamp
 */
async function updateLastDigestTime(userId) {
  await pool.query(
    'UPDATE users SET last_comment_digest_at = NOW() WHERE id = $1',
    [userId]
  );
}

/**
 * Send comment digests to all users who need them
 * Returns summary of emails sent
 */
async function sendAllDigests() {
  console.log('\n📧 Starting comment digest job...');

  const users = await getUsersNeedingDigest();
  console.log(`   Found ${users.length} users with new comments`);

  if (users.length === 0) {
    return { sent: 0, failed: 0, skipped: 0 };
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const user of users) {
    try {
      const sinceDate = user.last_comment_digest_at || new Date(Date.now() - 24 * 60 * 60 * 1000);
      const digests = await getDigestForUser(user.user_id, sinceDate);

      if (digests.length === 0) {
        skipped++;
        continue;
      }

      const result = await emailService.sendCommentDigest({
        to: user.email,
        recipientName: user.display_name || user.email.split('@')[0],
        memryBoxDigests: digests
      });

      if (result.success) {
        await updateLastDigestTime(user.user_id);
        sent++;
      } else {
        console.error(`   Failed to send digest to ${user.email}: ${result.error}`);
        failed++;
      }
    } catch (error) {
      console.error(`   Error processing digest for user ${user.user_id}:`, error.message);
      failed++;
    }
  }

  console.log(`📧 Comment digest job complete: ${sent} sent, ${failed} failed, ${skipped} skipped`);

  return { sent, failed, skipped };
}

/**
 * Send digest to a single user (for testing)
 */
async function sendDigestToUser(userId) {
  const userResult = await pool.query(
    'SELECT id, email, display_name, last_comment_digest_at FROM users WHERE id = $1',
    [userId]
  );

  if (userResult.rows.length === 0) {
    throw new Error('User not found');
  }

  const user = userResult.rows[0];
  if (!user.email) {
    throw new Error('User has no email address');
  }

  const sinceDate = user.last_comment_digest_at || new Date(Date.now() - 24 * 60 * 60 * 1000);
  const digests = await getDigestForUser(userId, sinceDate);

  if (digests.length === 0) {
    return { success: true, message: 'No new comments to send' };
  }

  const result = await emailService.sendCommentDigest({
    to: user.email,
    recipientName: user.display_name || user.email.split('@')[0],
    memryBoxDigests: digests
  });

  if (result.success) {
    await updateLastDigestTime(userId);
  }

  return result;
}

module.exports = {
  getUsersNeedingDigest,
  getDigestForUser,
  sendAllDigests,
  sendDigestToUser
};
