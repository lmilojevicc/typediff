import type { FontCategory, FontEntry } from "../types";
import { injectFontCss } from "./fontCss";

interface BunnyRawFont {
  variants?: Record<string, number>;
  isVariable?: boolean;
  styles?: string[];
  weights?: number[];
  familyName?: string;
  defSubset?: string;
  category?: string;
}

const CATALOG_CACHE_KEY = "typediff:bunny-catalog-v1";
const CSS_CACHE_NAME = "typediff-css-v1";
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;
const VALID_CATEGORIES = new Set<FontCategory>([
  "sans-serif",
  "serif",
  "monospace",
  "display",
  "handwriting",
]);

const loadedSlugs = new Set<string>();
const inflightLoads = new Map<string, Promise<void>>();

function normalizeCatalog(raw: Record<string, BunnyRawFont>): FontEntry[] {
  const entries: FontEntry[] = [];
  for (const [slug, item] of Object.entries(raw)) {
    const familyName = item.familyName?.trim();
    if (!familyName) continue;
    const category = VALID_CATEGORIES.has(item.category as FontCategory)
      ? (item.category as FontCategory)
      : "unknown";
    const weights =
      Array.isArray(item.weights) && item.weights.length > 0
        ? [...item.weights].sort((a, b) => a - b)
        : [400];
    const styles =
      Array.isArray(item.styles) && item.styles.length > 0
        ? item.styles
        : ["normal"];
    entries.push({
      id: `google:${slug}`,
      slug,
      familyName,
      cssFamily: `typediff-gf-${slug}`,
      category,
      source: "google",
      weights,
      styles,
      isVariable: Boolean(item.isVariable),
      license: "Open Source",
      commercialStatus: "commercial",
      subsets: item.variants ? Object.keys(item.variants) : undefined,
    });
  }
  entries.sort((a, b) => a.familyName.localeCompare(b.familyName));
  return entries;
}

export async function fetchBunnyCatalog(forceRefresh = false): Promise<{
  fonts: FontEntry[];
  fromCache: boolean;
}> {
  if (!forceRefresh) {
    try {
      const cached = localStorage.getItem(CATALOG_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as {
          timestamp: number;
          raw: Record<string, BunnyRawFont>;
        };
        if (Date.now() - parsed.timestamp < CATALOG_TTL_MS && parsed.raw) {
          return { fonts: normalizeCatalog(parsed.raw), fromCache: true };
        }
      }
    } catch {
      // ignore invalid cache
    }
  }

  const res = await fetch("https://fonts.bunny.net/list");
  if (!res.ok) {
    throw new Error(`Bunny Fonts catalog request failed (${res.status})`);
  }
  const raw = (await res.json()) as Record<string, BunnyRawFont>;

  try {
    localStorage.setItem(
      CATALOG_CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), raw }),
    );
  } catch {
    // localStorage quota exceeded is non-fatal
  }

  return { fonts: normalizeCatalog(raw), fromCache: false };
}

export function rewriteFontFamilyCss(
  css: string,
  targetFamily: string,
): string {
  const safeFamily = targetFamily.replace(/['\\]/g, "\\$&");
  return css.replace(
    /font-family\s*:\s*(['"])[^'"]+\1\s*;/gi,
    `font-family: '${safeFamily}';`,
  );
}

async function fetchCssWithCache(url: string): Promise<string | null> {
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(CSS_CACHE_NAME);
      const hit = await cache.match(url);
      if (hit) {
        return await hit.text();
      }
      const res = await fetch(url);
      if (!res.ok) return null;
      await cache.put(url, res.clone());
      return await res.text();
    } catch {
      // fall through
    }
  }
  try {
    const res = await fetch(url);
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

const subsetRanges = new Map<string, Map<string, string>>();

/* Bunny labels each @font-face with its subset in a comment. Kept so a script without
   curated sample text can still be shown in its own letters. */
function recordSubsetRanges(cssFamily: string, css: string): void {
  const ranges = new Map<string, string>();
  const re = /\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{[^}]*?unicode-range:\s*([^;}]+)/g;
  for (const match of css.matchAll(re)) {
    if (!ranges.has(match[1])) ranges.set(match[1], match[2].trim());
  }
  subsetRanges.set(cssFamily, ranges);
}

export function getSubsetRange(
  cssFamily: string,
  subset: string,
): string | undefined {
  return subsetRanges.get(cssFamily)?.get(subset);
}

export function loadGoogleFont(font: FontEntry): Promise<void> {
  if (font.source !== "google") return Promise.resolve();
  if (loadedSlugs.has(font.slug)) return Promise.resolve();
  const inflight = inflightLoads.get(font.slug);
  if (inflight) return inflight;

  const tokens: string[] = [];
  for (const w of font.weights) {
    tokens.push(String(w));
  }
  if (font.styles.includes("italic")) {
    for (const w of font.weights) {
      tokens.push(`${w}i`);
    }
  }

  const url = `https://fonts.bunny.net/css?family=${encodeURIComponent(font.slug)}:${tokens.join(",")}&display=swap`;

  const promise = (async () => {
    try {
      const rawCss = await fetchCssWithCache(url);
      // Rejecting is what makes the face show as failed; resolving here would pass off
      // the fallback as the font. Nothing is remembered, so a retry fetches again.
      if (!rawCss) throw new Error(`Bunny Fonts CSS request failed for ${font.slug}`);
      recordSubsetRanges(font.cssFamily, rawCss);
      const scopedCss = rewriteFontFamilyCss(rawCss, font.cssFamily);
      await injectFontCss(scopedCss);
      loadedSlugs.add(font.slug);
    } finally {
      inflightLoads.delete(font.slug);
    }
  })();

  inflightLoads.set(font.slug, promise);
  return promise;
}

export function pickClosestWeight(available: number[], target: number): number {
  if (available.length === 0) return target;
  let best = available[0];
  let bestDist = Math.abs(best - target);
  for (const w of available) {
    const dist = Math.abs(w - target);
    if (dist < bestDist) {
      best = w;
      bestDist = dist;
    }
  }
  return best;
}
