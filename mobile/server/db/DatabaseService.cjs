/**
 * Database Service (Single Source of Truth)
 *
 * PostgreSQL-backed data access - NO fallback to JSON.
 * All data lives in PostgreSQL only.
 *
 * Environment Variables:
 * - DATABASE_URL: PostgreSQL connection string (required)
 * - DB_ENABLED: Set to 'true' to enable PostgreSQL (required)
 *
 * Usage:
 *   const db = require('./db/DatabaseService.cjs');
 *   await db.initialize();
 *   const owner = await db.findMemryBoxOwner(qrId);
 */

const dbClient = require('./client.cjs');

// ============================================
// Validation Helpers
// ============================================

/**
 * Throw if database is not connected
 */
function requireDb() {
  if (!dbClient.isConnected()) {
    throw new Error('Database not connected. Set DB_ENABLED=true and DATABASE_URL.');
  }
}

// ============================================
// User Functions
// ============================================

/**
 * Get or create a user by address (userId, wallet address, or email)
 * Returns user object for foreign key relationships
 *
 * IMPORTANT: This function handles user deduplication across auth methods.
 * When a user logs in with Dynamic userId but previously used email as address,
 * we find the old user by email and migrate them to the new userId.
 *
 * @param {string} address - The primary identifier (Dynamic userId, wallet, or email)
 * @param {string} [email] - Optional email for deduplication
 */
async function getOrCreateUser(address, email = null) {
  if (!address) throw new Error('Address is required');
  requireDb();

  // NORMALIZE: Always lowercase to prevent case-sensitivity issues
  address = address.toLowerCase();
  email = email?.toLowerCase() || null;

  // CRITICAL DEBUG: Log full address for user ID tracking

  // Try to find existing user by address
  let user = await dbClient.queryOne(
    'SELECT id, address, email, display_name, preferences FROM users WHERE address = $1',
    [address]
  );


  if (!user && email) {
    // User not found by address - check if they exist by email
    // This handles the case where user previously logged in with email as their address
    // but now has a Dynamic userId
    const userByEmail = await dbClient.queryOne(
      'SELECT id, address, email, display_name, preferences FROM users WHERE LOWER(email) = LOWER($1) OR LOWER(address) = LOWER($1)',
      [email]
    );


    if (userByEmail) {
      // Found user by email - migrate their address to the new identifier
      console.log(`   🔄 DB: Migrating user ${userByEmail.id} from ${userByEmail.address} to ${address}`);
      await dbClient.query(
        'UPDATE users SET address = $1, email = COALESCE(email, $2), last_seen_at = NOW() WHERE id = $3',
        [address, email, userByEmail.id]
      );
      user = { ...userByEmail, address, email: userByEmail.email || email };
    }
  }

  if (!user) {
    // Create new user
    user = await dbClient.insert('users', {
      address,
      email,
      created_at: new Date(),
      last_seen_at: new Date()
    });
    console.log(`   👤 DB: CREATED NEW USER id=${user.id}, address=${address}`);
  } else {
    console.log(`   👤 DB: EXISTING USER FOUND id=${user.id}`);
    // Update last seen and email if not set (fire and forget)
    const updateFields = ['last_seen_at = NOW()'];
    const updateValues = [];
    let paramIndex = 1;

    if (email && !user.email) {
      updateFields.push(`email = $${paramIndex}`);
      updateValues.push(email);
      paramIndex++;
    }

    // Add user.id as the last parameter for WHERE clause
    updateValues.push(user.id);

    dbClient.query(
      `UPDATE users SET ${updateFields.join(', ')} WHERE id = $${paramIndex}`,
      updateValues
    ).catch(err => console.warn('⚠️ User update failed:', err.message));
  }

  return user;
}

/**
 * Get user by address
 */
async function getUserByAddress(address) {
  if (!address) return null;
  requireDb();

  return await dbClient.queryOne(
    'SELECT * FROM users WHERE address = $1',
    [address]
  );
}

/**
 * Get multiple users by addresses (batch lookup to avoid N+1 queries)
 * @param {string[]} addresses - Array of user addresses
 * @returns {Object[]} Array of user objects
 */
async function getUsersByAddresses(addresses) {
  if (!addresses || addresses.length === 0) return [];
  requireDb();

  // Filter out null/undefined/empty and dedupe
  const validAddresses = [...new Set(addresses.filter(a => a))];
  if (validAddresses.length === 0) return [];

  // Use parameterized query with ANY for efficient batch lookup
  const result = await dbClient.queryAll(
    'SELECT * FROM users WHERE address = ANY($1)',
    [validAddresses]
  );
  return result || [];
}

/**
 * Get user preferences
 */
async function getUserPreferences(address) {
  if (!address) return {};
  requireDb();

  const user = await dbClient.queryOne(
    'SELECT preferences FROM users WHERE address = $1',
    [address]
  );
  return user?.preferences || {};
}

/**
 * Update user preferences (merge with existing)
 * @param {string} address - User's address (userId, wallet, or email)
 * @param {object} preferences - Preferences to merge
 * @param {string} [email] - Optional email for user deduplication
 */
async function updateUserPreferences(address, preferences, email = null) {
  if (!address) throw new Error('Address is required');
  requireDb();

  const user = await getOrCreateUser(address, email);
  const currentPrefs = user.preferences || {};
  const newPrefs = { ...currentPrefs, ...preferences };

  await dbClient.query(
    'UPDATE users SET preferences = $1 WHERE id = $2',
    [JSON.stringify(newPrefs), user.id]
  );

  console.log(`   ⚙️ DB: Updated preferences for ${address.substring(0, 10)}...`);
  return true;
}

/**
 * Get user profile (for profile screen and name check)
 * @param {string} address - User's address
 * @returns {object|null} User profile { address, email, displayName, createdAt }
 */
async function getUserProfile(address) {
  if (!address) return null;
  requireDb();

  const user = await dbClient.queryOne(
    'SELECT address, email, display_name, created_at FROM users WHERE address = $1',
    [address.toLowerCase()]
  );

  if (!user) return null;

  return {
    address: user.address,
    email: user.email,
    displayName: user.display_name || null,
    createdAt: user.created_at
  };
}

/**
 * Update user display name
 * @param {string} address - User's address
 * @param {string} displayName - New display name
 * @param {string} [email] - Optional email for user deduplication
 * @returns {string} The updated display name
 */
async function updateUserDisplayName(address, displayName, email = null) {
  if (!address) throw new Error('Address is required');
  if (!displayName || typeof displayName !== 'string') {
    throw new Error('Display name is required');
  }
  requireDb();

  // Trim and validate
  const trimmedName = displayName.trim();
  if (trimmedName.length === 0) {
    throw new Error('Display name cannot be empty');
  }
  if (trimmedName.length > 50) {
    throw new Error('Display name must be 50 characters or less');
  }

  // Ensure user exists
  const user = await getOrCreateUser(address, email);

  await dbClient.query(
    'UPDATE users SET display_name = $1 WHERE id = $2',
    [trimmedName, user.id]
  );

  console.log(`   👤 DB: Updated display name for ${address.substring(0, 10)}... to "${trimmedName}"`);
  return trimmedName;
}

// ============================================
// MemryBox Functions
// ============================================

/**
 * Find the owner of a MemryBox by qrId
 */
async function findMemryBoxOwner(qrId) {
  if (!qrId) return null;
  requireDb();

  const result = await dbClient.queryOne(`
    SELECT
      u.address as user_address,
      m.*
    FROM memryboxes m
    JOIN users u ON m.owner_id = u.id
    WHERE m.id = $1
  `, [qrId]);

  if (result) {
    return {
      userAddress: result.user_address,
      association: formatMemryBoxAsLegacy(result, result.user_address)
    };
  }
  return null;
}

/**
 * Get a MemryBox by ID
 * @param {string} qrId - The MemryBox ID
 * @returns {Promise<object|null>} The MemryBox data or null
 */
async function getMemryBox(qrId) {
  if (!qrId) return null;
  requireDb();

  const result = await dbClient.queryOne(`
    SELECT m.*, u.address as owner_address
    FROM memryboxes m
    JOIN users u ON m.owner_id = u.id
    WHERE m.id = $1
  `, [qrId]);

  if (result) {
  }

  return result ? formatMemryBoxAsLegacy(result, result.owner_address) : null;
}

/**
 * Format DB row as legacy association object (API compatibility)
 * @param {object} row - Database row
 * @param {string} [ownerAddress] - Owner's address (userId/email) - important for frontend filtering
 */
function formatMemryBoxAsLegacy(row, ownerAddress = null) {
  return {
    qrId: row.id,
    objectName: row.object_name,
    ownerAddress: ownerAddress || row.owner_address,  // Critical for ownership filtering
    userObjectName: row.user_object_name,
    description: row.description,
    triggerType: row.trigger_type,
    objectPhoto: row.object_photo,
    storageUsed: row.storage_used || 0,
    storageQuota: row.storage_quota || 3221225472,  // 3GB default
    memoryCount: row.memory_count || 0,
    createdAt: row.created_at?.toISOString?.() || row.created_at,
    lastAccessedAt: row.last_accessed_at?.toISOString?.() || row.last_accessed_at,
    sealedAt: row.sealed_at?.toISOString?.() || row.sealed_at,
    indexingComplete: row.indexing_complete,
    giftFromName: row.gift_from_name,
    giftMessage: row.gift_message,
    testVerifiedAt: row.test_verified_at?.toISOString?.() || row.test_verified_at,
    scanFailureReportedAt: row.scan_failure_reported_at?.toISOString?.() || row.scan_failure_reported_at,
    isFavorited: row.is_favorited || false,
    tags: row.tags || [],
    visibilityMode: row.visibility_mode || 'social',
    narrationLocked: row.narration_locked || false,
    galleryStatus: row.gallery_status || 'none',
    // Welcome audio message
    welcomeAudio: row.welcome_audio_storage_id ? {
      storageId: row.welcome_audio_storage_id,
      fileName: row.welcome_audio_file_name,
      fileSize: row.welcome_audio_file_size,
      duration: row.welcome_audio_duration,
      createdAt: row.welcome_audio_created_at?.toISOString?.() || row.welcome_audio_created_at
    } : null
  };
}

/**
 * Get all MemryBoxes for a user
 */
async function getUserMemryBoxes(userAddress) {
  if (!userAddress) return new Map();
  requireDb();

  const rows = await dbClient.queryAll(`
    SELECT m.*, u.address as owner_address
    FROM memryboxes m
    JOIN users u ON m.owner_id = u.id
    WHERE u.address = $1
    ORDER BY m.created_at DESC
  `, [userAddress]);

  const result = new Map();
  for (const row of rows) {
    result.set(row.id, formatMemryBoxAsLegacy(row, row.owner_address));
  }
  return result;
}

/**
 * Create or update a MemryBox
 * @param {string} userAddress - User's address (userId, wallet, or email)
 * @param {string} qrId - The MemryBox ID
 * @param {object} association - The MemryBox data
 * @param {string} [userEmail] - Optional email for user deduplication
 */
async function setMemryBox(userAddress, qrId, association, userEmail = null) {
  if (!userAddress || !qrId) throw new Error('userAddress and qrId are required');
  requireDb();

  const user = await getOrCreateUser(userAddress, userEmail);

  await dbClient.upsert('memryboxes', {
    id: qrId,
    owner_id: user.id,
    object_name: association.objectName,
    user_object_name: association.userObjectName,
    description: association.description,
    trigger_type: association.triggerType || 'object',
    object_photo: association.objectPhoto,
    storage_used: association.storageUsed || 0,
    storage_quota: association.storageQuota || 5368709120,
    memory_count: association.memoryCount || 0,
    created_at: association.createdAt ? new Date(association.createdAt) : new Date(),
    last_accessed_at: association.lastAccessedAt ? new Date(association.lastAccessedAt) : null,
    sealed_at: association.sealedAt ? new Date(association.sealedAt) : null,
    indexing_complete: association.indexingComplete || false,
    gift_from_name: association.giftFromName,
    gift_message: association.giftMessage,
    visibility_mode: association.visibilityMode || 'social'
  }, 'id');

  console.log(`   💾 DB: MemryBox ${qrId} saved`);
}

/**
 * Delete a MemryBox and all its data
 */
async function deleteMemryBox(qrId) {
  if (!qrId) throw new Error('qrId is required');
  requireDb();

  // CASCADE will delete memories, shares, unlocks, object_mappings
  await dbClient.delete('memryboxes', 'id = $1', [qrId]);
  console.log(`   🗑️ DB: MemryBox ${qrId} deleted (cascade)`);
}

/**
 * Update last accessed time
 */
async function touchMemryBox(qrId) {
  if (!qrId) return;
  requireDb();

  await dbClient.query(
    'UPDATE memryboxes SET last_accessed_at = NOW() WHERE id = $1',
    [qrId]
  );
}

/**
 * Check if indexing email has been sent
 */
async function hasIndexingEmailBeenSent(qrId) {
  if (!qrId) return false;
  requireDb();

  const result = await dbClient.queryOne(
    'SELECT indexing_email_sent_at FROM memryboxes WHERE id = $1',
    [qrId]
  );
  return result?.indexing_email_sent_at != null;
}

/**
 * Mark indexing email as sent
 */
