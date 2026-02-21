import posthog from 'posthog-js';

let isInitialized = false;

export function initPostHog() {
  const apiKey = import.meta.env.VITE_POSTHOG_KEY;

  if (isInitialized || !apiKey) {
    if (!apiKey && import.meta.env.PROD) {
      console.warn('PostHog API key not configured - analytics disabled');
    }
    return;
  }

  posthog.init(apiKey, {
    api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com',

    // Privacy settings
    persistence: 'localStorage',
    autocapture: false, // Manual event capture for control
    capture_pageview: false, // We'll do this manually for SPA
    disable_session_recording: false, // Session recordings enabled for soft launch

    // Disable in development
    loaded: (ph) => {
      if (import.meta.env.DEV) {
        ph.opt_out_capturing();
      }
    },
  });

  isInitialized = true;
}

// Analytics event helpers
export const analytics = {
  // User identification
  identify: (userId: string, properties?: Record<string, unknown>) => {
    if (!isInitialized) return;
    posthog.identify(userId, properties);
  },

  // Reset on logout
  reset: () => {
    if (!isInitialized) return;
    posthog.reset();
  },

  // Page views (SPA navigation)
  pageView: (screenName: string) => {
    if (!isInitialized) return;
    posthog.capture('$pageview', { screen: screenName });
  },

  // Auth events
  signUp: (method: 'google' | 'email' | 'wallet') => {
    if (!isInitialized) return;
    posthog.capture('user_signed_up', { method });
  },

  signIn: (method: 'google' | 'email' | 'wallet') => {
    if (!isInitialized) return;
    posthog.capture('user_signed_in', { method });
  },

  signOut: () => {
    if (!isInitialized) return;
    posthog.capture('user_signed_out');
  },

  // MemryBox creation flow
  createMemryBoxStarted: (triggerType: 'qr' | 'object') => {
    if (!isInitialized) return;
    posthog.capture('memrybox_create_started', { trigger_type: triggerType });
  },

  createMemryBoxCompleted: (triggerType: 'qr' | 'object', photoCount?: number) => {
    if (!isInitialized) return;
    posthog.capture('memrybox_create_completed', {
      trigger_type: triggerType,
      photo_count: photoCount,
    });
  },

  // Scanning flow
  scanStarted: () => {
    if (!isInitialized) return;
    posthog.capture('scan_started');
  },

  scanSuccess: (triggerType: 'qr' | 'object', confidence?: number) => {
    if (!isInitialized) return;
    posthog.capture('scan_success', {
      trigger_type: triggerType,
      confidence,
    });
  },

  scanFailed: (reason: string) => {
    if (!isInitialized) return;
    posthog.capture('scan_failed', { reason });
  },

  // Sharing flow
  shareInitiated: (role: 'viewer' | 'editor' | 'owner') => {
    if (!isInitialized) return;
    posthog.capture('share_initiated', { role });
  },

  shareCompleted: () => {
    if (!isInitialized) return;
    posthog.capture('share_completed');
  },

  // Memory upload
  memoryUploaded: (mediaType: 'image' | 'video' | 'audio' | 'text' | 'link' | 'document' | 'file') => {
    if (!isInitialized) return;
    posthog.capture('memory_uploaded', { media_type: mediaType });
  },

  // Generic event
  track: (event: string, properties?: Record<string, unknown>) => {
    if (!isInitialized) return;
    posthog.capture(event, properties);
  },
};

export { posthog };
