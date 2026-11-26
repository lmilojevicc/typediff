import type { CommercialStatus, FontCategory, FontEntry } from "../types";

interface FontsourceListItem {
  id: string;
  family: string;
  subsets?: string[];
  weights?: number[];
  styles?: string[];
  defSubset?: string;
  variable?: boolean;
  category?: string;
  license?: string;
  type?: string;
}

interface FontsourceDetail {
  defSubset?: string;
  unicodeRange?: Record<string, string>;
  variants?: Record<
    string,
    Record<
      string,
      Record<
        string,
        {
          url?: {
            woff2?: string;
            woff?: string;
            ttf?: string;
          };
        }
      >
    >
  >;
}

interface CachedFaceRef {
  weight: string;
  style: string;
  url: string;
  unicodeRange?: string;
}

interface CachedVariantRecord {
  ts: number;
  faces: CachedFaceRef[];
}

const CACHE_KEY = "typediff:fontsource-other-v1";
const VARIANT_CACHE_KEY = "typediff:fontsource-variants-v2";
const FONT_BINARY_CACHE_NAME = "typediff-fonts-v1";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const VARIANT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CACHED_VARIANTS = 200;
const MAX_CACHED_BINARIES = 250;

const VALID_CATEGORIES = new Set<FontCategory>([
  "sans-serif",
  "serif",
  "monospace",
  "display",
  "handwriting",
]);

const loadedFontsourceIds = new Set<string>();
const loadedFontsourceFaceKeys = new Set<string>();
const inflightFontsourceLoads = new Map<string, Promise<void>>();

export function classifyLicense(raw?: string): CommercialStatus {
  if (!raw) return "verify";
  const lower = raw.trim().toLowerCase();
  if (/non[- ]?commercial|\bnc\b|personal[- ]only/.test(lower)) {
    return "non-commercial";
  }
  if (
    /\b(ofl|sil|apache|mit|cc0|unlicense|bsd|isc|ufl)\b|^ofl[- ]|^apache[- ]|^bsd[- ]/.test(
      lower,
    )
  ) {
    return "commercial";
  }
  return "verify";
}

function normalizeFontsourceList(raw: FontsourceListItem[]): FontEntry[] {
  return raw
    .filter((item) => item.type !== "google" && Boolean(item.family?.trim()))
    .map((item): FontEntry => {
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
      return {
        id: `fontsource:${item.id}`,
        slug: item.id,
        familyName: item.family.trim(),
        cssFamily: `typediff-fs-${item.id}`,
        category,
        source: "fontsource",
        weights,
        styles,
        isVariable: Boolean(item.variable),
        license: item.license || undefined,
        commercialStatus: classifyLicense(item.license),
        subsets: item.subsets,
      };
    })
    .sort((a, b) => a.familyName.localeCompare(b.familyName));
}

function readVariantCache(): Record<string, CachedVariantRecord> {
  try {
    const raw = localStorage.getItem(VARIANT_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, CachedVariantRecord>)
      : {};
  } catch {
    return {};
  }
}

function writeVariantCache(slug: string, faces: CachedFaceRef[]): void {
  try {
    const cache = readVariantCache();
    cache[slug] = { ts: Date.now(), faces };
    const entries = Object.entries(cache);
    if (entries.length > MAX_CACHED_VARIANTS) {
      entries.sort((a, b) => b[1].ts - a[1].ts);
      const trimmed = Object.fromEntries(entries.slice(0, MAX_CACHED_VARIANTS));
      localStorage.setItem(VARIANT_CACHE_KEY, JSON.stringify(trimmed));
    } else {
      localStorage.setItem(VARIANT_CACHE_KEY, JSON.stringify(cache));
    }
  } catch {
    // non-fatal
  }
}

type BinaryCacheOutcome =
  | { kind: "ok"; buffer: ArrayBuffer }
  | { kind: "unavailable" }
  | { kind: "failed" };

async function fetchFontBinaryWithCache(
  url: string,
): Promise<BinaryCacheOutcome> {
  if (typeof caches === "undefined") {
    return { kind: "unavailable" };
  }
  try {
    const cache = await caches.open(FONT_BINARY_CACHE_NAME);
    const hit = await cache.match(url);
    if (hit) {
      return { kind: "ok", buffer: await hit.arrayBuffer() };
    }
    const res = await fetch(url);
    if (!res.ok) return { kind: "failed" };
    await cache.put(url, res.clone());
    return { kind: "ok", buffer: await res.arrayBuffer() };
  } catch {
    return { kind: "failed" };
  }
}

