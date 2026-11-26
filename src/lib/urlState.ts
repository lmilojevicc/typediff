import type { MetricNormalization } from "./metrics";
import type { ComparisonMode, ViewMode } from "../types";

const VERSION = "v1";
const MAX_FONTS = 12;
const MAX_SAMPLE = 200;

export interface SharedState {
  view: ViewMode;
  mode: ComparisonMode;
  fonts: string[];
  size: number;
  weight: number;
  tracking: number;
  italic: boolean;
  norm: MetricNormalization;
  sample: string;
}

const MODES: ComparisonMode[] = ["glyphs", "scale", "rows"];
const VIEWS: ViewMode[] = ["browse", "compare"];
const NORMS: MetricNormalization[] = ["none", "x", "cap", "width"];
const FONT_ID = /^[a-z]+:[a-z0-9._-]+$/i;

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
  params.set(
    "f",
    state.fonts.filter((id) => !id.startsWith("local:")).join(","),
  );
  params.set("s", String(Math.round(state.size * 10) / 10));
  params.set("w", String(state.weight));
  if (state.tracking !== 0) params.set("ls", String(state.tracking));
  if (state.italic) params.set("i", "1");
  if (state.norm !== "none") params.set("n", state.norm);
  const sample = state.sample.slice(0, MAX_SAMPLE);
  if (sample) params.set("t", sample);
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

  const fonts = params.get("f");
  if (fonts) {
    out.fonts = fonts
      .split(",")
      .map((id) => id.trim())
      .filter((id) => FONT_ID.test(id) && !id.startsWith("local:"))
      .slice(0, MAX_FONTS);
  }

  const size = params.get("s");
  if (size) out.size = clamp(Number(size), 8, 160, 26);

  const weight = params.get("w");
  if (weight) out.weight = clamp(Number(weight), 100, 900, 400);

  const tracking = params.get("ls");
  if (tracking) out.tracking = clamp(Number(tracking), -0.1, 0.3, 0);

  if (params.get("i") === "1") out.italic = true;

  const norm = params.get("n");
  if (norm && NORMS.includes(norm as MetricNormalization)) {
    out.norm = norm as MetricNormalization;
  }

  const sample = params.get("t");
  if (sample) out.sample = sample.slice(0, MAX_SAMPLE);

  return Object.keys(out).length > 0 ? out : null;
}
