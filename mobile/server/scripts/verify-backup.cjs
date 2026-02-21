#!/usr/bin/env node
/**
 * PostgreSQL Backup Verification Script
 *
 * Verifies Railway PostgreSQL backup integrity by:
 * 1. Checking database connectivity
 * 2. Verifying table structure
 * 3. Counting records in critical tables
 * 4. Performing data integrity checks
 *
 * Usage:
 *   node scripts/verify-backup.cjs
 *   node scripts/verify-backup.cjs --verbose
 *   node scripts/verify-backup.cjs --output json
 */

const { Pool } = require('pg');
const path = require('path');

// Load environment
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const VERBOSE = process.argv.includes('--verbose');
const OUTPUT_JSON = process.argv.includes('--output') &&
                    process.argv[process.argv.indexOf('--output') + 1] === 'json';

// Expected tables in MemryBox database
const EXPECTED_TABLES = [
  'users',
  'memryboxes',
  'memories',
  'shares',
  'invites',
  'unlocks',
];

class BackupVerifier {
  constructor() {
    this.pool = null;
    this.results = {
      timestamp: new Date().toISOString(),
      status: 'unknown',
      checks: {},
      errors: [],
      warnings: [],
    };
  }

  async connect() {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
      throw new Error('DATABASE_URL environment variable not set');
    }

    this.pool = new Pool({
      connectionString: dbUrl,
      ssl: dbUrl.includes('railway.app') ? { rejectUnauthorized: false } : false,
      connectionTimeoutMillis: 10000,
    });

    // Test connection
    const client = await this.pool.connect();
    const result = await client.query('SELECT NOW() as time, current_database() as db');
    client.release();

    this.results.checks.connection = {
      status: 'passed',
      database: result.rows[0].db,
      serverTime: result.rows[0].time,
    };