async function trimFontBinaryCache(): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const cache = await caches.open(FONT_BINARY_CACHE_NAME);
    const keys = await cache.keys();
    if (keys.length > MAX_CACHED_BINARIES) {
      const toRemove = keys.slice(0, keys.length - MAX_CACHED_BINARIES);
      await Promise.all(toRemove.map((req) => cache.delete(req)));
    }
  } catch {
    // non-fatal
  }
}

export async function fetchFontsourceCommunityCatalog(
  forceRefresh = false,
): Promise<FontEntry[]> {
  if (!forceRefresh) {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as {
          timestamp: number;
          items: FontsourceListItem[];
        };
        if (
          Date.now() - parsed.timestamp < CACHE_TTL_MS &&
          Array.isArray(parsed.items)
        ) {
          return normalizeFontsourceList(parsed.items);
        }
      }
    } catch {
      // ignore invalid cache
    }
  }

  const res = await fetch("https://api.fontsource.org/v1/fonts");
  if (!res.ok) {
    throw new Error(`Fontsource catalog request failed (${res.status})`);
  }
  const all = (await res.json()) as FontsourceListItem[];
  const community = all.filter((item) => item.type !== "google");

  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), items: community }),
    );
  } catch {
    // non-fatal
  }

  return normalizeFontsourceList(community);
}

async function resolveFaces(slug: string): Promise<CachedFaceRef[]> {
  const variantCache = readVariantCache();
  const hit = variantCache[slug];
  if (hit && Date.now() - hit.ts < VARIANT_TTL_MS && hit.faces.length > 0) {
    return hit.faces;
  }

  let detail: FontsourceDetail;
  try {
    const res = await fetch(
      `https://api.fontsource.org/v1/fonts/${encodeURIComponent(slug)}`,
    );
    if (!res.ok) {
      return [];
    }
    detail = (await res.json()) as FontsourceDetail;
  } catch {
    return [];
  }
  const variants = detail.variants ?? {};
  const unicodeRanges = detail.unicodeRange ?? {};
  const faces: CachedFaceRef[] = [];

  for (const [weightStr, styleMap] of Object.entries(variants)) {
    for (const [styleName, subsetMap] of Object.entries(styleMap)) {
      for (const [subsetName, subsetObj] of Object.entries(subsetMap)) {
        const urls = subsetObj?.url;
        const srcUrl = urls?.woff2 || urls?.woff || urls?.ttf;
        if (!srcUrl) continue;
        faces.push({
          weight: weightStr,
          style: styleName,
          url: srcUrl,
          unicodeRange: unicodeRanges[subsetName],
        });
      }
    }
  }

  if (faces.length > 0) {
    writeVariantCache(slug, faces);
  }
  return faces;
}

export function loadFontsourceFont(font: FontEntry): Promise<void> {
  if (font.source !== "fontsource") return Promise.resolve();
  if (loadedFontsourceIds.has(font.slug)) return Promise.resolve();
  const existing = inflightFontsourceLoads.get(font.slug);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const faces = await resolveFaces(font.slug);
      if (faces.length === 0) return;

      let loadedTotal = 0;
      await Promise.all(
        faces.map(async (f) => {
          const faceKey = `${font.slug}:${f.weight}:${f.style}:${f.url}`;
          if (loadedFontsourceFaceKeys.has(faceKey)) {
            loadedTotal += 1;
            return;
          }
          try {
            const binary = await fetchFontBinaryWithCache(f.url);
            if (binary.kind === "failed") {
              return;
            }
            const descriptors: FontFaceDescriptors = {
              weight: f.weight,
              style: f.style,
              display: "swap",
            };
            if (f.unicodeRange) {
              descriptors.unicodeRange = f.unicodeRange;
            }
            const face =
              binary.kind === "ok"
                ? new FontFace(font.cssFamily, binary.buffer, descriptors)
                : new FontFace(font.cssFamily, `url("${f.url}")`, descriptors);
            await face.load();
            document.fonts.add(face);
            loadedFontsourceFaceKeys.add(faceKey);
            loadedTotal += 1;
          } catch {
            // individual face failure is non-fatal
          }
        }),
      );

      if (loadedTotal === faces.length) {
        loadedFontsourceIds.add(font.slug);
      }
      await trimFontBinaryCache();
    } catch {
      // network/decode failure remains retryable
    } finally {
      inflightFontsourceLoads.delete(font.slug);
    }
  })();

  inflightFontsourceLoads.set(font.slug, promise);
  return promise;
}
