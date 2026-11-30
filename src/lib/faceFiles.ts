import type { FontEntry } from "../types";

/**
 * The per-face file lists of the sources that serve one file per weight and style.
 *
 * Programming Fonts and Code fonts ship loose files; the detail drawer needs them for
 * the download zip and the `@font-face` snippet. They are registered as each catalog is
 * built rather than imported, so the drawer never drags a catalog's chunk into the main
 * bundle: a font whose list has not been registered yet simply has no faces to offer.
 */

export interface CatalogFace {
  weight: number;
  style: string;
  url: string;
}

export interface FontFaceFile extends CatalogFace {
  /** File name inside an archive, e.g. `hack-700i.woff2`. */
  name: string;
}

const registered = new Map<string, CatalogFace[]>();

export function registerFontFaces(fontId: string, faces: CatalogFace[]): void {
  if (faces.length > 0) registered.set(fontId, faces);
}

function extensionOf(url: string): string {
  const path = url.split("?")[0];
  const ext = path.split(".").pop() ?? "";
  return /^[a-z0-9]{2,5}$/i.test(ext) ? ext.toLowerCase() : "bin";
}

export function faceFilesFor(font: Pick<FontEntry, "id" | "slug">): FontFaceFile[] {
  const files: FontFaceFile[] = [];
  for (const face of registered.get(font.id) ?? []) {
    files.push({
      weight: face.weight,
      style: face.style,
      url: face.url,
      name: `${font.slug}-${face.weight}${face.style === "italic" ? "i" : ""}.${extensionOf(face.url)}`,
    });
  }
  return files;
}
