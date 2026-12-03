import type { FontEntry } from "../types";
import type { NerdLookup } from "./nerdfonts";

/** programmingfonts.org's tags, as the build script stores them. */
export interface CodeTagData {
  style?: "sans" | "serif";
  zero?: "slashed" | "dotted" | "plain";
  rendering?: "vector" | "bitmap";
  ligatures?: boolean;
}

type WidthClass = "narrow" | "normal" | "wide";

export interface CodeTags extends CodeTagData {
  width?: WidthClass;
  /** Has a patched Nerd Font release, loadable or not. */
  nerd?: boolean;
  /** Folder of the loadable patched files, when there are any. */
  nerdFolder?: string;
}

export interface CodeFilters {
  style: "all" | "sans" | "serif";
  zero: "all" | "slashed" | "dotted" | "plain";
  rendering: "all" | "vector" | "bitmap";
  ligatures: "all" | "yes" | "no";
  /** Previewable: patched files the browser can load. Download: a release zip only. */
  nerd: "all" | "preview" | "download";
  width: "all" | WidthClass;
}

export const DEFAULT_CODE_FILTERS: CodeFilters = {
  style: "all",
  zero: "all",
  rendering: "all",
  ligatures: "all",
  nerd: "all",
  width: "all",
};

/** Names as every index matches them: "JetBrains Mono" and "JetBrainsMono" agree. */
function matchName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/*
 * Width of "0" in em, measured from the font tables at build time. Calibrated on the
 * fonts people know: Iosevka, Ubuntu Mono and Inconsolata sit at 0.50; Victor Mono 0.545
 * and Anonymous Pro 0.546 are still narrow; JetBrains Mono, IBM Plex Mono, Source Code
 * Pro and Courier Prime are 0.60, Hack 0.602, Space Mono 0.612, Fira Code 0.615 and
 * Monaspace Neon 0.62; Input Mono 0.636, Azeret Mono 0.65 and Martian Mono 0.70 are
 * wide. Most coding fonts land on exactly 0.6, so "normal" is a band around it.
 */
function widthClass(em: number): WidthClass {
  if (em < 0.55) return "narrow";
  if (em > 0.62) return "wide";
  return "normal";
}

/**
 * One lookup per font, built once per catalog change so filtering 300-400 fonts is a
 * map read each. Fonts nothing is known about get no entry.
 */
export function buildCodeTags(
  fonts: FontEntry[],
  tags: Map<string, CodeTagData> | null,
  widths: Map<string, number> | null,
  nerd: NerdLookup | null,
): Map<string, CodeTags> {
  const out = new Map<string, CodeTags>();
  if (!tags && !widths && !nerd) return out;
  for (const font of fonts) {
    const key = matchName(font.familyName);
    const data = tags?.get(key);
    const em = widths?.get(key);
    const folder = nerd?.folders.get(key);
    const releaseOnly = nerd?.releaseOnly.has(key) ?? false;
    if (!data && em === undefined && !folder && !releaseOnly) continue;
    out.set(font.id, {
      ...data,
      width: em === undefined ? undefined : widthClass(em),
      nerd: Boolean(folder) || releaseOnly,
      nerdFolder: folder,
    });
  }
  return out;
}

/* Nerd Fonts publishes one release zip per family, so the detail drawer can link the
   patched build from the same name matching the filters use. */
export function nerdReleaseAsset(
  familyName: string,
  nerd: NerdLookup | null,
): string | null {
  if (!nerd) return null;
  const key = matchName(familyName);
  const folder = nerd.folders.get(key) ?? (nerd.releaseOnly.has(key) ? key : null);
  if (!folder) return null;
  return `https://github.com/ryanoasis/nerd-fonts/releases/download/${nerd.tag}/${encodeURIComponent(folder)}.zip`;
}

export function hasCodeFilters(filters: CodeFilters): boolean {
  return (Object.keys(filters) as Array<keyof CodeFilters>).some(
    (key) => filters[key] !== "all",
  );
}

