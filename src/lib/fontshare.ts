import rawFontshare from "../data/fontshare.json";
import type { FontCategory, FontEntry } from "../types";
import { rewriteFontFamilyCss } from "./bunny";

interface RawFontshareEntry {
  slug: string;
  name: string;
  category: string;
  license?: string;
  weights: number[];
  styles: string[];
  tokens: number[];
  isVariable: boolean;
  features: string[];
}

const CSS_CACHE_NAME = "typediff-css-v1";
const loadedFontshareSlugs = new Set<string>();
const inflightFontshareLoads = new Map<string, Promise<void>>();

function mapFontshareCategory(raw: string): FontCategory | "unknown" {
  const lower = raw.toLowerCase();
  if (lower.includes("mono")) return "monospace";
  if (lower.includes("hand") || lower.includes("script")) return "handwriting";
  if (lower.includes("display")) return "display";
  if (lower.includes("serif") || lower.includes("slab")) return "serif";
  if (lower.includes("sans")) return "sans-serif";
  return "unknown";
}

export function getFontshareCatalog(): FontEntry[] {
  const list = rawFontshare as RawFontshareEntry[];
  return list
    .map((item): FontEntry => ({
      id: `fontshare:${item.slug}`,
      slug: item.slug,
      familyName: item.name,
      cssFamily: `typediff-fshare-${item.slug}`,
      category: mapFontshareCategory(item.category),
      source: "fontshare",
      weights: item.weights.length > 0 ? item.weights : [400],
      styles: item.styles.length > 0 ? item.styles : ["normal"],
      isVariable: item.isVariable,
      license: item.license || "ITF-FFL",
      commercialStatus: "commercial",
      detectedFeatures: item.features.length > 0 ? item.features : undefined,
      fontshareTokens: item.tokens.length > 0 ? item.tokens : [400],
    }))
    .sort((a, b) => a.familyName.localeCompare(b.familyName));
}

async function fetchFontshareCssWithCache(url: string): Promise<string | null> {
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

export function loadFontshareFont(font: FontEntry): Promise<void> {
  if (font.source !== "fontshare") return Promise.resolve();
  if (loadedFontshareSlugs.has(font.slug)) return Promise.resolve();
  const inflight = inflightFontshareLoads.get(font.slug);
  if (inflight) return inflight;

  const tokens = (font.fontshareTokens ?? font.weights).join(",");
  const url = `https://api.fontshare.com/v2/css?f[]=${encodeURIComponent(font.slug)}@${tokens}&display=swap`;

  const promise = (async () => {
    try {
      const rawCss = await fetchFontshareCssWithCache(url);
      if (!rawCss) return;
      // Rewrite protocol-relative //cdn.fontshare.com urls and scope font-family to avoid Bunny collisions.
      const normalizedUrls = rawCss.replace(
        /url\((['"]?)\/\//g,
        "url($1https://",
      );
      const scopedCss = rewriteFontFamilyCss(normalizedUrls, font.cssFamily);
      const style = document.createElement("style");
      style.dataset.typediffFont = font.id;
      style.textContent = scopedCss;
      document.head.appendChild(style);
      loadedFontshareSlugs.add(font.slug);
    } finally {
      inflightFontshareLoads.delete(font.slug);
    }
  })();

  inflightFontshareLoads.set(font.slug, promise);
  return promise;
}
