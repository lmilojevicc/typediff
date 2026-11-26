import type { OpenTypeFeatureState } from "../types";

export interface OpenTypeFeatureInfo {
  tag: keyof Omit<
    OpenTypeFeatureState,
    "stylisticSets" | "characterVariants" | "customTags"
  >;
  label: string;
  description: string;
  group: "ligatures" | "numerals" | "letters";
}

export const STANDARD_OPENTYPE_FEATURES: OpenTypeFeatureInfo[] = [
  {
    tag: "liga",
    label: "Standard Ligatures",
    description: "Combines common pairs like fi, fl, ffi",
    group: "ligatures",
  },
  {
    tag: "calt",
    label: "Contextual Alternates",
    description: "Adjusts glyphs based on neighboring characters",
    group: "ligatures",
  },
  {
    tag: "dlig",
    label: "Discretionary Ligatures",
    description: "Ornamental ligatures such as st or ct",
    group: "ligatures",
  },
  {
    tag: "kern",
    label: "Kerning",
    description: "Pairwise spacing adjustments built into the font",
    group: "ligatures",
  },
  {
    tag: "tnum",
    label: "Tabular Figures",
    description: "Equal-width digits for tables and aligned columns",
    group: "numerals",
  },
  {
    tag: "pnum",
    label: "Proportional Figures",
    description: "Variable-width digits balanced for body text",
    group: "numerals",
  },
  {
    tag: "onum",
    label: "Oldstyle Figures",
    description: "Text figures with ascenders and descenders",
    group: "numerals",
  },
  {
    tag: "lnum",
    label: "Lining Figures",
    description: "Uniform cap-height figures",
    group: "numerals",
  },
  {
    tag: "zero",
    label: "Slashed Zero",
    description: "Distinguishes zero from uppercase O",
    group: "numerals",
  },
  {
    tag: "frac",
    label: "Diagonal Fractions",
    description: "Formats 1/2, 3/4 as true typographic fractions",
    group: "numerals",
  },
  {
    tag: "smcp",
    label: "Small Caps",
    description: "Replaces lowercase letters with small capitals",
    group: "letters",
  },
  {
    tag: "c2sc",
    label: "Caps to Small Caps",
    description: "Replaces uppercase letters with small capitals",
    group: "letters",
  },
  {
    tag: "swsh",
    label: "Swashes",
    description: "Enables decorative swash glyph alternates",
    group: "letters",
  },
];

export const STYLISTIC_SET_TAGS = Array.from(
  { length: 20 },
  (_, i) => `ss${String(i + 1).padStart(2, "0")}`,
);
export const CHARACTER_VARIANT_TAGS = Array.from(
  { length: 10 },
  (_, i) => `cv${String(i + 1).padStart(2, "0")}`,
);

export interface OpenTypeCssResult {
  // Named properties rather than Record<string, string>: a Record can be iterated as a
  // map, so spreading it into a JSX style object reads as a misuse to type-aware lint.
  style: {
    fontVariantLigatures?: string;
    fontKerning?: string;
    fontVariantNumeric?: string;
    fontVariantCaps?: string;
    fontFeatureSettings?: string;
  };
  cssLines: string[];
}

