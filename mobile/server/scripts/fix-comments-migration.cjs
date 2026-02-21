#!/usr/bin/env node
/**
 * Fix Comments Migration Script
 *
 * This script:
 * 1. Removes failed migration entries from _migrations table
 * 2. Runs the 021_comments.sql migration
 *
 * Usage: node scripts/fix-comments-migration.cjs
 *
 * Requires DATABASE_URL environment variable
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL environment variable is required');
  console.error('   Set it in .env or export DATABASE_URL=...');
  process.exit(1);
}

async function main() {
  console.log('🔧 Comments Migration Fix Script');
  console.log('================================\n');

  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_URL.includes('railway') ? { rejectUnauthorized: false } : false
  });

  try {
    // Test connection
    console.log('📊 Connecting to database...');
    const client = await pool.connect();
    console.log('✅ Connected\n');

    // Step 1: Check current state of _migrations
    console.log('📋 Current migrations state:');
    const migrations = await client.query(
      "SELECT name, applied_at FROM _migrations ORDER BY applied_at DESC LIMIT 10"
    );
    for (const row of migrations.rows) {
      console.log(`   - ${row.name} (${row.applied_at.toISOString()})`);
    }
    console.log('');

    // Step 2: Check if comments table exists
    const tableCheck = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'comments'
      )
    `);
    const commentsTableExists = tableCheck.rows[0].exists;
    console.log(`📊 Comments table exists: ${commentsTableExists ? '✅ YES' : '❌ NO'}\n`);

    // Step 3: Remove problematic migration entries
    console.log('🗑️  Removing problematic migration entries...');

    // Remove 100_fresh_schema if present (shouldn't auto-run)
    const del100 = await client.query(
      "DELETE FROM _migrations WHERE name = '100_fresh_schema.sql' RETURNING name"
    );
    if (del100.rowCount > 0) {
      console.log('   ✅ Removed 100_fresh_schema.sql entry');
    }

    // Remove 021_comments if comments table doesn't exist (failed migration)
    if (!commentsTableExists) {
      const del021 = await client.query(
        "DELETE FROM _migrations WHERE name = '021_comments.sql' RETURNING name"
      );
      if (del021.rowCount > 0) {
        console.log('   ✅ Removed 021_comments.sql entry (table was not created)');
      }

      // Also check 020 since it might have been recorded but not run
      const idx020Check = await client.query(`
        SELECT EXISTS (
          SELECT FROM pg_indexes
          WHERE indexname = 'idx_memories_audio_storage'
        )
      `);
      if (!idx020Check.rows[0].exists) {
        const del020 = await client.query(
          "DELETE FROM _migrations WHERE name = '020_audio_storage_index.sql' RETURNING name"
        );
        if (del020.rowCount > 0) {
          console.log('   ✅ Removed 020_audio_storage_index.sql entry (index was not created)');
        }
      }
    }
    console.log('');

    // Step 4: Run the migrations manually
    if (!commentsTableExists) {
      console.log('🔄 Running migrations manually...\n');

      // Run 020 if needed
      const idx020Exists = await client.query(`
        SELECT EXISTS (
          SELECT FROM pg_indexes
          WHERE indexname = 'idx_memories_audio_storage'
        )
      `);

      if (!idx020Exists.rows[0].exists) {
        console.log('📄 Running 020_audio_storage_index.sql...');
        const sql020 = fs.readFileSync(
          path.join(__dirname, '../db/migrations/020_audio_storage_index.sql'),
          'utf8'
        );
        await client.query(sql020);
        await client.query(
          "INSERT INTO _migrations (name, applied_at) VALUES ($1, NOW())",
          ['020_audio_storage_index.sql']
        );
        console.log('   ✅ 020_audio_storage_index.sql completed\n');
      }

      // Run 021
      console.log('📄 Running 021_comments.sql...');
      const sql021 = fs.readFileSync(
        path.join(__dirname, '../db/migrations/021_comments.sql'),
        'utf8'
      );

      try {
        await client.query(sql021);
        await client.query(
          "INSERT INTO _migrations (name, applied_at) VALUES ($1, NOW())",
          ['021_comments.sql']
        );
        console.log('   ✅ 021_comments.sql completed\n');
      } catch (err) {
        console.error('   ❌ Migration failed:', err.message);
        console.error('   Full error:', err);
        throw err;
      }

      // Verify
      const verifyTable = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables
          WHERE table_schema = 'public'
          AND table_name = 'comments'
        )
      `);

      if (verifyTable.rows[0].exists) {
        console.log('✅ Comments table created successfully!\n');

        // Show table structure
        const columns = await client.query(`
          SELECT column_name, data_type, is_nullable
          FROM information_schema.columns
          WHERE table_name = 'comments'
          ORDER BY ordinal_position
        `);
        console.log('📋 Comments table structure:');
        for (const col of columns.rows) {
          console.log(`   - ${col.column_name}: ${col.data_type} (${col.is_nullable === 'YES' ? 'nullable' : 'not null'})`);
        }
        console.log('');

        // Check migrated data
        const migrated = await client.query(
          "SELECT COUNT(*) as count FROM comments WHERE id LIKE 'cmt_migrated_%'"
        );
        console.log(`📊 Migrated voice notes: ${migrated.rows[0].count}`);
      } else {
        console.error('❌ Comments table was not created!');
      }
    } else {
      console.log('✅ Comments table already exists - no migration needed');
    }

    // Final state
    console.log('\n📋 Final migrations state:');
    const finalMigrations = await client.query(
      "SELECT name, applied_at FROM _migrations ORDER BY applied_at DESC LIMIT 10"
    );
    for (const row of finalMigrations.rows) {
      console.log(`   - ${row.name} (${row.applied_at.toISOString()})`);
    }

    client.release();
    console.log('\n✅ Script completed successfully!');

  } catch (err) {
    console.error('\n❌ Script failed:', err.message);
    console.error(err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
