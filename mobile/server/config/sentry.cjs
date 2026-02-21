const Sentry = require('@sentry/node');

/**
 * Initialize Sentry for Express.js error tracking
 * @param {import('express').Express} app - Express application instance
 */
function initSentry(app) {
  const dsn = process.env.SENTRY_DSN;

  if (!dsn) {
    if (process.env.NODE_ENV === 'production') {
      console.log('⚠️  Sentry DSN not configured - error reporting disabled');
    }
    return null;
  }

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV || 'development',
    release: `memrybox-server@${process.env.npm_package_version || '2.0.0'}`,

    // Performance monitoring - sample 10% of transactions
    tracesSampleRate: 0.1,

    beforeSend(event) {
      // Scrub sensitive data from request headers
      if (event.request?.headers) {
        delete event.request.headers['authorization'];
        delete event.request.headers['x-user-address'];
        delete event.request.headers['x-user-email'];
        delete event.request.headers['cookie'];
      }
      // Scrub sensitive data from request body
      if (event.request?.data) {
        try {
          const data = typeof event.request.data === 'string'
            ? JSON.parse(event.request.data)
            : event.request.data;
          if (data) {
            delete data.password;
            delete data.token;
            delete data.refreshToken;
            event.request.data = JSON.stringify(data);
          }
        } catch (e) {
          // Ignore JSON parse errors
        }
      }
      return event;
    },
  });

  console.log('✅ Sentry initialized for error tracking');
  return Sentry;
}

/**
 * Setup Sentry error handler for Express
 * Must be called after all routes are registered
 * @param {import('express').Express} app - Express application instance
 */
function setupSentryErrorHandler(app) {
  if (!process.env.SENTRY_DSN) return;
  Sentry.setupExpressErrorHandler(app);
}

/**
 * Capture an exception manually
 */
function captureException(error, context = {}) {
  if (!process.env.SENTRY_DSN) return;

  Sentry.withScope((scope) => {
    Object.entries(context).forEach(([key, value]) => {
      scope.setExtra(key, value);
    });
    Sentry.captureException(error);
  });
}

/**
 * Set user context for Sentry
 */
function setUser(user) {
  if (!process.env.SENTRY_DSN) return;
  Sentry.setUser(user);
}

module.exports = {
  initSentry,
  setupSentryErrorHandler,
  captureException,
  setUser,
  Sentry,
};
