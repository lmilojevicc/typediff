import rawCodeFonts from "../data/codefonts.json";
import type { FontEntry } from "../types";
import { registerFontFaces } from "./faceFiles";
import { classifyLicense } from "./fontsource";

interface RawCodeFont {
  slug: string;
  name: string;
  license: string;
  homepage?: string;
  faces: Array<{ weight: number; style: string; url: string }>;
}

/* Coding fonts that neither Bunny nor Fontsource carries. Everything else on the usual
   list (Monaspace, Commit Mono, Maple Mono, Iosevka, Fira Code, JetBrains Mono, ...) is
   already in one of those catalogs and stays there, so it is not listed twice. */
const list = rawCodeFonts as RawCodeFont[];
const registered = new Set<string>();
for (const item of list) {
  registerFontFaces(`codefonts:${item.slug}`, item.faces);
}

export function getCodeFontsCatalog(): FontEntry[] {
  return list
    .map((item): FontEntry => {
      const weights = Array.from(new Set(item.faces.map((f) => f.weight))).toSorted(
        (a, b) => a - b,
      );
      return {
        id: `codefonts:${item.slug}`,
        slug: item.slug,
        familyName: item.name,
        cssFamily: `typediff-code-${item.slug}`,
        category: "monospace",
        source: "codefonts",
        weights,
        styles: item.faces.some((f) => f.style === "italic")
          ? ["normal", "italic"]
          : ["normal"],
        isVariable: false,
        license: item.license,
        commercialStatus: classifyLicense(item.license),
        subsets: ["latin"],
        homepage: item.homepage,
      };
    })
    .toSorted((a, b) => a.familyName.localeCompare(b.familyName));
}

/** URL-form faces: only the weight and style in use is downloaded. */
export function loadCodeFont(font: FontEntry): Promise<void> {
  if (font.source !== "codefonts" || registered.has(font.slug)) {
    return Promise.resolve();
  }
  const item = list.find((f) => f.slug === font.slug);
  if (!item) return Promise.resolve();
  registered.add(font.slug);
  for (const face of item.faces) {
    try {
      document.fonts.add(
        new FontFace(font.cssFamily, `url("${face.url}")`, {
          weight: String(face.weight),
          style: face.style,
          display: "swap",
        }),
      );
    } catch {
      // one bad face must not hide the others
    }
  }
  return Promise.resolve();
}
