export type FontCategory =
  "sans-serif" | "serif" | "monospace" | "display" | "handwriting";

type FontSource =
  | "google"
  | "fontshare"
  | "fontsource"
  | "programmingfonts"
  | "codefonts"
  | "collletttivo"
  | "openfoundry"
  | "system"
  | "local";

/** "system": installed with the OS, so it cannot be hosted or shared. */
export type CommercialStatus =
  "commercial" | "non-commercial" | "verify" | "system";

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
  /** The foundry's own page, where the source publishes one. */
  homepage?: string;
}

/** How a specimen is drawn: the shared sample line, the type scale, or code. */
export type ComparisonMode = "sample" | "scale" | "code";

/** Compare's text layouts; Code is a comparison mode of its own. */
export type ScaleLayout = "columns" | "styles" | "table";

/** How Browse lays out its cards in Sample mode: one per row, or tiled. */
export type BrowseLayout = "list" | "grid";

export type ViewMode = "browse" | "compare";

export type CollectionFilter = "all" | "favorites";

export type SourceFilter = "all" | FontSource;

export type CategoryFilter = "all" | FontCategory;

export type LicenseFilter = "all" | CommercialStatus;

export type WeightFilter = "all" | "single" | "multiple" | "variable";

export type ItalicFilter = "all" | "has" | "none";

export interface SpecimenSettings {
  fontSizePx: number;
  lineHeight: number;
  letterSpacingEm: number;
  weight: number;
  italic: boolean;
}

/** One editable text role. Its `text` is the shared sample every font and layout sets:
    editing it in one font's specimen edits it everywhere. */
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
  /** Only the List layout compares it (numerals, glyph pairs). */
  listOnly?: boolean;
}

export interface CompareColumnOverride {
  weight?: number;
  italic?: boolean;
}

/** One pane that flips between A and B, or A and B side by side. */
export type CodeLayout = "single" | "side";

export interface CodeSettings {
  language: string;
  theme: string;
  fontSizePx: number;
  lineHeight: number;
  ligatures: boolean;
  /** Soft-wrap long lines; off scrolls the pane sideways instead of clipping. */
  wrap: boolean;
  /** font-feature-settings "zero" 1, where the face has the slashed-zero feature. */
  slashedZero: boolean;
  nerdGlyphs: boolean;
  layout: CodeLayout;
  /** Per-language edits; a language without an entry shows its default snippet. */
  snippets: Record<string, string>;
}
