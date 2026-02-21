/**
 * PostgreSQL Database Client
 *
 * Provides connection pooling with graceful fallback to JSON if DB unavailable.
 *
 * Environment Variables:
 * - DATABASE_URL: PostgreSQL connection string (Railway provides this)
 * - DB_ENABLED: Set to 'true' to enable database operations
 * - DB_POOL_SIZE: Max connections in pool (default: 10)
 *
 * Usage:
 *   const db = require('./db/client.cjs');
 *
 *   // Check if DB is available
 *   if (db.isConnected()) {
 *     const result = await db.query('SELECT * FROM users WHERE id = $1', [userId]);
 *   }
 *
 *   // Graceful shutdown
 *   process.on('SIGTERM', () => db.close());
 */

const { Pool } = require('pg');

class DatabaseClient {
  constructor() {
    this.pool = null;
    this.connected = false;
    this.enabled = process.env.DB_ENABLED === 'true';
    this.connectionAttempted = false;
    this.reconnecting = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.baseReconnectDelay = 1000; // 1 second
    this.maxReconnectDelay = 60000; // 60 seconds
  }

  /**
   * Initialize the connection pool
   * Call this on server startup
   */
  async initialize() {
    if (!this.enabled) {
      console.log('🎁 Database disabled (DB_ENABLED !== true)');
      return false;
    }

    if (!process.env.DATABASE_URL) {
      console.warn('⚠️ DATABASE_URL not set - database features disabled');
      this.enabled = false;
      return false;
    }

    try {
      // Railway PostgreSQL requires SSL even from external connections
      // Only disable SSL if explicitly set or using localhost
      const isLocalhost = process.env.DATABASE_URL?.includes('localhost') ||
                          process.env.DATABASE_URL?.includes('127.0.0.1');
      const sslConfig = isLocalhost ? false : { rejectUnauthorized: false };

      this.pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        max: parseInt(process.env.DB_POOL_SIZE || '10', 10),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
        statement_timeout: 30000, // 30 second max query time to prevent runaway queries
        ssl: sslConfig
      });

      // Test the connection
      const client = await this.pool.connect();
      await client.query('SELECT NOW()');
      client.release();

      this.connected = true;
      this.connectionAttempted = true;
      console.log('✅ PostgreSQL connected successfully');
      console.log(`   Pool size: ${process.env.DB_POOL_SIZE || '10'}`);

      // Handle pool errors with reconnection
      this.pool.on('error', (err) => {
        console.error('❌ Unexpected PostgreSQL pool error:', err.message);
        this.connected = false;
        this.attemptReconnect();
      });

