import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initSentry } from './config/sentry'
import { initPostHog } from './config/posthog'
import App from './App'
import './index.css'

// Global error handlers for pre-React errors
// Shows error in loading div if React hasn't mounted yet
function showLoadError(message: string) {
  const loadingEl = document.getElementById('app-loading')
  if (loadingEl) {
    loadingEl.innerHTML = `
      <div style="text-align:center;color:white;padding:20px;font-family:system-ui,sans-serif">
        <p style="margin-bottom:12px">${message}</p>
        <button onclick="location.reload()" style="background:#fbbf24;color:#1e293b;border:none;padding:12px 24px;border-radius:8px;font-size:16px;cursor:pointer">
          Tap to Retry
        </button>
      </div>
    `
  }
}

window.onerror = (message, source, lineno, colno, error) => {
  console.error('Unhandled error:', { message, source, lineno, colno, error })
  showLoadError('Failed to load app')
  return false // Let other handlers run
}

window.onunhandledrejection = (event) => {
  console.error('Unhandled promise rejection:', event.reason)
  // Don't show error UI for every rejected promise - only critical ones
  // Most will be handled by React error boundaries
}

// Initialize error tracking and analytics before React renders
initSentry()
initPostHog()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)