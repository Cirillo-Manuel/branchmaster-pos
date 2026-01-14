'use client';

import { useEffect } from 'react';

/**
 * Suppress browser extension errors
 * These errors are harmless and come from browser extensions trying to communicate
 * with content scripts that don't exist in our app
 */
export default function ErrorSuppression() {
  useEffect(() => {
    // Suppress "Could not establish connection" errors from browser extensions
    const originalError = console.error;
    console.error = (...args: any[]) => {
      const message = args[0]?.toString() || '';
      
      // Suppress browser extension connection errors
      if (
        message.includes('Could not establish connection') ||
        message.includes('Receiving end does not exist') ||
        message.includes('Extension context invalidated')
      ) {
        // Silently ignore - these are from browser extensions
        return;
      }
      
      // Call original error handler for other errors
      originalError.apply(console, args);
    };

    // Suppress unhandled promise rejections from browser extensions
    const handleRejection = (event: PromiseRejectionEvent) => {
      const message = event.reason?.message || event.reason?.toString() || '';
      
      if (
        message.includes('Could not establish connection') ||
        message.includes('Receiving end does not exist') ||
        message.includes('Extension context invalidated')
      ) {
        // Prevent the error from showing in console
        event.preventDefault();
        return;
      }
    };

    window.addEventListener('unhandledrejection', handleRejection);

    return () => {
      console.error = originalError;
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  return null;
}

