/**
 * Regenerates src/data/programmingfonts.json from programmingfonts.org
 * (github.com/braver/programmingfonts, MIT) at a pinned commit.
 *
 * - fonts: the families to add as the "Programming Fonts" source, with their faces
 *   as paths under fileBase (raw.githubusercontent.com at the pinned commit). A
 *   family Google Fonts, Fontsource, Fontshare or the Code fonts source already carries
 *   is left out: it keeps that source (better hosting, more weights) and only takes the
 *   tags below.
 * - tags: style, zero, rendering and ligatures for every family on the site, keyed by
 *   matching name (lowercase alnum), so the copies from other sources are tagged too.
 * - widths: the advance of "0" in em for every monospace family we can reach (the site's
 *   files, plus Fontsource's monospace category, which mirrors Google Fonts). Measured
 *   from the font tables, not tagged by hand; the width filter reads it.
 *
 * Run with: bun scripts/build-programmingfonts-index.ts
 */
import { writeFileSync } from "node:fs";
import { brotliDecompressSync, inflateSync } from "node:zlib";
import rawCodeFonts from "../src/data/codefonts.json";
import rawFontshare from "../src/data/fontshare.json";

const REPO = "braver/programmingfonts";
const BRANCH = "gh-pages";
const OUT = new URL("../src/data/programmingfonts.json", import.meta.url);
const DESCRIPTION_MAX = 160;

const matchName = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

interface SiteFont {
  name: string;
  author?: string;
  description?: string;
  license?: string;
  ligatures?: boolean;
  rendering?: string;
  style?: string;
  zerostyle?: string;
  year?: number;
  added?: string;
  website?: string;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

async function getBytes(url: string): Promise<Uint8Array | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}

/* ---------- Font tables: just enough to read the advance of one glyph. ---------- */

const WOFF2_KNOWN_TAGS = [
  "cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm",
  "glyf", "loca", "prep", "CFF ", "VORG", "EBDT", "EBLC", "gasp", "hdmx", "kern",
  "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF", "GPOS", "GSUB", "EBSC",
  "JSTF", "MATH", "CBDT", "CBLC", "COLR", "CPAL", "SVG ", "sbix", "acnt", "avar",
  "bdat", "bloc", "bsln", "cvar", "fdsc", "feat", "fmtx", "fvar", "gvar", "hsty",
  "just", "lcar", "mort", "morx", "opbd", "prop", "trak", "Zapf", "Silf", "Glat",
  "Gloc", "Feat", "Sill",
];

interface Table {
  data: DataView;
  /** WOFF2 can store hmtx without its side bearings (transform version 1). */
  transformed: boolean;
}

const tagAt = (v: DataView, at: number): string =>
  String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));

function readWoff2(bytes: Uint8Array): Map<string, Table> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numTables = v.getUint16(12);
  const compressedSize = v.getUint32(20);
  let p = 48;
  const base128 = (): number => {
    let out = 0;
    for (let i = 0; i < 5; i++) {
      const b = v.getUint8(p++);
      out = out * 128 + (b & 0x7f);
      if ((b & 0x80) === 0) return out;
    }
    throw new Error("bad UIntBase128");
  };
  const dir: Array<{ tag: string; length: number; transformed: boolean }> = [];
  for (let i = 0; i < numTables; i++) {
    const flags = v.getUint8(p++);
    let tag: string;
    if ((flags & 0x3f) === 0x3f) {
      tag = tagAt(v, p);
      p += 4;
    } else {
      tag = WOFF2_KNOWN_TAGS[flags & 0x3f];
    }
    const version = (flags >> 6) & 3;
    const origLength = base128();
    // glyf/loca: version 0 is the transform, 3 is none. Everything else: 0 is none.
    const isGlyf = tag === "glyf" || tag === "loca";
    const transformed = isGlyf ? version === 0 : version !== 0;
    const length = transformed ? base128() : origLength;
    dir.push({ tag, length, transformed });
  }
  const flavor = v.getUint32(4);
  if (flavor === 0x74746366) throw new Error("font collections are not supported");
  const data = brotliDecompressSync(bytes.subarray(p, p + compressedSize));
  const tables = new Map<string, Table>();
  let offset = 0;
  for (const entry of dir) {
    tables.set(entry.tag, {
      data: new DataView(data.buffer, data.byteOffset + offset, entry.length),
      transformed: entry.transformed,
    });
    offset += entry.length;
  }
  return tables;
}

function readWoff1(bytes: Uint8Array): Map<string, Table> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numTables = v.getUint16(12);
  const tables = new Map<string, Table>();
  for (let i = 0; i < numTables; i++) {
    const at = 44 + i * 20;
    const tag = tagAt(v, at);
    const offset = v.getUint32(at + 4);
    const compLength = v.getUint32(at + 8);
    const origLength = v.getUint32(at + 12);
    const raw = bytes.subarray(offset, offset + compLength);
    const data = compLength < origLength ? inflateSync(raw) : raw;
    tables.set(tag, {
      data: new DataView(data.buffer, data.byteOffset, data.byteLength),
      transformed: false,
    });
  }
  return tables;
}

