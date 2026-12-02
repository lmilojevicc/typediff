import type { FontEntry } from "../types";

/**
 * Hosted catalogs can carry the same family (Lora ships on both Google Fonts and
 * Fontshare). They are one family for the person browsing, with a source switch; the
 * device and the operator's uploads stay cards of their own, because those are *their*
 * files, and folding them into a hosted copy would silently swap what they loaded.
 */
const HOSTED: ReadonlySet<FontEntry["source"]> = new Set([
  "google",
  "fontsource",
  "fontshare",
  "programmingfonts",
  "codefonts",
  "collletttivo",
  "openfoundry",
]);

/** Which source a family opens on when nothing else is asked for. */
const SOURCE_RANK: Record<FontEntry["source"], number> = {
  google: 0,
  fontsource: 1,
  fontshare: 2,
  programmingfonts: 3,
  codefonts: 4,
  collletttivo: 5,
  openfoundry: 6,
  system: 7,
  local: 8,
};

export interface FontFamily {
  /** Stable across renders and catalogs: the normalised family name. */
  key: string;
  name: string;
  /** Same family, best source first. Never empty. */
  variants: FontEntry[];
  defaultEntry: FontEntry;
}

export interface FontFamilies {
  families: FontFamily[];
  byId: Map<string, FontFamily>;
}

/** Case, spacing and hyphenation are the only things providers disagree on. */
export function familyKey(familyName: string): string {
  return familyName.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
}

const MONO_NAME =
  /\b(mono|monospaced|code|courier|terminal|typewriter|console)\b/i;

/**
 * Providers get monospace wrong (Fontshare files JetBrains Mono under "Sans", Google
 * files Cascadia Code under "sans-serif"). A monospaced face must never be tagged
 * sans-serif, so a mono name wins over those two categories. Serif, display and
 * handwriting are left alone: a serif monospace (Courier Prime) is still a serif.
 */
export function normalizeCategory(font: FontEntry): FontEntry["category"] {
  if (font.category === "monospace") return "monospace";
  if (
    (font.category === "sans-serif" || font.category === "unknown") &&
    MONO_NAME.test(font.familyName)
  ) {
    return "monospace";
  }
  return font.category;
}

export function normalizeFontCategory(font: FontEntry): FontEntry {
  const category = normalizeCategory(font);
  return category === font.category ? font : { ...font, category };
}

/**
 * One entry per family: the hosted catalogs are grouped by name and ordered by source
 * preference; device and local fonts keep a key of their own so two uploads called
 * "Inter" never merge.
 */
export function groupFontFamilies(fonts: FontEntry[]): FontFamilies {
  const groups = new Map<string, FontEntry[]>();
  const solo: FontEntry[] = [];
  for (const font of fonts) {
    if (!HOSTED.has(font.source)) {
      solo.push(font);
      continue;
    }
    const key = familyKey(font.familyName);
    const list = groups.get(key);
    if (list) list.push(font);
    else groups.set(key, [font]);
  }

  const families: FontFamily[] = [];
  for (const [key, list] of groups) {
    list.sort(
      (a, b) =>
        SOURCE_RANK[a.source] - SOURCE_RANK[b.source] || a.id.localeCompare(b.id),
    );
    families.push({
      key,
      name: list[0].familyName,
      variants: list,
      defaultEntry: list[0],
    });
  }
  for (const font of solo) {
    families.push({
      key: `solo:${font.id}`,
      name: font.familyName,
      variants: [font],
      defaultEntry: font,
    });
  }
  families.sort(
    (a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key),
  );

  const byId = new Map<string, FontFamily>();
  for (const family of families) {
    for (const font of family.variants) byId.set(font.id, family);
  }
  return { families, byId };
}

/**
 * A comparison holds one font per family. Of two variants the first listed stays, and it
 * stays as listed: a link to Fontshare's Lora must not turn into Google's. Returns the
 * same array when there is nothing to drop.
 */
export function oneVariantPerFamily(
  ids: string[],
  byId: Map<string, FontFamily>,
): string[] {
  const seen = new Set<string>();
  const next = ids.filter((id) => {
    const key = byId.get(id)?.key ?? id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return next.length === ids.length ? ids : next;
}

/**
 * The source filter a font answers to. Fonts imported through the browser's font access
 * are stored with the uploads, but to the person filtering they are installed fonts, so
 * "System" finds them and "Uploaded" holds only the files they dropped in.
 */
export function filterSource(font: FontEntry): FontEntry["source"] {
  return font.source === "local" && font.localOrigin === "system" ? "system" : font.source;
}

/** The variant a card shows: the active source filter first, then the operator's pick. */
export function pickFamilyEntry(
  family: FontFamily,
  sourceFilter: FontEntry["source"] | "all",
  choices: Record<string, string>,
): FontEntry {
  if (sourceFilter !== "all") {
    const filtered = family.variants.find((font) => font.source === sourceFilter);
    if (filtered) return filtered;
  }
  const chosenId = choices[family.key];
  if (chosenId) {
    const chosen = family.variants.find((font) => font.id === chosenId);
    if (chosen) return chosen;
  }
  return family.defaultEntry;
}

const SHORT_SOURCE: Record<FontEntry["source"], string> = {
  google: "Google",
  fontshare: "Fontshare",
  fontsource: "Fontsource",
  programmingfonts: "Programming",
  codefonts: "Code",
  collletttivo: "Collletttivo",
  openfoundry: "Open Foundry",
  system: "System",
  local: "Uploaded",
};

export function shortSourceLabel(source: FontEntry["source"]): string {
  return SHORT_SOURCE[source];
}

/** "Google · Fontshare" for a family carried by more than one source. */
export function familySourceList(family: FontFamily): string {
  const seen = new Set<FontEntry["source"]>();
  const labels: string[] = [];
  for (const font of family.variants) {
    if (seen.has(font.source)) continue;
    seen.add(font.source);
    labels.push(shortSourceLabel(font.source));
  }
  return labels.join(" · ");
}
