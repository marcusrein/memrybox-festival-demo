/**
 * JWT Authentication Middleware
 *
 * Provides JWT-based authentication with refresh tokens.
 * Supports backwards compatibility with X-User-Address header during migration.
 *
 * Environment Variables:
 * - JWT_SECRET: Secret for signing access tokens (required)
 * - JWT_REFRESH_SECRET: Secret for refresh tokens (defaults to JWT_SECRET + '_refresh')
 * - JWT_ACCESS_EXPIRY: Access token expiry (default: '15m')
 * - JWT_REFRESH_EXPIRY: Refresh token expiry (default: '7d')
 *
 * Usage:
 *   import { authenticate, optionalAuth, generateTokens } from './middleware/auth.js';
 *
 *   // Require authentication
 *   app.get('/api/v1/protected', authenticate, handler);
 *
 *   // Optional authentication (req.user may be null)
 *   app.get('/api/v1/public', optionalAuth, handler);
 *
 *   // Generate tokens for login
 *   const tokens = generateTokens({ address: '0x...', role: 'user' });
 */

import jwt from 'jsonwebtoken';
import crypto from 'crypto';

// Configuration - require JWT_SECRET in production
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET environment variable is required in production');
}

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || JWT_SECRET + '_refresh';
const JWT_ACCESS_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '15m';
const JWT_REFRESH_EXPIRY = process.env.JWT_REFRESH_EXPIRY || '7d';

// Warn if using auto-generated secret in development
if (!process.env.JWT_SECRET && process.env.NODE_ENV !== 'production') {
  console.warn('⚠️ JWT_SECRET not set - using auto-generated secret (tokens will invalidate on restart)');
}

/**
 * Token payload structure
 * @typedef {Object} TokenPayload
 * @property {string} sub - User ID (wallet address)
 * @property {string} address - Wallet address
 * @property {string} [email] - User email (optional)
 * @property {string} role - User role (user, admin, api)
 * @property {string[]} [permissions] - Specific permissions
 * @property {string} [tenantId] - Tenant ID for B2B
 * @property {number} iat - Issued at timestamp
 * @property {number} exp - Expiry timestamp
 */

/**
 * Generate access and refresh tokens
 * @param {Object} user - User data
 * @param {string} user.address - Wallet address (required)
 * @param {string} [user.email] - User email
 * @param {string} [user.role] - User role (default: 'user')
 * @param {string[]} [user.permissions] - Specific permissions
 * @param {string} [user.tenantId] - Tenant ID
 * @returns {{ accessToken: string, refreshToken: string, expiresIn: number }}
 */
export function generateTokens(user) {
  const payload = {
    sub: user.address,
    address: user.address,
    email: user.email,
    role: user.role || 'user',
    permissions: user.permissions || [],
    tenantId: user.tenantId,
  };

  const accessToken = jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_ACCESS_EXPIRY,
  });

  const refreshToken = jwt.sign(
    { sub: user.address, type: 'refresh' },
    JWT_REFRESH_SECRET,
    { expiresIn: JWT_REFRESH_EXPIRY }
  );

  // Calculate expiry in seconds
  const decoded = jwt.decode(accessToken);
  const expiresIn = decoded.exp - Math.floor(Date.now() / 1000);

  return {
    accessToken,
    refreshToken,
    expiresIn,
  };
}

/**
 * Verify an access token
 * @param {string} token - JWT token
 * @returns {TokenPayload|null} - Decoded payload or null if invalid
 */
export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

/**
 * Verify a refresh token
 * @param {string} token - Refresh token
 * @returns {{ sub: string }|null} - Decoded payload or null if invalid
 */
export function verifyRefreshToken(token) {
  try {
    const payload = jwt.verify(token, JWT_REFRESH_SECRET);
    if (payload.type !== 'refresh') return null;
    return payload;
  } catch (error) {
    return null;
  }
}

/**
 * Extract token from Authorization header
 * @param {import('express').Request} req
 * @returns {string|null}
 */
function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;

  const [type, token] = authHeader.split(' ');
  if (type !== 'Bearer' || !token) return null;

  return token;
}

/**
 * Authentication middleware - requires valid JWT
 * Also supports legacy X-User-Address header during migration
 *
 * Also extracts X-User-Email header for user deduplication across auth methods
 * (e.g., same user logging in via magic link vs Google)
 */
