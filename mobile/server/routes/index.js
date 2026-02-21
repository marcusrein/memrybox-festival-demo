/**
 * Route Aggregator
 *
 * Aggregates all API routes with versioning support.
 * Provides backwards-compatible redirects from old paths.
 *
 * Version History:
 * - v1: Current stable API (all new routes)
 *
 * Usage:
 *   import { setupRoutes } from './routes/index.js';
 *   setupRoutes(app);
 */

import { Router } from 'express';

/**
 * Setup all routes with versioning
 * @param {import('express').Application} app - Express app
 * @param {Object} services - Service dependencies for routes
 */
export function setupRoutes(app, services = {}) {
  const router = Router();

  // ============================================
  // Backwards Compatibility Redirects
  // ============================================

  // Redirect old /api/mobile/* paths to /api/v1/*
  // This allows existing clients to continue working during migration
  app.use('/api/mobile', (req, res, next) => {
    // Log deprecation warning (once per session)
    if (!req.session?._deprecationWarned) {
      console.log(`⚠️ Deprecated API path used: /api/mobile${req.path}`);
      if (req.session) req.session._deprecationWarned = true;
    }

    // Rewrite URL to v1
    req.url = `/api/v1${req.url}`;
    next('route');
  });

  // Also handle legacy direct /api/* paths (non-versioned)
  const legacyPaths = [
    '/api/qr',
    '/api/memory',
    '/api/memories',
    '/api/memrybox',
    '/api/share',
    '/api/object',
    '/api/invite',
    '/api/unlock',
    '/api/user',
  ];

  legacyPaths.forEach(path => {
    app.use(path, (req, res, next) => {
      console.log(`⚠️ Deprecated non-versioned API path: ${path}${req.path}`);
      req.url = `/api/v1${path.replace('/api', '')}${req.url}`;
      next('route');
    });
  });

  // ============================================
  // API Version Info Endpoint
  // ============================================

  router.get('/api/version', (req, res) => {
    res.json({
      success: true,
      data: {
        current: 'v1',
        supported: ['v1'],
        deprecated: ['mobile'],
        docs: '/api/docs',
      },
    });
  });

  // ============================================
  // API Documentation Endpoint
  // ============================================

  router.get('/api/docs', (req, res) => {
    res.json({
      success: true,
      data: {
        version: 'v1',
        baseUrl: '/api/v1',
        endpoints: {
          health: {
            path: '/api/health',
            method: 'GET',
            description: 'Server health check',
          },
          memrybox: {
            list: { path: '/api/v1/memrybox', method: 'GET', auth: true },
            get: { path: '/api/v1/memrybox/:id', method: 'GET', auth: true },
            create: { path: '/api/v1/memrybox', method: 'POST', auth: true },
            update: { path: '/api/v1/memrybox/:id', method: 'PUT', auth: true },
            delete: { path: '/api/v1/memrybox/:id', method: 'DELETE', auth: true },
          },
          memory: {
            list: { path: '/api/v1/memrybox/:id/memories', method: 'GET', auth: true },
            upload: { path: '/api/v1/memrybox/:id/memory', method: 'POST', auth: true },
            download: { path: '/api/v1/memory/:id/download', method: 'GET', auth: true },
            delete: { path: '/api/v1/memory/:id', method: 'DELETE', auth: true },
          },
          share: {
            create: { path: '/api/v1/share', method: 'POST', auth: true },
            accept: { path: '/api/v1/share/accept', method: 'POST', auth: false },
            list: { path: '/api/v1/share/:qrId', method: 'GET', auth: true },
          },
          object: {
            register: { path: '/api/v1/object/register', method: 'POST', auth: true },
            detect: { path: '/api/v1/object/detect', method: 'POST', auth: true },
            status: { path: '/api/v1/object/:id/status', method: 'GET', auth: true },
          },
          auth: {
            login: { path: '/api/v1/auth/login', method: 'POST', auth: false },
            refresh: { path: '/api/v1/auth/refresh', method: 'POST', auth: false },
            logout: { path: '/api/v1/auth/logout', method: 'POST', auth: true },
          },
        },
      },
    });
  });

  app.use(router);

  return router;
}

/**
 * Create a versioned route path
 * @param {string} path - Base path (e.g., '/memrybox')
 * @param {string} [version='v1'] - API version
 * @returns {string} - Full versioned path (e.g., '/api/v1/memrybox')
 */
export function versionedPath(path, version = 'v1') {
  return `/api/${version}${path}`;
}

/**
 * Route prefix constants
 */
export const API_VERSIONS = {
  V1: '/api/v1',
  LEGACY: '/api/mobile',
  HEALTH: '/api',
};

export default {
  setupRoutes,
  versionedPath,
  API_VERSIONS,
};
