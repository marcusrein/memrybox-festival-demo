#!/usr/bin/env node
/**
 * JSON to PostgreSQL Migration Script
 *
 * Migrates all data from JSON files to PostgreSQL database.
 * Safe to run multiple times - uses upserts to handle existing data.
 *
 * Usage:
 *   # Dry run (no changes):
 *   node scripts/migrate-to-postgres.cjs --dry-run
 *
 *   # Actual migration:
 *   node scripts/migrate-to-postgres.cjs
 *
 *   # With verbose output:
 *   node scripts/migrate-to-postgres.cjs --verbose
 *
 * Prerequisites:
 *   - DATABASE_URL environment variable set
 *   - DB_ENABLED=true
 *   - PostgreSQL schema already migrated (run migrations first)
 */

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('../db/client.cjs');

// Data file paths (relative to server directory)
const SERVER_DIR = path.join(__dirname, '..');
const DATA_DIR = path.join(SERVER_DIR, 'data');

const DATA_FILES = {
  userQRAssociations: path.join(DATA_DIR, 'qr-associations.json'),
  userMemories: path.join(DATA_DIR, 'memories.json'),
  objectMappings: path.join(DATA_DIR, 'object-mappings.json'),
  shares: path.join(DATA_DIR, 'shares.json'),
  invites: path.join(DATA_DIR, 'invites.json'),
  userUnlocks: path.join(DATA_DIR, 'user-unlocks.json')
};

// Parse command line args
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const VERBOSE = args.includes('--verbose');

// Stats tracking
const stats = {
  users: { found: 0, migrated: 0, errors: 0 },
  memryboxes: { found: 0, migrated: 0, errors: 0 },
  memories: { found: 0, migrated: 0, errors: 0 },
  shares: { found: 0, migrated: 0, errors: 0 },
  invites: { found: 0, migrated: 0, errors: 0 },
  unlocks: { found: 0, migrated: 0, errors: 0 },
  objectMappings: { found: 0, migrated: 0, errors: 0 }
};

/**
 * Load JSON file safely
 */
