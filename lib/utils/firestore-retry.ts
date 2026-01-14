/**
 * Firestore Retry Utility
 * Handles network errors and retries with exponential backoff
 */

export interface RetryOptions {
  maxRetries?: number;
  initialDelay?: number;
  maxDelay?: number;
  retryableErrors?: string[];
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxRetries: 3,
  initialDelay: 1000, // 1 second
  maxDelay: 10000, // 10 seconds
  retryableErrors: [
    'unavailable',
    'deadline-exceeded',
    'internal',
    'aborted',
    'cancelled',
    'unknown',
  ],
};

/**
 * Check if error is retryable
 */
function isRetryableError(error: any): boolean {
  if (!error) return false;
  
  const errorCode = error.code || error.message || '';
  const errorString = String(errorCode).toLowerCase();
  
  // Check for network-related errors
  const networkErrors = [
    'network',
    'timeout',
    'connection',
    'quic',
    'unavailable',
    'deadline-exceeded',
    'internal',
    'aborted',
  ];
  
  return networkErrors.some(err => errorString.includes(err));
}

/**
 * Retry a function with exponential backoff
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: any;
  
  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      
      // Don't retry if it's the last attempt or error is not retryable
      if (attempt === opts.maxRetries || !isRetryableError(error)) {
        throw error;
      }
      
      // Calculate delay with exponential backoff
      const delay = Math.min(
        opts.initialDelay * Math.pow(2, attempt),
        opts.maxDelay
      );
      
      // Add jitter to prevent thundering herd
      const jitter = Math.random() * 0.3 * delay;
      const finalDelay = delay + jitter;
      
      console.warn(
        `[Firestore Retry] Attempt ${attempt + 1}/${opts.maxRetries + 1} failed. Retrying in ${Math.round(finalDelay)}ms...`,
        error.message || error
      );
      
      await new Promise(resolve => setTimeout(resolve, finalDelay));
    }
  }
  
  throw lastError;
}

/**
 * Check if we're online
 */
export function isOnline(): boolean {
  if (typeof window === 'undefined') return true;
  return navigator.onLine;
}

/**
 * Wait for network to be available
 */
export async function waitForNetwork(maxWait: number = 30000): Promise<boolean> {
  if (isOnline()) return true;
  
  return new Promise((resolve) => {
    const startTime = Date.now();
    
    const checkOnline = () => {
      if (isOnline()) {
        resolve(true);
        return;
      }
      
      if (Date.now() - startTime > maxWait) {
        resolve(false);
        return;
      }
      
      setTimeout(checkOnline, 1000);
    };
    
    // Listen for online event
    const handleOnline = () => {
      window.removeEventListener('online', handleOnline);
      resolve(true);
    };
    
    window.addEventListener('online', handleOnline);
    checkOnline();
  });
}

