import type { FontCategory, FontEntry } from "../types";
import { isKeywordFamily, quoteFamily } from "./family";

interface SystemFontSpec {
  slug: string;
  name: string;
  vendor: "Apple" | "Microsoft" | "Common";
  category: FontCategory;
  /** CSS names to try in order; the first that resolves on this device is used. */
  candidates: string[];
  weights: number[];
  italic: boolean;
}

/* Fonts licensed with an OS: they cannot be served from a CDN, so they appear only where
   they are installed. The keyword candidates come first because SF Pro, SF Mono and
   New York are not exposed by family name to web content. */
const SYSTEM_FONTS: SystemFontSpec[] = [
  { slug: "sf-pro", name: "SF Pro", vendor: "Apple", category: "sans-serif", candidates: ["-apple-system", "BlinkMacSystemFont"], weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], italic: true },
  { slug: "sf-mono", name: "SF Mono", vendor: "Apple", category: "monospace", candidates: ["ui-monospace", "SF Mono", "SFMono-Regular"], weights: [300, 400, 500, 600, 700, 800], italic: true },
  { slug: "new-york", name: "New York", vendor: "Apple", category: "serif", candidates: ["ui-serif", "New York"], weights: [400, 500, 600, 700, 800, 900], italic: true },
  { slug: "helvetica-neue", name: "Helvetica Neue", vendor: "Apple", category: "sans-serif", candidates: ["Helvetica Neue"], weights: [100, 300, 400, 500, 700], italic: true },
  { slug: "avenir-next", name: "Avenir Next", vendor: "Apple", category: "sans-serif", candidates: ["Avenir Next"], weights: [200, 400, 500, 600, 700, 800], italic: true },
  { slug: "menlo", name: "Menlo", vendor: "Apple", category: "monospace", candidates: ["Menlo"], weights: [400, 700], italic: true },
  { slug: "monaco", name: "Monaco", vendor: "Apple", category: "monospace", candidates: ["Monaco"], weights: [400], italic: false },
  { slug: "charter", name: "Charter", vendor: "Apple", category: "serif", candidates: ["Charter"], weights: [400, 700, 900], italic: true },
  { slug: "iowan-old-style", name: "Iowan Old Style", vendor: "Apple", category: "serif", candidates: ["Iowan Old Style"], weights: [400, 700, 900], italic: true },
  { slug: "gill-sans", name: "Gill Sans", vendor: "Apple", category: "sans-serif", candidates: ["Gill Sans"], weights: [300, 400, 600, 700], italic: true },
  { slug: "futura", name: "Futura", vendor: "Apple", category: "sans-serif", candidates: ["Futura"], weights: [400, 500, 700], italic: true },
  { slug: "segoe-ui", name: "Segoe UI", vendor: "Microsoft", category: "sans-serif", candidates: ["Segoe UI"], weights: [300, 400, 600, 700, 900], italic: true },
  { slug: "segoe-ui-variable", name: "Segoe UI Variable", vendor: "Microsoft", category: "sans-serif", candidates: ["Segoe UI Variable Text", "Segoe UI Variable"], weights: [300, 400, 600, 700], italic: false },
  { slug: "consolas", name: "Consolas", vendor: "Microsoft", category: "monospace", candidates: ["Consolas"], weights: [400, 700], italic: true },
  { slug: "cascadia-mono", name: "Cascadia Mono", vendor: "Microsoft", category: "monospace", candidates: ["Cascadia Mono"], weights: [200, 300, 400, 600, 700], italic: true },
  { slug: "calibri", name: "Calibri", vendor: "Microsoft", category: "sans-serif", candidates: ["Calibri"], weights: [300, 400, 700], italic: true },
  { slug: "cambria", name: "Cambria", vendor: "Microsoft", category: "serif", candidates: ["Cambria"], weights: [400, 700], italic: true },
  { slug: "georgia", name: "Georgia", vendor: "Common", category: "serif", candidates: ["Georgia"], weights: [400, 700], italic: true },
  { slug: "bahnschrift", name: "Bahnschrift", vendor: "Microsoft", category: "sans-serif", candidates: ["Bahnschrift"], weights: [300, 400, 600, 700], italic: false },
  { slug: "sitka", name: "Sitka", vendor: "Microsoft", category: "serif", candidates: ["Sitka Text", "Sitka"], weights: [400, 600, 700], italic: true },
  { slug: "arial", name: "Arial", vendor: "Common", category: "sans-serif", candidates: ["Arial"], weights: [400, 700], italic: true },
  { slug: "helvetica", name: "Helvetica", vendor: "Common", category: "sans-serif", candidates: ["Helvetica"], weights: [300, 400, 700], italic: true },
  { slug: "verdana", name: "Verdana", vendor: "Common", category: "sans-serif", candidates: ["Verdana"], weights: [400, 700], italic: true },
  { slug: "tahoma", name: "Tahoma", vendor: "Common", category: "sans-serif", candidates: ["Tahoma"], weights: [400, 700], italic: false },
  { slug: "trebuchet-ms", name: "Trebuchet MS", vendor: "Common", category: "sans-serif", candidates: ["Trebuchet MS"], weights: [400, 700], italic: true },
  { slug: "times-new-roman", name: "Times New Roman", vendor: "Common", category: "serif", candidates: ["Times New Roman"], weights: [400, 700], italic: true },
  { slug: "courier-new", name: "Courier New", vendor: "Common", category: "monospace", candidates: ["Courier New"], weights: [400, 700], italic: true },
  { slug: "palatino", name: "Palatino", vendor: "Common", category: "serif", candidates: ["Palatino", "Palatino Linotype"], weights: [400, 700], italic: true },
  { slug: "baskerville", name: "Baskerville", vendor: "Apple", category: "serif", candidates: ["Baskerville"], weights: [400, 600, 700], italic: true },
  { slug: "optima", name: "Optima", vendor: "Apple", category: "sans-serif", candidates: ["Optima"], weights: [400, 700, 800], italic: true },
];