function readSfnt(bytes: Uint8Array): Map<string, Table> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numTables = v.getUint16(4);
  const tables = new Map<string, Table>();
  for (let i = 0; i < numTables; i++) {
    const at = 12 + i * 16;
    tables.set(tagAt(v, at), {
      data: new DataView(bytes.buffer, bytes.byteOffset + v.getUint32(at + 8), v.getUint32(at + 12)),
      transformed: false,
    });
  }
  return tables;
}

function glyphFor(cmap: DataView, codepoint: number): number {
  const count = cmap.getUint16(2);
  const subtables: Array<{ score: number; offset: number }> = [];
  for (let i = 0; i < count; i++) {
    const platform = cmap.getUint16(4 + i * 8);
    const encoding = cmap.getUint16(6 + i * 8);
    const offset = cmap.getUint32(8 + i * 8);
    let score = 0;
    if (platform === 3 && encoding === 10) score = 4;
    else if (platform === 3 && encoding === 1) score = 3;
    else if (platform === 0) score = 2;
    else if (platform === 1) score = 1;
    subtables.push({ score, offset });
  }
  subtables.sort((a, b) => b.score - a.score);
  for (const { offset } of subtables) {
    const format = cmap.getUint16(offset);
    if (format === 4) {
      const segX2 = cmap.getUint16(offset + 6);
      const ends = offset + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const ranges = deltas + segX2;
      for (let s = 0; s < segX2; s += 2) {
        const end = cmap.getUint16(ends + s);
        if (end < codepoint) continue;
        const start = cmap.getUint16(starts + s);
        if (start > codepoint) break;
        const delta = cmap.getInt16(deltas + s);
        const rangeOffset = cmap.getUint16(ranges + s);
        if (rangeOffset === 0) return (codepoint + delta) & 0xffff;
        const at = ranges + s + rangeOffset + (codepoint - start) * 2;
        const glyph = cmap.getUint16(at);
        return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
      }
    } else if (format === 12) {
      const groups = cmap.getUint32(offset + 12);
      for (let g = 0; g < groups; g++) {
        const at = offset + 16 + g * 12;
        const start = cmap.getUint32(at);
        const end = cmap.getUint32(at + 4);
        if (codepoint >= start && codepoint <= end) {
          return cmap.getUint32(at + 8) + (codepoint - start);
        }
      }
    } else if (format === 0 && codepoint < 256) {
      return cmap.getUint8(offset + 6 + codepoint);
    }
  }
  return 0;
}

/** Advance of "0" over unitsPerEm, or null when the font has no "0". */
function zeroAdvance(bytes: Uint8Array): number | null {
  const sig = tagAt(new DataView(bytes.buffer, bytes.byteOffset, 4), 0);
  const tables =
    sig === "wOF2" ? readWoff2(bytes) : sig === "wOFF" ? readWoff1(bytes) : readSfnt(bytes);
  const cmap = tables.get("cmap");
  const head = tables.get("head");
  const hhea = tables.get("hhea");
  const hmtx = tables.get("hmtx");
  if (!cmap || !head || !hhea || !hmtx) return null;
  const glyph = glyphFor(cmap.data, 0x30);
  if (glyph === 0) return null;
  const unitsPerEm = head.data.getUint16(18);
  const numberOfHMetrics = hhea.data.getUint16(34);
  const index = Math.min(glyph, numberOfHMetrics - 1);
  // Transformed hmtx: a flags byte, then the advances alone.
  const advance = hmtx.transformed
    ? hmtx.data.getUint16(1 + index * 2)
    : hmtx.data.getUint16(index * 4);
  return Math.round((advance / unitsPerEm) * 1000) / 1000;
}

async function measure(url: string): Promise<number | null> {
  const bytes = await getBytes(url);
  if (!bytes) return null;
  try {
    return zeroAdvance(bytes);
  } catch (error) {
    process.stderr.write(`  could not read ${url}: ${(error as Error).message}\n`);
    return null;
  }
}

async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(run));
  }
}

/* ---------- The site ---------- */

const branch = await getJson<{ commit: { sha: string } }>(
  `https://api.github.com/repos/${REPO}/branches/${BRANCH}`,
);
const sha = branch.commit.sha;
const raw = (path: string): string => `https://raw.githubusercontent.com/${REPO}/${sha}/${path}`;
/* Files come from raw.githubusercontent.com at the pinned commit, not jsDelivr: the repo
   is over jsDelivr's 50 MB limit for GitHub packages, so only files someone else had
   already pulled into its cache were served and the rest answered 403. Raw GitHub
   sends Access-Control-Allow-Origin: *, which is all FontFace needs. */
const fileBase = raw("fonts/resources/");

