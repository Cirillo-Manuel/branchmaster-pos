'use client';

import { useEffect } from 'react';

/**
 * Global error handler to filter out harmless browser extension errors
 * This prevents console pollution from extension-related errors
 */
export function ErrorHandler() {
  useEffect(() => {
    // Filter out browser extension errors
    const errorMessagesToIgnore = [
      'Could not establish connection',
      'Receiving end does not exist',
      'Extension context invalidated',
      'message port closed',
      'chrome-extension://',
      'moz-extension://',
      'Failed to fetch',
    ];

    const shouldIgnoreError = (message: string): boolean => {
      return errorMessagesToIgnore.some((pattern) =>
        message.toLowerCase().includes(pattern.toLowerCase())
      );
    };

    // Store original error handlers
    const originalError = window.console.error;
    const originalWarn = window.console.warn;

    // Override console.error
    window.console.error = (...args: any[]) => {
      const message = args.map(arg => 
        typeof arg === 'string' ? arg : 
        arg?.message || arg?.toString() || ''
      ).join(' ');
      
      if (!shouldIgnoreError(message)) {
        originalError.apply(console, args);
      }
      // Silently ignore extension errors
    };

    // Override console.warn for extension warnings
    window.console.warn = (...args: any[]) => {
      const message = args.map(arg => 
        typeof arg === 'string' ? arg : 
        arg?.message || arg?.toString() || ''
      ).join(' ');
      
      if (!shouldIgnoreError(message)) {
        originalWarn.apply(console, args);
      }
    };

    // Handle window error events
    const handleError = (event: ErrorEvent) => {
      const errorMessage = event.message || event.error?.message || '';
      if (shouldIgnoreError(errorMessage)) {
        event.preventDefault();
        return false;
      }
    };

    // Handle unhandled promise rejections from extensions
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const errorMessage = event.reason?.message || 
                          event.reason?.toString() || 
                          String(event.reason || '');
      
      if (shouldIgnoreError(errorMessage)) {
        event.preventDefault();
        return false;
      }
    };

    // Add event listeners with capture phase to catch early
    window.addEventListener('error', handleError, true);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    // Cleanup on unmount
    return () => {
      window.console.error = originalError;
      window.console.warn = originalWarn;
      window.removeEventListener('error', handleError, true);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  return null; // This component doesn't render anything
}

// Also set up error suppression immediately (before React mounts)
if (typeof window !== 'undefined') {
  const errorMessagesToIgnore = [
    'Could not establish connection',
    'Receiving end does not exist',
    'Extension context invalidated',
  ];

  const shouldIgnore = (message: string): boolean => {
    return errorMessagesToIgnore.some(pattern => 
      message.toLowerCase().includes(pattern.toLowerCase())
    );
  };

  // Suppress errors immediately
  const originalError = window.console.error;
  window.console.error = (...args: any[]) => {
    const message = args.map(arg => 
      typeof arg === 'string' ? arg : 
      arg?.message || arg?.toString() || ''
    ).join(' ');
    
    if (!shouldIgnore(message)) {
      originalError.apply(console, args);
    }
  };

  // Suppress unhandled rejections immediately
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason?.message || event.reason?.toString() || '';
    if (shouldIgnore(reason)) {
      event.preventDefault();
    }
  }, { capture: true });
}

