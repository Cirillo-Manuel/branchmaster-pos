/**
 * Formats a Kenyan phone number to +254 format
 * Converts formats like:
 * - 0712345678 -> +254712345678
 * - 0123456789 -> +254123456789
 * - +254712345678 -> +254712345678 (already formatted)
 * - 254712345678 -> +254712345678
 */
export const formatPhoneNumber = (phone: string): string => {
  if (!phone) return '';

  // Remove all spaces, dashes, and other non-digit characters except +
  let cleaned = phone.replace(/[\s\-\(\)]/g, '');

  // If already in correct format, return as is
  if (cleaned.startsWith('+254')) {
    return cleaned;
  }

  // If starts with 254 (without +), add +
  if (cleaned.startsWith('254')) {
    return `+${cleaned}`;
  }

  // If starts with 0, replace with +254
  if (cleaned.startsWith('0')) {
    return `+254${cleaned.substring(1)}`;
  }

  // If starts with 7 or 1 (mobile or landline), add +254
  if (cleaned.match(/^[17]\d{8,9}$/)) {
    return `+254${cleaned}`;
  }

  // If it's already 9 digits after removing 0, add +254
  if (cleaned.length === 9 && cleaned.match(/^\d+$/)) {
    return `+254${cleaned}`;
  }

  // Return as is if it doesn't match any pattern (might be international or invalid)
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
};

/**
 * Validates if a phone number is in correct format
 */
export const isValidPhoneNumber = (phone: string): boolean => {
  const formatted = formatPhoneNumber(phone);
  // Kenyan phone numbers: +254 followed by 9 digits (mobile) or 8-9 digits (landline)
  return /^\+254[17]\d{8,9}$/.test(formatted);
};

