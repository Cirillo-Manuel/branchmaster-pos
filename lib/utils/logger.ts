/**
 * Production-ready Logger Utility
 * Only logs in development, suppresses logs in production
 */

type LogLevel = 'log' | 'info' | 'warn' | 'error' | 'debug';

const isDevelopment = typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';
const isClient = typeof window !== 'undefined';

/**
 * Logger class that conditionally logs based on environment
 */
class Logger {
  private shouldLog(level: LogLevel): boolean {
    // Always log errors in all environments
    if (level === 'error') return true;
    
    // Only log other levels in development
    return isDevelopment;
  }

  log(...args: any[]): void {
    if (this.shouldLog('log')) {
      console.log(...args);
    }
  }

  info(...args: any[]): void {
    if (this.shouldLog('info')) {
      console.info(...args);
    }
  }

  warn(...args: any[]): void {
    if (this.shouldLog('warn')) {
      console.warn(...args);
    }
  }

  error(...args: any[]): void {
    // Always log errors, but sanitize in production
    if (isDevelopment) {
      console.error(...args);
    } else {
      // In production, log errors but without sensitive data
      const sanitized = args.map(arg => {
        if (typeof arg === 'string') {
          // Remove potential sensitive patterns
          return arg
            .replace(/api[_-]?key["\s:=]+[^\s"']+/gi, 'api_key=***')
            .replace(/secret["\s:=]+[^\s"']+/gi, 'secret=***')
            .replace(/password["\s:=]+[^\s"']+/gi, 'password=***')
            .replace(/token["\s:=]+[^\s"']+/gi, 'token=***');
        }
        return arg;
      });
      console.error(...sanitized);
    }
  }

  debug(...args: any[]): void {
    if (this.shouldLog('debug')) {
      console.debug(...args);
    }
  }

  /**
   * Log to external service in production (e.g., Sentry, LogRocket)
   * This can be extended to send logs to monitoring services
   */
  logToService(level: LogLevel, message: string, metadata?: Record<string, any>): void {
    // Only in production, send to external logging service
    if (!isDevelopment && level === 'error') {
      // TODO: Integrate with logging service (e.g., Sentry)
      // Example:
      // if (typeof window !== 'undefined' && window.Sentry) {
      //   window.Sentry.captureException(new Error(message), { extra: metadata });
      // }
    }
  }
}

// Export singleton instance
export const logger = new Logger();

// Export default for convenience
export default logger;

