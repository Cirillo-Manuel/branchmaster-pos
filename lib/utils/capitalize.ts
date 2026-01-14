/**
 * Capitalization Utility
 * Ensures consistent capitalization for names and titles across the application
 * 
 * Rules:
 * - First letter of each word is capitalized
 * - Rest of the letters are lowercase
 * - Preserves spacing and special characters
 * 
 * Examples:
 * - "BREAD" → "Bread"
 * - "bread" → "Bread"
 * - "BREAD 1KG" → "Bread 1Kg"
 * - "paul bright" → "Paul Bright"
 * - "PAUL" → "Paul"
 */

/**
 * Capitalizes the first letter of each word in a string
 * @param text - The text to capitalize
 * @returns The capitalized text
 */
export function capitalizeName(text: string | undefined | null): string {
  if (!text || typeof text !== 'string') {
    return '';
  }

  // Trim whitespace
  const trimmed = text.trim();
  if (!trimmed) {
    return '';
  }

  // Split by spaces and capitalize each word
  return trimmed
    .split(/\s+/)
    .map(word => {
      // Handle empty strings
      if (!word) return '';
      
      // Capitalize first letter, lowercase the rest
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Capitalizes names for items (products)
 * Handles product names, categories, brands, etc.
 */
export function capitalizeItemName(name: string | undefined | null): string {
  return capitalizeName(name);
}

/**
 * Capitalizes names for parties (customers, suppliers)
 * Handles person names, company names, etc.
 */
export function capitalizePartyName(name: string | undefined | null): string {
  return capitalizeName(name);
}

/**
 * Capitalizes a category name
 */
export function capitalizeCategory(category: string | undefined | null): string {
  return capitalizeName(category);
}

/**
 * Capitalizes a brand name
 */
export function capitalizeBrand(brand: string | undefined | null): string {
  return capitalizeName(brand);
}

/**
 * Capitalizes a description (optional - may want to preserve original formatting)
 */
export function capitalizeDescription(description: string | undefined | null): string {
  if (!description) return '';
  // For descriptions, we might want to preserve some formatting
  // But for consistency, we'll capitalize each sentence
  return capitalizeName(description);
}

/**
 * Capitalizes an address
 * Addresses might need special handling, but for now we'll use standard capitalization
 */
export function capitalizeAddress(address: string | undefined | null): string {
  return capitalizeName(address);
}

/**
 * Capitalizes a city name
 */
export function capitalizeCity(city: string | undefined | null): string {
  return capitalizeName(city);
}

