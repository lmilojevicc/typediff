export interface ReflowLine {
  index: number;
  words: number;
  firstWord: string;
  /** Right-edge fill of the line as a fraction of the measure, for raggedness. */
  fill: number;
}

export interface ReflowResult {
  fontId: string;
  lines: ReflowLine[];
  lineCount: number;
  /** Words that break on a different line than the reference font. */
  divergentWords: number[];
}

const WORD_SPLIT = /\s+/;

/** Splits text into words while keeping their original order for span rendering. */
export function splitWords(text: string): string[] {
  return text.trim().split(WORD_SPLIT).filter(Boolean);
}

/**
 * Reads the browser's own line breaking out of a rendered measurement container.
 *
 * The container must already contain one `<span data-word="n">` per word, in order. Using
 * `Range.getClientRects()` means the result is exactly what the browser would typeset,
 * instead of a re-implementation of its break algorithm.
 */
export function measureReflow(
  fontId: string,
  container: HTMLElement,
  measurePx: number,
): ReflowResult {
  const spans = Array.from(
    container.querySelectorAll<HTMLElement>("[data-word]"),
  );
  const byLine = new Map<
    number,
    { words: number; first: string; right: number }
  >();

  for (const span of spans) {
    const range = document.createRange();
    range.selectNodeContents(span);
    const rect = range.getClientRects()[0];
    if (!rect) continue;
    const lineKey = Math.round(rect.top);
    const entry = byLine.get(lineKey);
    if (entry) {
      entry.words += 1;
      entry.right = Math.max(entry.right, rect.right);
    } else {
      byLine.set(lineKey, {
        words: 1,
        first: span.textContent ?? "",
        right: rect.right,
      });
    }
  }

  const containerLeft = container.getBoundingClientRect().left;
  const lines = Array.from(byLine.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, value], index) => ({
      index,
      words: value.words,
      firstWord: value.first,
      fill:
        measurePx > 0
          ? Math.min(1, Math.max(0, (value.right - containerLeft) / measurePx))
          : 0,
    }));

  return {
    fontId,
    lines,
    lineCount: lines.length,
    divergentWords: [],
  };
}

/**
 * Marks the words whose line assignment differs from the reference font, and returns the
 * line-by-line word counts so a diff table can be rendered.
 */
export function compareReflow(
  reference: ReflowResult,
  candidate: ReflowResult,
): { lines: number[]; divergence: number } {
  const refBreak = new Set(reference.lines.map((line) => line.firstWord));
  const candBreak = new Set(candidate.lines.map((line) => line.firstWord));
  let divergence = 0;
  for (const word of candBreak) {
    if (!refBreak.has(word)) divergence += 1;
  }
  return {
    lines: candidate.lines.map((line) => line.words),
    divergence,
  };
}
