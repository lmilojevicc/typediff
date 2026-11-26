export type FontCategory =
  "sans-serif" | "serif" | "monospace" | "display" | "handwriting";

export type FontSource = "google" | "fontshare" | "fontsource" | "local";

export type CommercialStatus = "commercial" | "non-commercial" | "verify";

export interface FontEntry {
  id: string;
  slug: string;
  familyName: string;
  cssFamily: string;
  category: FontCategory | "unknown";
  source: FontSource;
  weights: number[];
  styles: string[];
  isVariable: boolean;
  subsets?: string[];
  license?: string;
  commercialStatus?: CommercialStatus;
  detectedFeatures?: string[];
  fontshareTokens?: number[];
  fileCount?: number;
  localOrigin?: "file" | "system";
}

export type ComparisonMode = "glyphs" | "scale" | "rows";

export type ViewMode = "browse" | "compare";

export type CollectionFilter = "all" | "favorites";

export type SourceFilter =
  "all" | "google" | "fontshare" | "fontsource" | "local";

export type CategoryFilter = "all" | FontCategory;

export type LicenseFilter = "all" | CommercialStatus;

export interface GlyphSettings {
  fontSizePx: number;
  lineHeight: number;
  letterSpacingEm: number;
  weight: number;
  italic: boolean;
  showUppercase: boolean;
  showLowercase: boolean;
  showNumbersSymbols: boolean;
  showConfusables: boolean;
  customSample: string;
}

export interface ScaleSlot {
  id: string;
  label: string;
  kind: "heading" | "ramp" | "body";
  sizePx: number;
  weight: number;
  lineHeight: number;
  letterSpacingEm: number;
  italic: boolean;
  text: string;
}

export interface OpenTypeFeatureState {
  liga: boolean;
  dlig: boolean;
  calt: boolean;
  kern: boolean;
  tnum: boolean;
  pnum: boolean;
  onum: boolean;
  lnum: boolean;
  zero: boolean;
  frac: boolean;
  smcp: boolean;
  c2sc: boolean;
  swsh: boolean;
  stylisticSets: string[];
  characterVariants: string[];
  customTags: string[];
}

export interface CompareColumnOverride {
  weight?: number;
  italic?: boolean;
  openType?: OpenTypeFeatureState;
}
