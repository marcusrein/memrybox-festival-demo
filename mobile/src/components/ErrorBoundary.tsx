import { Component, ReactNode } from 'react'
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react'
import { logger } from '../services/logger'
import { Sentry } from '../config/sentry'

interface ErrorBoundaryState {
  hasError: boolean
  error?: Error
}

interface ErrorBoundaryProps {
  children: ReactNode
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: any) {
    // Report to Sentry with component stack context
    Sentry.withScope((scope) => {
      scope.setExtra('componentStack', errorInfo?.componentStack);
      Sentry.captureException(error);
    });

    // Log to server for production debugging (Dec 2025)
    logger.error('React ErrorBoundary caught error', {
      errorName: error.name,
      errorMessage: error.message,
      componentStack: errorInfo?.componentStack?.substring(0, 2000),
      stack: error.stack?.substring(0, 2000)
    })

    // Also keep console.error for local debugging
    console.error('ErrorBoundary caught an error:', error, errorInfo)
  }

  handleReload = () => {
    window.location.reload()
  }

  handleClearAndReload = () => {
    // Clear Dynamic wallet SDK storage (fixes "Wallet X not found" errors)
    const keysToRemove: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && (
        key.startsWith('dynamic') ||
        key.startsWith('Dynamic') ||
        key.includes('wallet') ||
        key.includes('Wallet')
      )) {
        keysToRemove.push(key)
      }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key))

    // Also clear sessionStorage
    sessionStorage.clear()

    // Reload the page
    window.location.reload()
  }

  // Check if this is a wallet-related error
  isWalletError = (): boolean => {
    const errorMessage = this.state.error?.message || ''
    return (
      errorMessage.includes('Wallet') ||
      errorMessage.includes('wallet') ||
      errorMessage.includes('not found in wallet book')
    )
  }

  render() {
    if (this.state.hasError) {
      const isWalletError = this.isWalletError()

      return (
        <div className="min-h-screen-mobile bg-gray-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full text-center">
            <div className="mb-6">
              <div className="w-16 h-16 mx-auto mb-4 bg-red-100 rounded-full flex items-center justify-center">
                <AlertTriangle className="w-8 h-8 text-red-600" />
              </div>
              <h1 className="text-xl font-semibold text-gray-900 mb-2">
                {isWalletError ? 'Session Error' : 'Something went wrong'}
              </h1>
              <p className="text-gray-600 mb-6">
                {isWalletError
                  ? 'Your login session has become corrupted. Please clear your session and sign in again.'
                  : 'The app encountered an unexpected error. Please try reloading the page.'}
              </p>
            </div>

            {isWalletError ? (
              <button
                onClick={this.handleClearAndReload}
                className="btn-primary w-full"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear Session & Reload
              </button>
            ) : (
              <button
                onClick={this.handleReload}
                className="btn-primary w-full"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Reload App
              </button>
            )}

            {isWalletError && (
              <button
                onClick={this.handleReload}
                className="btn-secondary w-full mt-3"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Try Reload First
              </button>
            )}

            {import.meta.env.DEV && (
              <details className="mt-6 text-left">
                <summary className="cursor-pointer text-sm text-gray-500 mb-2">
                  Error Details
                </summary>
                <pre className="text-xs text-gray-700 bg-gray-100 p-3 rounded overflow-auto">
                  {this.state.error?.stack}
                </pre>
              </details>
            )}
          </div>
        </div>
      )
    }

    return this.props.children
  }
}