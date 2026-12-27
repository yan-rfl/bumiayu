/**
 * Tokenized & typo-tolerant fuzzy search utility (Damerau-Levenshtein + relevance scoring).
 * Handles:
 *  - Word position mismatch (e.g. "wing 23 cooling" -> "CH COOLING FRESH 23 WING 15")
 *  - Typos: missing, extra, substituted, or transposed adjacent characters (e.g. "almod" -> "ALMOND")
 *  - Exact SKU / phrase priority ranking
 */

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,      // deletion
        dp[i][j - 1] + 1,      // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1); // adjacent transposition
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function scoreTokenAgainstWords(token: string, rawFields: string[], words: string[]): number {
  const isNumericOnly = /^\d+$/.test(token);

  // 1. Exact word match
  for (const w of words) {
    if (w === token) return 100;
  }

  // 2. Word prefix match (e.g. "cool" -> "cooling")
  for (const w of words) {
    if (w.startsWith(token)) return 85;
  }

  // 3. Direct substring match inside any field or word (e.g. "70p" inside "zn70p")
  for (const f of rawFields) {
    if (f.includes(token)) return 75;
  }

  // Numeric tokens and very short tokens (<= 2 chars) must match without fuzzy typos
  // so numbers like "23" don't accidentally match "24" or "29".
  if (isNumericOnly || token.length <= 2) {
    return 0;
  }

  // 4. Fuzzy match (Damerau-Levenshtein) against each word & its prefix
  const maxDist = token.length <= 5 ? 1 : 2;
  let bestScore = 0;

  for (const w of words) {
    if (Math.abs(w.length - token.length) <= maxDist) {
      const dist = damerauLevenshtein(token, w);
      if (dist <= maxDist) {
        const candidate = dist === 1 ? 60 : 40;
        if (candidate > bestScore) bestScore = candidate;
      }
    }
    // Also check prefix of longer words (e.g. "coolng" vs "cooling" or "barokh" vs "barokah")
    if (w.length > token.length) {
      const prefix = w.slice(0, token.length);
      const distPrefix = damerauLevenshtein(token, prefix);
      if (distPrefix <= 1) {
        const candidate = 52;
        if (candidate > bestScore) bestScore = candidate;
      }
    }
  }

  return bestScore;
}

/**
 * Returns a positive relevance score if `query` matches `fields`, or 0 if it does not match.
 */
export function fuzzyScore(query: string, fields: (string | null | undefined)[]): number {
  const rawQuery = (query || '').toLowerCase().trim();
  if (!rawQuery) return 1;

  const rawFields = fields
    .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    .map((f) => f.toLowerCase());

  if (rawFields.length === 0) return 0;

  const queryTokens = normalizeWords(rawQuery);
  if (queryTokens.length === 0) {
    // Fallback if query only had punctuation
    return rawFields.some((f) => f.includes(rawQuery)) ? 50 : 0;
  }

  const allWords = rawFields.flatMap((f) => normalizeWords(f));

  let totalScore = 0;
  for (const token of queryTokens) {
    const tokenScore = scoreTokenAgainstWords(token, rawFields, allWords);
    if (tokenScore === 0) {
      return 0; // All query tokens must match (in any order, exact or fuzzy)
    }
    totalScore += tokenScore;
  }

  // Bonus if the full raw query is an exact substring or exact SKU/field match
  if (rawFields[0] === rawQuery) totalScore += 200;
  else if (rawFields.some((f) => f.startsWith(rawQuery))) totalScore += 120;
  else if (rawFields.some((f) => f.includes(rawQuery))) totalScore += 80;

  return totalScore;
}

/**
 * Filters `items` by `fuzzyScore` and sorts matching items by highest relevance first
 * (preserving original order for equal scores).
 */
export function fuzzyFilterAndSort<T>(
  items: T[],
  query: string,
  getFields: (item: T) => (string | null | undefined)[]
): T[] {
  const q = (query || '').trim();
  if (!q) return items;

  const scored: { item: T; score: number; idx: number }[] = [];
  for (let i = 0; i < items.length; i++) {
    const score = fuzzyScore(q, getFields(items[i]));
    if (score > 0) {
      scored.push({ item: items[i], score, idx: i });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.map((s) => s.item);
}
