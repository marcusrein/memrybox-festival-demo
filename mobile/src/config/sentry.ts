import * as Sentry from '@sentry/react';

export function initSentry() {
  // Only initialize in production or if DSN is set
  const dsn = import.meta.env.VITE_SENTRY_DSN;

  if (!dsn) {
    if (import.meta.env.PROD) {
      console.warn('Sentry DSN not configured - error reporting disabled');
    }
    return;
  }

  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: `memrybox-mobile@${import.meta.env.VITE_APP_VERSION || '1.0.0'}`,

    // Performance monitoring - sample 50% during soft launch (reduce later)
    tracesSampleRate: 0.5,

    // Filtering - ignore common benign errors
    ignoreErrors: [
      // Browser extensions
      /^chrome-extension:/,
      /^moz-extension:/,
      // Network errors (handled gracefully in app)
      'Failed to fetch',
      'NetworkError',
      'Load failed',
      // Common benign errors
      'ResizeObserver loop',
      'ResizeObserver loop completed with undelivered notifications',
      // Abort errors (user navigation)
      'AbortError',
      'The operation was aborted',
    ],

    beforeSend(event) {
      // Scrub sensitive data from request headers
      if (event.request?.headers) {
        delete event.request.headers['Authorization'];
        delete event.request.headers['X-User-Address'];
        delete event.request.headers['X-User-Email'];
      }
      return event;
    },
  });
}

// Re-export Sentry for use in other files
export { Sentry };
