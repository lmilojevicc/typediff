import type { FontEntry } from "../types";

const PROBE_PX = 100;

export interface FitResult {
  fontId: string;
  familyName: string;
  /** Largest integer font size that keeps the sample on one line inside the target width. */
  sizePx: number;
  /** Em width of the sample at tracking 0, useful for sanity checks. */
  emWidth: number;
}

export interface FitInput {
  font: FontEntry;
  text: string;
  weight: number;
  italic: boolean;
  trackingEm: number;
}

function emWidthOf(input: FitInput): number {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return 0;
  ctx.font = `${input.italic ? "italic " : ""}${input.weight} ${PROBE_PX}px "${input.font.cssFamily}", monospace`;
  const raw = ctx.measureText(input.text).width / PROBE_PX;
  // Tracking adds one step per gap between characters, which scales linearly with size.
  const gaps = Math.max(0, input.text.length - 1);
  return raw + gaps * input.trackingEm;
}

/**
 * Single-line fit solve: width is linear in font size, so one division is exact.
 *
 * `emWidthOf` returns the width of the sample at 1em, therefore
 * `size = targetWidth / emWidth`. No search, no DOM writes.
 */
export function fitToWidth(
  inputs: FitInput[],
  targetWidthPx: number,
): FitResult[] {
  if (!(targetWidthPx > 0)) return [];
  return inputs
    .map((input) => {
      const emWidth = emWidthOf(input);
      const size = emWidth > 0 ? targetWidthPx / emWidth : 0;
      return {
        fontId: input.font.id,
        familyName: input.font.familyName,
        emWidth,
        sizePx: Number.isFinite(size) ? Math.max(4, Math.floor(size)) : 0,
      };
    })
    .filter((result) => result.sizePx > 0);
}

/** Characters that fit on one line at a given size, for body-copy sanity checks. */
export function charsPerLine(
  font: FontEntry,
  weight: number,
  italic: boolean,
  sizePx: number,
  widthPx: number,
): number {
  const em = emWidthOf({
    font,
    weight,
    italic,
    trackingEm: 0,
    text: "n".repeat(100),
  });
  if (em <= 0) return 0;
  // em is the width of 100 "n" glyphs at 1em.
  const widthAtSize = (em / 100) * sizePx;
  if (widthAtSize <= 0) return 0;
  return Math.floor(widthPx / widthAtSize);
}