/** A filter that is set excludes fonts it knows nothing about. */
export function matchesCodeFilters(
  tags: CodeTags | undefined,
  filters: CodeFilters,
): boolean {
  if (filters.style !== "all" && tags?.style !== filters.style) return false;
  if (filters.zero !== "all" && tags?.zero !== filters.zero) return false;
  if (filters.rendering !== "all" && tags?.rendering !== filters.rendering) return false;
  if (filters.ligatures !== "all") {
    if (tags?.ligatures === undefined) return false;
    if (tags.ligatures !== (filters.ligatures === "yes")) return false;
  }
  if (filters.nerd === "preview" && !tags?.nerdFolder) return false;
  if (filters.nerd === "download" && !(tags?.nerd && !tags.nerdFolder)) return false;
  if (filters.width !== "all" && tags?.width !== filters.width) return false;
  return true;
}

export interface CodeFilterCounts {
  sans: number;
  serif: number;
  slashed: number;
  dotted: number;
  plain: number;
  vector: number;
  bitmap: number;
  ligatures: number;
  noLigatures: number;
  nerdPreview: number;
  nerdDownload: number;
  narrow: number;
  normal: number;
  wide: number;
  /** Monospace fonts with no measured width: the width filter hides them. */
  unmeasured: number;
}

/** One row of the Code filters: the same rows the sidebar and the Add panel draw. */
export interface CodeFilterRow {
  key: keyof CodeFilters;
  label: string;
  options: Array<{ id: string; label: string; count: number }>;
}

export function codeFilterRows(counts: CodeFilterCounts): CodeFilterRow[] {
  return [
    {
      key: "style",
      label: "Style",
      options: [
        { id: "sans", label: "Sans", count: counts.sans },
        { id: "serif", label: "Serif", count: counts.serif },
      ],
    },
    {
      key: "zero",
      label: "Zero",
      options: [
        { id: "slashed", label: "Slashed", count: counts.slashed },
        { id: "dotted", label: "Dotted", count: counts.dotted },
        { id: "plain", label: "Plain", count: counts.plain },
      ],
    },
    {
      key: "rendering",
      label: "Rendering",
      options: [
        { id: "vector", label: "Vector", count: counts.vector },
        { id: "bitmap", label: "Bitmap", count: counts.bitmap },
      ],
    },
    {
      key: "ligatures",
      label: "Ligatures",
      options: [
        { id: "yes", label: "Yes", count: counts.ligatures },
        { id: "no", label: "No", count: counts.noLigatures },
      ],
    },
    {
      key: "width",
      label: "Width",
      options: [
        { id: "narrow", label: "Narrow", count: counts.narrow },
        { id: "normal", label: "Normal", count: counts.normal },
        { id: "wide", label: "Wide", count: counts.wide },
      ],
    },
    {
      key: "nerd",
      label: "Nerd Font",
      options: [
        { id: "preview", label: "Previewable", count: counts.nerdPreview },
        { id: "download", label: "Download only", count: counts.nerdDownload },
      ],
    },
  ];
}

export function countCodeOptions(
  fonts: FontEntry[],
  tagsById: Map<string, CodeTags>,
): CodeFilterCounts {
  const c: CodeFilterCounts = {
    sans: 0,
    serif: 0,
    slashed: 0,
    dotted: 0,
    plain: 0,
    vector: 0,
    bitmap: 0,
    ligatures: 0,
    noLigatures: 0,
    nerdPreview: 0,
    nerdDownload: 0,
    narrow: 0,
    normal: 0,
    wide: 0,
    unmeasured: 0,
  };
  for (const font of fonts) {
    const t = tagsById.get(font.id);
    if (!t) {
      if (font.category === "monospace") c.unmeasured += 1;
      continue;
    }
    if (t.style) c[t.style] += 1;
    if (t.zero) c[t.zero] += 1;
    if (t.rendering) c[t.rendering] += 1;
    if (t.ligatures === true) c.ligatures += 1;
    else if (t.ligatures === false) c.noLigatures += 1;
    if (t.nerdFolder) c.nerdPreview += 1;
    else if (t.nerd) c.nerdDownload += 1;
    if (t.width) c[t.width] += 1;
    else if (font.category === "monospace") c.unmeasured += 1;
  }
  return c;
}
