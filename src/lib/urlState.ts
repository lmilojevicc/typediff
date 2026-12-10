import type { ComparisonMode, ScaleLayout, ViewMode } from "../types";

const VERSION = "v1";
// One cap for both ends, so a link never carries fonts its own decoder throws away.
// Well past any comparison anyone reads side by side, and still a URL every chat app keeps.
const MAX_FONTS = 48;
const MAX_SAMPLE = 200;
const MAX_SLOT_TEXT = 400;
const MAX_SLOT_TEXTS = 12;
const SLOT_ID = /^[a-z0-9-]{1,24}$/;

export interface SharedState {
  view: ViewMode;
  mode: ComparisonMode;
  /** Compare's text layout; only meaningful while the scale view is showing. */
  layout: ScaleLayout;
  fonts: string[];
  size: number;
  weight: number;
  tracking: number;
  italic: boolean;
  sample: string;
  /** Edited copy per text role, so a shared comparison looks the way it was judged. */
  slotTexts?: Record<string, string>;
}

const MODES: ComparisonMode[] = ["sample", "scale", "code"];
const VIEWS: ViewMode[] = ["browse", "compare"];
const LAYOUTS: ScaleLayout[] = ["columns", "styles", "table"];
const FONT_ID = /^[a-z]+:[a-z0-9._-]+$/i;

function shareableFonts(fonts: string[]): string[] {
  return fonts.filter((id) => !id.startsWith("local:"));
}

/**
 * What a link made from this state leaves out, so Copy link can say so instead of the
 * recipient finding a shorter comparison or a cut-off sample.
 */
export function shareCuts(state: Pick<SharedState, "fonts" | "sample">): {
  fontsTotal: number;
  fontsKept: number;
  sampleLimit: number | null;
} {
  const fontsTotal = shareableFonts(state.fonts).length;
  return {
    fontsTotal,
    fontsKept: Math.min(fontsTotal, MAX_FONTS),
    sampleLimit: state.sample.length > MAX_SAMPLE ? MAX_SAMPLE : null,
  };
}

function clamp(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function encodeShareState(state: SharedState): string {
  const params = new URLSearchParams();
  params.set(VERSION, "1");
  params.set("v", state.view);
  params.set("m", state.mode);
  params.set("l", state.layout);
  // An empty comparison is written as `f=`, so the link clears the recipient's. A
  // comparison of local files only is not empty, it just cannot travel: no `f` at all.
  const shareable = shareableFonts(state.fonts);
  if (shareable.length > 0 || state.fonts.length === 0) {
    params.set("f", shareable.slice(0, MAX_FONTS).join(","));
  }
  params.set("s", String(Math.round(state.size * 10) / 10));
  params.set("w", String(state.weight));
  if (state.tracking !== 0) params.set("ls", String(state.tracking));
  if (state.italic) params.set("i", "1");
  const sample = state.sample.slice(0, MAX_SAMPLE);
  if (sample) params.set("t", sample);
  if (state.slotTexts) {
    const edited = Object.entries(state.slotTexts)
      .filter(
        ([id, text]) =>
          SLOT_ID.test(id) &&
          typeof text === "string" &&
          text.length <= MAX_SLOT_TEXT,
      )
      .slice(0, MAX_SLOT_TEXTS);
    if (edited.length > 0) params.set("x", JSON.stringify(Object.fromEntries(edited)));
  }
  return params.toString();
}

/**
 * Strict decoder: unknown keys, bad enums, oversized lists and local font ids are dropped
 * rather than trusted, so a hand-edited hash degrades to defaults instead of breaking state.
 */
export function decodeShareState(hash: string): Partial<SharedState> | null {
  const raw = hash.replace(/^#/, "");
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  if (params.get(VERSION) !== "1") return null;

  const out: Partial<SharedState> = {};

  const view = params.get("v");
  if (view && VIEWS.includes(view as ViewMode)) out.view = view as ViewMode;

  const mode = params.get("m");
  if (mode && MODES.includes(mode as ComparisonMode)) {
    out.mode = mode as ComparisonMode;
  }

  const layout = params.get("l");
  if (layout && LAYOUTS.includes(layout as ScaleLayout)) {
    out.layout = layout as ScaleLayout;
  }

  // `f=` with nothing after it is a real state, an empty comparison; a list in which
  // nothing is a usable id is hostile or mangled input and leaves the comparison alone.
  const fonts = params.get("f");
  if (fonts !== null) {
    const ids = fonts
      .split(",")
      .map((id) => id.trim())
      .filter((id) => FONT_ID.test(id) && !id.startsWith("local:"))
      .slice(0, MAX_FONTS);
    if (ids.length > 0 || fonts === "") out.fonts = ids;
  }

  const size = params.get("s");
  if (size) out.size = clamp(Number(size), 8, 160, 26);

  const weight = params.get("w");
  if (weight) out.weight = clamp(Number(weight), 100, 900, 400);

  const tracking = params.get("ls");
  if (tracking) out.tracking = clamp(Number(tracking), -0.1, 0.3, 0);

  if (params.get("i") === "1") out.italic = true;

  const sample = params.get("t");
  if (sample) out.sample = sample.slice(0, MAX_SAMPLE);

  const slots = params.get("x");
  if (slots) {
    try {
      const parsed: unknown = JSON.parse(slots);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const texts: Record<string, string> = {};
        for (const [id, text] of Object.entries(parsed)) {
          if (!SLOT_ID.test(id) || typeof text !== "string") continue;
          if (Object.keys(texts).length >= MAX_SLOT_TEXTS) break;
          texts[id] = text.slice(0, MAX_SLOT_TEXT);
        }
        if (Object.keys(texts).length > 0) out.slotTexts = texts;
      }
    } catch {
      // Malformed JSON is hostile input, not state: it decodes to no slot copy.
    }
  }

  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Splits a link's font ids into the ones this catalog can draw and the rest, so the
 * caller can restore the comparison and say what it skipped instead of silently
 * showing a shorter one.
 */
export function resolveShareFonts(
  ids: string[] | undefined,
  isKnown: (id: string) => boolean,
): { known: string[]; unknown: string[] } {
  const known: string[] = [];
  const unknown: string[] = [];
  for (const id of ids ?? []) {
    if (isKnown(id)) {
      if (!known.includes(id)) known.push(id);
    } else if (!unknown.includes(id)) {
      unknown.push(id);
    }
  }
  return { known, unknown };
}
