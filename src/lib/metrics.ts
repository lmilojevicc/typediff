import type { FontEntry } from "../types";

/**
 * Em-relative metrics for one rendered face.
 *
 * Everything is measured by the browser on a canvas at a large probe size and divided by
 * that size, so it reflects the face actually rendered (variable instances included) rather
 * than declared `OS/2` values. `lineAscent`/`lineDescent` are the browser's font bounding box
 * and drive the guide geometry in row comparison.
 */
export interface FontMetrics {
  xHeight: number;
  capHeight: number;
  ascender: number;
  descender: number;
  lineAscent: number;
  lineDescent: number;
  advanceN: number;
  advanceSpace: number;
  avgWidth: number;
}

export interface MetricKey {
  cssFamily: string;
  weight: number;
  italic: boolean;
}

const PROBE_PX = 200;
const cache = new Map<string, FontMetrics>();
const inflight = new Map<string, Promise<FontMetrics | null>>();

function keyOf({ cssFamily, weight, italic }: MetricKey): string {
  return `${cssFamily}:${weight}:${italic ? "i" : "n"}`;
}

function contextFor(key: MetricKey): CanvasRenderingContext2D | null {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.font = `${key.italic ? "italic " : ""}${key.weight} ${PROBE_PX}px "${key.cssFamily}", monospace`;
  return ctx;
}

function ratio(value: number): number {
  return Number.isFinite(value) && value > 0 ? value / PROBE_PX : 0;
}

const FINGERPRINT = "Hamburgefonstiv 0123 l1I0O";

/**
 * Canvas falls back silently, so equality with the generic fallback is the only proof that
 * the family was *not* applied. Two real faces at 200px never share every advance.
 */
function familyApplied(
  ctx: CanvasRenderingContext2D,
  key: MetricKey,
): boolean {
  const target = ctx.measureText(FINGERPRINT).width;
  const fallbackCtx = document.createElement("canvas").getContext("2d");
  if (!fallbackCtx) return true;
  // Built from scratch rather than by editing ctx.font: engines normalise that string and
  // may drop the quotes, so a string replace silently compares the face with itself.
  fallbackCtx.font = `${key.italic ? "italic " : ""}${key.weight} ${PROBE_PX}px monospace`;
  const fallback = fallbackCtx.measureText(FINGERPRINT).width;
  return Math.abs(target - fallback) > 0.5;
}

function probe(key: MetricKey): FontMetrics | null {
  const ctx = contextFor(key);
  if (!ctx) return null;

  const x = ctx.measureText("x");
  const cap = ctx.measureText("H");
  const asc = ctx.measureText("d");
  const desc = ctx.measureText("p");
  const line = ctx.measureText("Hx");

  const widths = ["n", "o", "a", "e", "s"].map((c) => ctx.measureText(c).width);
  const avg =
    widths.reduce((sum, w) => sum + w, 0) / Math.max(1, widths.length);

  const metrics: FontMetrics = {
    xHeight: ratio(x.actualBoundingBoxAscent),
    capHeight: ratio(cap.actualBoundingBoxAscent),
    ascender: ratio(asc.actualBoundingBoxAscent),
    descender: ratio(desc.actualBoundingBoxDescent),
    lineAscent: ratio(line.fontBoundingBoxAscent),
    lineDescent: ratio(line.fontBoundingBoxDescent),
    advanceN: ratio(ctx.measureText("n").width),
    advanceSpace: ratio(ctx.measureText(" ").width),
    avgWidth: ratio(avg),
  };

  // A face that is not loaded yet measures as the fallback; an empty x-height is the tell.
  if (metrics.xHeight <= 0) return null;
  // Loaded-but-unapplied is the trap: fonts.load() resolves for an unknown family and the
  // canvas quietly measures the fallback, which then gets cached as that family's metrics.
  if (!familyApplied(ctx, key)) return null;
  return metrics;
}

export function getCachedMetrics(key: MetricKey): FontMetrics | null {
  return cache.get(keyOf(key)) ?? null;
}

/**
 * Measures a face, waiting for it to be usable by the canvas first. Resolves to `null` when the
 * font never becomes measurable, so callers can fall back to the un-normalised rendering.
 */
export function measureFontMetrics(
  key: MetricKey,
): Promise<FontMetrics | null> {
  const id = keyOf(key);
  const cached = cache.get(id);
  if (cached) return Promise.resolve(cached);
  const running = inflight.get(id);
  if (running) return running;

  const promise = (async (): Promise<FontMetrics | null> => {
    try {
      if (typeof document !== "undefined" && document.fonts) {
        const spec = `${key.italic ? "italic " : ""}${key.weight} ${PROBE_PX}px "${key.cssFamily}"`;
        await document.fonts.load(spec);
        // `check` is false for a family with no registered face; probing then would measure
        // the fallback and cache it as this font.
        if (!document.fonts.check(spec)) return null;
      }
    } catch {
      // Fall through to the probe; it returns null when the face is unusable.
    }

    let metrics = probe(key);
    if (!metrics && typeof document !== "undefined" && document.fonts) {
      try {
        await document.fonts.ready;
      } catch {
        // Ignore: the second probe decides.
      }
      metrics = probe(key);
    }

    // Null is never cached: the face may still arrive, and a stale fallback would stick.
    if (metrics) {
      cache.set(id, metrics);
    }
    inflight.delete(id);
    return metrics;
  })();

  inflight.set(id, promise);
  return promise;
}

export type MetricNormalization = "none" | "x" | "cap" | "width";

export interface MetricNormalizationInput {
  reference: FontMetrics | null;
  current: FontMetrics | null;
  mode: MetricNormalization;
}

/**
 * Multiplier that brings a face to the reference's apparent size.
 *
 * Equal font-size is the honest default for CSS work, so this always returns 1 until a
 * normalisation mode is chosen explicitly.
 */
export function normalizationScale({
  reference,
  current,
  mode,
}: MetricNormalizationInput): number {
  if (mode === "none" || !reference || !current) return 1;

  const pick = (m: FontMetrics): number => {
    switch (mode) {
      case "x":
        return m.xHeight;
      case "cap":
        return m.capHeight;
      case "width":
        return m.avgWidth;
      default:
        return 0;
    }
  };

  const ref = pick(reference);
  const own = pick(current);
  if (ref <= 0 || own <= 0) return 1;

  const scale = ref / own;
  return Number.isFinite(scale) ? Math.min(3, Math.max(1 / 3, scale)) : 1;
}

/** Percentage difference of `value` against `reference`, for the diff column. */
export function percentDelta(reference: number, value: number): number {
  if (reference <= 0) return 0;
  return ((value - reference) / reference) * 100;
}

export function metricsKeyForFont(
  font: FontEntry,
  weight: number,
  italic: boolean,
): MetricKey {
  return { cssFamily: font.cssFamily, weight, italic };
}