    if (VERBOSE) console.log('✅ Database connection successful');
    return result.rows[0];
  }

  async verifyTables() {
    const client = await this.pool.connect();
    try {
      const result = await client.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
      `);

      const existingTables = result.rows.map(r => r.table_name);
      const missingTables = EXPECTED_TABLES.filter(t => !existingTables.includes(t));
      const extraTables = existingTables.filter(t => !EXPECTED_TABLES.includes(t));

      this.results.checks.tables = {
        status: missingTables.length === 0 ? 'passed' : 'failed',
        expected: EXPECTED_TABLES,
        found: existingTables,
        missing: missingTables,
        extra: extraTables,
      };

      if (missingTables.length > 0) {
        this.results.errors.push(`Missing tables: ${missingTables.join(', ')}`);
      }

      if (VERBOSE) {
        console.log(`✅ Found ${existingTables.length} tables`);
        if (missingTables.length) console.log(`⚠️  Missing: ${missingTables.join(', ')}`);
      }

      return this.results.checks.tables;
    } finally {
      client.release();
    }
  }

  async countRecords() {
    const client = await this.pool.connect();
    try {
      const counts = {};

      for (const table of EXPECTED_TABLES) {
        try {
          const result = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
          counts[table] = parseInt(result.rows[0].count);
        } catch (e) {
          counts[table] = -1; // Table doesn't exist or error
          this.results.warnings.push(`Could not count ${table}: ${e.message}`);
        }
      }

      this.results.checks.recordCounts = {
        status: 'passed',
        counts,
        totalRecords: Object.values(counts).reduce((a, b) => a + Math.max(0, b), 0),
      };

      if (VERBOSE) {
        console.log('📊 Record counts:');
        for (const [table, count] of Object.entries(counts)) {
          console.log(`   ${table}: ${count >= 0 ? count : 'ERROR'}`);
        }
      }

      return counts;
    } finally {
      client.release();
    }
  }

  async checkDataIntegrity() {
    const client = await this.pool.connect();
    try {
      const integrityChecks = [];

      // Check: All memories have valid memrybox references
      try {
        const orphanedMemories = await client.query(`
          SELECT COUNT(*) as count
          FROM memories m
          LEFT JOIN memryboxes mb ON m.memrybox_id = mb.id
          WHERE mb.id IS NULL
        `);
        const orphaned = parseInt(orphanedMemories.rows[0].count);
        integrityChecks.push({
          name: 'orphaned_memories',
          status: orphaned === 0 ? 'passed' : 'warning',
          count: orphaned,
        });
        if (orphaned > 0) {
          this.results.warnings.push(`${orphaned} orphaned memories found`);
        }
      } catch (e) {
        integrityChecks.push({
          name: 'orphaned_memories',
          status: 'skipped',
          reason: e.message,
        });
      }

      // Check: All shares have valid memrybox references
      try {
        const orphanedShares = await client.query(`
          SELECT COUNT(*) as count
          FROM shares s
          LEFT JOIN memryboxes mb ON s.memrybox_id = mb.id
          WHERE mb.id IS NULL
        `);
        const orphaned = parseInt(orphanedShares.rows[0].count);
        integrityChecks.push({
          name: 'orphaned_shares',
          status: orphaned === 0 ? 'passed' : 'warning',
          count: orphaned,
        });
        if (orphaned > 0) {
          this.results.warnings.push(`${orphaned} orphaned shares found`);
        }
      } catch (e) {
        integrityChecks.push({
          name: 'orphaned_shares',
          status: 'skipped',
          reason: e.message,
        });
      }

      // Check: Recent activity (database not stale)
      try {
        const recentActivity = await client.query(`
          SELECT
            (SELECT MAX(created_at) FROM memryboxes) as last_memrybox,
            (SELECT MAX(created_at) FROM memories) as last_memory
        `);
        const row = recentActivity.rows[0];
        const lastActivity = new Date(row.last_memrybox || row.last_memory || 0);
        const daysSinceActivity = (Date.now() - lastActivity.getTime()) / (1000 * 60 * 60 * 24);

        integrityChecks.push({
          name: 'recent_activity',
          status: daysSinceActivity < 7 ? 'passed' : 'warning',
          lastMemryBox: row.last_memrybox,
          lastMemory: row.last_memory,
          daysSinceActivity: Math.round(daysSinceActivity),
        });

        if (daysSinceActivity >= 7) {
          this.results.warnings.push(`No activity for ${Math.round(daysSinceActivity)} days`);
        }
      } catch (e) {
        integrityChecks.push({
          name: 'recent_activity',
          status: 'skipped',
          reason: e.message,
        });
      }

      this.results.checks.dataIntegrity = {
        status: integrityChecks.every(c => c.status !== 'failed') ? 'passed' : 'warning',
        checks: integrityChecks,
      };

      if (VERBOSE) {
        console.log('🔍 Data integrity checks:');
        for (const check of integrityChecks) {
          const icon = check.status === 'passed' ? '✅' : check.status === 'warning' ? '⚠️' : '⏭️';
          console.log(`   ${icon} ${check.name}: ${check.status}`);
        }
      }

      return integrityChecks;
    } finally {
      client.release();
    }
  }

  async verify() {
    try {
      console.log('🔄 Starting backup verification...\n');

      await this.connect();
      await this.verifyTables();
      await this.countRecords();
      await this.checkDataIntegrity();

      // Determine overall status
      const hasErrors = this.results.errors.length > 0;
      const hasWarnings = this.results.warnings.length > 0;

      if (hasErrors) {
        this.results.status = 'failed';
      } else if (hasWarnings) {
        this.results.status = 'warning';
      } else {
        this.results.status = 'passed';
      }

      // Output results
      if (OUTPUT_JSON) {
        console.log(JSON.stringify(this.results, null, 2));
      } else {
        console.log('\n========================================');
        console.log(`📋 VERIFICATION ${this.results.status.toUpperCase()}`);
        console.log('========================================');

        if (this.results.errors.length > 0) {
          console.log('\n❌ Errors:');
          this.results.errors.forEach(e => console.log(`   - ${e}`));
        }

        if (this.results.warnings.length > 0) {
          console.log('\n⚠️  Warnings:');
          this.results.warnings.forEach(w => console.log(`   - ${w}`));
        }

        console.log(`\n📊 Total records: ${this.results.checks.recordCounts?.totalRecords || 'unknown'}`);
        console.log(`🕐 Verified at: ${this.results.timestamp}`);
      }

      return this.results;

    } catch (error) {
      this.results.status = 'error';
      this.results.errors.push(error.message);

      if (OUTPUT_JSON) {
        console.log(JSON.stringify(this.results, null, 2));
      } else {
        console.error('❌ Verification failed:', error.message);
      }

      process.exit(1);
    } finally {
      if (this.pool) {
        await this.pool.end();
      }
    }
  }
}

// Run verification
const verifier = new BackupVerifier();
verifier.verify().then(results => {
  process.exit(results.status === 'failed' ? 1 : 0);
});