async function markIndexingEmailSent(qrId) {
  if (!qrId) return false;
  requireDb();

  await dbClient.query(
    'UPDATE memryboxes SET indexing_email_sent_at = NOW() WHERE id = $1',
    [qrId]
  );
  console.log(`   📧 DB: Marked indexing email sent for ${qrId}`);
  return true;
}

/**
 * Update a MemryBox with partial data
 * @param {string} qrId - The MemryBox ID
 * @param {Object} updates - Fields to update (e.g., { objectPhoto, indexingComplete })
 */
async function updateMemryBox(qrId, updates) {
  if (!qrId) throw new Error('qrId is required');
  if (!updates || Object.keys(updates).length === 0) return;
  requireDb();

  // Map camelCase to snake_case column names
  const columnMap = {
    objectPhoto: 'object_photo',
    userObjectName: 'user_object_name',
    objectName: 'object_name',
    description: 'description',
    storageUsed: 'storage_used',
    storageQuota: 'storage_quota',
    memoryCount: 'memory_count',
    indexingComplete: 'indexing_complete',
    sealedAt: 'sealed_at',
    giftFromName: 'gift_from_name',
    giftMessage: 'gift_message',
    testVerifiedAt: 'test_verified_at',
    scanFailureReportedAt: 'scan_failure_reported_at',
    indexingEmailSentAt: 'indexing_email_sent_at',
    visibilityMode: 'visibility_mode',
    // Welcome audio fields
    welcomeAudioStorageId: 'welcome_audio_storage_id',
    welcomeAudioFileName: 'welcome_audio_file_name',
    welcomeAudioFileSize: 'welcome_audio_file_size',
    welcomeAudioDuration: 'welcome_audio_duration',
    welcomeAudioCreatedAt: 'welcome_audio_created_at',
    // Gallery narration field
    narrationLocked: 'narration_locked'
  };

  const setClauses = [];
  const values = [];
  let paramIndex = 1;

  for (const [key, value] of Object.entries(updates)) {
    const column = columnMap[key] || key;
    setClauses.push(`${column} = $${paramIndex}`);
    values.push(value);
    paramIndex++;
  }

  if (setClauses.length === 0) return;

  values.push(qrId);
  const sql = `UPDATE memryboxes SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`;

  await dbClient.query(sql, values);
  console.log(`   💾 DB: MemryBox ${qrId} updated (${Object.keys(updates).join(', ')})`);
}

/**
 * Reset indexing email status (for re-registration)
 * Sets indexing_email_sent_at to NULL so user gets notified again
 * @param {string} qrId - The MemryBox ID
 */
async function resetIndexingEmailStatus(qrId) {
  if (!qrId) return false;
  requireDb();

  await dbClient.query(
    'UPDATE memryboxes SET indexing_email_sent_at = NULL WHERE id = $1',
    [qrId]
  );
  console.log(`   📧 DB: Reset indexing email status for ${qrId}`);
  return true;
}

/**
 * Record test scan verification
 * Called when owner successfully scans their own MemryBox to verify detection works
 * @param {string} qrId - The MemryBox ID
 * @param {number} confidence - Detection confidence score (0-1)
 */
async function recordTestVerification(qrId, confidence) {
  if (!qrId) throw new Error('qrId is required');
  requireDb();

  await dbClient.query(
    'UPDATE memryboxes SET test_verified_at = NOW() WHERE id = $1',
    [qrId]
  );

  console.log(`   ✅ DB: Test verification recorded for ${qrId} (confidence: ${(confidence * 100).toFixed(1)}%)`);
  return true;
}

/**
 * Check if MemryBox has been test verified
 */
async function isTestVerified(qrId) {
  if (!qrId) return false;
  requireDb();

  const result = await dbClient.queryOne(
    'SELECT test_verified_at FROM memryboxes WHERE id = $1',
    [qrId]
  );

  return result?.test_verified_at != null;
}

/**
 * Get all object MemryBoxes that are pending indexing completion
 * Used by background polling job to check status and send notifications
 * Only returns objects created within the last 7 days to avoid stale data
 */
async function getPendingIndexingObjects() {
  requireDb();

  const rows = await dbClient.queryAll(`
    SELECT
      m.id,
      m.object_name,
      m.user_object_name,
      m.object_photo,
      m.indexing_email_sent_at,
      m.created_at,
      u.address as owner_address,
      u.email as owner_email
    FROM memryboxes m
    JOIN users u ON m.owner_id = u.id
    WHERE m.trigger_type = 'object'
      AND m.indexing_complete = false
      AND m.created_at > NOW() - INTERVAL '7 days'
    ORDER BY m.created_at ASC
  `);

  return rows.map(row => ({
    id: row.id,
    objectName: row.user_object_name || row.object_name || 'Unnamed Object',
    objectPhoto: row.object_photo,
    indexingEmailSentAt: row.indexing_email_sent_at,
    createdAt: row.created_at?.toISOString?.() || row.created_at,
    ownerAddress: row.owner_address,
    ownerEmail: row.owner_email
  }));
}

/**
 * Toggle favorite status for a MemryBox (per-user)
 * Each user can favorite any MemryBox they have access to
 * @param {string} qrId - The MemryBox ID
 * @param {number} userId - The user's database ID
 * @returns {boolean} - New favorite status
 */
async function toggleFavorite(qrId, userId) {
  if (!qrId) throw new Error('qrId is required');
  if (!userId) throw new Error('userId is required');
  requireDb();

  // Upsert into user_memrybox_tags, toggling is_favorited
  const result = await dbClient.queryOne(
    `INSERT INTO user_memrybox_tags (user_id, qr_id, is_favorited, updated_at)
     VALUES ($1, $2, true, NOW())
     ON CONFLICT (user_id, qr_id)
     DO UPDATE SET
       is_favorited = NOT COALESCE(user_memrybox_tags.is_favorited, false),
       updated_at = NOW()
     RETURNING is_favorited`,
    [userId, qrId]
  );

  console.log(`   ⭐ DB: Toggled favorite for user ${userId}, box ${qrId} to ${result?.is_favorited}`);
  return result?.is_favorited || false;
}

/**
 * Update tags for a MemryBox (per-user)
 * Each user can tag any MemryBox they have access to
 * @param {string} qrId - The MemryBox ID
 * @param {Array} tags - Array of tag objects [{emoji: "🎁", label: "gift"}, ...]
 * @param {number} userId - The user's database ID
 */
async function updateTags(qrId, tags, userId) {
  if (!qrId) throw new Error('qrId is required');
  if (!userId) throw new Error('userId is required');
  requireDb();

  // Validate tags structure
  const validTags = (tags || []).filter(tag =>
    tag && typeof tag.emoji === 'string' && tag.emoji.length > 0
  );

  // Upsert into user_memrybox_tags
  await dbClient.query(
    `INSERT INTO user_memrybox_tags (user_id, qr_id, tags, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (user_id, qr_id)
     DO UPDATE SET tags = $3, updated_at = NOW()`,
    [userId, qrId, JSON.stringify(validTags)]
  );

  console.log(`   🏷️ DB: Updated tags for user ${userId}, box ${qrId} (${validTags.length} tags)`);
  return validTags;
}

/**
 * Get all unique tags used by a user across all their MemryBoxes
 * Used for autocomplete suggestions when adding tags
 * @param {string} userAddress - The user's address/ID
 */
async function getUserTags(userAddress, userEmail = null) {
  if (!userAddress) return [];
  requireDb();

  const user = await getOrCreateUser(userAddress, userEmail);
  if (!user) return [];

  const rows = await dbClient.queryAll(`
    SELECT DISTINCT jsonb_array_elements(tags) as tag
    FROM user_memrybox_tags
    WHERE user_id = $1 AND tags IS NOT NULL AND tags != '[]'::jsonb
  `, [user.id]);

  const uniqueTags = rows.map(row => row.tag);
  console.log(`   🏷️ DB: Found ${uniqueTags.length} unique tags for user`);
  return uniqueTags;
}

/**
 * Get all unique tags with usage counts for a user
 * @param {string} userAddress - The user's address/ID
 * @param {string} userEmail - Optional email
 * @returns {Array<{emoji: string, label: string, usageCount: number}>}
 */
async function getUserTagsWithCounts(userAddress, userEmail = null) {
  if (!userAddress) return [];
  requireDb();

  const user = await getOrCreateUser(userAddress, userEmail);
  if (!user) return [];

  const rows = await dbClient.queryAll(`
    WITH all_tags AS (
      SELECT jsonb_array_elements(tags) as tag, qr_id
      FROM user_memrybox_tags
      WHERE user_id = $1 AND tags IS NOT NULL AND tags != '[]'::jsonb
    )
    SELECT
      tag->>'emoji' as emoji,
      COALESCE(tag->>'label', '') as label,
      COUNT(DISTINCT qr_id) as usage_count
    FROM all_tags
    GROUP BY tag->>'emoji', tag->>'label'
    ORDER BY usage_count DESC, tag->>'label'
  `, [user.id]);

  return rows.map(row => ({
    emoji: row.emoji,
    label: row.label || '',
    usageCount: parseInt(row.usage_count, 10)
  }));
}

/**
 * Delete a tag from all MemryBoxes for a user
 * @param {string} userAddress - The user's address/ID
 * @param {string} userEmail - Optional email
 * @param {string} emoji - The tag emoji
 * @param {string} label - The tag label
 * @returns {Object} - { deleted: true, affectedCount: number }
 */
async function deleteTagGlobally(userAddress, userEmail, emoji, label) {
  if (!userAddress || !emoji) throw new Error('userAddress and emoji are required');
  requireDb();

  const user = await getOrCreateUser(userAddress, userEmail);
  if (!user) throw new Error('User not found');

  const normalizedLabel = label || '';

  // Count affected rows
  const countResult = await dbClient.queryOne(`
    SELECT COUNT(*) as count FROM user_memrybox_tags
    WHERE user_id = $1 AND tags @> jsonb_build_array(jsonb_build_object('emoji', $2, 'label', $3))
  `, [user.id, emoji, normalizedLabel]);

  const affectedCount = parseInt(countResult?.count || 0, 10);

  // Remove the tag from all rows
  await dbClient.query(`
    UPDATE user_memrybox_tags
    SET tags = (
      SELECT COALESCE(jsonb_agg(t), '[]'::jsonb)
      FROM jsonb_array_elements(tags) t
      WHERE NOT (t->>'emoji' = $2 AND COALESCE(t->>'label', '') = $3)
    ), updated_at = NOW()
    WHERE user_id = $1 AND tags @> jsonb_build_array(jsonb_build_object('emoji', $2, 'label', $3))
  `, [user.id, emoji, normalizedLabel]);

  console.log(`   🗑️ DB: Deleted tag ${emoji} "${normalizedLabel}" from ${affectedCount} MemryBoxes`);
  return { deleted: true, affectedCount };
}

/**
 * Rename a tag across all MemryBoxes for a user
 * @param {string} userAddress - The user's address/ID
 * @param {string} userEmail - Optional email
 * @param {string} emoji - The tag emoji
 * @param {string} oldLabel - The current label
 * @param {string} newLabel - The new label
 * @returns {Object} - { renamed: true, affectedCount: number }
 */
async function renameTagGlobally(userAddress, userEmail, emoji, oldLabel, newLabel) {
  if (!userAddress || !emoji) throw new Error('userAddress and emoji are required');
  requireDb();

  const user = await getOrCreateUser(userAddress, userEmail);
  if (!user) throw new Error('User not found');

  const normalizedOldLabel = oldLabel || '';
  const normalizedNewLabel = newLabel || '';

  // Count affected rows
  const countResult = await dbClient.queryOne(`
    SELECT COUNT(*) as count FROM user_memrybox_tags
    WHERE user_id = $1 AND tags @> jsonb_build_array(jsonb_build_object('emoji', $2, 'label', $3))
  `, [user.id, emoji, normalizedOldLabel]);

  const affectedCount = parseInt(countResult?.count || 0, 10);

  // Update the tag label
  await dbClient.query(`
    UPDATE user_memrybox_tags
    SET tags = (
      SELECT jsonb_agg(
        CASE WHEN t->>'emoji' = $2 AND COALESCE(t->>'label', '') = $3
        THEN jsonb_set(t, '{label}', to_jsonb($4::text))
        ELSE t END
      ) FROM jsonb_array_elements(tags) t
    ), updated_at = NOW()
    WHERE user_id = $1 AND tags @> jsonb_build_array(jsonb_build_object('emoji', $2, 'label', $3))
  `, [user.id, emoji, normalizedOldLabel, normalizedNewLabel]);

  console.log(`   ✏️ DB: Renamed tag ${emoji} "${normalizedOldLabel}" → "${normalizedNewLabel}" on ${affectedCount} MemryBoxes`);
  return { renamed: true, affectedCount };
}

/**
 * Get user-specific tags and favorites for a MemryBox
 * @param {string} qrId - The MemryBox ID
 * @param {number} userId - The user's database ID
 * @returns {Object} - { tags: [], isFavorited: false }
 */