export function buildOpenTypePresentation(
  ot: OpenTypeFeatureState,
): OpenTypeCssResult {
  const style: OpenTypeCssResult["style"] = {};
  const cssLines: string[] = [];

  // Prefer CSS font-variant-* properties over raw feature tags where standard properties exist.
  const ligatures: string[] = [];
  ligatures.push(ot.liga ? "common-ligatures" : "no-common-ligatures");
  ligatures.push(
    ot.dlig ? "discretionary-ligatures" : "no-discretionary-ligatures",
  );
  ligatures.push(ot.calt ? "contextual" : "no-contextual");
  if (!ot.liga || ot.dlig || !ot.calt) {
    const val = ligatures.join(" ");
    style.fontVariantLigatures = val;
    cssLines.push(`font-variant-ligatures: ${val};`);
  }

  if (!ot.kern) {
    style.fontKerning = "none";
    cssLines.push("font-kerning: none;");
  }

  const numeric: string[] = [];
  if (ot.tnum) numeric.push("tabular-nums");
  else if (ot.pnum) numeric.push("proportional-nums");
  if (ot.onum) numeric.push("oldstyle-nums");
  else if (ot.lnum) numeric.push("lining-nums");
  if (ot.zero) numeric.push("slashed-zero");
  if (ot.frac) numeric.push("diagonal-fractions");
  if (numeric.length > 0) {
    const val = numeric.join(" ");
    style.fontVariantNumeric = val;
    cssLines.push(`font-variant-numeric: ${val};`);
  }

  if (ot.c2sc && ot.smcp) {
    style.fontVariantCaps = "all-small-caps";
    cssLines.push("font-variant-caps: all-small-caps;");
  } else if (ot.smcp) {
    style.fontVariantCaps = "small-caps";
    cssLines.push("font-variant-caps: small-caps;");
  } else if (ot.c2sc) {
    // c2sc alone has no dedicated keyword separate from all-small-caps; emit feature setting below.
  }

  const rawTags: string[] = [];
  if (ot.c2sc && !ot.smcp) rawTags.push('"c2sc" 1');
  if (ot.swsh) rawTags.push('"swsh" 1');
  for (const tag of ot.stylisticSets) {
    rawTags.push(`"${tag}" 1`);
  }
  for (const tag of ot.characterVariants) {
    rawTags.push(`"${tag}" 1`);
  }
  for (const tag of ot.customTags) {
    if (/^[a-zA-Z0-9 ]{4}$/.test(tag)) {
      rawTags.push(`"${tag}" 1`);
    }
  }

  if (rawTags.length > 0) {
    const val = rawTags.join(", ");
    style.fontFeatureSettings = val;
    cssLines.push(`font-feature-settings: ${val};`);
  }

  return { style, cssLines };
}

export interface ParsedSfntInfo {
  familyName?: string;
  weight?: number;
  weightRange?: [number, number];
  italic?: boolean;
  features: string[];
}

function readTag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function decodeNameString(
  view: DataView,
  offset: number,
  length: number,
  platformId: number,
): string {
  if (offset + length > view.byteLength) return "";
  const bytes = new Uint8Array(view.buffer, view.byteOffset + offset, length);
  if (platformId === 3 || platformId === 0) {
    let out = "";
    for (let i = 0; i + 1 < length; i += 2) {
      out += String.fromCharCode(view.getUint16(offset + i, false));
    }
    return out.trim();
  }
  try {
    return new TextDecoder(platformId === 1 ? "macintosh" : "utf-8")
      .decode(bytes)
      .trim();
  } catch {
    let out = "";
    for (let i = 0; i < length; i++) {
      out += String.fromCharCode(view.getUint8(offset + i));
    }
    return out.trim();
  }
}

function readFeatureListTags(view: DataView, tableOffset: number): string[] {
  if (tableOffset + 10 > view.byteLength) return [];
  const featureListRel = view.getUint16(tableOffset + 6, false);
  const featureListOffset = tableOffset + featureListRel;
  if (featureListOffset + 2 > view.byteLength) return [];

  const featureCount = view.getUint16(featureListOffset, false);
  const tags = new Set<string>();
  for (let i = 0; i < featureCount; i++) {
    const recOffset = featureListOffset + 2 + i * 6;
    if (recOffset + 6 > view.byteLength) break;
    const tag = readTag(view, recOffset);
    if (/^[\x20-\x7E]{4}$/.test(tag)) {
      tags.add(tag);
    }
  }
  return Array.from(tags);
}

