import type { GlyphSettings, OpenTypeFeatureState, ScaleSlot } from "../types";

export const DEFAULT_GLYPH_SETTINGS: GlyphSettings = {
  fontSizePx: 26,
  lineHeight: 1.45,
  letterSpacingEm: 0,
  weight: 400,
  italic: false,
  showUppercase: true,
  showLowercase: true,
  showNumbersSymbols: true,
  showConfusables: true,
  customSample:
    "The quick brown fox jumps over 12 lazy dogs — “0O 1lI” & $98.50!",
};

export const GLYPH_STRINGS = {
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  numbersSymbols: "0123456789  !@#$%^&*()_+-=[]{}|;:'\",.<>/?~`\\",
  confusables:
    "0O  1lI|  rn m  vv w  S5 Z2 B8  “Quotes” ‘Single’ — – … -> != >= ===",
};

export const DEFAULT_SCALE_SLOTS: ScaleSlot[] = [
  {
    id: "h1",
    label: "H1 Display",
    kind: "heading",
    sizePx: 44,
    weight: 700,
    lineHeight: 1.1,
    letterSpacingEm: -0.02,
    italic: false,
    text: "Proportion, rhythm, and contrast at display scale.",
  },
  {
    id: "h2",
    label: "H2 Section",
    kind: "heading",
    sizePx: 28,
    weight: 600,
    lineHeight: 1.2,
    letterSpacingEm: -0.015,
    italic: false,
    text: "Subordinate headings hold clear hierarchy without crowding.",
  },
  {
    id: "h3",
    label: "H3 Subhead",
    kind: "heading",
    sizePx: 20,
    weight: 500,
    lineHeight: 1.3,
    letterSpacingEm: -0.01,
    italic: false,
    text: "Weights and aperture balance across interface sizes",
  },
  {
    id: "body",
    label: "Body Paragraph",
    kind: "body",
    sizePx: 16,
    weight: 400,
    lineHeight: 1.6,
    letterSpacingEm: 0,
    italic: false,
    text: "Good typography disappears when it works and distracts when it fails. Comparing multiple typefaces side by side at real reading sizes makes differences in x-height, stroke contrast, open counters, and line density immediately visible across long-form copy.",
  },
  {
    id: "ramp",
    label: "Weight Ramp",
    kind: "ramp",
    sizePx: 18,
    weight: 400,
    lineHeight: 1.4,
    letterSpacingEm: 0,
    italic: false,
    text: "Sphinx of black quartz, judge my vow — 1234567890",
  },
];

export const DEFAULT_OPENTYPE_STATE: OpenTypeFeatureState = {
  liga: true,
  dlig: false,
  calt: true,
  kern: true,
  tnum: false,
  pnum: false,
  onum: false,
  lnum: false,
  zero: false,
  frac: false,
  smcp: false,
  c2sc: false,
  swsh: false,
  stylisticSets: [],
  characterVariants: [],
  customTags: [],
};

export const DEFAULT_COMPARE_IDS = [
  "google:inter",
  "google:ibm-plex-serif",
  "fontshare:satoshi",
  "google:jetbrains-mono",
];

export const CATEGORY_OPTIONS: Array<{
  id: "all" | "sans-serif" | "serif" | "monospace" | "display" | "handwriting";
  label: string;
}> = [
  { id: "all", label: "All Categories" },
  { id: "sans-serif", label: "Sans Serif" },
  { id: "serif", label: "Serif" },
  { id: "monospace", label: "Mono" },
  { id: "display", label: "Display" },
  { id: "handwriting", label: "Handwriting" },
];
