/**
 * Name search with a relevance order. Typing "lora" used to put Explora and
 * Grandiflora One above Lora (alphabetical among substring hits), so the obvious
 * match was third. Exact beats prefix beats a later word's prefix beats anywhere.
 */
export interface NameMatch {
  /** 0 exact, 1 prefix, 2 word prefix, 3 substring. */
  score: number;
  /** Offset of the matched text in the name, or -1 when there is no query. */
  start: number;
  length: number;
}

const WORD_CHAR = /[\p{L}\p{N}]/u;

export function matchName(name: string, query: string): NameMatch | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 4, start: -1, length: 0 };
  const lower = name.toLowerCase();
  const start = lower.indexOf(q);
  if (start === -1) return null;
  if (start === 0) {
    return { score: lower.length === q.length ? 0 : 1, start, length: q.length };
  }
  // A word may start after a space or a hyphen ("Jet Brains", "M-Plus").
  const wordStart = start > 0 && !WORD_CHAR.test(lower[start - 1]);
  return { score: wordStart ? 2 : 3, start, length: q.length };
}

/** Keeps only names that match, best match first; ties keep the incoming order. */
export function rankByName<T>(
  items: T[],
  query: string,
  getName: (item: T) => string,
): T[] {
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const match = matchName(getName(item), query);
    if (match) scored.push({ item, score: match.score });
  }
  scored.sort((a, b) => a.score - b.score);
  return scored.map((entry) => entry.item);
}

export interface NamePart {
  text: string;
  match: boolean;
}

/** The name split so the matched run can be marked up without innerHTML. */
export function splitName(name: string, query: string): NamePart[] {
  const match = matchName(name, query);
  if (!match || match.start < 0 || match.length === 0) {
    return [{ text: name, match: false }];
  }
  const end = match.start + match.length;
  const parts: NamePart[] = [];
  if (match.start > 0) parts.push({ text: name.slice(0, match.start), match: false });
  parts.push({ text: name.slice(match.start, end), match: true });
  if (end < name.length) parts.push({ text: name.slice(end), match: false });
  return parts;
}
