/**
 * Redis Cache Service
 *
 * Provides a caching layer for frequently accessed data.
 * Falls back gracefully if Redis is unavailable.
 *
 * Environment Variables:
 * - REDIS_URL: Redis connection string (Railway provides this)
 * - CACHE_ENABLED: Set to 'true' to enable caching (default: true if REDIS_URL set)
 *
 * Usage:
 *   const cache = require('./services/cache.cjs');
 *   await cache.initialize();
 *
 *   // Set with TTL
 *   await cache.set('user:123', userData, 300); // 5 min TTL
 *
 *   // Get with automatic JSON parsing
 *   const data = await cache.get('user:123');
 *
 *   // Invalidate
 *   await cache.del('user:123');
 *   await cache.invalidatePattern('user:*');
 */

const Redis = require('ioredis');

// Cache TTL defaults (in seconds)
const TTL = {
  MEMRYBOX: 300,      // 5 minutes
  MEMORIES: 60,       // 1 minute
  USER: 60,           // 1 minute
  VISION: 3600,       // 1 hour (immutable)
  SESSION: 86400,     // 24 hours
  RATE_LIMIT: 60,     // 1 minute window
};

class CacheService {
  constructor() {
    this.client = null;
    this.connected = false;
    this.enabled = process.env.CACHE_ENABLED !== 'false';
  }

  /**
   * Initialize Redis connection
   */
  async initialize() {
    if (!this.enabled) {
      console.log('🎁 Cache disabled (CACHE_ENABLED=false)');
      return false;
    }

    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      console.log('⚠️ REDIS_URL not set - caching disabled');
      this.enabled = false;
      return false;
    }