export function parseSfntMetadata(buffer: ArrayBuffer): ParsedSfntInfo {
  const result: ParsedSfntInfo = { features: [] };
  if (buffer.byteLength < 12) return result;

  const view = new DataView(buffer);
  const sfntVersion = view.getUint32(0, false);
  const isTtfOrOtf =
    sfntVersion === 0x00010000 ||
    sfntVersion === 0x4f54544f || // OTTO
    sfntVersion === 0x74727565; // true

  if (!isTtfOrOtf) {
    return result;
  }

  const numTables = view.getUint16(4, false);
  const tables = new Map<string, { offset: number; length: number }>();

  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    if (rec + 16 > view.byteLength) break;
    const tag = readTag(view, rec);
    const offset = view.getUint32(rec + 8, false);
    const length = view.getUint32(rec + 12, false);
    tables.set(tag, { offset, length });
  }

  const featureSet = new Set<string>();
  for (const tblName of ["GSUB", "GPOS"]) {
    const tbl = tables.get(tblName);
    if (tbl) {
      for (const tag of readFeatureListTags(view, tbl.offset)) {
        featureSet.add(tag);
      }
    }
  }
  result.features = Array.from(featureSet).sort((a, b) => a.localeCompare(b));

  const os2 = tables.get("OS/2");
  if (os2 && os2.offset + 64 <= view.byteLength) {
    const weight = view.getUint16(os2.offset + 4, false);
    if (weight >= 100 && weight <= 1000) {
      result.weight = Math.round(weight / 100) * 100 || 400;
    }
    const fsSelection = view.getUint16(os2.offset + 62, false);
    // Bit 0 = ITALIC, Bit 9 = OBLIQUE
    result.italic = Boolean(fsSelection & (0x01 | 0x0200));
  }

  const fvar = tables.get("fvar");
  if (fvar && fvar.offset + 16 <= view.byteLength) {
    const axesOffset = view.getUint16(fvar.offset + 4, false);
    const axisCount = view.getUint16(fvar.offset + 8, false);
    const axisSize = Math.max(20, view.getUint16(fvar.offset + 10, false));
    for (let i = 0; i < axisCount; i++) {
      const rec = fvar.offset + axesOffset + i * axisSize;
      if (rec + 20 > view.byteLength) break;
      const axisTag = readTag(view, rec);
      if (axisTag === "wght") {
        const minVal = view.getInt32(rec + 4, false) / 65536;
        const maxVal = view.getInt32(rec + 12, false) / 65536;
        if (maxVal > minVal) {
          result.weightRange = [
            Math.max(1, Math.round(minVal)),
            Math.min(1000, Math.round(maxVal)),
          ];
        }
        break;
      }
    }
  }

  const nameTbl = tables.get("name");
  if (nameTbl && nameTbl.offset + 6 <= view.byteLength) {
    const count = view.getUint16(nameTbl.offset + 2, false);
    const stringOffset =
      nameTbl.offset + view.getUint16(nameTbl.offset + 4, false);
    let preferredFamily = "";
    let preferredScore = -1;
    let legacyFamily = "";
    let legacyScore = -1;

    for (let i = 0; i < count; i++) {
      const rec = nameTbl.offset + 6 + i * 12;
      if (rec + 12 > view.byteLength) break;
      const platformId = view.getUint16(rec, false);
      const languageId = view.getUint16(rec + 4, false);
      const nameId = view.getUint16(rec + 6, false);
      if (nameId !== 16 && nameId !== 1) continue;

      const length = view.getUint16(rec + 8, false);
      const offset = stringOffset + view.getUint16(rec + 10, false);
      const decoded = decodeNameString(view, offset, length, platformId);
      if (!decoded) continue;

      // Prefer Windows English (platform 3, lang 0x0409) > Windows any > Mac English (platform 1, lang 0) > other
      let score = 1;
      if (platformId === 3 && languageId === 0x0409) score = 4;
      else if (platformId === 3) score = 3;
      else if (platformId === 1 && languageId === 0) score = 2;

      if (nameId === 16 && score > preferredScore) {
        preferredFamily = decoded;
        preferredScore = score;
      } else if (nameId === 1 && score > legacyScore) {
        legacyFamily = decoded;
        legacyScore = score;
      }
    }

    result.familyName = preferredFamily || legacyFamily || undefined;
  }

  return result;
}
