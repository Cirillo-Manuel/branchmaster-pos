/**
 * Suppress browser extension errors
 * These errors are harmless and come from browser extensions trying to communicate
 * with content scripts that don't exist in our app
 */

if (typeof window !== 'undefined') {
  // Suppress "Could not establish connection" errors from browser extensions
  const originalError = window.console.error;
  window.console.error = (...args: any[]) => {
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
  window.addEventListener('unhandledrejection', (event) => {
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
  });
}