/* Mixed widths so a substitute with similar average advance still differs somewhere. */
const PROBE_TEXT = "mmmmmmmmmmlli 0O1Il| WMwm@#{}[]";
const PROBE_PX = 72;
const BASELINES = ["monospace", "serif", "sans-serif"] as const;

/**
 * Classic width-probe detection: no permission prompt, unlike Local Font Access.
 *
 * A name counts as installed when text set in it measures the same whatever fallback
 * follows it (so the fallback never took over) and differs from at least one generic
 * default (so it is not the fallback itself). Keywords must also differ from every
 * generic default: Chromium on Linux maps ui-monospace to the default monospace face,
 * which would otherwise read as SF Mono being present. Safari only answers for system
 * fonts, which is all this list contains.
 */
function isAvailable(
  ctx: CanvasRenderingContext2D,
  base: Record<string, number>,
  candidate: string,
): boolean {
  const family = quoteFamily(candidate);
  const widths = BASELINES.map((fallback) => {
    ctx.font = `${PROBE_PX}px ${family}, ${fallback}`;
    return ctx.measureText(PROBE_TEXT).width;
  });
  const stable = widths.every((w) => Math.abs(w - widths[0]) < 0.5);
  if (!stable) return false;
  const differsFrom = BASELINES.filter(
    (fallback) => Math.abs(widths[0] - base[fallback]) >= 0.5,
  ).length;
  return isKeywordFamily(candidate)
    ? differsFrom === BASELINES.length
    : differsFrom > 0;
}

let cached: FontEntry[] | null = null;

/** System fonts present on this device, probed once per page load. */
export function detectSystemFonts(): FontEntry[] {
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const base: Record<string, number> = {};
  for (const fallback of BASELINES) {
    ctx.font = `${PROBE_PX}px ${fallback}`;
    base[fallback] = ctx.measureText(PROBE_TEXT).width;
  }
  const found: FontEntry[] = [];
  for (const spec of SYSTEM_FONTS) {
    const hit = spec.candidates.find((c) => isAvailable(ctx, base, c));
    if (!hit) continue;
    found.push({
      id: `system:${spec.slug}`,
      slug: spec.slug,
      familyName: spec.name,
      cssFamily: hit,
      category: spec.category,
      source: "system",
      weights: spec.weights,
      styles: spec.italic ? ["normal", "italic"] : ["normal"],
      isVariable: false,
      license: `${spec.vendor === "Common" ? "OS" : spec.vendor} system font`,
      commercialStatus: "system",
    });
  }
  cached = found.toSorted((a, b) => a.familyName.localeCompare(b.familyName));
  return cached;
}