async function getUserMemryBoxMeta(qrId, userId) {
  if (!qrId || !userId) return { tags: [], isFavorited: false };
  requireDb();

  const row = await dbClient.queryOne(
    `SELECT tags, is_favorited FROM user_memrybox_tags WHERE qr_id = $1 AND user_id = $2`,
    [qrId, userId]
  );

  return {
    tags: row?.tags || [],
    isFavorited: row?.is_favorited || false
  };
}

/**
 * Get all user-specific metadata (tags, favorites) for multiple MemryBoxes
 * @param {number} userId - The user's database ID
 * @returns {Object} - Map of qrId -> { tags: [], isFavorited: false }
 */
async function getAllUserMemryBoxMeta(userId) {
  if (!userId) return {};
  requireDb();

  const rows = await dbClient.queryAll(
    `SELECT qr_id, tags, is_favorited FROM user_memrybox_tags WHERE user_id = $1`,
    [userId]
  );

  const metaMap = {};
  for (const row of rows) {
    metaMap[row.qr_id] = {
      tags: row.tags || [],
      isFavorited: row.is_favorited || false
    };
  }
  console.log(`   🏷️ DB: Loaded meta for ${Object.keys(metaMap).length} boxes for user ${userId}`);
  return metaMap;
}

/**
 * Get unique recipients (emails) that user has shared MemryBoxes with
 * Used for recipient filter in the filter modal
 * @param {string} userAddress - The user's address/ID
 */
async function getUniqueRecipients(userAddress, userEmail = null) {
  if (!userAddress) return [];
  requireDb();

  const user = await getOrCreateUser(userAddress, userEmail);
  if (!user) return [];

  // Join with invites to get the original email (since shared_with becomes userAddress after acceptance)
  const rows = await dbClient.queryAll(`
    SELECT
      i.email as email,
      COUNT(*) as count
    FROM shares s
    JOIN invites i ON i.share_id = s.id
    WHERE s.owner_id = $1 AND i.email IS NOT NULL
    GROUP BY i.email
    ORDER BY count DESC
  `, [user.id]);

  return rows.map(row => ({
    email: row.email,
    count: parseInt(row.count, 10)
  }));
}

// ============================================
// Memory Functions
// ============================================

/**
 * Get memories for a MemryBox
 */
async function getMemories(qrId) {
  if (!qrId) return [];
  requireDb();

  // Try with comment_count first, fall back to without if comments table doesn't exist
  try {
    const rows = await dbClient.queryAll(`
      SELECT m.*,
             u.email as uploader_email,
             u.display_name as uploader_name,
             mc.status as crypto_status,
             mc.amount_wei as crypto_amount_wei,
             mc.fee_wei as crypto_fee_wei,
             mc.sender_address as crypto_sender_address,
             mc.recipient_address as crypto_recipient_address,
             mc.deposit_tx_hash as crypto_deposit_tx_hash,
             mc.claim_tx_hash as crypto_claim_tx_hash,
             mc.deposited_at as crypto_deposited_at,
             mc.claimed_at as crypto_claimed_at,
             mc.expires_at as crypto_expires_at,
             (SELECT COUNT(*) FROM comments c WHERE c.memory_id = m.id) as comment_count
      FROM memories m
      LEFT JOIN users u ON m.uploader_id = u.id
      LEFT JOIN memory_crypto mc ON m.id = mc.memory_id
      WHERE m.memrybox_id = $1
      ORDER BY m.created_at DESC
    `, [qrId]);

    return rows.map(formatMemoryAsLegacy);
  } catch (err) {
    // If comments table doesn't exist yet, fall back to query without it
    if (err.message && err.message.includes('comments')) {
      console.log('   ⚠️ Comments table not found, querying without comment_count');
      const rows = await dbClient.queryAll(`
        SELECT m.*,
               u.email as uploader_email,
               u.display_name as uploader_name,
               mc.status as crypto_status,
               mc.amount_wei as crypto_amount_wei,
               mc.fee_wei as crypto_fee_wei,
               mc.sender_address as crypto_sender_address,
               mc.recipient_address as crypto_recipient_address,
               mc.deposit_tx_hash as crypto_deposit_tx_hash,
               mc.claim_tx_hash as crypto_claim_tx_hash,
               mc.deposited_at as crypto_deposited_at,
               mc.claimed_at as crypto_claimed_at,
               mc.expires_at as crypto_expires_at,
               0 as comment_count
        FROM memories m
        LEFT JOIN users u ON m.uploader_id = u.id
        LEFT JOIN memory_crypto mc ON m.id = mc.memory_id
        WHERE m.memrybox_id = $1
        ORDER BY m.created_at DESC
      `, [qrId]);

      return rows.map(formatMemoryAsLegacy);
    }
    throw err;
  }
}

/**
 * Get memories with display_order priority for slideshow feature
 * Orders by display_order (custom order) first, then created_at for unordered items
 */
async function getMemoriesWithOrder(qrId) {
  if (!qrId) return [];
  requireDb();

  // Try with comment_count first, fall back to without if comments table doesn't exist
  try {
    const rows = await dbClient.queryAll(`
      SELECT m.*,
             u.email as uploader_email,
             u.display_name as uploader_name,
             mc.status as crypto_status,
             mc.amount_wei as crypto_amount_wei,
             mc.fee_wei as crypto_fee_wei,
             mc.sender_address as crypto_sender_address,
             mc.recipient_address as crypto_recipient_address,
             mc.deposit_tx_hash as crypto_deposit_tx_hash,
             mc.claim_tx_hash as crypto_claim_tx_hash,
             mc.deposited_at as crypto_deposited_at,
             mc.claimed_at as crypto_claimed_at,
             mc.expires_at as crypto_expires_at,
             (SELECT COUNT(*) FROM comments c WHERE c.memory_id = m.id) as comment_count
      FROM memories m
      LEFT JOIN users u ON m.uploader_id = u.id
      LEFT JOIN memory_crypto mc ON m.id = mc.memory_id
      WHERE m.memrybox_id = $1
      ORDER BY m.display_order NULLS LAST, m.created_at DESC
    `, [qrId]);

    return rows.map(formatMemoryAsLegacy);
  } catch (err) {
    // If comments table doesn't exist yet, fall back to query without it
    if (err.message && err.message.includes('comments')) {
      console.log('   ⚠️ Comments table not found, querying without comment_count');
      const rows = await dbClient.queryAll(`
        SELECT m.*,
               u.email as uploader_email,
               u.display_name as uploader_name,
               mc.status as crypto_status,
               mc.amount_wei as crypto_amount_wei,
               mc.fee_wei as crypto_fee_wei,
               mc.sender_address as crypto_sender_address,
               mc.recipient_address as crypto_recipient_address,
               mc.deposit_tx_hash as crypto_deposit_tx_hash,
               mc.claim_tx_hash as crypto_claim_tx_hash,
               mc.deposited_at as crypto_deposited_at,
               mc.claimed_at as crypto_claimed_at,
               mc.expires_at as crypto_expires_at,
               0 as comment_count
        FROM memories m
        LEFT JOIN users u ON m.uploader_id = u.id
        LEFT JOIN memory_crypto mc ON m.id = mc.memory_id
        WHERE m.memrybox_id = $1
        ORDER BY m.display_order NULLS LAST, m.created_at DESC
      `, [qrId]);

      return rows.map(formatMemoryAsLegacy);
    }
    throw err;
  }
}

/**
 * Update display order for a list of memories (slideshow feature)
 * Uses transaction to ensure atomicity
 */
