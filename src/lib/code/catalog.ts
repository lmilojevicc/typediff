import type { CodeLayout, CodeSettings } from "../../types";

/* Labels and ids only. The grammars, themes and Shiki itself are dynamic imports in
   highlight.ts, so this is all of Code mode that ships in the entry chunk. */
export const CODE_LANGUAGES = [
  { id: "typescript", label: "TypeScript" },
  { id: "javascript", label: "JavaScript" },
  { id: "python", label: "Python" },
  { id: "rust", label: "Rust" },
  { id: "go", label: "Go" },
  { id: "html", label: "HTML" },
  { id: "css", label: "CSS" },
  { id: "json", label: "JSON" },
  { id: "bash", label: "Bash" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
  { id: "java", label: "Java" },
  { id: "swift", label: "Swift" },
  { id: "ruby", label: "Ruby" },
  { id: "sql", label: "SQL" },
  { id: "yaml", label: "YAML" },
  { id: "markdown", label: "Markdown" },
  { id: "php", label: "PHP" },
  { id: "haskell", label: "Haskell" },
  { id: "clojure", label: "Clojure" },
  { id: "common-lisp", label: "Common Lisp" },
  { id: "pascal", label: "Pascal" },
  { id: "perl", label: "Perl" },
  { id: "r", label: "R" },
  { id: "xml", label: "XML" },
  { id: "kotlin", label: "Kotlin" },
  { id: "lua", label: "Lua" },
  // Not grammars: shown as plain text.
  { id: "text", label: "Prose" },
  { id: "ascii", label: "ASCII art" },
] as const;

export const CODE_THEMES = [
  { id: "tokyo-night", label: "Tokyo Night", dark: true },
  { id: "dracula", label: "Dracula", dark: true },
  { id: "catppuccin-mocha", label: "Catppuccin Mocha", dark: true },
  { id: "catppuccin-latte", label: "Catppuccin Latte", dark: false },
  { id: "gruvbox-dark-medium", label: "Gruvbox Dark Medium", dark: true },
  { id: "gruvbox-light-medium", label: "Gruvbox Light Medium", dark: false },
  { id: "one-dark-pro", label: "One Dark Pro", dark: true },
  { id: "nord", label: "Nord", dark: true },
  { id: "github-dark", label: "GitHub Dark", dark: true },
  { id: "github-light", label: "GitHub Light", dark: false },
  { id: "solarized-dark", label: "Solarized Dark", dark: true },
  { id: "solarized-light", label: "Solarized Light", dark: false },
  { id: "rose-pine", label: "Rosé Pine", dark: true },
  { id: "monokai", label: "Monokai", dark: true },
  { id: "material-theme", label: "Material Theme", dark: true },
  { id: "material-theme-darker", label: "Material Theme Darker", dark: true },
  { id: "ayu-dark", label: "Ayu Dark", dark: true },
  { id: "night-owl", label: "Night Owl", dark: true },
  { id: "one-light", label: "One Light", dark: false },
  { id: "catppuccin-frappe", label: "Catppuccin Frappé", dark: true },
  { id: "catppuccin-macchiato", label: "Catppuccin Macchiato", dark: true },
  { id: "vitesse-dark", label: "Vitesse Dark", dark: true },
  { id: "vitesse-light", label: "Vitesse Light", dark: false },
  { id: "kanagawa-wave", label: "Kanagawa Wave", dark: true },
  { id: "everforest-dark", label: "Everforest Dark", dark: true },
  { id: "poimandres", label: "Poimandres", dark: true },
  { id: "min-light", label: "Min Light", dark: false },
  { id: "github-dark-dimmed", label: "GitHub Dark Dimmed", dark: true },
] as const;

export const CODE_LAYOUTS: Array<{ id: CodeLayout; label: string }> = [
  { id: "single", label: "Single" },
  { id: "side", label: "Side by side" },
];

/**
 * The features Code mode asks for, as one font-feature-settings value. Ligature breaks
 * are stated explicitly because a value also clears what font-variant-ligatures set.
 * `zero` is opt-in: a face without it simply ignores the request.
 */
export function codeFeatureSettings(
  settings: Pick<CodeSettings, "ligatures" | "slashedZero">,
): string {
  const features: string[] = [];
  if (!settings.ligatures) features.push('"calt" 0', '"liga" 0');
  if (settings.slashedZero) features.push('"zero" 1');
  return features.length > 0 ? features.join(", ") : "normal";
}

export const DEFAULT_CODE_SETTINGS: CodeSettings = {
  language: "typescript",
  theme: "tokyo-night",
  fontSizePx: 14,
  lineHeight: 1.55,
  ligatures: true,
  wrap: false,
  slashedZero: false,
  nerdGlyphs: false,
  layout: "side",
  snippets: {},
};

const LANGUAGE_IDS = new Set<string>(CODE_LANGUAGES.map((l) => l.id));
const THEME_IDS = new Set<string>(CODE_THEMES.map((t) => t.id));

function clampNumber(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v)
    ? Math.min(max, Math.max(min, v))
    : fallback;
}

/* Saved before there were two layouts: one pane is Single, any wider split Side by side. */
function readLayout(r: Record<string, unknown>): CodeLayout {
  if (r.layout === "single" || r.layout === "side") return r.layout;
  if (r.split === "1") return "single";
  if (typeof r.split === "string") return "side";
  return DEFAULT_CODE_SETTINGS.layout;
}

/** Saved settings are trusted field by field; an unknown theme or language falls back. */
export function sanitizeCodeSettings(raw: unknown): CodeSettings {
  const d = DEFAULT_CODE_SETTINGS;
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Record<string, unknown>;
  const snippets: Record<string, string> = {};
  if (r.snippets && typeof r.snippets === "object") {
    for (const [k, v] of Object.entries(r.snippets as Record<string, unknown>)) {
      if (LANGUAGE_IDS.has(k) && typeof v === "string") snippets[k] = v;
    }
  }
  return {
    language:
      typeof r.language === "string" && LANGUAGE_IDS.has(r.language)
        ? r.language
        : d.language,
    theme:
      typeof r.theme === "string" && THEME_IDS.has(r.theme) ? r.theme : d.theme,
    fontSizePx: clampNumber(r.fontSizePx, 9, 32, d.fontSizePx),
    lineHeight: clampNumber(r.lineHeight, 1, 2.4, d.lineHeight),
    ligatures: typeof r.ligatures === "boolean" ? r.ligatures : d.ligatures,
    wrap: typeof r.wrap === "boolean" ? r.wrap : d.wrap,
    slashedZero:
      typeof r.slashedZero === "boolean" ? r.slashedZero : d.slashedZero,
    nerdGlyphs: typeof r.nerdGlyphs === "boolean" ? r.nerdGlyphs : d.nerdGlyphs,
    layout: readLayout(r),
    snippets,
  };
}