      return true;
    } catch (error) {
      console.error('❌ PostgreSQL connection failed:', error.message);
      console.log('   Falling back to JSON file storage');
      this.connected = false;
      this.connectionAttempted = true;
      return false;
    }
  }

  /**
   * Attempt to reconnect with exponential backoff
   */
  async attemptReconnect() {
    if (this.reconnecting) {
      return; // Already attempting to reconnect
    }

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error(`❌ Max reconnection attempts (${this.maxReconnectAttempts}) reached. Database unavailable.`);
      return;
    }

    this.reconnecting = true;
    this.reconnectAttempts++;

    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 32s, 60s (capped)
    const delay = Math.min(
      this.baseReconnectDelay * Math.pow(2, this.reconnectAttempts - 1),
      this.maxReconnectDelay
    );

    console.log(`🔄 Attempting database reconnection in ${delay / 1000}s (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);

    setTimeout(async () => {
      try {
        // Close existing pool if present
        if (this.pool) {
          try {
            await this.pool.end();
          } catch {
            // Ignore errors when closing broken pool
          }
          this.pool = null;
        }

        // Re-initialize
        const success = await this.initialize();
        if (success) {
          console.log('✅ Database reconnection successful!');
          this.reconnectAttempts = 0; // Reset on success
        }
      } catch (error) {
        console.error('❌ Reconnection attempt failed:', error.message);
      } finally {
        this.reconnecting = false;

        // If still not connected, try again
        if (!this.connected && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.attemptReconnect();
        }
      }
    }, delay);
  }

  /**
   * Check if database is connected and enabled
   */
  isConnected() {
    return this.enabled && this.connected && this.pool !== null;
  }

  /**
   * Check if database is enabled (even if not connected)
   */
  isEnabled() {
    return this.enabled;
  }

  /**
   * Execute a query with parameters
   * Returns null if DB not available (allows graceful fallback)
   *
   * @param {string} text - SQL query with $1, $2, etc. placeholders
   * @param {Array} params - Parameter values
   * @returns {Promise<{rows: Array, rowCount: number}|null>}
   */
  async query(text, params = []) {
    if (!this.isConnected()) {
      return null;
    }

    try {
      const start = Date.now();
      const result = await this.pool.query(text, params);
      const duration = Date.now() - start;

      // Log slow queries (>100ms)
      if (duration > 100) {
        console.warn(`⚠️ Slow query (${duration}ms):`, text.substring(0, 100));
      }

      return result;
    } catch (error) {
      console.error('❌ Database query error:', error.message);
      console.error('   Query:', text.substring(0, 200));
      throw error;
    }
  }

  /**
   * Execute a query and return first row or null
   */
  async queryOne(text, params = []) {
    const result = await this.query(text, params);
    return result?.rows?.[0] || null;
  }

  /**
   * Execute a query and return all rows
   */
  async queryAll(text, params = []) {
    const result = await this.query(text, params);
    return result?.rows || [];
  }

  /**
   * Execute multiple queries in a transaction
   *
   * @param {Function} callback - Async function receiving client
   * @returns {Promise<any>}
   */
  async transaction(callback) {
    if (!this.isConnected()) {
      throw new Error('Database not connected - cannot execute transaction');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Insert a row and return the inserted row
   */
  async insert(table, data) {
    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
    const columns = keys.join(', ');

    const text = `INSERT INTO ${table} (${columns}) VALUES (${placeholders}) RETURNING *`;
    return this.queryOne(text, values);
  }

  /**
   * Update rows matching condition
   */
  async update(table, data, whereClause, whereParams = []) {
    const keys = Object.keys(data);
    const values = Object.values(data);
    const setClause = keys.map((key, i) => `${key} = $${i + 1}`).join(', ');

    // Offset where params by number of set values
    const offsetWhereClause = whereClause.replace(/\$(\d+)/g, (_, num) =>
      `$${parseInt(num) + keys.length}`
    );

    const text = `UPDATE ${table} SET ${setClause} WHERE ${offsetWhereClause} RETURNING *`;
    return this.queryAll(text, [...values, ...whereParams]);
  }

  /**
   * Upsert (insert or update on conflict)
   */
  async upsert(table, data, conflictColumn) {
    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
    const columns = keys.join(', ');
    const updateClause = keys
      .filter(k => k !== conflictColumn)
      .map(k => `${k} = EXCLUDED.${k}`)
      .join(', ');

    const text = `
      INSERT INTO ${table} (${columns})
      VALUES (${placeholders})
      ON CONFLICT (${conflictColumn})
      DO UPDATE SET ${updateClause}
      RETURNING *
    `;
    return this.queryOne(text, values);
  }

  /**
   * Delete rows matching condition
   */
  async delete(table, whereClause, whereParams = []) {
    const text = `DELETE FROM ${table} WHERE ${whereClause} RETURNING *`;
    return this.queryAll(text, whereParams);
  }

  /**
   * Get database statistics
   */
  async getStats() {
    if (!this.isConnected()) {
      return { connected: false };
    }

    try {
      const poolStats = {
        totalConnections: this.pool.totalCount,
        idleConnections: this.pool.idleCount,
        waitingRequests: this.pool.waitingCount
      };

      // Get table row counts
      const tables = ['users', 'memryboxes', 'memories', 'shares', 'invites', 'unlocks'];
      const counts = {};

      for (const table of tables) {
        try {
          const result = await this.query(`SELECT COUNT(*) as count FROM ${table}`);
          counts[table] = parseInt(result?.rows?.[0]?.count || '0', 10);
        } catch {
          counts[table] = 'error';
        }
      }

      return {
        connected: true,
        pool: poolStats,
        tables: counts
      };
    } catch (error) {
      return {
        connected: false,
        error: error.message
      };
    }
  }

  /**
   * Close the connection pool
   */
  async close() {
    if (this.pool) {
      console.log('🎁 Closing PostgreSQL connection pool...');
      await this.pool.end();
      this.connected = false;
      this.pool = null;
      console.log('✅ PostgreSQL pool closed');
    }
  }

  /**
   * Get the underlying pool for direct client access
   * Used by migration runner for advisory locks
   */
  getPool() {
    return this.pool;
  }
}

// Export singleton instance
const db = new DatabaseClient();

module.exports = db;
