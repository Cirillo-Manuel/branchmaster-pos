/**
 * Converts Firebase Auth error codes to user-friendly messages
 */
export function getAuthErrorMessage(error: any): string {
  // If it's already a user-friendly message, return it
  if (error && typeof error === 'string' && !error.includes('auth/')) {
    return error;
  }

  // Extract error code and message - check multiple locations
  const errorCode = error?.code || error?.originalError?.code || '';
  const errorMessage = error?.message || error?.originalMessage || error?.originalError?.message || '';
  
  // Log for debugging
  if (process.env.NODE_ENV === 'development') {
    console.log('[getAuthErrorMessage] Processing error:', {
      error,
      code: errorCode,
      message: errorMessage,
      hasCode: !!errorCode,
      hasMessage: !!errorMessage,
    });
  }

  // ✅ PHASE 4: ERROR HANDLING - FIREBASE AUTH ERRORS ONLY
  // Firebase Auth error codes (source of truth)
  switch (errorCode) {
    case 'auth/email-already-in-use':
    case 'auth/email-already-exists':
      return 'This email address is already registered. Please sign in with your existing account.';

    case 'auth/invalid-email':
      return 'Please enter a valid email address.';

    case 'auth/operation-not-allowed':
      return 'Email/password accounts are not enabled. Please contact support.';

    case 'auth/weak-password':
      return 'Password is too weak. Please use a stronger password with at least 8 characters, including uppercase, lowercase, numbers, and special characters.';

    case 'auth/invalid-password':
      return 'Invalid password. Please check your password and try again.';

    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support for assistance.';

    case 'auth/user-not-found':
      return 'No account found with this email address. Please sign up first.';

    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-verification-code':
      return 'Incorrect email or password. Please check your credentials and try again.';

    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a few minutes before trying again.';

    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';

    case 'auth/quota-exceeded':
      return 'Service temporarily unavailable. Please try again later.';

    case 'auth/requires-recent-login':
      return 'For security, please sign in again to complete this action.';

    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed. Please try again.';

    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled. Please try again.';

    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';

    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email but using a different sign-in method. Please use the original sign-in method.';

    case 'auth/invalid-verification-id':
      return 'Invalid verification link. Please request a new verification email.';

    case 'auth/invalid-action-code':
      return 'This verification link has expired or is invalid. Please request a new one.';

    case 'auth/expired-action-code':
      return 'This verification link has expired. Please request a new verification email.';

    case 'auth/code-expired':
      return 'The verification code has expired. Please request a new one.';

    case 'auth/no-current-user':
      return 'You must be signed in to resend the verification email. Please sign in first.';

    case 'auth/email-already-verified':
      return 'Your email is already verified. You can sign in now.';

    case 'auth/verification-email-failed':
      return 'Failed to send verification email. Please try again later or contact support.';

    case 'auth/email-not-verified':
      return 'Please verify your email address before creating a company. Check your inbox for the verification link.';

    case 'auth/user-not-authenticated':
      return 'You are not authenticated. Please sign in and try again.';

    case 'auth/token-expired':
      return 'Your authentication token has expired. Please sign out and sign back in, then try again.';

    case 'auth/user-session-invalid':
      return 'Your session is invalid. Please sign out and sign back in, then try again.';

    case 'auth/invalid-continue-uri':
      return 'Invalid redirect URL. Please contact support.';

    case 'auth/missing-continue-uri':
      return 'Missing redirect URL. Please contact support.';

    case 'auth/unauthorized-continue-uri':
      return 'Unauthorized redirect URL. Please contact support.';

    case 'auth/verification-email-failed':
      return error?.error || error?.message || 'Failed to send verification email. Please try again later or contact support.';
    
    case 'auth/no-current-user':
      return 'You must be signed in to resend verification email. Please sign in first.';
    
    case 'auth/email-already-verified':
      return 'Your email is already verified. You can sign in now.';

    // Firestore errors (should be rare - rules should allow operations)
    case 'permission-denied':
    case 'PERMISSION_DENIED':
      // During signup, if permission denied but Auth user exists, guide user
      if (error?.authUserCreated) {
        return 'Your account was created successfully! However, some setup steps failed due to permissions. Please try signing in now - your account will be completed automatically. If you continue to see this message, contact support.';
      }
      // Check if this is a company creation error or profile error
      if (error?.operation === 'company_creation' || error?.operation === 'company_setup') {
        return 'Your account was created, but company setup failed due to permissions. Please try signing in to complete setup, or contact support if the issue persists.';
      }
      return 'Permission denied. Your account was created. Please try signing in - your profile will be created automatically. If the issue persists, contact support.';

    // Company setup errors
    case 'company-setup-failed':
      return 'Your account was created, but company setup could not be completed. Please try signing in - you can complete the setup from there. If the problem persists, contact support.';

    case 'unavailable':
    case 'UNAVAILABLE':
    case 'service-unavailable':
      return 'Firestore service is temporarily unavailable. Please try again in a few moments.';

    case 'deadline-exceeded':
      return 'Request timed out. Please try again.';

    case 'internal':
      return 'An internal error occurred. Please try again or contact support if the problem persists.';

    case 'failed-precondition':
      return 'Unable to complete this action. Please ensure all required information is provided.';

    case 'already-exists':
      return 'This record already exists. Please use a different value.';

    case 'not-found':
      return 'The requested resource was not found.';

    case 'aborted':
      return 'Operation was cancelled. Please try again.';

    case 'out-of-range':
      return 'The value provided is out of range. Please check your input.';

    case 'unimplemented':
      return 'This feature is not yet available.';

    case 'unauthenticated':
      return 'You must be signed in to perform this action.';

    case 'resource-exhausted':
      return 'Service limit reached. Please try again later.';

    case 'cancelled':
      return 'Operation was cancelled.';

    case 'data-loss':
      return 'Data loss occurred. Please try again.';

    case 'unknown':
      return 'An unknown error occurred. Please try again.';

    // HTTP errors
    case '400':
      if (errorMessage.includes('email') || errorMessage.includes('Email')) {
        return 'Invalid email address. Please check and try again.';
      }
      if (errorMessage.includes('password') || errorMessage.includes('Password')) {
        return 'Invalid password. Please check and try again.';
      }
      return 'Invalid request. Please check your information and try again.';

    case '401':
      return 'Authentication failed. Please sign in again.';

    case '403':
      return 'You do not have permission to perform this action.';

    case '404':
      return 'The requested resource was not found.';

    case '429':
      return 'Too many requests. Please wait a moment and try again.';

    case '500':
    case '502':
    case '503':
      return 'Server error. Please try again in a few moments.';

    default:
      // Check if error message contains useful information
      if (errorMessage) {
        // Check for Firestore permission errors (case-insensitive)
        const lowerMessage = errorMessage.toLowerCase();
        if (lowerMessage.includes('permission') || lowerMessage.includes('insufficient') || errorCode?.toLowerCase().includes('permission')) {
          return 'Permission denied. Please ensure Firestore security rules are deployed. Error: ' + errorMessage;
        }
        
        // Check for Firestore unavailable errors
        if (errorMessage.includes('unavailable') || errorMessage.includes('UNAVAILABLE')) {
          return 'Firestore service is temporarily unavailable. Please try again in a few moments.';
        }
        
        // Check for network errors
        if (errorMessage.includes('network') || errorMessage.includes('Network') || errorMessage.includes('fetch')) {
          return 'Network error. Please check your internet connection and try again.';
        }
        
        // If it's a Firebase error code format, extract the readable part
        if (errorMessage.includes('auth/')) {
          const readablePart = errorMessage
            .replace('auth/', '')
            .replace(/-/g, ' ')
            .split(' ')
            .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
          return `${readablePart}. Please try again or contact support if the problem persists.`;
        }
        
        // Check for Firestore error codes
        if (errorCode.includes('/')) {
          const readablePart = errorCode
            .split('/')
            .pop()
            ?.replace(/-/g, ' ')
            .split(' ')
            .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ') || errorCode;
          return `${readablePart}. ${errorMessage || 'Please try again or contact support.'}`;
        }
        
        // If it's already user-friendly, return it
        if (!errorMessage.includes('Firebase') && !errorMessage.includes('auth/') && !errorMessage.includes('Firestore')) {
          return errorMessage;
        }
        
        // If error message has useful info, use it but clean it up
        const cleanedMessage = errorMessage
          .replace(/FirebaseError: /g, '')
          .replace(/\[.*?\]/g, '') // Remove brackets
          .trim();
        
        if (cleanedMessage && cleanedMessage.length > 0 && cleanedMessage.length < 200) {
          return cleanedMessage;
        }
      }
      
      // Last resort: include error code if available
      if (errorCode && errorCode !== 'unknown') {
        return `Error: ${errorCode}. ${errorMessage || 'Please try again or contact support if the problem persists.'}`;
      }
      
      return `An unexpected error occurred: ${errorMessage || errorCode || 'Unknown error'}. Please try again or contact support if the problem persists.`;
  }
}

