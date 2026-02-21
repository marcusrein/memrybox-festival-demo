/**
 * Rate Limiting Middleware
 *
 * Provides Redis-backed rate limiting with different limits for
 * authenticated vs unauthenticated requests.
 *
 * Environment Variables:
 * - REDIS_URL: Redis connection string
 * - RATE_LIMIT_ENABLED: Set to 'false' to disable (default: true)
 *
 * Limits:
 * - Unauthenticated: 100 requests per minute
 * - Authenticated: 1000 requests per minute
 * - Upload endpoints: 20 requests per minute
 */

import rateLimit from 'express-rate-limit';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// Conditionally import Redis store if available
let RedisStore = null;
let redisClient = null;

async function initializeRedisStore() {
  if (process.env.RATE_LIMIT_ENABLED === 'false') {
    console.log('⚠️ Rate limiting disabled (RATE_LIMIT_ENABLED=false)');
    return null;
  }

  if (!process.env.REDIS_URL) {
    console.log('⚠️ REDIS_URL not set - using memory store for rate limiting');
    return null;
  }

  try {
    const { RedisStore: Store } = await import('rate-limit-redis');
    const Redis = require('ioredis');

    redisClient = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });

    RedisStore = Store;
    console.log('✅ Rate limiting with Redis store');
    return true;
  } catch (error) {
    console.error('⚠️ Redis rate limit store unavailable:', error.message);
    console.log('   Falling back to memory store');
    return null;
  }
}

/**
 * Create a rate limiter with the specified configuration
 */
function createLimiter(options) {
  // Remove non-standard options before passing to rateLimit
  const { prefix, ...restOptions } = options;

  const config = {
    windowMs: restOptions.windowMs || 60 * 1000, // 1 minute default
    max: restOptions.max || 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: 'Too many requests, please try again later',
      retryAfter: Math.ceil((restOptions.windowMs || 60000) / 1000),
    },
    keyGenerator: restOptions.keyGenerator || ((req) => {
      // Use user address if authenticated, otherwise IP
      // Note: In production, consider using req.ip with trust proxy setting
      return req.userAddress || req.ip || 'anonymous';
    }),
    skip: restOptions.skip || (() => process.env.RATE_LIMIT_ENABLED === 'false'),
    // Disable validation warnings - we use wallet addresses primarily, not IPs
    validate: false,
    ...restOptions,
  };

  // Add Redis store if available (with prefix)
  if (RedisStore && redisClient) {
    config.store = new RedisStore({
      sendCommand: (...args) => redisClient.call(...args),
      prefix: prefix || 'rl:',
    });
  }

  return rateLimit(config);
}

// ============================================
// Pre-configured rate limiters
// ============================================

/**
 * General API rate limiter (for most endpoints)
 * - Unauthenticated: 100/min
 * - Authenticated: 1000/min (handled by keyGenerator)
 */
export const generalLimiter = createLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: (req) => req.userAddress ? 1000 : 100,
  prefix: 'rl:general:',
});

/**
 * Strict rate limiter for sensitive operations
 * - 20 requests per minute
 */
export const strictLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 20,
  prefix: 'rl:strict:',
  message: {
    success: false,
    error: 'Rate limit exceeded for this operation',
    retryAfter: 60,
  },
});

/**
 * Upload rate limiter
 * - 20 uploads per minute
 */
export const uploadLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 20,
  prefix: 'rl:upload:',
  message: {
    success: false,
    error: 'Upload rate limit exceeded, please wait before uploading more files',
    retryAfter: 60,
  },
});

/**
 * Auth rate limiter (general auth operations)
 * - 10 attempts per minute per IP
 */
export const authLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 10,
  prefix: 'rl:auth:',
  keyGenerator: (req) => req.ip || 'anonymous', // Always use IP for auth
  message: {
    success: false,
    error: 'Too many authentication attempts',
    retryAfter: 60,
  },
});

/**
 * Strict login rate limiter (password/login attempts)
 * - 5 attempts per 15 minutes per IP (prevents brute force)
 */
export const loginLimiter = createLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  prefix: 'rl:login:',
  keyGenerator: (req) => req.ip || 'anonymous',
  message: {
    success: false,
    error: 'Too many login attempts. Please try again in 15 minutes.',
    retryAfter: 900, // 15 minutes in seconds
  },
});

/**
 * Vision API rate limiter (expensive operations)
 * - 30 requests per minute
 */
export const visionLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 30,
  prefix: 'rl:vision:',
  message: {
    success: false,
    error: 'Object detection rate limit exceeded',
    retryAfter: 60,
  },
});

/**
 * Initialize Redis store for rate limiting
 * Call this during server startup
 */
export async function initializeRateLimiting() {
  return initializeRedisStore();
}

/**
 * Close Redis connection for rate limiting
 */
export async function closeRateLimiting() {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}

// Default export for backwards compatibility
export default {
  generalLimiter,
  strictLimiter,
  uploadLimiter,
  authLimiter,
  loginLimiter,
  visionLimiter,
  initializeRateLimiting,
  closeRateLimiting,
  createLimiter,
};
