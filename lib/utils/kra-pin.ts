/**
 * KRA PIN Validation Utility
 * Validates Kenya Revenue Authority Personal Identification Number (KRA PIN)
 * 
 * Format: P-XXXXX-XXXXX-X (e.g., P051234567A)
 * - Starts with 'P' (for individuals) or 'A' (for companies)
 * - Followed by 9 digits
 * - Ends with a letter (A-Z)
 */

/**
 * Validates KRA PIN format
 * @param pin - KRA PIN to validate
 * @returns true if valid format, false otherwise
 */
export const validateKRAPIN = (pin: string): boolean => {
  if (!pin || typeof pin !== 'string') {
    return false;
  }

  // Remove spaces and convert to uppercase
  const cleanedPin = pin.trim().toUpperCase().replace(/\s+/g, '');

  // KRA PIN format: P-XXXXX-XXXXX-X or A-XXXXX-XXXXX-X
  // Can be with or without hyphens
  // Examples: P051234567A, P-05123-4567-A, A123456789K
  const kraPinRegex = /^[PA]\d{9}[A-Z]$/;

  // Remove hyphens for validation
  const pinWithoutHyphens = cleanedPin.replace(/-/g, '');

  return kraPinRegex.test(pinWithoutHyphens);
};

/**
 * Formats KRA PIN with hyphens for display
 * @param pin - KRA PIN to format
 * @returns Formatted PIN (e.g., P-05123-4567-A)
 */
export const formatKRAPIN = (pin: string): string => {
  if (!pin || typeof pin !== 'string') {
    return pin;
  }

  // Remove spaces and convert to uppercase
  const cleanedPin = pin.trim().toUpperCase().replace(/\s+/g, '');

  // Remove hyphens if already present
  const pinWithoutHyphens = cleanedPin.replace(/-/g, '');

  // Format: P-XXXXX-XXXXX-X
  if (pinWithoutHyphens.length === 11) {
    return `${pinWithoutHyphens[0]}-${pinWithoutHyphens.slice(1, 6)}-${pinWithoutHyphens.slice(6, 10)}-${pinWithoutHyphens[10]}`;
  }

  return cleanedPin;
};

/**
 * Normalizes KRA PIN (removes hyphens and spaces, converts to uppercase)
 * @param pin - KRA PIN to normalize
 * @returns Normalized PIN (e.g., P051234567A)
 */
export const normalizeKRAPIN = (pin: string): string => {
  if (!pin || typeof pin !== 'string') {
    return pin;
  }

  return pin.trim().toUpperCase().replace(/\s+/g, '').replace(/-/g, '');
};

