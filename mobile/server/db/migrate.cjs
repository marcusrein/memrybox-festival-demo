/**
 * PostgreSQL Migration Runner
 *
 * Runs SQL migrations on server startup (if DB_ENABLED).
 * Tracks applied migrations in `_migrations` table.
 *
 * Usage:
 *   const { runMigrations } = require('./db/migrate.cjs');
 *
 *   // During server startup:
 *   await runMigrations();
 *
 *   // Or run directly:
 *   node db/migrate.cjs
 */

const fs = require('fs');
const path = require('path');
const db = require('./client.cjs');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

// Advisory lock ID for preventing concurrent migrations
// This is an arbitrary unique number - using a hash of "memrybox_migrations"
const MIGRATION_LOCK_ID = 0x4D454D5259; // "MEMRY" in hex

/**
 * Try to acquire an advisory lock to prevent concurrent migrations
 * @param {object} client - Database client from pool
 * @returns {boolean} - true if lock acquired, false if another instance holds it
 */
async function acquireMigrationLock(client) {
  const result = await client.query(
    'SELECT pg_try_advisory_lock($1) as acquired',
    [MIGRATION_LOCK_ID]
  );
  return result.rows[0].acquired;
}

/**
 * Release the advisory lock
 * @param {object} client - Database client from pool
 */
async function releaseMigrationLock(client) {
  await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]);
}

/**
 * Ensure the _migrations tracking table exists
 */
async function ensureMigrationsTable() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) UNIQUE NOT NULL,
      applied_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

/**
 * Get list of already applied migrations
 */
async function getAppliedMigrations() {
  const result = await db.queryAll('SELECT name FROM _migrations ORDER BY id');
  return new Set(result.map(row => row.name));
}

/**
 * Get all migration files from the migrations directory
 */
function getMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    console.log('📂 No migrations directory found');
    return [];
  }

  const files = fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith('.sql'))
    .sort(); // Ensures 001_, 002_, etc. run in order

  return files;
}

/**
 * Run a single migration file
 */
async function runMigration(filename) {
  const filepath = path.join(MIGRATIONS_DIR, filename);
  const sql = fs.readFileSync(filepath, 'utf8');

  console.log(`   📄 Running: ${filename}`);

  try {
    // Run migration in a transaction
    await db.transaction(async (client) => {
      // Execute the migration SQL
      await client.query(sql);

      // Record the migration as applied
      await client.query(
        'INSERT INTO _migrations (name) VALUES ($1)',
        [filename]
      );
    });

    console.log(`   ✅ Applied: ${filename}`);
    return true;
  } catch (error) {
    console.error(`   ❌ Failed: ${filename}`);
    console.error(`      Error: ${error.message}`);
    throw error;
  }
}

/**
 * Run all pending migrations
 * Uses PostgreSQL advisory locks to prevent concurrent migrations across instances
 */
async function runMigrations() {
  if (!db.isEnabled()) {
    console.log('🎁 Database disabled - skipping migrations');
    return { applied: [], skipped: true };
  }

  // Initialize database connection if not already done
  if (!db.isConnected()) {
    const connected = await db.initialize();
    if (!connected) {
      console.log('🎁 Database not available - skipping migrations');
      return { applied: [], skipped: true };
    }
  }

  console.log('\n🔄 Running database migrations...');

  // Get a dedicated client for the lock (must use same client for lock/unlock)
  const pool = db.getPool();
  if (!pool) {
    console.log('🎁 Database pool not available - skipping migrations');
    return { applied: [], skipped: true };
  }

  const lockClient = await pool.connect();

  try {
    // Try to acquire advisory lock
    console.log('   🔒 Acquiring migration lock...');
    const lockAcquired = await acquireMigrationLock(lockClient);

    if (!lockAcquired) {
      console.log('   ⏸️  Another instance is running migrations - skipping');
      console.log('   ℹ️  This is normal during rolling deployments');
      lockClient.release();
      return { applied: [], skipped: true, reason: 'lock_held' };
    }

    console.log('   🔓 Migration lock acquired');

    // Ensure migrations table exists
    await ensureMigrationsTable();

    // Get applied and pending migrations
    const applied = await getAppliedMigrations();
    const files = getMigrationFiles();
    const pending = files.filter(f => !applied.has(f));

    if (pending.length === 0) {
      console.log('   ✅ All migrations already applied');
      return { applied: [], skipped: false };
    }

    console.log(`   📋 Found ${pending.length} pending migration(s)`);

    // Run each pending migration
    const newlyApplied = [];
    for (const file of pending) {
      await runMigration(file);
      newlyApplied.push(file);
    }

    console.log(`✅ Applied ${newlyApplied.length} migration(s)\n`);
    return { applied: newlyApplied, skipped: false };

  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    console.error('   Database may be in inconsistent state');
    throw error;
  } finally {
    // Always release the lock and client
    try {
      console.log('   🔒 Releasing migration lock...');
      await releaseMigrationLock(lockClient);
      console.log('   🔓 Migration lock released');
    } catch (unlockError) {
      console.error('   ⚠️  Failed to release lock:', unlockError.message);
    }
    lockClient.release();
  }
}

/**
 * Get migration status
 */
async function getMigrationStatus() {
  if (!db.isConnected()) {
    return { connected: false, applied: [], pending: [] };
  }

  try {
    await ensureMigrationsTable();

    const applied = await getAppliedMigrations();
    const files = getMigrationFiles();
    const pending = files.filter(f => !applied.has(f));

    return {
      connected: true,
      applied: Array.from(applied),
      pending,
      total: files.length
    };
  } catch (error) {
    return {
      connected: false,
      error: error.message
    };
  }
}

/**
 * Rollback the last migration (USE WITH CAUTION)
 * Note: This only removes the migration record, not the schema changes.
 * For true rollback, create a new migration that undoes the changes.
 */
async function rollbackLast() {
  if (!db.isConnected()) {
    console.error('❌ Database not connected');
    return null;
  }

  const result = await db.queryOne(
    'DELETE FROM _migrations WHERE id = (SELECT MAX(id) FROM _migrations) RETURNING name'
  );

  if (result) {
    console.log(`🔙 Rolled back migration record: ${result.name}`);
    console.log('   Note: Schema changes were NOT reverted');
    console.log('   Create a new migration to undo schema changes');
  } else {
    console.log('   No migrations to rollback');
  }

  return result?.name || null;
}

// Export functions
module.exports = {
  runMigrations,
  getMigrationStatus,
  rollbackLast,
  ensureMigrationsTable
};

// Run directly if called as script
if (require.main === module) {
  (async () => {
    try {
      console.log('🚀 Running migrations directly...\n');

      // Load environment variables
      require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

      await runMigrations();

      // Show status
      const status = await getMigrationStatus();
      console.log('\n📊 Migration Status:');
      console.log(`   Applied: ${status.applied?.length || 0}`);
      console.log(`   Pending: ${status.pending?.length || 0}`);

      await db.close();
      process.exit(0);
    } catch (error) {
      console.error('Migration failed:', error);
      process.exit(1);
    }
  })();
}
