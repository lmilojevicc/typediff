import type { FontCategory, FontEntry } from "../types";
import { registerFontFaces, type CatalogFace } from "./faceFiles";
import { classifyLicense } from "./fontsource";

/** One family from a bundled list whose faces are loose files on a CORS-open CDN. */
export interface UrlFaceFamily {
  slug: string;
  name: string;
  license: string;
  homepage?: string;
  category?: FontCategory;
  faces: CatalogFace[];
}

interface UrlFaceSource {
  catalog: () => FontEntry[];
  /** URL-form faces: only the weight and style in use is downloaded. */
  load: (font: FontEntry) => Promise<void>;
}

/**
 * A source built from a bundled list of face URLs (Code fonts, Collletttivo, Open
 * Foundry). The faces are registered for the drawer's zip and `@font-face` snippet as
 * soon as the list is read; `FontFace`s are only added when a card asks for the font.
 */
export function urlFaceSource(
  source: FontEntry["source"],
  cssPrefix: string,
  list: UrlFaceFamily[],
  fallbackCategory: FontCategory,
): UrlFaceSource {
  const bySlug = new Map(list.map((item) => [item.slug, item]));
  const registered = new Set<string>();
  for (const item of list) registerFontFaces(`${source}:${item.slug}`, item.faces);

  const catalog = (): FontEntry[] =>
    list
      .map((item): FontEntry => {
        const weights = Array.from(new Set(item.faces.map((f) => f.weight))).toSorted(
          (a, b) => a - b,
        );
        return {
          id: `${source}:${item.slug}`,
          slug: item.slug,
          familyName: item.name,
          cssFamily: `${cssPrefix}-${item.slug}`,
          category: item.category ?? fallbackCategory,
          source,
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

  const load = (font: FontEntry): Promise<void> => {
    if (font.source !== source || registered.has(font.slug)) return Promise.resolve();
    const item = bySlug.get(font.slug);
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
  };

  return { catalog, load };
}