function loadJsonFile(filepath) {
  try {
    if (!fs.existsSync(filepath)) {
      console.log(`   ⚠️ File not found: ${path.basename(filepath)}`);
      return null;
    }
    const content = fs.readFileSync(filepath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    console.error(`   ❌ Failed to load ${path.basename(filepath)}:`, error.message);
    return null;
  }
}

/**
 * Convert flattened JSON structure back to nested Map structure
 */
function unflattenUserData(flatData) {
  const result = new Map();
  for (const [key, value] of Object.entries(flatData)) {
    const [userAddress, ...rest] = key.split('_');
    const innerKey = rest.join('_');

    if (!result.has(userAddress)) {
      result.set(userAddress, new Map());
    }
    result.get(userAddress).set(innerKey, value);
  }
  return result;
}

/**
 * Get or create user, return user ID
 */
async function ensureUser(address) {
  if (!address) return null;

  try {
    // Check if user exists
    let user = await db.queryOne('SELECT id FROM users WHERE address = $1', [address]);

    if (!user) {
      if (DRY_RUN) {
        if (VERBOSE) console.log(`      [DRY] Would create user: ${address.substring(0, 10)}...`);
        stats.users.migrated++;
        return { id: 0 }; // Fake ID for dry run
      }

      user = await db.insert('users', {
        address,
        created_at: new Date(),
        last_seen_at: new Date()
      });
      stats.users.migrated++;
      if (VERBOSE) console.log(`      👤 Created user: ${address.substring(0, 10)}...`);
    }
    return user;
  } catch (error) {
    console.error(`      ❌ Failed to ensure user ${address}:`, error.message);
    stats.users.errors++;
    return null;
  }
}

/**
 * Migrate MemryBoxes (userQRAssociations)
 */
async function migrateMemryBoxes() {
  console.log('\n🎁 Migrating MemryBoxes...');

  const data = loadJsonFile(DATA_FILES.userQRAssociations);
  if (!data) return;

  const userAssociations = unflattenUserData(data);

  for (const [userAddress, qrMap] of userAssociations.entries()) {
    stats.users.found++;
    const user = await ensureUser(userAddress);
    if (!user) continue;

    for (const [qrId, association] of qrMap.entries()) {
      stats.memryboxes.found++;

      if (DRY_RUN) {
        if (VERBOSE) console.log(`   [DRY] Would migrate MemryBox: ${qrId}`);
        stats.memryboxes.migrated++;
        continue;
      }

      try {
        await db.upsert('memryboxes', {
          id: qrId,
          owner_id: user.id,
          object_name: association.objectName,
          user_object_name: association.userObjectName,
          description: association.description,
          trigger_type: association.triggerType || 'object',
          object_photo: association.objectPhoto,
          created_at: association.createdAt ? new Date(association.createdAt) : new Date(),
          sealed_at: association.sealedAt ? new Date(association.sealedAt) : null,
          indexing_complete: association.indexingComplete || false
        }, 'id');

        stats.memryboxes.migrated++;
        if (VERBOSE) console.log(`   ✅ Migrated MemryBox: ${qrId}`);
      } catch (error) {
        console.error(`   ❌ Failed to migrate MemryBox ${qrId}:`, error.message);
        stats.memryboxes.errors++;
      }
    }
  }
}

/**
 * Migrate Memories
 */
async function migrateMemories() {
  console.log('\n🎬 Migrating Memories...');

  const data = loadJsonFile(DATA_FILES.userMemories);
  if (!data) return;

  const userMemories = unflattenUserData(data);

  for (const [userAddress, qrMap] of userMemories.entries()) {
    const user = await ensureUser(userAddress);
    if (!user) continue;

    for (const [qrId, memories] of qrMap.entries()) {
      if (!Array.isArray(memories)) continue;

      for (const memory of memories) {
        stats.memories.found++;

        if (DRY_RUN) {
          if (VERBOSE) console.log(`   [DRY] Would migrate Memory: ${memory.id}`);
          stats.memories.migrated++;
          continue;
        }

        try {
          await db.upsert('memories', {
            id: memory.id,
            memrybox_id: qrId,
            uploader_id: user.id,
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
          }, 'id');

          stats.memories.migrated++;
          if (VERBOSE) console.log(`   ✅ Migrated Memory: ${memory.id}`);
        } catch (error) {
          console.error(`   ❌ Failed to migrate Memory ${memory.id}:`, error.message);
          stats.memories.errors++;
        }
      }
    }
  }
}

/**
 * Migrate Shares
 */
async function migrateShares() {
  console.log('\n🤝 Migrating Shares...');

  const data = loadJsonFile(DATA_FILES.shares);
  if (!data) return;

  for (const [shareId, share] of Object.entries(data)) {
    stats.shares.found++;

    if (DRY_RUN) {
      if (VERBOSE) console.log(`   [DRY] Would migrate Share: ${shareId}`);
      stats.shares.migrated++;
      continue;
    }

    try {
      const owner = share.ownerAddress ? await ensureUser(share.ownerAddress) : null;

      await db.upsert('shares', {
        id: shareId,
        memrybox_id: share.qrId,
        owner_id: owner?.id,
        shared_with: share.sharedWith,
        role: share.role || 'viewer',
        status: share.status || 'pending',
        gift_from_name: share.giftFromName,
        gift_message: share.giftMessage,
        created_at: share.createdAt ? new Date(share.createdAt) : new Date(),
        accepted_at: share.acceptedAt ? new Date(share.acceptedAt) : null
      }, 'id');

      stats.shares.migrated++;
      if (VERBOSE) console.log(`   ✅ Migrated Share: ${shareId}`);
    } catch (error) {
      console.error(`   ❌ Failed to migrate Share ${shareId}:`, error.message);
      stats.shares.errors++;
    }
  }
}

/**
 * Migrate Invites
 */
async function migrateInvites() {
  console.log('\n📧 Migrating Invites...');

  const data = loadJsonFile(DATA_FILES.invites);
  if (!data) return;

  for (const [token, invite] of Object.entries(data)) {
    stats.invites.found++;

    if (DRY_RUN) {
      if (VERBOSE) console.log(`   [DRY] Would migrate Invite: ${token.substring(0, 20)}...`);
      stats.invites.migrated++;
      continue;
    }

    try {
      await db.upsert('invites', {
        token,
        share_id: invite.shareId,
        email: invite.email,
        created_at: invite.createdAt ? new Date(invite.createdAt) : new Date(),
        expires_at: new Date(invite.expiresAt),
        used_at: invite.usedAt ? new Date(invite.usedAt) : null
      }, 'token');

      stats.invites.migrated++;
      if (VERBOSE) console.log(`   ✅ Migrated Invite: ${token.substring(0, 20)}...`);
    } catch (error) {
      console.error(`   ❌ Failed to migrate Invite:`, error.message);
      stats.invites.errors++;
    }
  }
}

/**
 * Migrate Unlocks
 */
async function migrateUnlocks() {
  console.log('\n🔓 Migrating Unlocks...');

  const data = loadJsonFile(DATA_FILES.userUnlocks);
  if (!data) return;

  for (const [key, unlockData] of Object.entries(data)) {
    stats.unlocks.found++;

    // Parse the flattened key: userAddress_qrId
    const parts = key.split('_');
    if (parts.length < 2) {
      console.warn(`   ⚠️ Invalid unlock key format: ${key}`);
      continue;
    }

    // Handle addresses that might contain underscores (unlikely but safe)
    const userAddress = parts[0];
    const qrId = parts.slice(1).join('_');

    if (DRY_RUN) {
      if (VERBOSE) console.log(`   [DRY] Would migrate Unlock: ${userAddress.substring(0, 10)}... -> ${qrId}`);
      stats.unlocks.migrated++;
      continue;
    }

    try {
      const user = await ensureUser(userAddress);
      if (!user) continue;

      // Use raw query for upsert with composite unique constraint
      await db.query(`
        INSERT INTO unlocks (user_id, memrybox_id, unlocked_at, expires_at)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, memrybox_id)
        DO UPDATE SET unlocked_at = $3, expires_at = $4
      `, [
        user.id,
        qrId,
        new Date(unlockData.unlockedAt),
        new Date(unlockData.expiresAt)
      ]);

      stats.unlocks.migrated++;
      if (VERBOSE) console.log(`   ✅ Migrated Unlock: ${userAddress.substring(0, 10)}... -> ${qrId}`);
    } catch (error) {
      console.error(`   ❌ Failed to migrate Unlock:`, error.message);
      stats.unlocks.errors++;
    }
  }
}

/**
 * Migrate Object Mappings
 */
async function migrateObjectMappings() {
  console.log('\n🎯 Migrating Object Mappings...');

  const data = loadJsonFile(DATA_FILES.objectMappings);
  if (!data) return;

  for (const [objectId, mapping] of Object.entries(data)) {
    stats.objectMappings.found++;

    if (DRY_RUN) {
      if (VERBOSE) console.log(`   [DRY] Would migrate Object Mapping: ${objectId}`);
      stats.objectMappings.migrated++;
      continue;
    }

    try {
      await db.upsert('object_mappings', {
        object_id: objectId,
        memrybox_id: mapping.qrId,
        metadata: { objectName: mapping.objectName },
        created_at: mapping.createdAt ? new Date(mapping.createdAt) : new Date()
      }, 'object_id');

      stats.objectMappings.migrated++;
      if (VERBOSE) console.log(`   ✅ Migrated Object Mapping: ${objectId}`);
    } catch (error) {
      console.error(`   ❌ Failed to migrate Object Mapping ${objectId}:`, error.message);
      stats.objectMappings.errors++;
    }
  }
}

/**
 * Print migration report
 */
function printReport() {
  console.log('\n' + '='.repeat(50));
  console.log('📊 MIGRATION REPORT');
  console.log('='.repeat(50));

  if (DRY_RUN) {
    console.log('⚠️  DRY RUN MODE - No changes were made\n');
  }

  const categories = [
    ['Users', stats.users],
    ['MemryBoxes', stats.memryboxes],
    ['Memories', stats.memories],
    ['Shares', stats.shares],
    ['Invites', stats.invites],
    ['Unlocks', stats.unlocks],
    ['Object Mappings', stats.objectMappings]
  ];

  for (const [name, stat] of categories) {
    const status = stat.errors > 0 ? '⚠️' : '✅';
    console.log(`${status} ${name}:`);
    console.log(`   Found: ${stat.found}`);
    console.log(`   Migrated: ${stat.migrated}`);
    if (stat.errors > 0) {
      console.log(`   Errors: ${stat.errors}`);
    }
    console.log();
  }

  // Summary
  const totalFound = Object.values(stats).reduce((sum, s) => sum + s.found, 0);
  const totalMigrated = Object.values(stats).reduce((sum, s) => sum + s.migrated, 0);
  const totalErrors = Object.values(stats).reduce((sum, s) => sum + s.errors, 0);

  console.log('='.repeat(50));
  console.log(`📈 TOTALS:`);
  console.log(`   Records found: ${totalFound}`);
  console.log(`   Records migrated: ${totalMigrated}`);
  console.log(`   Errors: ${totalErrors}`);
  console.log('='.repeat(50));

  if (totalErrors > 0) {
    console.log('\n⚠️  Migration completed with errors. Please review the logs above.');
  } else if (DRY_RUN) {
    console.log('\n✅ Dry run complete. Run without --dry-run to perform actual migration.');
  } else {
    console.log('\n✅ Migration completed successfully!');
  }
}

/**
 * Main migration function
 */
async function main() {
  console.log('🚀 MemryBox JSON to PostgreSQL Migration');
  console.log('='.repeat(50));

  if (DRY_RUN) {
    console.log('🔍 DRY RUN MODE - No changes will be made');
  }

  if (VERBOSE) {
    console.log('📝 VERBOSE MODE - Detailed output enabled');
  }

  // Check environment
  if (!process.env.DATABASE_URL) {
    console.error('❌ DATABASE_URL not set. Please configure your environment.');
    process.exit(1);
  }

  // Initialize database
  console.log('\n🔌 Connecting to PostgreSQL...');
  const connected = await db.initialize();
  if (!connected) {
    console.error('❌ Failed to connect to PostgreSQL');
    process.exit(1);
  }
  console.log('✅ Connected to PostgreSQL');

  // Run migrations to ensure schema exists
  console.log('\n🔄 Ensuring database schema is up to date...');
  const { runMigrations } = require('../db/migrate.cjs');
  await runMigrations();

  // Run data migration
  try {
    await migrateMemryBoxes();
    await migrateMemories();
    await migrateShares();
    await migrateInvites();
    await migrateUnlocks();
    await migrateObjectMappings();
  } catch (error) {
    console.error('\n❌ Migration failed with error:', error.message);
    console.error(error.stack);
  }

  // Print report
  printReport();

  // Close database
  await db.close();
  process.exit(stats.objectMappings.errors + stats.unlocks.errors > 0 ? 1 : 0);
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('Unhandled error:', error);
    process.exit(1);
  });
}

module.exports = { main };