    try {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 3,
        retryDelayOnFailover: 100,
        enableReadyCheck: true,
        connectTimeout: 5000,
        lazyConnect: true,
      });

      // Handle connection events
      this.client.on('connect', () => {
        console.log('✅ Redis connected');
        this.connected = true;
      });

      this.client.on('error', (err) => {
        console.error('❌ Redis error:', err.message);
        this.connected = false;
      });

      this.client.on('close', () => {
        console.log('🎁 Redis connection closed');
        this.connected = false;
      });

      // Connect
      await this.client.connect();

      // Test connection
      await this.client.ping();
      console.log('✅ Redis cache ready');

      return true;
    } catch (error) {
      console.error('❌ Redis connection failed:', error.message);
      console.log('   Caching disabled, falling back to no-cache mode');
      this.enabled = false;
      this.connected = false;
      return false;
    }
  }

  /**
   * Check if cache is available
   */
  isConnected() {
    return this.enabled && this.connected && this.client !== null;
  }

  /**
   * Get a value from cache
   * @param {string} key - Cache key
   * @returns {Promise<any|null>} - Parsed value or null
   */
  async get(key) {
    if (!this.isConnected()) return null;

    try {
      const value = await this.client.get(key);
      if (!value) return null;

      try {
        return JSON.parse(value);
      } catch {
        return value; // Return raw string if not JSON
      }
    } catch (error) {
      console.error('❌ Cache get error:', error.message);
      return null;
    }
  }

  /**
   * Set a value in cache
   * @param {string} key - Cache key
   * @param {any} value - Value to cache (will be JSON stringified)
   * @param {number} ttl - Time to live in seconds (default: 300)
   * @returns {Promise<boolean>} - Success status
   */
  async set(key, value, ttl = 300) {
    if (!this.isConnected()) return false;

    try {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      await this.client.setex(key, ttl, serialized);
      return true;
    } catch (error) {
      console.error('❌ Cache set error:', error.message);
      return false;
    }
  }

  /**
   * Delete a key from cache
   * @param {string} key - Cache key
   * @returns {Promise<boolean>} - Success status
   */
  async del(key) {
    if (!this.isConnected()) return false;

    try {
      await this.client.del(key);
      return true;
    } catch (error) {
      console.error('❌ Cache del error:', error.message);
      return false;
    }
  }

  /**
   * Delete multiple keys matching a pattern
   * @param {string} pattern - Key pattern (e.g., 'user:*')
   * @returns {Promise<number>} - Number of keys deleted
   */
  async invalidatePattern(pattern) {
    if (!this.isConnected()) return 0;

    try {
      const keys = await this.client.keys(pattern);
      if (keys.length === 0) return 0;

      await this.client.del(...keys);
      return keys.length;
    } catch (error) {
      console.error('❌ Cache invalidatePattern error:', error.message);
      return 0;
    }
  }

  /**
   * Increment a counter (useful for rate limiting)
   * @param {string} key - Counter key
   * @param {number} ttl - TTL for the counter
   * @returns {Promise<number>} - New counter value
   */
  async incr(key, ttl = 60) {
    if (!this.isConnected()) return 0;

    try {
      const value = await this.client.incr(key);
      if (value === 1) {
        await this.client.expire(key, ttl);
      }
      return value;
    } catch (error) {
      console.error('❌ Cache incr error:', error.message);
      return 0;
    }
  }

  /**
   * Get remaining TTL for a key
   * @param {string} key - Cache key
   * @returns {Promise<number>} - TTL in seconds (-1 if no TTL, -2 if key doesn't exist)
   */
  async ttl(key) {
    if (!this.isConnected()) return -2;

    try {
      return await this.client.ttl(key);
    } catch (error) {
      console.error('❌ Cache ttl error:', error.message);
      return -2;
    }
  }

  // ============================================
  // Domain-specific cache helpers
  // ============================================

  /**
   * Cache a MemryBox
   */
  async cacheMemryBox(qrId, userId, data) {
    return this.set(`mb:${qrId}:${userId}`, data, TTL.MEMRYBOX);
  }

  /**
   * Get cached MemryBox
   */
  async getMemryBox(qrId, userId) {
    return this.get(`mb:${qrId}:${userId}`);
  }

  /**
   * Invalidate MemryBox cache for all users
   */
  async invalidateMemryBox(qrId) {
    return this.invalidatePattern(`mb:${qrId}:*`);
  }

  /**
   * Cache memories list
   */
  async cacheMemories(qrId, userId, data) {
    return this.set(`mem:${qrId}:${userId}`, data, TTL.MEMORIES);
  }

  /**
   * Get cached memories
   */
  async getMemories(qrId, userId) {
    return this.get(`mem:${qrId}:${userId}`);
  }

  /**
   * Invalidate memories cache
   */
  async invalidateMemories(qrId) {
    return this.invalidatePattern(`mem:${qrId}:*`);
  }

  /**
   * Cache user data
   */
  async cacheUser(userId, data) {
    return this.set(`user:${userId}`, data, TTL.USER);
  }

  /**
   * Get cached user
   */
  async getUser(userId) {
    return this.get(`user:${userId}`);
  }

  /**
   * Invalidate user cache
   */
  async invalidateUser(userId) {
    return this.del(`user:${userId}`);
  }

  /**
   * Get cache statistics
   */
  async getStats() {
    if (!this.isConnected()) {
      return { connected: false };
    }

    try {
      const info = await this.client.info('stats');
      const memory = await this.client.info('memory');
      const keyspace = await this.client.info('keyspace');

      return {
        connected: true,
        info: {
          stats: info,
          memory: memory,
          keyspace: keyspace,
        },
      };
    } catch (error) {
      return {
        connected: false,
        error: error.message,
      };
    }
  }

  /**
   * Close Redis connection
   */
  async close() {
    if (this.client) {
      console.log('🎁 Closing Redis connection...');
      await this.client.quit();
      this.connected = false;
      this.client = null;
      console.log('✅ Redis connection closed');
    }
  }
}

// Export singleton instance and TTL constants
const cache = new CacheService();

module.exports = cache;
module.exports.TTL = TTL;
