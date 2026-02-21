/**
 * Centralized error handling utilities for MemryBox
 * Provides consistent error message extraction and logging
 *
 * Updated Dec 2025: Now logs to server in ALL environments (not just DEV)
 */

import { logger } from '../services/logger'

/**
 * Extract a user-friendly error message from any error type
 */
export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.message
  }
  if (typeof err === 'string') {
    return err
  }
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message: unknown }).message)
  }
  return 'An unexpected error occurred'
}

/**
 * Log an error with context (logs to server in ALL environments)
 */
export function logError(context: string, err: unknown): void {
  // Always log to server (Dec 2025)
  const errorObj = err instanceof Error ? err : new Error(String(err))
  logger.logError(errorObj, { context })

  // Keep console.error for local debugging in dev
  if (import.meta.env.DEV) {
    console.error(`[${context}]`, err)
  }
}

/**
 * Log a warning with context (logs to server in ALL environments)
 */
export function logWarning(context: string, message: string): void {
  // Always log to server (Dec 2025)
  logger.warn(message, { context })

  // Keep console.warn for local debugging in dev
  if (import.meta.env.DEV) {
    console.warn(`[${context}]`, message)
  }
}

/**
 * Log info with context (only in development mode for console, but can log to server)
 */
export function logInfo(context: string, message: string, data?: unknown): void {
  // Info logs go to server for debugging if needed
  logger.info(message, { context, ...(data ? { data } : {}) })

  // Console output only in dev
  if (import.meta.env.DEV) {
    if (data !== undefined) {
      console.log(`[${context}]`, message, data)
    } else {
      console.log(`[${context}]`, message)
    }
  }
}

/**
 * Standard error handler for async operations
 * Returns the error message and logs the full error
 */
export function handleAsyncError(context: string, err: unknown): string {
  logError(context, err)
  return getErrorMessage(err)
}

/**
 * Wrap an async function with standard error handling
 * Useful for useEffect callbacks and event handlers
 */
export function withErrorHandling<T>(
  context: string,
  fn: () => Promise<T>,
  onError?: (message: string) => void
): Promise<T | undefined> {
  return fn().catch((err) => {
    const message = handleAsyncError(context, err)
    onError?.(message)
    return undefined
  })
}

/**
 * Check if an error is a network error
 */
export function isNetworkError(err: unknown): boolean {
  if (err instanceof Error) {
    return (
      err.name === 'TypeError' ||
      err.message.includes('fetch') ||
      err.message.includes('network') ||
      err.message.includes('Failed to fetch')
    )
  }
  return false
}

/**
 * Check if an error is an authentication error
 */
export function isAuthError(err: unknown): boolean {
  if (err instanceof Error) {
    return (
      err.message.includes('401') ||
      err.message.includes('unauthorized') ||
      err.message.includes('not authenticated')
    )
  }
  return false
}
