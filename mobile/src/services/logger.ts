/**
 * Client-side Logger Service
 *
 * Captures client logs and sends them to the server for debugging.
 * Batches logs to reduce network requests.
 *
 * Usage:
 *   import { logger } from './services/logger';
 *
 *   logger.info('User opened gallery', { memryBoxId: 'abc123' });
 *   logger.error('Failed to play video', { error: err.message, blobId });
 *   logger.warn('Slow network detected', { latency: 5000 });
 */

import { useAppStore } from './store';
import { API_CONFIG } from '../config/constants';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
  timestamp: string;
  stack?: string;
}

interface DeviceInfo {
  platform: string;
  userAgent: string;
  screenSize: string;
  online: boolean;
}

class Logger {
  private buffer: LogEntry[] = [];
  private sessionId: string;
  private flushInterval: ReturnType<typeof setInterval> | null = null;
  private isEnabled: boolean = true;
  private minLevel: LogLevel = 'info'; // Only send info and above by default
  private consoleEnabled: boolean = import.meta.env.DEV; // Only log to console in development
  private consoleMinLevel: LogLevel = 'info'; // Minimum level for console output

  // Flush settings
  private readonly FLUSH_INTERVAL_MS = 10000; // 10 seconds
  private readonly MAX_BUFFER_SIZE = 20;
  private readonly API_TIMEOUT_MS = 5000;

  constructor() {
    this.sessionId = this.generateSessionId();
    this.startAutoFlush();

    // In production, only show errors in console
    if (!import.meta.env.DEV) {
      this.consoleMinLevel = 'error';
    }

    // Flush on page unload
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => this.flush());
      window.addEventListener('pagehide', () => this.flush());
    }
  }

  private generateSessionId(): string {
    return `session_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
  }

  private getDeviceInfo(): DeviceInfo {
    if (typeof window === 'undefined') {
      return {
        platform: 'server',
        userAgent: 'node',
        screenSize: 'N/A',
        online: true
      };
    }

    return {
      platform: navigator.platform || 'unknown',
      userAgent: navigator.userAgent.substring(0, 200),
      screenSize: `${window.innerWidth}x${window.innerHeight}`,
      online: navigator.onLine
    };
  }

  private shouldLog(level: LogLevel): boolean {
    if (!this.isEnabled) return false;

    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
    return levels.indexOf(level) >= levels.indexOf(this.minLevel);
  }

  private shouldLogToConsole(level: LogLevel): boolean {
    if (!this.consoleEnabled) return false;
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
    return levels.indexOf(level) >= levels.indexOf(this.consoleMinLevel);
  }

  private log(level: LogLevel, message: string, context?: Record<string, unknown>): void {
    // Log to console only if enabled and meets minimum level
    if (this.shouldLogToConsole(level)) {
      const consoleMethod = level === 'error' ? console.error :
                            level === 'warn' ? console.warn :
                            level === 'debug' ? console.debug : console.log;

      if (context) {
        consoleMethod(`[${level.toUpperCase()}] ${message}`, context);
      } else {
        consoleMethod(`[${level.toUpperCase()}] ${message}`);
      }
    }

    // Check if we should send to server
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      level,
      message,
      context: this.sanitizeContext(context),
      timestamp: new Date().toISOString()
    };

    // Capture stack for errors
    if (level === 'error') {
      entry.stack = new Error().stack;
    }

    this.buffer.push(entry);

    // Flush immediately for errors, or when buffer is full
    if (level === 'error' || this.buffer.length >= this.MAX_BUFFER_SIZE) {
      this.flush();
    }
  }

  /**
   * Remove sensitive data from context before sending
   */
  private sanitizeContext(context?: Record<string, unknown>): Record<string, unknown> | undefined {
    if (!context) return undefined;

    const sensitiveKeys = ['password', 'token', 'secret', 'key', 'auth', 'credential', 'private'];
    const sanitized: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(context)) {
      const lowerKey = key.toLowerCase();
      if (sensitiveKeys.some(s => lowerKey.includes(s))) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'string' && value.length > 500) {
        sanitized[key] = value.substring(0, 500) + '...[truncated]';
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  private startAutoFlush(): void {
    if (this.flushInterval) return;

    this.flushInterval = setInterval(() => {
      if (this.buffer.length > 0) {
        this.flush();
      }
    }, this.FLUSH_INTERVAL_MS);
  }

  /**
   * Send buffered logs to server
   */
  async flush(): Promise<void> {
    if (this.buffer.length === 0) return;

    const logsToSend = [...this.buffer];
    this.buffer = [];

    try {
      const userAddress = useAppStore.getState().user?.address;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.API_TIMEOUT_MS);

      await fetch(`${API_CONFIG.BASE_URL}/mobile/logs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(userAddress && { 'X-User-Address': userAddress })
        },
        body: JSON.stringify({
          logs: logsToSend,
          sessionId: this.sessionId,
          deviceInfo: this.getDeviceInfo()
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);
    } catch (error) {
      // Don't log errors about logging - would cause infinite loop
      // Just put logs back in buffer if we have room
      if (this.buffer.length + logsToSend.length <= this.MAX_BUFFER_SIZE * 2) {
        this.buffer = [...logsToSend, ...this.buffer];
      }
    }
  }

  // Public logging methods
  debug(message: string, context?: Record<string, unknown>): void {
    this.log('debug', message, context);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.log('info', message, context);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.log('warn', message, context);
  }

  error(message: string, context?: Record<string, unknown>): void {
    this.log('error', message, context);
  }

  /**
   * Log an error object with full details
   */
  logError(error: Error, context?: Record<string, unknown>): void {
    this.log('error', error.message, {
      ...context,
      errorName: error.name,
      stack: error.stack?.substring(0, 1000)
    });
  }

  /**
   * Set minimum log level to send to server
   * 'debug' = send everything, 'error' = only errors
   */
  setMinLevel(level: LogLevel): void {
    this.minLevel = level;
  }

  /**
   * Enable or disable remote logging
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
  }

  /**
   * Get current session ID (useful for support requests)
   */
  getSessionId(): string {
    return this.sessionId;
  }

  // ============================================
  // Enhanced Methods (Dec 2025)
  // ============================================

  /**
   * Log upload progress/errors with standard context
   * Use for tracking file uploads throughout the app
   */
  logUpload(
    event: 'start' | 'progress' | 'success' | 'error',
    context: {
      qrId?: string;
      fileName?: string;
      fileSize?: number;
      fileType?: string;
      progress?: number;
      error?: string;
      duration?: number;
    }
  ): void {
    const level = event === 'error' ? 'error' : 'info';
    this.log(level, `Upload ${event}`, {
      uploadEvent: event,
      ...context
    });
  }

  /**
   * Log API errors with standard context
   * Use for tracking failed API calls
   */
  logApiError(
    endpoint: string,
    error: string | Error,
    context?: Record<string, unknown>
  ): void {
    this.log('error', `API error: ${endpoint}`, {
      endpoint,
      error: error instanceof Error ? error.message : error,
      errorType: error instanceof Error ? error.name : 'string',
      ...context
    });
  }

  /**
   * Force immediate flush (call before navigation or on critical errors)
   * Returns true if flush succeeded, false otherwise
   */
  async forceFlush(): Promise<boolean> {
    try {
      await this.flush();
      return true;
    } catch {
      return false;
    }
  }
}

// Export singleton instance
export const logger = new Logger();

// Export types for consumers
export type { LogLevel, LogEntry };