const site = await getJson<Record<string, SiteFont>>(raw("fonts.json"));
const stylesheet = await (await fetch(raw("fonts/stylesheet.css"))).text();

interface Face {
  weight: number;
  style: "normal" | "italic";
  /** Relative to fileBase. */
  file: string;
}

const facesById = new Map<string, Face[]>();
for (const rule of stylesheet.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
  const body = rule[1];
  const family = /font-family:\s*"([^"]+)"/.exec(body)?.[1];
  const weightRaw = /font-weight:\s*([^;]+);/.exec(body)?.[1].trim() ?? "normal";
  const styleRaw = /font-style:\s*([^;]+);/.exec(body)?.[1].trim() ?? "normal";
  const src = /url\("\.\/resources\/([^"]+)"\)/.exec(body)?.[1];
  if (!family || !src) continue;
  const weight = weightRaw === "bold" ? 700 : weightRaw === "normal" ? 400 : Number(weightRaw);
  if (!Number.isFinite(weight)) continue;
  const list = facesById.get(family) ?? [];
  list.push({
    weight,
    style: styleRaw === "italic" || styleRaw === "oblique" ? "italic" : "normal",
    file: src,
  });
  facesById.set(family, list);
}

/* ---------- What the other sources already carry ---------- */

interface FontsourceItem {
  id: string;
  family: string;
  category: string;
  subsets: string[];
  defSubset?: string;
}
const fontsource = await getJson<FontsourceItem[]>("https://api.fontsource.org/v1/fonts");
const elsewhere = new Set<string>([
  ...fontsource.map((f) => matchName(f.family)),
  ...(rawCodeFonts as Array<{ name: string }>).map((f) => matchName(f.name)),
  ...(rawFontshare as Array<{ name: string }>).map((f) => matchName(f.name)),
]);

/* ---------- Output ---------- */

const ZERO: Record<string, string> = { slashed: "slashed", dotted: "dotted", empty: "plain" };
const tags: Record<string, Record<string, string | boolean>> = {};
const fonts: Array<Record<string, unknown>> = [];
const widths: Record<string, number> = {};
const toMeasure: Array<{ key: string; url: string }> = [];

for (const [id, font] of Object.entries(site)) {
  const key = matchName(font.name);
  const tag: Record<string, string | boolean> = {};
  if (font.style === "sans" || font.style === "serif") tag.style = font.style;
  if (font.zerostyle && ZERO[font.zerostyle]) tag.zero = ZERO[font.zerostyle];
  if (font.rendering === "vector" || font.rendering === "bitmap") tag.rendering = font.rendering;
  if (typeof font.ligatures === "boolean") tag.ligatures = font.ligatures;
  tags[key] = tag;

  const faces = (facesById.get(id) ?? []).toSorted(
    (a, b) => a.weight - b.weight || a.style.localeCompare(b.style),
  );
  const regular = faces.find((f) => f.weight === 400 && f.style === "normal") ?? faces[0];
  if (regular) toMeasure.push({ key, url: fileBase + regular.file });
  // No files (MonoLisa is commercial) or already in a better-hosted source.
  if (faces.length === 0 || elsewhere.has(key)) continue;
  const description = (font.description ?? "").replace(/\s+/g, " ").trim();
  fonts.push({
    id,
    name: font.name,
    author: font.author,
    year: font.year,
    added: font.added,
    license: font.license,
    description:
      description.length > DESCRIPTION_MAX
        ? `${description.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…`
        : description,
    website: font.website,
    faces,
  });
}

// Monospace families from the other sources that the site does not list.
for (const item of fontsource) {
  if (item.category !== "monospace") continue;
  const key = matchName(item.family);
  if (toMeasure.some((m) => m.key === key)) continue;
  const subset = item.subsets.includes("latin") ? "latin" : (item.defSubset ?? item.subsets[0]);
  toMeasure.push({
    key,
    url: `https://cdn.jsdelivr.net/fontsource/fonts/${item.id}@latest/${subset}-400-normal.woff2`,
  });
}

let failed = 0;
await inBatches(toMeasure, 12, async ({ key, url }) => {
  const advance = await measure(url);
  if (advance === null) failed += 1;
  else widths[key] = advance;
});

const sortedWidths = Object.fromEntries(
  Object.entries(widths).toSorted(([a], [b]) => a.localeCompare(b)),
);
writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      repo: REPO,
      sha,
      fileBase,
      fonts: fonts.toSorted((a, b) => String(a.name).localeCompare(String(b.name))),
      tags,
      widths: sortedWidths,
    },
    null,
    1,
  )}\n`,
);
process.stdout.write(
  `wrote ${fonts.length} families (${Object.keys(site).length - fonts.length} left to other sources or without files), ` +
    `${Object.keys(tags).length} tag sets, ${Object.keys(widths).length} widths (${failed} unmeasured) to ${OUT.pathname}\n`,
);
