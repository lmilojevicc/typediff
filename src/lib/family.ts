/* System entries can resolve through a CSS keyword (SF Pro is only reachable as
   -apple-system, SF Mono as ui-monospace); quoting a keyword turns it into a family
   name that matches nothing, so these stay bare. No hosted family uses these names. */
const KEYWORD_FAMILIES = new Set([
  "-apple-system",
  "BlinkMacSystemFont",
  "system-ui",
  "ui-monospace",
  "ui-serif",
  "ui-sans-serif",
  "ui-rounded",
]);

/** One `font-family` item for a FontEntry's cssFamily, quoted unless it is a keyword. */
export function quoteFamily(cssFamily: string): string {
  return KEYWORD_FAMILIES.has(cssFamily) ? cssFamily : `"${cssFamily}"`;
}

export function isKeywordFamily(cssFamily: string): boolean {
  return KEYWORD_FAMILIES.has(cssFamily);
}
