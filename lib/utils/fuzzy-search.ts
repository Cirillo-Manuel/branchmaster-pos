/**
 * Fast fuzzy search utility for product search
 * Implements a lightweight fuzzy matching algorithm
 */

export interface FuzzySearchOptions {
  threshold?: number; // 0-1, lower = stricter matching
  caseSensitive?: boolean;
  maxResults?: number;
}

/**
 * Calculate fuzzy match score between query and text
 * Returns a score between 0 and 1, where 1 is a perfect match
 */
function fuzzyScore(query: string, text: string, caseSensitive: boolean = false): number {
  if (!query) return 1;
  if (!text) return 0;

  const q = caseSensitive ? query : query.toLowerCase();
  const t = caseSensitive ? text : text.toLowerCase();

  // Exact match gets highest score
  if (t === q) return 1;
  if (t.startsWith(q)) return 0.9;
  if (t.includes(q)) return 0.7;

  // Calculate character-based similarity
  let score = 0;
  let qIndex = 0;
  let consecutiveMatches = 0;
  let maxConsecutive = 0;

  for (let i = 0; i < t.length && qIndex < q.length; i++) {
    if (t[i] === q[qIndex]) {
      score += 1;
      consecutiveMatches++;
      maxConsecutive = Math.max(maxConsecutive, consecutiveMatches);
      qIndex++;
    } else {
      consecutiveMatches = 0;
    }
  }

  // Normalize score
  const baseScore = qIndex / q.length; // How much of the query was matched
  const consecutiveBonus = maxConsecutive / q.length; // Bonus for consecutive matches
  const positionBonus = t.indexOf(q[0]) === 0 ? 0.1 : 0; // Bonus if starts with first char

  return Math.min(1, baseScore * 0.6 + consecutiveBonus * 0.3 + positionBonus);
}

/**
 * Fuzzy search through an array of items
 */
export function fuzzySearch<T>(
  items: T[],
  query: string,
  getSearchableText: (item: T) => string | string[],
  options: FuzzySearchOptions = {}
): T[] {
  if (!query.trim()) {
    return items.slice(0, options.maxResults || 50);
  }

  const {
    threshold = 0.3,
    caseSensitive = false,
    maxResults = 50,
  } = options;

  const scoredItems: Array<{ item: T; score: number }> = [];

  for (const item of items) {
    const searchableTexts = getSearchableText(item);
    const texts = Array.isArray(searchableTexts) ? searchableTexts : [searchableTexts];
    
    let maxScore = 0;
    for (const text of texts) {
      if (!text) continue;
      const score = fuzzyScore(query, text, caseSensitive);
      maxScore = Math.max(maxScore, score);
    }

    if (maxScore >= threshold) {
      scoredItems.push({ item, score: maxScore });
    }
  }

  // Sort by score (descending) and return top results
  return scoredItems
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map(({ item }) => item);
}

/**
 * Fast product search with multiple search fields
 */
export function searchProducts<T extends { name: string; sku?: string; barcode?: string; description?: string }>(
  products: T[],
  query: string,
  options: FuzzySearchOptions = {}
): T[] {
  return fuzzySearch(
    products,
    query,
    (product) => [
      product.name,
      product.sku || '',
      product.barcode || '',
      product.description || '',
    ],
    options
  );
}