async function updateMemoryDisplayOrder(memoryIds, orders) {
  if (!memoryIds || !orders || memoryIds.length !== orders.length) {
    throw new Error('memoryIds and orders must be arrays of equal length');
  }
  requireDb();

  const client = await dbClient.pool.connect();
  try {
    await client.query('BEGIN');

    for (let i = 0; i < memoryIds.length; i++) {
      await client.query(
        'UPDATE memories SET display_order = $1 WHERE id = $2',
        [orders[i], memoryIds[i]]
      );
    }

    await client.query('COMMIT');
    console.log(`   🔢 DB: Updated display order for ${memoryIds.length} memories`);
    return { success: true };
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('   ❌ DB: Error updating memory display order:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Clear custom order for all memories in a MemryBox (reset to date-based)
 */
async function clearMemoryDisplayOrder(qrId) {
  if (!qrId) throw new Error('qrId is required');
  requireDb();

  await dbClient.query(
    'UPDATE memories SET display_order = NULL WHERE memrybox_id = $1',
    [qrId]
  );
  console.log(`   🔢 DB: Cleared display order for MemryBox ${qrId}`);
  return { success: true };
}

/**
 * Get a memory by its storage ID (or audio storage ID)
 * Used for download endpoint fallback when blobId not in cache
 */
async function getMemoryByStorageId(storageId) {
  if (!storageId) return null;
  requireDb();

  // First check memories table (main storage and audio attachment)
  const row = await dbClient.queryOne(`
    SELECT m.*, u.address as uploader_address
    FROM memories m
    LEFT JOIN users u ON m.uploader_id = u.id
    WHERE m.storage_id = $1 OR m.audio_storage_id = $1
  `, [storageId]);

  if (row) {
    return {
      ...formatMemoryAsLegacy(row),
      memryboxId: row.memrybox_id,
      uploaderAddress: row.uploader_address
    };
  }

  // Fallback: check comments table for voice comment audio
  const commentRow = await dbClient.queryOne(`
    SELECT c.*, m.qr_id as memrybox_id, u.address as uploader_address
    FROM comments c
    JOIN memories m ON c.memory_id = m.id
    LEFT JOIN users u ON c.commenter_id = u.id
    WHERE c.audio_storage_id = $1
  `, [storageId]);

  if (commentRow) {
    // Return a pseudo-memory object for comment audio download compatibility
    return {
      id: commentRow.memory_id,
      storageId: commentRow.audio_storage_id,
      fileName: commentRow.audio_file_name,
      fileType: 'audio',
      fileSize: commentRow.audio_file_size,
      memryboxId: commentRow.memrybox_id,
      uploaderAddress: commentRow.uploader_address,
      isCommentAudio: true,
      commentId: commentRow.id
    };
  }

  return null;
}

/**
 * Format DB row as legacy memory object (API compatibility)
 */
function formatMemoryAsLegacy(row) {
  const memory = {
    id: row.id,
    storageId: row.storage_id,
    blobId: row.blob_id,
    fileName: row.file_name,
    fileType: row.file_type,
    fileSize: row.file_size,
    name: row.name,
    displayName: row.name || row.file_name || 'Unnamed',  // Computed display name for UI
    thumbnail: row.thumbnail,
    contentUrl: row.content_url,
    uploadedAt: row.created_at?.toISOString?.() || row.created_at,  // Frontend expects uploadedAt
    createdAt: row.created_at?.toISOString?.() || row.created_at,
    updatedAt: row.updated_at?.toISOString?.() || row.updated_at,
    uploaderEmail: row.uploader_email || null,  // Email of user who uploaded this memory
    uploaderName: row.uploader_name || null,    // Display name of user who uploaded
    commentCount: parseInt(row.comment_count) || 0  // Number of comments on this memory
  };

  // Add audio attachment if present
  if (row.audio_storage_id) {
    memory.audioAttachment = {
      storageId: row.audio_storage_id,
      fileName: row.audio_file_name,
      fileSize: row.audio_file_size
    };
  }

  // Add crypto gift details if present
  if (row.crypto_status) {
    const expiresAt = row.crypto_expires_at?.toISOString?.() || row.crypto_expires_at;
    const isExpired = expiresAt ? new Date(expiresAt) < new Date() : false;

    // Format wei to ETH
    const formatEth = (weiAmount) => {
      if (!weiAmount) return '0';
      const wei = BigInt(weiAmount);
      const eth = Number(wei) / 1e18;
      return eth.toFixed(6).replace(/\.?0+$/, '');
    };

    memory.cryptoGift = {
      status: row.crypto_status,
      amountWei: row.crypto_amount_wei,
      amountEth: formatEth(row.crypto_amount_wei),
      senderAddress: row.crypto_sender_address,
      recipientAddress: row.crypto_recipient_address || null,
      depositTxHash: row.crypto_deposit_tx_hash || null,
      claimTxHash: row.crypto_claim_tx_hash || null,
      depositedAt: row.crypto_deposited_at?.toISOString?.() || row.crypto_deposited_at,
      claimedAt: row.crypto_claimed_at?.toISOString?.() || row.crypto_claimed_at,
      expiresAt: expiresAt,
      isExpired: isExpired
    };
  }

  return memory;
}

/**
 * Add a single memory
 * @param {string} [userAddress] - User's address (userId, wallet, or email)
 * @param {string} qrId - The MemryBox ID
 * @param {object} memory - The memory data
 * @param {string} [userEmail] - Optional email for user deduplication
 */
async function addMemory(userAddress, qrId, memory, userEmail = null) {
  if (!qrId || !memory) throw new Error('qrId and memory are required');
  requireDb();

  const user = userAddress ? await getOrCreateUser(userAddress, userEmail) : null;

  await dbClient.insert('memories', {
    id: memory.id,
    memrybox_id: qrId,
    uploader_id: user?.id || null,
    storage_id: memory.storageId,
    blob_id: memory.blobId,
    file_name: memory.fileName,
    file_type: memory.fileType,
    file_size: memory.fileSize,
    name: memory.name,
    thumbnail: memory.thumbnail,
    content_url: memory.contentUrl,
    created_at: memory.createdAt ? new Date(memory.createdAt) : new Date(),
    audio_storage_id: memory.audioAttachment?.storageId,
    audio_file_name: memory.audioAttachment?.fileName,
    audio_file_size: memory.audioAttachment?.fileSize
  });

  console.log(`   💾 DB: Memory ${memory.id} added to ${qrId}`);
}

/**
 * Update a memory's metadata
 */
async function updateMemory(memoryId, updates) {
  if (!memoryId || !updates) throw new Error('memoryId and updates are required');
  requireDb();

  const allowedFields = {
    name: 'name',
    thumbnail: 'thumbnail',
    contentUrl: 'content_url',
    audioStorageId: 'audio_storage_id',
    audioFileName: 'audio_file_name',
    audioFileSize: 'audio_file_size'
  };

  const updateData = {};
  for (const [key, dbField] of Object.entries(allowedFields)) {
    if (key in updates) {
      updateData[dbField] = updates[key];
    }
  }

  if (Object.keys(updateData).length === 0) {
    console.log(`   ⚠️ DB updateMemory: No valid fields to update`);
    return false;
  }

  await dbClient.update('memories', updateData, 'id = $1', [memoryId]);
  console.log(`   ✏️ DB: Memory ${memoryId} updated`);
  return true;
}

/**
 * Delete a memory
 */
async function deleteMemory(memoryId) {
  if (!memoryId) throw new Error('memoryId is required');
  requireDb();

  console.log(`   🗑️ DB: Attempting to delete memory ${memoryId}...`);
  const deletedRows = await dbClient.delete('memories', 'id = $1', [memoryId]);

  if (deletedRows && deletedRows.length > 0) {
    console.log(`   🗑️ DB: Memory ${memoryId} deleted successfully. Rows affected: ${deletedRows.length}`);
    return { success: true, deleted: deletedRows[0] };
  } else {
    console.warn(`   ⚠️ DB: Memory ${memoryId} was NOT found or already deleted. No rows affected.`);
    return { success: false, deleted: null };
  }
}

/**
 * Get memory by ID (includes memryboxId and uploaderAddress for permission checks)
 */
async function getMemoryById(memoryId) {
  if (!memoryId) return null;
  requireDb();

  const row = await dbClient.queryOne(`
    SELECT m.*, u.address as uploader_address
    FROM memories m
    LEFT JOIN users u ON m.uploader_id = u.id
    WHERE m.id = $1
  `, [memoryId]);
  return row ? {
    ...formatMemoryAsLegacy(row),
    memryboxId: row.memrybox_id,
    uploaderAddress: row.uploader_address
  } : null;
}

// ============================================
// Share Functions
// ============================================

/**
 * Get shares for a MemryBox
 * Joins with invites table to get original recipient email
 * Joins with unlocks table to check if recipient has actually scanned/viewed the MemryBox
 */
async function getSharesForMemryBox(qrId) {
  if (!qrId) return [];
  requireDb();

  const rows = await dbClient.queryAll(`
    SELECT s.*, u.address as owner_address, i.email as invite_email,
           recipient.id as recipient_user_id,
           unlock.unlocked_at as first_viewed_at
    FROM shares s
    LEFT JOIN users u ON s.owner_id = u.id
    LEFT JOIN invites i ON i.share_id = s.id
    LEFT JOIN users recipient ON LOWER(s.shared_with) = LOWER(recipient.address) OR LOWER(s.shared_with) = LOWER(recipient.email)
    LEFT JOIN unlocks unlock ON unlock.user_id = recipient.id AND unlock.memrybox_id = s.memrybox_id
    WHERE s.memrybox_id = $1 AND s.status NOT IN ('revoked', 'left')
    ORDER BY s.created_at DESC
  `, [qrId]);

  return rows.map(formatShareAsLegacy);
}

/**
 * Get shares FOR a user (MemryBoxes shared with them)
 *
 * This function handles the case where a user logs in via different auth methods:
 * - If they clicked an invite link, shared_with = userAddress (from acceptInvite)
 * - If they logged in via OAuth without clicking invite, shared_with = email (from createShare)
 *
 * When we find pending shares matching by email, we auto-accept them and update shared_with
 * to the userAddress for future lookups.
 */
async function getSharesForUser(userAddress, userEmail = null) {
  if (!userAddress) return [];
  requireDb();

  // Auto-accept any pending shares that match by email (atomic operation)
  // This handles the case where user logged in via OAuth without clicking the invite link
  // Using atomic UPDATE...RETURNING to prevent race conditions when multiple requests
  // try to auto-accept the same share simultaneously
  if (userEmail) {
    const result = await dbClient.query(`
      UPDATE shares
      SET status = 'accepted', shared_with = $1, accepted_at = NOW()
      WHERE LOWER(shared_with) = LOWER($2) AND status = 'pending'
      RETURNING id
    `, [userAddress, userEmail]);

    if (result.rowCount > 0) {
      console.log(`🔗 Auto-accepted ${result.rowCount} pending share(s) for ${userEmail} -> ${userAddress}`);
    }
  }

  // Now query for all accepted shares (check both userAddress AND email for robustness)
  // This handles cases where shared_with might contain either userId or email
  // Note: Cast $2 to TEXT to help PostgreSQL determine parameter type when it's NULL
  const rows = await dbClient.queryAll(`
    SELECT s.*, u.address as owner_address
    FROM shares s
    LEFT JOIN users u ON s.owner_id = u.id
    WHERE (LOWER(s.shared_with) = LOWER($1) OR (($2::text) IS NOT NULL AND LOWER(s.shared_with) = LOWER($2))) AND s.status = 'accepted'
    ORDER BY s.accepted_at DESC
  `, [userAddress, userEmail]);

  return rows.map(formatShareAsLegacy);
}

/**
 * Get shares sent BY a user (MemryBoxes they have shared with others)
 * Joins with invites table to get original recipient email
 */
async function getSharesSentByUser(userAddress) {
  if (!userAddress) return [];
  requireDb();

  const rows = await dbClient.queryAll(`
    SELECT s.*, u.address as owner_address, i.email as invite_email
    FROM shares s
    JOIN users u ON s.owner_id = u.id
    LEFT JOIN invites i ON i.share_id = s.id
    WHERE u.address = $1 AND s.status NOT IN ('revoked')
    ORDER BY s.created_at DESC
  `, [userAddress]);

  return rows.map(formatShareAsLegacy);
}

/**
 * Format DB row as legacy share object (API compatibility)
 */
function formatShareAsLegacy(row) {
  return {
    shareId: row.id,
    memryBoxId: row.memrybox_id,  // Frontend expects this field name
    qrId: row.memrybox_id,        // Keep for backwards compatibility
    ownerAddress: row.owner_address,
    sharedWith: row.shared_with,
    inviteEmail: row.invite_email || null,  // Original email from invite
    role: row.role,
    status: row.status,
    giftFromName: row.gift_from_name,
    giftMessage: row.gift_message,
    createdAt: row.created_at?.toISOString?.() || row.created_at,
    acceptedAt: row.accepted_at?.toISOString?.() || row.accepted_at,
    // First time they actually scanned/viewed the MemryBox (from unlocks table)
    firstViewedAt: row.first_viewed_at?.toISOString?.() || row.first_viewed_at || null,
    // Scan bypass fields
    scanBypassUntil: row.scan_bypass_until?.toISOString?.() || row.scan_bypass_until || null,
    failedScanCount: row.failed_scan_count || 0,
    lastFailedScanAt: row.last_failed_scan_at?.toISOString?.() || row.last_failed_scan_at || null
  };
}

/**
 * Create a share with invite token (transaction)
 * Throws DUPLICATE_SHARE error if share already exists (unique constraint)
 * Supports multiple recipients per MemryBox (single viewer constraint removed in migration 008)
 */
async function createShareWithInvite(qrId, ownerAddress, inviteeEmail, role, giftFromName, giftMessage, ownerEmail = null) {
  requireDb();

  // NORMALIZE: Always lowercase to prevent case-sensitivity issues
  inviteeEmail = inviteeEmail?.toLowerCase();

  try {
    return await dbClient.transaction(async (client) => {
      const owner = await getOrCreateUser(ownerAddress, ownerEmail);
      const shareId = `share_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const inviteToken = `inv_${Date.now()}_${Math.random().toString(36).substr(2, 16)}`;
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

      // Create share
      await client.query(`
        INSERT INTO shares (id, memrybox_id, owner_id, shared_with, role, status, gift_from_name, gift_message, created_at)
        VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, NOW())
      `, [shareId, qrId, owner.id, inviteeEmail, role || 'viewer', giftFromName, giftMessage]);

      // Create invite
      await client.query(`
        INSERT INTO invites (token, share_id, email, created_at, expires_at)
        VALUES ($1, $2, $3, NOW(), $4)
      `, [inviteToken, shareId, inviteeEmail, expiresAt]);

      console.log(`   💾 DB: Share ${shareId} + Invite created (transaction)`);

      return {
        share: {
          shareId,
          memryBoxId: qrId,  // Add memryBoxId for frontend
          qrId,
          ownerAddress,
          sharedWith: inviteeEmail,
          role: role || 'viewer',
          status: 'pending',
          giftFromName,
          giftMessage,
          createdAt: new Date().toISOString()
        },
        invite: {
          token: inviteToken,
          email: inviteeEmail,
          expiresAt: expiresAt.toISOString()
        }
      };
    });
  } catch (error) {
    // Handle unique constraint violations (PostgreSQL error code 23505)
    if (error.code === '23505') {
      if (error.constraint === 'idx_shares_unique_active_recipient') {
        const duplicateError = new Error('Already shared with this email');
        duplicateError.code = 'DUPLICATE_SHARE';
        throw duplicateError;
      }
      // Note: idx_shares_single_viewer constraint was removed in migration 008
      // to enable multi-recipient sharing
    }
    throw error; // Re-throw other errors
  }
}

/**
 * Update share status
 */
async function updateShareStatus(shareId, status, additionalFields = {}) {
  if (!shareId || !status) throw new Error('shareId and status are required');
  requireDb();

  const updateData = { status, ...additionalFields };
  if (status === 'revoked') {
    updateData.revoked_at = new Date();
  } else if (status === 'accepted') {
    updateData.accepted_at = new Date();
  }

  await dbClient.update('shares', updateData, 'id = $1', [shareId]);
  console.log(`   ✏️ DB: Share ${shareId} status updated to ${status}`);
  return true;
}

/**
 * Revoke a share with row locking to prevent race conditions
 * Uses FOR UPDATE to lock the share row, preventing concurrent accept operations
 * @returns {object} { success: boolean, wasAccepted: boolean }
 */
async function revokeShare(shareId) {
  if (!shareId) throw new Error('shareId is required');
  requireDb();

  return await dbClient.transaction(async (client) => {
    // Lock the share row to prevent concurrent accept operations
    const shareResult = await client.query(`
      SELECT id, status FROM shares WHERE id = $1 FOR UPDATE
    `, [shareId]);

    const share = shareResult.rows[0];
    if (!share) {
      throw new Error('Share not found');
    }

    // Track if it was already accepted (owner should know)
    const wasAccepted = share.status === 'accepted';

    // Update to revoked status
    await client.query(`
      UPDATE shares SET status = 'revoked', revoked_at = NOW() WHERE id = $1
    `, [shareId]);

    console.log(`   🗑️ DB: Share ${shareId} revoked (was ${share.status})`);
    return { success: true, wasAccepted };
  });
}

/**
 * Get user's role for a MemryBox
 *
 * Handles multi-auth scenarios:
 * - User may log in with different auth methods (Google OAuth, Magic Link, etc.)
 * - Each method may produce a different userAddress
 * - We check by userAddress first, then by userEmail as fallback
 * - If found by email, we auto-accept and update shared_with for future lookups
 */
async function getUserRoleForMemryBox(qrId, userAddress, userEmail = null) {
  if (!qrId || !userAddress) return null;
  requireDb();

  // Check if user is owner
  const ownerCheck = await dbClient.queryOne(`
    SELECT m.id
    FROM memryboxes m
    JOIN users u ON m.owner_id = u.id
    WHERE m.id = $1 AND u.address = $2
  `, [qrId, userAddress]);

  if (ownerCheck) return 'owner';

  // Check shares by userAddress OR email (for robustness across identity formats)
  // Cast $3 to text so PostgreSQL can determine type when value is NULL
  const shareCheck = await dbClient.queryOne(`
    SELECT role
    FROM shares
    WHERE memrybox_id = $1
      AND (LOWER(shared_with) = LOWER($2) OR ($3::text IS NOT NULL AND LOWER(shared_with) = LOWER($3)))
      AND status = 'accepted'
  `, [qrId, userAddress, userEmail]);

  if (shareCheck?.role) return shareCheck.role;

  // SECURITY: Removed email-based auto-accept fallback (Dec 2025)
  // Previous code allowed accepting shares via X-User-Email header which can be spoofed.
  // Users must now accept shares explicitly via the secure invite token mechanism.
  // The invite token is cryptographically generated and sent to the recipient's verified email.
  //
  // If a user logs in with a different auth method than expected:
  // 1. They should use the invite link sent to their email
  // 2. Or the owner should re-share using their new identity
  //
  // This prevents an attacker from claiming shares meant for other email addresses.

  return null;
}

/**
 * Get share by ID
 */
async function getShareById(shareId) {
  if (!shareId) return null;
  requireDb();

  const row = await dbClient.queryOne(`
    SELECT s.*, u.address as owner_address
    FROM shares s
    LEFT JOIN users u ON s.owner_id = u.id
    WHERE s.id = $1
  `, [shareId]);

  return row ? formatShareAsLegacy(row) : null;
}

// ============================================
// Scan Bypass Functions
// ============================================

/**
 * Enable scan bypass for a share (allows access without scanning)
 * @param {string} shareId - The share ID
 * @param {number} hours - Duration in hours (default 24)
 * @returns {Object} - { success: true, bypassUntil: ISO string }
 */
async function enableScanBypass(shareId, hours = 24) {
  if (!shareId) throw new Error('shareId is required');
  requireDb();

  const bypassUntil = new Date(Date.now() + hours * 60 * 60 * 1000);

  await dbClient.query(`
    UPDATE shares
    SET scan_bypass_until = $1, failed_scan_count = 0
    WHERE id = $2
  `, [bypassUntil, shareId]);

  console.log(`   🔓 DB: Scan bypass enabled for share ${shareId} until ${bypassUntil.toISOString()}`);

  return {
    success: true,
    bypassUntil: bypassUntil.toISOString()
  };
}

/**
 * Disable scan bypass for a share (reverts to requiring scan)
 * @param {string} shareId - The share ID
 */
async function disableScanBypass(shareId) {
  if (!shareId) throw new Error('shareId is required');
  requireDb();

  await dbClient.query(`
    UPDATE shares SET scan_bypass_until = NULL WHERE id = $1
  `, [shareId]);

  console.log(`   🔒 DB: Scan bypass disabled for share ${shareId}`);
  return { success: true };
}

/**
 * Check if a user has an active scan bypass for a MemryBox
 * Returns the share with bypass info if bypass is active, null otherwise
 * @param {string} qrId - The MemryBox ID
 * @param {string} userAddress - The user's address
 * @param {string} userEmail - The user's email (optional, for fallback lookup)
 */
async function checkScanBypass(qrId, userAddress, userEmail = null) {
  if (!qrId || !userAddress) return null;
  requireDb();

  const row = await dbClient.queryOne(`
    SELECT s.*, u.address as owner_address
    FROM shares s
    LEFT JOIN users u ON s.owner_id = u.id
    WHERE s.memrybox_id = $1
      AND (LOWER(s.shared_with) = LOWER($2) OR ($3::text IS NOT NULL AND LOWER(s.shared_with) = LOWER($3)))
      AND s.status = 'accepted'
      AND s.scan_bypass_until IS NOT NULL
      AND s.scan_bypass_until > NOW()
  `, [qrId, userAddress, userEmail]);

  if (row) {
    console.log(`   ✅ DB: Active scan bypass found for ${userAddress} on ${qrId}`);
    return formatShareAsLegacy(row);
  }

  return null;
}

/**
 * Get share for a user on a specific MemryBox
 * Used to check bypass status and other share properties
 * @param {string} qrId - The MemryBox ID
 * @param {string} userAddress - The user's address
 * @param {string} userEmail - The user's email (optional, for fallback lookup)
 */
async function getShareForUser(qrId, userAddress, userEmail = null) {
  if (!qrId || !userAddress) return null;
  requireDb();

  const row = await dbClient.queryOne(`
    SELECT s.*, u.address as owner_address
    FROM shares s
    LEFT JOIN users u ON s.owner_id = u.id
    WHERE s.memrybox_id = $1
      AND (LOWER(s.shared_with) = LOWER($2) OR ($3::text IS NOT NULL AND LOWER(s.shared_with) = LOWER($3)))
      AND s.status = 'accepted'
  `, [qrId, userAddress, userEmail]);

  return row ? formatShareAsLegacy(row) : null;
}

/**
 * Record a failed scan attempt for a recipient
 * Increments failed_scan_count and checks if owner notification threshold is reached
 * @param {string} qrId - The MemryBox ID
 * @param {string} userAddress - The scanning user's address
 * @param {string} reason - Reason for failure (e.g., 'no_match', 'low_confidence')
 * @param {string} userEmail - The user's email (optional, for fallback lookup)
 * @returns {Object} - { shouldNotifyOwner: boolean, share: share object, owner: owner info }
 */
async function recordFailedScan(qrId, userAddress, reason = 'unknown', userEmail = null) {
  if (!qrId || !userAddress) return { shouldNotifyOwner: false };
  requireDb();

  // Get the share and update failed scan count (check both userAddress and email)
  // Cast $3 to text so PostgreSQL can determine type when value is NULL
  const result = await dbClient.queryOne(`
    UPDATE shares
    SET
      failed_scan_count = COALESCE(failed_scan_count, 0) + 1,
      last_failed_scan_at = NOW()
    WHERE memrybox_id = $1
      AND (LOWER(shared_with) = LOWER($2) OR ($3::text IS NOT NULL AND LOWER(shared_with) = LOWER($3)))
      AND status = 'accepted'
    RETURNING id, failed_scan_count, last_failed_scan_at, bypass_notification_sent_at
  `, [qrId, userAddress, userEmail]);

  if (!result) {
    console.log(`   ⚠️ DB: No share found for ${userAddress} on ${qrId}, cannot record failed scan`);
    return { shouldNotifyOwner: false };
  }

  console.log(`   ❌ DB: Recorded failed scan #${result.failed_scan_count} for ${userAddress} on ${qrId} (${reason})`);

  // Check if we should notify owner (threshold: 3+ failures, rate limit: 1 hour)
  const shouldNotifyOwner =
    result.failed_scan_count >= 3 &&
    (!result.bypass_notification_sent_at ||
      new Date(result.bypass_notification_sent_at).getTime() < Date.now() - 60 * 60 * 1000);

  if (shouldNotifyOwner) {
    // Mark notification as sent to prevent spam
    await dbClient.query(`
      UPDATE shares SET bypass_notification_sent_at = NOW() WHERE id = $1
    `, [result.id]);

    // Get full share and owner info for notification
    const shareInfo = await dbClient.queryOne(`
      SELECT s.*, u.address as owner_address, u.email as owner_email,
             m.object_name, m.user_object_name, m.object_photo
      FROM shares s
      JOIN users u ON s.owner_id = u.id
      JOIN memryboxes m ON s.memrybox_id = m.id
      WHERE s.id = $1
    `, [result.id]);

    return {
      shouldNotifyOwner: true,
      shareId: result.id,
      share: formatShareAsLegacy(shareInfo),
      owner: {
        address: shareInfo.owner_address,
        email: shareInfo.owner_email
      },
      memryBox: {
        qrId,
        objectName: shareInfo.user_object_name || shareInfo.object_name || 'Unnamed Object',
        objectPhoto: shareInfo.object_photo
      },
      failedScanCount: result.failed_scan_count
    };
  }

  return {
    shouldNotifyOwner: false,
    shareId: result.id,
    failedScanCount: result.failed_scan_count
  };
}

/**
 * Reset failed scan count for a share (called when bypass is enabled)
 * @param {string} shareId - The share ID
 */
async function resetFailedScanCount(shareId) {
  if (!shareId) return;
  requireDb();

  await dbClient.query(`
    UPDATE shares
    SET failed_scan_count = 0, last_failed_scan_at = NULL, bypass_notification_sent_at = NULL
    WHERE id = $1
  `, [shareId]);

  console.log(`   🔄 DB: Reset failed scan count for share ${shareId}`);
}

// ============================================
// Invite Functions
// ============================================

/**
 * Get invite by token
 */
async function getInviteByToken(token) {
  if (!token) return null;
  requireDb();

  const row = await dbClient.queryOne(`
    SELECT i.*, s.memrybox_id, s.role, s.gift_from_name, s.gift_message,
           u.address as owner_address
    FROM invites i
    JOIN shares s ON i.share_id = s.id
    LEFT JOIN users u ON s.owner_id = u.id
    WHERE i.token = $1 AND i.expires_at > NOW() AND i.used_at IS NULL
  `, [token]);

  if (row) {
    return {
      token: row.token,
      shareId: row.share_id,
      email: row.email,
      qrId: row.memrybox_id,
      role: row.role,
      giftFromName: row.gift_from_name,
      giftMessage: row.gift_message,
      ownerAddress: row.owner_address,
      expiresAt: row.expires_at?.toISOString?.() || row.expires_at
    };
  }
  return null;
}

/**
 * Accept an invite (mark used and update share status)
 * Uses row locking to prevent race conditions with concurrent revoke operations
 */
async function acceptInvite(token, acceptingUserAddress) {
  if (!token || !acceptingUserAddress) throw new Error('token and acceptingUserAddress are required');
  requireDb();

  return await dbClient.transaction(async (client) => {
    // Get invite and lock the share row to prevent concurrent modifications
    // FOR UPDATE locks the share row, preventing revoke from proceeding until we're done
    const invite = await client.query(`
      SELECT i.*, s.id as share_id, s.status as share_status, s.memrybox_id
      FROM invites i
      JOIN shares s ON i.share_id = s.id
      WHERE i.token = $1 AND i.expires_at > NOW() AND i.used_at IS NULL
      FOR UPDATE OF s
    `, [token]);

    const inviteRow = invite.rows[0];
    if (!inviteRow) {
      throw new Error('Invalid or expired invite');
    }

    // Check share wasn't revoked while we were getting the lock
    if (inviteRow.share_status === 'revoked') {
      throw new Error('This share has been revoked');
    }

    // Verify MemryBox still exists before accepting (prevents orphaned shares)
    const memryBoxExists = await client.query(
      'SELECT 1 FROM memryboxes WHERE id = $1',
      [inviteRow.memrybox_id]
    );
    if (memryBoxExists.rows.length === 0) {
      throw new Error('MemryBox no longer exists');
    }

    // Mark invite as used
    await client.query(
      'UPDATE invites SET used_at = NOW() WHERE token = $1',
      [token]
    );

    // Update share status to accepted AND set shared_with to the accepting user's address
    // This is critical: shared_with was initially set to email, but we need the user address for lookups
    await client.query(
      'UPDATE shares SET status = $1, shared_with = $2, accepted_at = NOW() WHERE id = $3',
      ['accepted', acceptingUserAddress, inviteRow.share_id]
    );

    console.log(`   ✅ DB: Invite ${token} accepted by ${acceptingUserAddress.substring(0, 10)}...`);
    return true;
  });
}

// ============================================
// Unlock Functions
// ============================================

/**
 * Record an unlock (24-hour access window)
 * @param {string} userAddress - User's address (userId, wallet, or email)
 * @param {string} qrId - The MemryBox ID
 * @param {string} [userEmail] - Optional email for user deduplication
 */
async function recordUnlock(userAddress, qrId, userEmail = null) {
  if (!userAddress || !qrId) throw new Error('userAddress and qrId are required');
  requireDb();

  const user = await getOrCreateUser(userAddress, userEmail);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours

  await dbClient.query(`
    INSERT INTO unlocks (user_id, memrybox_id, unlocked_at, expires_at)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (user_id, memrybox_id)
    DO UPDATE SET unlocked_at = $3, expires_at = $4
  `, [user.id, qrId, now, expiresAt]);

  console.log(`   💾 DB: Unlock recorded for ${qrId}`);

  return {
    unlockedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString()
  };
}

/**
 * Check if user has valid unlock
 */
async function isUnlocked(userAddress, qrId) {
  if (!userAddress || !qrId) return false;
  requireDb();

  const result = await dbClient.queryOne(`
    SELECT expires_at
    FROM unlocks u
    JOIN users usr ON u.user_id = usr.id
    WHERE usr.address = $1 AND u.memrybox_id = $2 AND u.expires_at > NOW()
  `, [userAddress, qrId]);

  return !!result;
}

/**
 * Get all currently unlocked MemryBoxes for a user
 * Returns array of unlock records with qrId, unlockedAt, expiresAt, remainingMs
 */
async function getUnlockedBoxes(userAddress) {
  if (!userAddress) return [];
  requireDb();

  const results = await dbClient.queryAll(`
    SELECT u.memrybox_id as qr_id, u.unlocked_at, u.expires_at
    FROM unlocks u
    JOIN users usr ON u.user_id = usr.id
    WHERE usr.address = $1 AND u.expires_at > NOW()
    ORDER BY u.unlocked_at DESC
  `, [userAddress]);

  const now = Date.now();
  return results.map(row => ({
    qrId: row.qr_id,
    unlockedAt: row.unlocked_at?.toISOString?.() || row.unlocked_at,
    expiresAt: row.expires_at?.toISOString?.() || row.expires_at,
    remainingMs: row.expires_at ? new Date(row.expires_at).getTime() - now : 0
  }));
}

// ============================================
// Object Mapping Functions
// ============================================

/**
 * Get object mapping by object ID
 */
async function getObjectMapping(objectId) {
  if (!objectId) return null;
  requireDb();

  const result = await dbClient.queryOne(`
    SELECT object_id, memrybox_id, metadata, created_at
    FROM object_mappings
    WHERE object_id = $1
  `, [objectId]);

  if (result) {
    return {
      qrId: result.memrybox_id,
      objectName: result.metadata?.objectName || 'Unnamed Object',
      createdAt: result.created_at?.toISOString?.() || result.created_at
    };
  }
  return null;
}

/**
 * Set object mapping
 */
async function setObjectMapping(objectId, qrId, objectName) {
  if (!objectId || !qrId) throw new Error('objectId and qrId are required');
  requireDb();

  await dbClient.upsert('object_mappings', {
    object_id: objectId,
    memrybox_id: qrId,
    metadata: { objectName: objectName || 'Unnamed Object' },
    created_at: new Date()
  }, 'object_id');

  console.log(`   💾 DB: Object mapping ${objectId} -> ${qrId} saved`);
}

/**
 * Delete object mapping
 */
async function deleteObjectMapping(objectId) {
  if (!objectId) throw new Error('objectId is required');
  requireDb();

  await dbClient.delete('object_mappings', 'object_id = $1', [objectId]);
  console.log(`   🗑️ DB: Object mapping ${objectId} deleted`);
  return true;
}

// ============================================
// Notification Functions
// ============================================

/**
 * Create a notification
 * Includes duplicate prevention to avoid creating multiple notifications for the same event
 */
async function createNotification({ userAddress, type, title, message, qrId, objectPhoto }) {
  requireDb();

  // Check if notification already exists for this qrId and type (prevents duplicates)
  if (qrId && type) {
    const existing = await dbClient.queryOne(`
      SELECT id FROM notifications
      WHERE user_address = $1 AND qr_id = $2 AND type = $3 AND dismissed_at IS NULL
    `, [userAddress, qrId, type]);

    if (existing) {
      console.log(`   ℹ️  Notification already exists for ${qrId}/${type}, skipping`);
      return existing.id;
    }
  }

  const result = await dbClient.insert('notifications', {
    user_address: userAddress,
    type,
    title,
    message,
    qr_id: qrId,
    object_photo: objectPhoto,
    created_at: new Date()
  });

  console.log(`   🔔 DB: Created notification for ${userAddress}: ${title}`);
  return result?.id || null;
}

/**
 * Get undismissed notifications for a user
 */
async function getNotifications(userAddress) {
  if (!userAddress) return [];
  requireDb();

  const rows = await dbClient.queryAll(`
    SELECT id, type, title, message, qr_id as "qrId", object_photo as "objectPhoto",
           read_at as "readAt", created_at as "createdAt"
    FROM notifications
    WHERE user_address = $1 AND dismissed_at IS NULL
    ORDER BY created_at DESC
    LIMIT 50
  `, [userAddress]);

  return rows;
}

/**
 * Dismiss a notification
 */
async function dismissNotification(notificationId, userAddress) {
  if (!notificationId) return false;
  requireDb();

  await dbClient.query(
    'UPDATE notifications SET dismissed_at = NOW() WHERE id = $1 AND user_address = $2',
    [notificationId, userAddress]
  );
  return true;
}

/**
 * Dismiss all notifications for a user
 */
async function dismissAllNotifications(userAddress) {
  if (!userAddress) return false;
  requireDb();

  await dbClient.query(
    'UPDATE notifications SET dismissed_at = NOW() WHERE user_address = $1 AND dismissed_at IS NULL',
    [userAddress]
  );
  return true;
}

// ============================================
// Client Log Functions
// ============================================

/**
 * Store client logs
 */
async function storeClientLogs(logs, userAddress) {
  if (!logs?.length) return { stored: 0, errors: 0 };
  requireDb();

  let stored = 0;
  let errors = 0;

  for (const log of logs) {
    try {
      await dbClient.insert('client_logs', {
        session_id: log.sessionId || null,
        user_address: userAddress,
        level: log.level,
        message: (log.message || '').substring(0, 5000),
        context: log.context || {},
        device_info: log.deviceInfo || null,
        stack: log.stack ? log.stack.substring(0, 10000) : null,
        client_timestamp: log.timestamp ? new Date(log.timestamp) : null,
        server_timestamp: new Date()
      });
      stored++;
    } catch (err) {
      console.error(`⚠️ Failed to store client log (level=${log.level}):`, err.message);
      errors++;
    }
  }

  return { stored, errors };
}

/**
 * Clean up old client logs
 */
async function cleanupOldLogs(retentionDays = 30) {
  requireDb();

  // Validate retentionDays is a positive integer to prevent injection
  const days = Math.max(1, Math.floor(Number(retentionDays) || 30));

  const result = await dbClient.query(
    `DELETE FROM client_logs WHERE server_timestamp < NOW() - $1::interval`,
    [`${days} days`]
  );
  const deleted = result?.rowCount || 0;
  if (deleted > 0) {
    console.log(`🧹 Cleaned up ${deleted} old client logs (>${retentionDays} days)`);
  }
  return deleted;
}

/**
 * Query client logs
 */
async function queryClientLogs(filters = {}) {
  requireDb();

  let sql = 'SELECT * FROM client_logs WHERE 1=1';
  const params = [];
  let paramIndex = 1;

  if (filters.sessionId) {
    sql += ` AND session_id = $${paramIndex++}`;
    params.push(filters.sessionId);
  }

  if (filters.userAddress) {
    sql += ` AND user_address = $${paramIndex++}`;
    params.push(filters.userAddress);
  }

  if (filters.level) {
    sql += ` AND level = $${paramIndex++}`;
    params.push(filters.level);
  }

  if (filters.since) {
    sql += ` AND server_timestamp >= $${paramIndex++}`;
    params.push(new Date(filters.since));
  }

  sql += ' ORDER BY server_timestamp DESC';

  if (filters.limit) {
    sql += ` LIMIT $${paramIndex++}`;
    params.push(filters.limit);
  }

  return await dbClient.queryAll(sql, params);
}

/**
 * Get data summary for debug/admin endpoint
 * Includes sharing stats, media breakdown, and engagement metrics
 */
async function getDataSummary() {
  if (!dbClient.isEnabled()) {
    return { totalUsers: 0, totalMemryBoxes: 0, totalMemories: 0, users: [] };
  }

  const summary = await dbClient.queryOne(`
    SELECT
      (SELECT COUNT(*) FROM users) as total_users,
      (SELECT COUNT(*) FROM memryboxes) as total_memryboxes,
      (SELECT COUNT(*) FROM memories) as total_memories
  `);

  const usersWithBoxes = await dbClient.queryAll(`
    SELECT
      u.address,
      COUNT(m.id) as box_count,
      ARRAY_AGG(m.id) as box_ids
    FROM users u
    LEFT JOIN memryboxes m ON m.owner_id = u.id
    GROUP BY u.id, u.address
    ORDER BY box_count DESC
  `);

  // Sharing stats (multi-recipient feature)
  const sharingStats = await dbClient.queryOne(`
    SELECT
      COUNT(*) as total_shares,
      COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_shares,
      COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted_shares,
      COUNT(CASE WHEN status = 'revoked' THEN 1 END) as revoked_shares,
      COUNT(DISTINCT shared_with) as unique_recipients,
      COUNT(CASE WHEN gift_message IS NOT NULL THEN 1 END) as shares_with_message
    FROM shares
  `);

  // Media type breakdown
  const mediaStats = await dbClient.queryOne(`
    SELECT
      COUNT(CASE WHEN file_type ILIKE '%image%' THEN 1 END) as images,
      COUNT(CASE WHEN file_type ILIKE '%video%' THEN 1 END) as videos,
      COUNT(CASE WHEN file_type ILIKE '%audio%' THEN 1 END) as audio,
      COUNT(CASE WHEN file_type ILIKE '%text%' OR file_type = 'text' THEN 1 END) as text_notes
    FROM memories
  `);

  // Unlock/engagement stats
  const unlockStats = await dbClient.queryOne(`
    SELECT
      COUNT(*) as total_unlocks,
      COUNT(DISTINCT user_id) as unique_scanners
    FROM unlocks
  `);

  return {
    totalUsers: parseInt(summary?.total_users || 0),
    totalMemryBoxes: parseInt(summary?.total_memryboxes || 0),
    totalMemories: parseInt(summary?.total_memories || 0),
    users: usersWithBoxes.map(u => ({
      userAddress: u.address.substring(0, 20) + '...',
      fullAddress: u.address,
      qrCount: parseInt(u.box_count || 0),
      qrIds: u.box_ids?.filter(Boolean) || []
    })),
    // New stats
    sharingStats: {
      totalShares: parseInt(sharingStats?.total_shares || 0),
      pendingShares: parseInt(sharingStats?.pending_shares || 0),
      acceptedShares: parseInt(sharingStats?.accepted_shares || 0),
      revokedShares: parseInt(sharingStats?.revoked_shares || 0),
      uniqueRecipients: parseInt(sharingStats?.unique_recipients || 0),
      sharesWithMessage: parseInt(sharingStats?.shares_with_message || 0)
    },
    mediaStats: {
      images: parseInt(mediaStats?.images || 0),
      videos: parseInt(mediaStats?.videos || 0),
      audio: parseInt(mediaStats?.audio || 0),
      textNotes: parseInt(mediaStats?.text_notes || 0)
    },
    unlockStats: {
      totalUnlocks: parseInt(unlockStats?.total_unlocks || 0),
      uniqueScanners: parseInt(unlockStats?.unique_scanners || 0)
    }
  };
}

// ============================================
// Initialization & Health
// ============================================

/**
 * Initialize database connection
 */
async function initialize() {
  if (process.env.DB_ENABLED !== 'true') {
    console.log('🎁 Database disabled (DB_ENABLED !== true)');
    return false;
  }

  const connected = await dbClient.initialize();
  if (!connected) {
    throw new Error('Failed to connect to database');
  }

  // Run migrations
  try {
    const { runMigrations } = require('./migrate.cjs');
    await runMigrations();
  } catch (err) {
    console.warn('⚠️ Migration runner not found or failed:', err.message);
  }

  return true;
}

/**
 * Get database health status
 */
async function getHealth() {
  if (!dbClient.isEnabled()) {
    return { enabled: false, connected: false };
  }

  const stats = await dbClient.getStats();
  return {
    enabled: true,
    connected: dbClient.isConnected(),
    ...stats
  };
}

/**
 * Close database connections
 */
async function close() {
  await dbClient.close();
}

/**
 * Check if database is connected
 */
function isConnected() {
  return dbClient.isConnected();
}

/**
 * Alias for isConnected - for quotaService compatibility
 */
function isInitialized() {
  return dbClient.isConnected();
}

/**
 * Raw SQL query - for quotaService compatibility
 * Note: DB triggers auto-update storage_used, so quota updates are redundant
 * but we keep this for compatibility with existing quotaService code
 */
async function query(sql, params = []) {
  if (!dbClient.isEnabled()) {
    return { rows: [] };
  }
  return await dbClient.query(sql, params);
}

// ============================================
// Admin Functions
// ============================================

/**
 * Get all MemryBoxes that are still processing (indexing_complete = false)
 * Used by admin dashboard to debug stuck items
 */
async function getProcessingQueue() {
  requireDb();

  const rows = await dbClient.queryAll(`
    SELECT
      m.id,
      m.object_name,
      m.user_object_name,
      m.trigger_type,
      m.object_photo,
      m.created_at,
      m.indexing_complete,
      u.email as owner_email,
      u.address as owner_address,
      EXTRACT(EPOCH FROM (NOW() - m.created_at)) / 60 as age_minutes
    FROM memryboxes m
    JOIN users u ON m.owner_id = u.id
    WHERE m.indexing_complete = false AND m.trigger_type = 'object'
    ORDER BY m.created_at ASC
  `);

  return rows.map(row => ({
    id: row.id,
    objectName: row.user_object_name || row.object_name || 'Unnamed',
    triggerType: row.trigger_type,
    objectPhoto: row.object_photo,
    createdAt: row.created_at?.toISOString?.() || row.created_at,
    indexingComplete: row.indexing_complete,
    ownerEmail: row.owner_email,
    ownerAddress: row.owner_address,
    ageMinutes: Math.round(row.age_minutes || 0)
  }));
}

/**
 * Force mark a MemryBox as indexing complete (admin override)
 * @param {string} qrId - The MemryBox ID
 */
async function forceIndexingComplete(qrId) {
  if (!qrId) throw new Error('qrId is required');
  requireDb();

  const result = await dbClient.query(
    'UPDATE memryboxes SET indexing_complete = true WHERE id = $1 RETURNING id',
    [qrId]
  );

  if (result.rowCount === 0) {
    throw new Error('MemryBox not found');
  }

  console.log(`   ✅ DB: Force marked ${qrId} as indexing complete`);
  return true;
}

// ============================================
// URL Mapping Functions
// ============================================

/**
 * Create a short URL mapping
 */
async function createUrlMapping(shortId, targetUrl, metadata = {}) {
  if (!shortId || !targetUrl) throw new Error('shortId and targetUrl are required');
  requireDb();

  await dbClient.insert('url_mappings', {
    short_id: shortId,
    target_url: targetUrl,
    metadata: metadata || {},
    created_at: new Date()
  });

  console.log(`   🔗 DB: URL mapping created: ${shortId}`);
  return { shortId, targetUrl, metadata };
}

/**
 * Get a URL mapping by short ID
 */
async function getUrlMapping(shortId) {
  if (!shortId) return null;
  requireDb();

  const row = await dbClient.queryOne(
    'SELECT * FROM url_mappings WHERE short_id = $1',
    [shortId]
  );

  if (!row) return null;

  return {
    shortId: row.short_id,
    targetUrl: row.target_url,
    metadata: row.metadata || {},
    createdAt: row.created_at
  };
}

// ============================================
// Comments Functions
// ============================================

/**
 * Generate a unique comment ID
 */
function generateCommentId() {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 11);
  return `cmt_${timestamp}_${random}`;
}

/**
 * Get all comments for a memory
 * @param {string} memoryId - The memory ID
 * @returns {Array} - Array of comment objects
 */
async function getCommentsForMemory(memoryId) {
  if (!memoryId) return [];
  requireDb();

  try {
    const rows = await dbClient.queryAll(`
      SELECT c.*, u.address as commenter_address, u.email as commenter_email, u.display_name as commenter_name
      FROM comments c
      LEFT JOIN users u ON c.commenter_id = u.id
      WHERE c.memory_id = $1
      ORDER BY c.created_at ASC
    `, [memoryId]);

    return rows.map(row => ({
      id: row.id,
      memoryId: row.memory_id,
      commenterId: row.commenter_id,
      commenterAddress: row.commenter_address,
      commenterEmail: row.commenter_email,
      commenterName: row.commenter_name,
      commentType: row.comment_type,
      textContent: row.text_content,
      audioStorageId: row.audio_storage_id,
      audioFileName: row.audio_file_name,
      audioFileSize: row.audio_file_size,
      audioDuration: row.audio_duration,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  } catch (err) {
    // Handle case where comments table doesn't exist yet (migration pending)
    if (err.message && err.message.includes('comments')) {
      console.log('   ⚠️ Comments table not found, returning empty array');
      return [];
    }
    throw err;
  }
}

/**
 * Get comment count for a memory
 * @param {string} memoryId - The memory ID
 * @returns {number} - Number of comments
 */
async function getCommentCount(memoryId) {
  if (!memoryId) return 0;
  requireDb();

  const result = await dbClient.queryOne(
    'SELECT COUNT(*) as count FROM comments WHERE memory_id = $1',
    [memoryId]
  );
  return parseInt(result?.count || 0);
}

/**
 * Get comment counts for multiple memories (batch)
 * @param {Array<string>} memoryIds - Array of memory IDs
 * @returns {Object} - Map of memoryId -> count
 */
async function getCommentCounts(memoryIds) {
  if (!memoryIds || memoryIds.length === 0) return {};
  requireDb();

  try {
    const rows = await dbClient.queryAll(`
      SELECT memory_id, COUNT(*) as count
      FROM comments
      WHERE memory_id = ANY($1)
      GROUP BY memory_id
    `, [memoryIds]);

    const counts = {};
    for (const row of rows) {
      counts[row.memory_id] = parseInt(row.count);
    }
    return counts;
  } catch (err) {
    // Handle case where comments table doesn't exist yet
    if (err.message && err.message.includes('comments')) {
      console.log('   ⚠️ Comments table not found, returning empty counts');
      return {};
    }
    throw err;
  }
}

/**
 * Create a new text comment
 * @param {string} memoryId - The memory ID
 * @param {number} commenterId - The user ID of commenter
 * @param {string} textContent - The comment text
 * @returns {Object} - The created comment
 */
async function createTextComment(memoryId, commenterId, textContent) {
  if (!memoryId || !commenterId || !textContent) {
    throw new Error('memoryId, commenterId, and textContent are required');
  }
  requireDb();

  const id = generateCommentId();
  const now = new Date();

  await dbClient.insert('comments', {
    id,
    memory_id: memoryId,
    commenter_id: commenterId,
    comment_type: 'text',
    text_content: textContent.trim(),
    created_at: now,
    updated_at: now
  });

  console.log(`   💬 DB: Created text comment ${id} on memory ${memoryId}`);

  // Fetch and return the complete comment with user info
  const comment = await getCommentById(id);
  return comment;
}

/**
 * Create a new voice comment
 * @param {string} memoryId - The memory ID
 * @param {number} commenterId - The user ID of commenter
 * @param {Object} audioInfo - { storageId, fileName, fileSize, duration }
 * @returns {Object} - The created comment
 */
async function createVoiceComment(memoryId, commenterId, audioInfo) {
  if (!memoryId || !commenterId || !audioInfo?.storageId) {
    throw new Error('memoryId, commenterId, and audioInfo.storageId are required');
  }
  requireDb();

  const id = generateCommentId();
  const now = new Date();

  await dbClient.insert('comments', {
    id,
    memory_id: memoryId,
    commenter_id: commenterId,
    comment_type: 'voice',
    audio_storage_id: audioInfo.storageId,
    audio_file_name: audioInfo.fileName || 'voice_comment.webm',
    audio_file_size: audioInfo.fileSize || 0,
    audio_duration: audioInfo.duration || null,
    created_at: now,
    updated_at: now
  });

  console.log(`   🎤 DB: Created voice comment ${id} on memory ${memoryId}`);

  // Fetch and return the complete comment with user info
  const comment = await getCommentById(id);
  return comment;
}

/**
 * Get a single comment by ID
 * @param {string} commentId - The comment ID
 * @returns {Object|null} - The comment or null
 */
async function getCommentById(commentId) {
  if (!commentId) return null;
  requireDb();

  const row = await dbClient.queryOne(`
    SELECT c.*, u.address as commenter_address, u.email as commenter_email, u.display_name as commenter_name
    FROM comments c
    LEFT JOIN users u ON c.commenter_id = u.id
    WHERE c.id = $1
  `, [commentId]);

  if (!row) return null;

  return {
    id: row.id,
    memoryId: row.memory_id,
    commenterId: row.commenter_id,
    commenterAddress: row.commenter_address,
    commenterEmail: row.commenter_email,
    commenterName: row.commenter_name,
    commentType: row.comment_type,
    textContent: row.text_content,
    audioStorageId: row.audio_storage_id,
    audioFileName: row.audio_file_name,
    audioFileSize: row.audio_file_size,
    audioDuration: row.audio_duration,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

/**
 * Delete a comment by ID
 * @param {string} commentId - The comment ID
 * @returns {Object|null} - The deleted comment (for cleanup) or null
 */
async function deleteComment(commentId) {
  if (!commentId) return null;
  requireDb();

  // First get the comment to return its data (for audio cleanup)
  const comment = await getCommentById(commentId);
  if (!comment) return null;

  await dbClient.query('DELETE FROM comments WHERE id = $1', [commentId]);
  console.log(`   🗑️ DB: Deleted comment ${commentId}`);

  return comment;
}

/**
 * Update a text comment
 * @param {string} commentId - The comment ID
 * @param {string} textContent - The new text content
 * @returns {Object|null} - The updated comment or null
 */
async function updateComment(commentId, textContent) {
  if (!commentId || !textContent) return null;
  requireDb();

  // Only text comments can be edited
  const comment = await getCommentById(commentId);
  if (!comment || comment.commentType !== 'text') {
    return null;
  }

  await dbClient.query(
    'UPDATE comments SET text_content = $1, updated_at = NOW() WHERE id = $2',
    [textContent.trim(), commentId]
  );
  console.log(`   ✏️ DB: Updated comment ${commentId}`);

  // Return updated comment
  return await getCommentById(commentId);
}

/**
 * Get comment by audio storage ID (for download permission checks)
 * @param {string} audioStorageId - The R2 storage ID
 * @returns {Object|null} - The comment or null
 */
async function getCommentByAudioStorageId(audioStorageId) {
  if (!audioStorageId) return null;
  requireDb();

  const row = await dbClient.queryOne(`
    SELECT c.*, m.qr_id as memrybox_id
    FROM comments c
    JOIN memories m ON c.memory_id = m.id
    WHERE c.audio_storage_id = $1
  `, [audioStorageId]);

  if (!row) return null;

  return {
    id: row.id,
    memoryId: row.memory_id,
    memryBoxId: row.memrybox_id,
    commenterId: row.commenter_id,
    commentType: row.comment_type,
    audioStorageId: row.audio_storage_id,
    audioFileName: row.audio_file_name,
    audioFileSize: row.audio_file_size
  };
}

// ============================================
// Gallery Narrations
// ============================================

/**
 * Create a gallery narration for a MemryBox
 * @param {Object} data - Narration data
 * @param {number} data.memryboxId - The MemryBox ID
 * @param {string} data.storageId - R2/GCS storage path
 * @param {string} data.fileName - Original filename
 * @param {number} data.fileSize - File size in bytes
 * @param {number} data.duration - Duration in seconds
 * @param {string} data.mimeType - MIME type (audio/webm, audio/mp4, etc.)
 * @param {Array} data.navigationTimeline - Array of {timestamp, slideIndex} objects
 * @param {string} data.createdBy - User address who recorded
 * @returns {Object} - Created narration record
 */
async function createNarration(data) {
  requireDb();

  console.log(`   🔍 DB DEBUG: createNarration received data:`, {
    memryboxId: data.memryboxId,
    storageId: data.storageId,
    fileName: data.fileName,
    fileSize: data.fileSize,
    duration: data.duration,
    mimeType: data.mimeType,
    timelineLength: data.navigationTimeline?.length,
    createdBy: data.createdBy,
    isPublished: data.isPublished,
    draftVersion: data.draftVersion
  });

  const result = await dbClient.queryOne(`
    INSERT INTO gallery_narrations (
      memrybox_id,
      storage_id,
      file_name,
      file_size,
      duration,
      mime_type,
      navigation_timeline,
      created_by,
      is_published,
      published_at,
      draft_version
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *
  `, [
    data.memryboxId,
    data.storageId,
    data.fileName,
    data.fileSize,
    data.duration,
    data.mimeType,
    JSON.stringify(data.navigationTimeline),
    data.createdBy,
    data.isPublished !== undefined ? data.isPublished : false,
    data.publishedAt || null,
    data.draftVersion || 1
  ]);

  console.log(`   🎙️ DB: Created gallery narration for MemryBox ${data.memryboxId} (published: ${result.is_published})`);

  return {
    id: result.id,
    memryboxId: result.memrybox_id,
    storageId: result.storage_id,
    fileName: result.file_name,
    fileSize: result.file_size,
    duration: result.duration,
    mimeType: result.mime_type,
    navigationTimeline: result.navigation_timeline,
    createdBy: result.created_by,
    createdAt: result.created_at.toISOString(),
    isPublished: result.is_published,
    publishedAt: result.published_at ? result.published_at.toISOString() : null,
    draftVersion: result.draft_version
  };
}

/**
 * Get gallery narration for a MemryBox
 * @param {number} memryboxId - The MemryBox ID
 * @returns {Object|null} - Narration record or null if not found
 */
async function getNarration(memryboxId) {
  if (!memryboxId) return null;
  requireDb();

  const result = await dbClient.queryOne(`
    SELECT * FROM gallery_narrations
    WHERE memrybox_id = $1
    ORDER BY draft_version DESC, created_at DESC
    LIMIT 1
  `, [memryboxId]);

  if (!result) return null;

  return {
    id: result.id,
    memryboxId: result.memrybox_id,
    storageId: result.storage_id,
    fileName: result.file_name,
    fileSize: result.file_size,
    duration: result.duration,
    mimeType: result.mime_type,
    navigationTimeline: result.navigation_timeline,
    createdBy: result.created_by,
    createdAt: result.created_at.toISOString(),
    isPublished: result.is_published,
    publishedAt: result.published_at ? result.published_at.toISOString() : null,
    draftVersion: result.draft_version
  };
}

/**
 * Delete gallery narration for a MemryBox
 * @param {number} memryboxId - The MemryBox ID
 * @returns {boolean} - True if deleted, false if not found
 */
async function deleteNarration(memryboxId) {
  if (!memryboxId) throw new Error('memryboxId is required');
  requireDb();

  console.log(`   🗑️ DB: Attempting to delete DRAFT narration for MemryBox ${memryboxId}...`);

  // CRITICAL: Only delete UNPUBLISHED narrations (drafts)
  // Published narrations must be preserved to avoid data corruption
  const result = await dbClient.query(`
    DELETE FROM gallery_narrations
    WHERE memrybox_id = $1
      AND is_published = FALSE
    RETURNING id
  `, [memryboxId]);

  if (result.rows && result.rows.length > 0) {
    console.log(`   🗑️ DB: Draft narration deleted successfully for MemryBox ${memryboxId} (id: ${result.rows[0].id})`);
    return true;
  } else {
    console.warn(`   ⚠️ DB: No draft narration found for MemryBox ${memryboxId}`);
    return false;
  }
}

/**
 * Get published narration for a MemryBox (for viewers)
 * @param {number} memryboxId - The MemryBox ID
 * @returns {Object|null} - Published narration record or null if not found
 */
async function getPublishedNarration(memryboxId) {
  if (!memryboxId) return null;
  requireDb();

  const result = await dbClient.queryOne(`
    SELECT * FROM gallery_narrations
    WHERE memrybox_id = $1 AND is_published = TRUE
    LIMIT 1
  `, [memryboxId]);

  if (!result) return null;

  return {
    id: result.id,
    memryboxId: result.memrybox_id,
    storageId: result.storage_id,
    fileName: result.file_name,
    fileSize: result.file_size,
    duration: result.duration,
    mimeType: result.mime_type,
    navigationTimeline: result.navigation_timeline,
    createdBy: result.created_by,
    createdAt: result.created_at.toISOString(),
    isPublished: result.is_published,
    publishedAt: result.published_at ? result.published_at.toISOString() : null,
    draftVersion: result.draft_version
  };
}

/**
 * Get draft narration for a MemryBox (for owners editing)
 * @param {number} memryboxId - The MemryBox ID
 * @returns {Object|null} - Draft narration record or null if not found
 */
async function getDraftNarration(memryboxId) {
  if (!memryboxId) return null;
  requireDb();

  // DEBUG: Check what narrations exist for this memrybox
  const allNarrations = await dbClient.query(`
    SELECT id, is_published, is_active, version, draft_version, created_at
    FROM gallery_narrations
    WHERE memrybox_id = $1
    ORDER BY draft_version DESC, created_at DESC
  `, [memryboxId]);
  console.log(`   🔍 DEBUG [getDraftNarration] Found ${allNarrations.rows.length} narrations for memrybox ${memryboxId}:`,
    allNarrations.rows.map(n => ({
      id: n.id,
      isPublished: n.is_published,
      isActive: n.is_active,
      version: n.version,
      draftVersion: n.draft_version
    }))
  );

  const result = await dbClient.queryOne(`
    SELECT * FROM gallery_narrations
    WHERE memrybox_id = $1
    ORDER BY draft_version DESC, created_at DESC
    LIMIT 1
  `, [memryboxId]);

  if (!result) return null;


  return {
    id: result.id,
    memryboxId: result.memrybox_id,
    storageId: result.storage_id,
    fileName: result.file_name,
    fileSize: result.file_size,
    duration: result.duration,
    mimeType: result.mime_type,
    navigationTimeline: result.navigation_timeline,
    createdBy: result.created_by,
    createdAt: result.created_at.toISOString(),
    isPublished: result.is_published,
    publishedAt: result.published_at ? result.published_at.toISOString() : null,
    draftVersion: result.draft_version
  };
}

/**
 * Publish a narration (make it live for viewers)
 * @param {number} narrationId - The narration ID to publish
 * @param {number} memryboxId - The MemryBox ID
 * @returns {boolean} - True if published successfully
 */
async function publishNarration(narrationId, memryboxId) {
  if (!narrationId || !memryboxId) {
    throw new Error('narrationId and memryboxId are required');
  }
  requireDb();

  console.log(`   📢 DB: Publishing narration ${narrationId} for MemryBox ${memryboxId}...`);

  // BEGIN TRANSACTION for atomic publish
  await dbClient.query('BEGIN');

  try {
    // 1. Fetch current memories to create snapshot
    console.log(`   📸 DB: Creating memory snapshot...`);
    const memoriesResult = await dbClient.query(`
      SELECT
        id,
        COALESCE(display_order, 0) as display_order,
        thumbnail,
        storage_id,
        COALESCE(name, file_name) as display_name,
        file_name,
        file_type,
        file_size
      FROM memories
      WHERE memrybox_id = $1
      ORDER BY COALESCE(display_order, 0), created_at
    `, [memryboxId]);

    const memorySnapshot = memoriesResult.rows.map(m => ({
      id: m.id,
      displayOrder: m.display_order,
      thumbnail: m.thumbnail,
      storageId: m.storage_id,
      displayName: m.display_name,
      fileName: m.file_name,
      fileType: m.file_type,
      fileSize: m.file_size
    }));

    console.log(`   📸 DB: Snapshot created with ${memorySnapshot.length} memories`);

    // 2. Mark any existing active published narration as inactive
    const oldNarrationResult = await dbClient.query(`
      UPDATE gallery_narrations
      SET is_active = FALSE, replaced_by = $1
      WHERE memrybox_id = $2
        AND is_published = TRUE
        AND is_active = TRUE
        AND id != $1
      RETURNING id, version
    `, [narrationId, memryboxId]);

    if (oldNarrationResult.rows.length > 0) {
      const oldNarration = oldNarrationResult.rows[0];
      console.log(`   🔄 DB: Deactivated old narration v${oldNarration.version} (id: ${oldNarration.id})`);
    }

    // 3. Get next version number
    const versionResult = await dbClient.query(`
      SELECT COALESCE(MAX(version), 0) + 1 as next_version
      FROM gallery_narrations
      WHERE memrybox_id = $1
    `, [memryboxId]);
    const nextVersion = versionResult.rows[0].next_version;

    // 4. Update new narration to published with snapshot
    await dbClient.query(`
      UPDATE gallery_narrations
      SET
        is_published = TRUE,
        published_at = NOW(),
        is_active = TRUE,
        version = $1,
        memory_snapshot = $2
      WHERE id = $3
    `, [nextVersion, JSON.stringify(memorySnapshot), narrationId]);

    // 5. Update memrybox with published narration ID and gallery status
    await dbClient.query(`
      UPDATE memryboxes
      SET
        published_narration_id = $1,
        narration_locked = TRUE,
        gallery_status = 'published'
      WHERE id = $2
    `, [narrationId, memryboxId]);

    await dbClient.query('COMMIT');
    console.log(`   ✅ DB: Narration ${narrationId} published as v${nextVersion} with memory snapshot`);
    return true;

  } catch (error) {
    await dbClient.query('ROLLBACK');
    console.error(`   ❌ DB: Failed to publish narration:`, error);
    throw error;
  }
}

/**
 * Unpublish a Gallery (take offline)
 * @param {string} memryboxId - The MemryBox ID
 * @returns {boolean} - True if unpublished successfully
 */
async function unpublishGallery(memryboxId) {
  if (!memryboxId) {
    throw new Error('memryboxId is required');
  }
  requireDb();

  console.log(`   🔒 DB: Unpublishing Gallery for MemryBox ${memryboxId}...`);

  // Mark active narration as inactive (keeps data, just hides from explorers)
  await dbClient.query(`
    UPDATE gallery_narrations
    SET is_active = FALSE
    WHERE memrybox_id = $1
      AND is_published = TRUE
      AND is_active = TRUE
  `, [memryboxId]);

  // Update memrybox status
  await dbClient.query(`
    UPDATE memryboxes
    SET gallery_status = 'unpublished', narration_locked = FALSE
    WHERE id = $1
  `, [memryboxId]);

  console.log(`   ✅ DB: Gallery unpublished for ${memryboxId}`);
  return true;
}

/**
 * Enter edit mode for a published Gallery
 * Creates a draft copy of the published Gallery for editing
 * @param {string} memryboxId - The MemryBox ID
 * @returns {object} - The draft narration created
 */
async function enterGalleryEditMode(memryboxId) {
  if (!memryboxId) {
    throw new Error('memryboxId is required');
  }
  requireDb();

  console.log(`   ✏️ DB: Entering edit mode for Gallery ${memryboxId}...`);

  // DEBUG: Check memrybox gallery_status first
  const memryboxCheck = await dbClient.query(`
    SELECT id, gallery_status
    FROM memryboxes
    WHERE id = $1
  `, [memryboxId]);
  console.log(`   🔍 DEBUG [enterGalleryEditMode] MemryBox status:`, {
    qrId: memryboxCheck.rows[0]?.id,
    galleryStatus: memryboxCheck.rows[0]?.gallery_status
  });

  // DEBUG: Check ALL narrations for this memrybox to see what exists
  const allNarrations = await dbClient.query(`
    SELECT id, is_published, is_active, version, created_at
    FROM gallery_narrations
    WHERE memrybox_id = $1
    ORDER BY version DESC, created_at DESC
  `, [memryboxId]);

  // Get current published narration (most recent, even if inactive)
  // Owners can edit published Galleries regardless of is_active status
  // is_active marks which version explorers see, not whether owners can edit
  const publishedResult = await dbClient.query(`
    SELECT *
    FROM gallery_narrations
    WHERE memrybox_id = $1
      AND is_published = TRUE
    ORDER BY version DESC, created_at DESC
    LIMIT 1
  `, [memryboxId]);

  if (publishedResult.rows.length === 0) {
    console.error(`   ❌ DEBUG [enterGalleryEditMode] MISMATCH DETECTED:`);
    console.error(`      - MemryBox gallery_status: ${memryboxCheck.rows[0]?.gallery_status}`);
    console.error(`      - Narrations with is_published=TRUE: 0`);
    console.error(`      - Total narrations: ${allNarrations.rows.length}`);
    console.error(`      - This indicates data corruption - memrybox says published but narration says unpublished`);
    throw new Error('No published Gallery to edit');
  }

  const published = publishedResult.rows[0];

  // Check if draft already exists
  const existingDraft = await dbClient.query(`
    SELECT *
    FROM gallery_narrations
    WHERE memrybox_id = $1 AND is_published = FALSE
  `, [memryboxId]);

  if (existingDraft.rows.length > 0) {
    console.log(`   ⚠️ DB: Draft already exists (id: ${existingDraft.rows[0].id}), returning existing draft`);
    return existingDraft.rows[0];
  }

  // Create new draft copy
  const draftResult = await dbClient.query(`
    INSERT INTO gallery_narrations (
      memrybox_id,
      storage_id,
      file_name,
      file_size,
      duration,
      mime_type,
      navigation_timeline,
      created_by,
      is_published,
      draft_version
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE, $9)
    RETURNING *
  `, [
    published.memrybox_id,
    published.storage_id,
    published.file_name,
    published.file_size,
    published.duration,
    published.mime_type,
    JSON.stringify(published.navigation_timeline),  // Convert JS object to JSON string for JSONB column
    published.created_by,
    (published.version || 0) + 1  // Next version number
  ]);

  // Do NOT change gallery_status - published Gallery should remain 'published'
  // even while editing (zero-downtime editing principle)
  // The frontend uses isEditingPublishedGallery state to show draft editing UI
  await dbClient.query(`
    UPDATE memryboxes
    SET narration_locked = FALSE
    WHERE id = $1
  `, [memryboxId]);

  console.log(`   ✅ DB: Edit mode entered, draft created (Gallery remains published)`);
  return draftResult.rows[0];
}

// ============================================
// Export All Functions
// ============================================

module.exports = {
  // Setup
  initialize,
  getHealth,
  close,
  isConnected,
  isInitialized,
  query,
  requireDb,

  // Users
  getOrCreateUser,
  getUserByAddress,
  getUsersByAddresses,
  getUserPreferences,
  updateUserPreferences,
  getUserProfile,
  updateUserDisplayName,

  // MemryBoxes
  findMemryBoxOwner,
  getMemryBox,
  getUserMemryBoxes,
  setMemryBox,
  updateMemryBox,
  deleteMemryBox,
  touchMemryBox,
  hasIndexingEmailBeenSent,
  markIndexingEmailSent,
  resetIndexingEmailStatus,
  recordTestVerification,
  isTestVerified,
  getPendingIndexingObjects,
  toggleFavorite,
  updateTags,
  getUserTags,
  getUserTagsWithCounts,
  deleteTagGlobally,
  renameTagGlobally,
  getUserMemryBoxMeta,
  getAllUserMemryBoxMeta,
  getUniqueRecipients,

  // Memories
  getMemories,
  getMemoriesWithOrder,
  addMemory,
  updateMemory,
  deleteMemory,
  getMemoryById,
  getMemoryByStorageId,
  updateMemoryDisplayOrder,
  clearMemoryDisplayOrder,

  // Gallery Narrations
  createNarration,
  getNarration,
  deleteNarration,
  getPublishedNarration,
  getDraftNarration,
  publishNarration,
  unpublishGallery,
  enterGalleryEditMode,

  // Shares
  getSharesForMemryBox,
  getSharesForUser,
  getSharesSentByUser,
  createShareWithInvite,
  updateShareStatus,
  revokeShare,
  getUserRoleForMemryBox,
  getShareById,

  // Scan Bypass
  enableScanBypass,
  disableScanBypass,
  checkScanBypass,
  getShareForUser,
  recordFailedScan,
  resetFailedScanCount,

  // Invites
  getInviteByToken,
  acceptInvite,

  // Unlocks
  recordUnlock,
  isUnlocked,
  getUnlockedBoxes,

  // Object Mappings
  getObjectMapping,
  setObjectMapping,
  deleteObjectMapping,

  // Notifications
  createNotification,
  getNotifications,
  dismissNotification,
  dismissAllNotifications,

  // Client Logs
  storeClientLogs,
  queryClientLogs,
  cleanupOldLogs,

  // Debug
  getDataSummary,

  // Format helpers (for use in index.js)
  formatMemryBoxAsLegacy,
  formatMemoryAsLegacy,
  formatShareAsLegacy,

  // URL Mappings
  createUrlMapping,
  getUrlMapping,

  // Comments
  getCommentsForMemory,
  getCommentCount,
  getCommentCounts,
  createTextComment,
  createVoiceComment,
  getCommentById,
  deleteComment,
  updateComment,
  getCommentByAudioStorageId,

  // Admin
  getProcessingQueue,
  forceIndexingComplete
};