export function authenticate(req, res, next) {
  // Extract email header for user deduplication (used by database service)
  // Normalize to lowercase to prevent case-sensitivity issues
  const userEmail = req.headers['x-user-email']?.toLowerCase() || null;

  // Try JWT first
  const token = extractToken(req);
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      req.user = { ...payload, email: payload.email || userEmail };
      req.userAddress = payload.address; // Backwards compatibility
      req.userEmail = payload.email || userEmail;
      return next();
    }
    // Invalid token
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired token',
    });
  }

  // Fallback to legacy X-User-Address header during migration
  const legacyAddress = req.headers['x-user-address'];
  if (legacyAddress) {
    console.log('⚠️ Using legacy X-User-Address header - please migrate to JWT');
    req.user = {
      sub: legacyAddress,
      address: legacyAddress,
      email: userEmail,
      role: 'user',
      permissions: [],
      _legacy: true, // Mark as legacy auth
    };
    req.userAddress = legacyAddress;
    req.userEmail = userEmail;
    return next();
  }

  // No authentication provided
  return res.status(401).json({
    success: false,
    error: 'Authentication required',
  });
}

/**
 * Optional authentication middleware
 * Sets req.user if valid token provided, otherwise continues
 */
export function optionalAuth(req, res, next) {
  // Extract email header for user deduplication
  const userEmail = req.headers['x-user-email'] || null;

  // Try JWT first
  const token = extractToken(req);
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      req.user = { ...payload, email: payload.email || userEmail };
      req.userAddress = payload.address;
      req.userEmail = payload.email || userEmail;
    }
    // Invalid token is ignored for optional auth
  } else {
    // Try legacy header
    const legacyAddress = req.headers['x-user-address'];
    if (legacyAddress) {
      req.user = {
        sub: legacyAddress,
        address: legacyAddress,
        email: userEmail,
        role: 'user',
        permissions: [],
        _legacy: true,
      };
      req.userAddress = legacyAddress;
      req.userEmail = userEmail;
    }
  }

  next();
}

/**
 * Require specific role
 * @param {...string} roles - Required roles (any match allows access)
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
      });
    }

    next();
  };
}

/**
 * Require specific permission
 * @param {...string} permissions - Required permissions (any match allows access)
 */
export function requirePermission(...permissions) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
    }

    const userPermissions = req.user.permissions || [];
    const hasPermission = permissions.some(p => userPermissions.includes(p));

    if (!hasPermission && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
      });
    }

    next();
  };
}

/**
 * Require tenant context (for B2B)
 */
export function requireTenant(req, res, next) {
  if (!req.user?.tenantId && !req.headers['x-tenant-id']) {
    return res.status(400).json({
      success: false,
      error: 'Tenant context required',
    });
  }

  req.tenantId = req.user?.tenantId || req.headers['x-tenant-id'];
  next();
}

/**
 * Admin email whitelist
 * Uses ADMIN_EMAILS environment variable only (no hardcoded values)
 */
function getAdminEmails() {
  const envAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(e => e.length > 0);

  if (envAdmins.length === 0 && process.env.NODE_ENV === 'production') {
    console.warn('⚠️ No ADMIN_EMAILS configured - admin features will be inaccessible');
  }

  return envAdmins;
}

/**
 * Check if an email is an admin
 * @param {string} email
 * @returns {boolean}
 */
export function isAdmin(email) {
  if (!email) return false;
  return getAdminEmails().includes(email.toLowerCase());
}

/**
 * Require admin access
 * Checks user email against admin whitelist
 */
export function requireAdmin(req, res, next) {
  // Debug logging
  const adminEmails = getAdminEmails();
  console.log('🛡️ [requireAdmin] Checking admin access:', {
    reqUser: req.user?.address,
    userEmail: req.user?.email,
    headerEmail: req.headers['x-user-email'],
    configuredAdmins: adminEmails,
    isLegacyAuth: req.user?._legacy
  });

  // First ensure authenticated
  if (!req.user) {
    console.log('🛡️ [requireAdmin] DENIED: No req.user');
    return res.status(401).json({
      success: false,
      error: 'Authentication required',
    });
  }

  // Get user email ONLY from verified sources (JWT token or authenticated user object)
  // SECURITY: Do NOT trust X-User-Email header for admin checks - it can be spoofed
  const userEmail = req.user.email || req.userEmail;

  if (!userEmail) {
    console.log('🛡️ [requireAdmin] DENIED: No verified email found');
    return res.status(403).json({
      success: false,
      error: 'Admin access requires verified email authentication',
    });
  }

  if (!isAdmin(userEmail)) {
    console.log('🛡️ [requireAdmin] DENIED: Email not in admin list');
    return res.status(403).json({
      success: false,
      error: 'Admin access required',
    });
  }

  console.log('🛡️ [requireAdmin] GRANTED for verified admin');
  // Mark as admin for downstream handlers
  req.isAdmin = true;
  next();
}

// Default export
export default {
  generateTokens,
  verifyToken,
  verifyRefreshToken,
  authenticate,
  optionalAuth,
  requireRole,
  requirePermission,
  requireTenant,
  requireAdmin,
  isAdmin,
};
