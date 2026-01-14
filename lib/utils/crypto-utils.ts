/**
 * Secure Encryption Utilities
 * Uses AES-256-GCM for credential encryption
 * 
 * IMPORTANT: Set ENCRYPTION_KEY environment variable in production
 * Generate a key using: openssl rand -base64 32
 */

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16; // 128 bits
const SALT_LENGTH = 64; // 512 bits
const TAG_LENGTH = 16; // 128 bits
const KEY_LENGTH = 32; // 256 bits
const ITERATIONS = 100000; // PBKDF2 iterations

/**
 * Get encryption key from environment variable or derive from a default
 * In production, ENCRYPTION_KEY must be set as an environment variable
 */
function getEncryptionKey(): Buffer {
  // Check for environment variable first (production)
  if (typeof process !== 'undefined' && process.env?.ENCRYPTION_KEY) {
    // Use the provided key (should be base64 encoded 32-byte key)
    try {
      return Buffer.from(process.env.ENCRYPTION_KEY, 'base64');
    } catch {
      // If invalid base64, fall through to default (for development only)
    }
  }

  // Development fallback: Use a default key (NOT SECURE FOR PRODUCTION)
  // This is only for local development when ENCRYPTION_KEY is not set
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development') {
    // Generate a consistent key for development (derived from a fixed string)
    const crypto = require('crypto');
    return crypto.pbkdf2Sync(
      'branchmaster-pos-dev-key',
      'dev-salt',
      1000,
      KEY_LENGTH,
      'sha256'
    );
  }

  // Production without key: throw error
  throw new Error(
    'ENCRYPTION_KEY environment variable is required for encryption. ' +
    'Generate one using: openssl rand -base64 32'
  );
}

/**
 * Encrypt sensitive data using AES-256-GCM
 * @param plaintext - The plain text to encrypt
 * @returns Base64-encoded encrypted string with format: salt:iv:tag:encrypted
 */
export function encrypt(plaintext: string): string {
  if (!plaintext || plaintext.trim() === '') {
    return '';
  }

  // Only encrypt on server-side (Node.js environment)
  if (typeof window !== 'undefined') {
    // Client-side: This should never happen, but if it does, throw error
    // Credentials should only be encrypted on the server
    throw new Error('Encryption should only be performed server-side');
  }

  const crypto = require('crypto');
  const key = getEncryptionKey();

  // Generate random salt and IV
  const salt = crypto.randomBytes(SALT_LENGTH);
  const iv = crypto.randomBytes(IV_LENGTH);

  // Derive key from master key using PBKDF2
  const derivedKey = crypto.pbkdf2Sync(key, salt, ITERATIONS, KEY_LENGTH, 'sha256');

  // Create cipher
  const cipher = crypto.createCipheriv(ALGORITHM, derivedKey, iv);

  // Encrypt
  let encrypted = cipher.update(plaintext, 'utf8', 'base64');
  encrypted += cipher.final('base64');

  // Get authentication tag
  const tag = cipher.getAuthTag();

  // Combine: salt:iv:tag:encrypted
  return `${salt.toString('base64')}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted}`;
}

/**
 * Decrypt data encrypted with encrypt()
 * @param encryptedData - Base64-encoded encrypted string with format: salt:iv:tag:encrypted
 * @returns Decrypted plain text
 */
export function decrypt(encryptedData: string): string {
  if (!encryptedData || encryptedData.trim() === '') {
    return '';
  }

  // Handle masked values (should not be decrypted)
  if (encryptedData === '••••••••' || encryptedData.startsWith('•••')) {
    return '';
  }

  // Only decrypt on server-side (Node.js environment)
  if (typeof window !== 'undefined') {
    // Client-side: This should never happen, but if it does, throw error
    // Credentials should only be decrypted on the server
    throw new Error('Decryption should only be performed server-side');
  }

  const crypto = require('crypto');
  const key = getEncryptionKey();

  try {
    // Parse the encrypted string
    const parts = encryptedData.split(':');
    if (parts.length !== 4) {
      // Legacy format: try base64 decode (backward compatibility)
      // This handles old data that was only base64 encoded
      try {
        return Buffer.from(encryptedData, 'base64').toString('utf-8');
      } catch {
        throw new Error('Invalid encrypted data format');
      }
    }

    const [saltBase64, ivBase64, tagBase64, encrypted] = parts;
    const salt = Buffer.from(saltBase64, 'base64');
    const iv = Buffer.from(ivBase64, 'base64');
    const tag = Buffer.from(tagBase64, 'base64');

    // Derive key from master key using PBKDF2
    const derivedKey = crypto.pbkdf2Sync(key, salt, ITERATIONS, KEY_LENGTH, 'sha256');

    // Create decipher
    const decipher = crypto.createDecipheriv(ALGORITHM, derivedKey, iv);
    decipher.setAuthTag(tag);

    // Decrypt
    let decrypted = decipher.update(encrypted, 'base64', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch (error: any) {
    // If decryption fails, try legacy base64 decode (backward compatibility)
    try {
      return Buffer.from(encryptedData, 'base64').toString('utf-8');
    } catch {
      throw new Error(`Decryption failed: ${error.message}`);
    }
  }
}

/**
 * Check if a string is encrypted (has the new format)
 */
export function isEncrypted(data: string): boolean {
  if (!data) return false;
  return data.includes(':') && data.split(':').length === 4;
}

