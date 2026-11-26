import type { FontEntry, ItalicFilter, WeightFilter } from "../types";

export type WeightBucket = "single" | "multiple" | "variable";

/**
 * A variable face carries a range on one file, so counting its instances as
 * "multiple weights" would misreport it as a static family.
 */
export function weightBucket(font: FontEntry): WeightBucket {
  if (font.isVariable) return "variable";
  return font.weights.length > 1 ? "multiple" : "single";
}

/** Providers spell italic either way; both mean the italic toggle will do something. */
export function hasItalicStyle(font: FontEntry): boolean {
  return font.styles.some((style) => style === "italic" || style === "oblique");
}

export function matchesStyleFilters(
  font: FontEntry,
  weightFilter: WeightFilter,
  italicFilter: ItalicFilter,
): boolean {
  if (weightFilter !== "all" && weightBucket(font) !== weightFilter) {
    return false;
  }
  if (italicFilter === "has" && !hasItalicStyle(font)) return false;
  if (italicFilter === "none" && hasItalicStyle(font)) return false;
  return true;
}

export interface StyleCounts {
  single: number;
  multiple: number;
  variable: number;
  hasItalic: number;
  noItalic: number;
}

export function countStyleOptions(fonts: FontEntry[]): StyleCounts {
  const counts: StyleCounts = {
    single: 0,
    multiple: 0,
    variable: 0,
    hasItalic: 0,
    noItalic: 0,
  };
  for (const font of fonts) {
    counts[weightBucket(font)] += 1;
    if (hasItalicStyle(font)) counts.hasItalic += 1;
    else counts.noItalic += 1;
  }
  return counts;
}
