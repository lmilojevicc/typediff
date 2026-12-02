import rawCodeFonts from "../data/codefonts.json";
import { urlFaceSource, type UrlFaceFamily } from "./urlFaceSource";

/* Coding fonts that neither Bunny nor Fontsource carries. Everything else on the usual
   list (Monaspace, Commit Mono, Maple Mono, Iosevka, Fira Code, JetBrains Mono, ...) is
   already in one of those catalogs and stays there, so it is not listed twice. */
const codeFonts = urlFaceSource(
  "codefonts",
  "typediff-code",
  rawCodeFonts as UrlFaceFamily[],
  "monospace",
);

export const getCodeFontsCatalog = codeFonts.catalog;
export const loadCodeFont = codeFonts.load;
