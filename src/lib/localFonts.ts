import type { FontCategory, FontEntry } from "../types";
import {
  readStoredFontFiles,
  readStoredSystemFonts,
  type StoredFontFile,
  type StoredSystemFont,
} from "./localFontStore";
import { parseSfntMetadata } from "./opentype";

const FONT_EXT_RE = /\.(ttf|otf|woff2?)$/i;
const STANDARD_WEIGHT_STEPS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

interface SystemFontData {
  family: string;
  fullName: string;
  postscriptName: string;
  style: string;
  blob: () => Promise<Blob>;
}

declare global {
  interface Window {
    queryLocalFonts?: () => Promise<SystemFontData[]>;
  }
}

const systemFontBlobs = new Map<string, () => Promise<Blob>>();
/** The faces added to the document, by font id and then by file, so they can go again. */
const registeredFaces = new Map<string, Map<string, FontFace>>();

function registerFace(fontId: string, key: string, face: FontFace): void {
  let faces = registeredFaces.get(fontId);
  if (!faces) {
    faces = new Map();
    registeredFaces.set(fontId, faces);
  }
  const previous = faces.get(key);
  if (previous) document.fonts.delete(previous);
  faces.set(key, face);
  document.fonts.add(face);
}

/**
 * Forgets a local font's faces now and returns the step that takes them out of the
 * document, so the caller can let the font's exit play in its own face first.
 */
export function releaseLocalFont(fontId: string): () => void {
  const faces = Array.from(registeredFaces.get(fontId)?.values() ?? []);
  registeredFaces.delete(fontId);
  systemFontBlobs.delete(fontId);
  return () => {
    for (const face of faces) document.fonts.delete(face);
  };
}

function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function makeFamilySlug(familyName: string): string {
  const ascii = familyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${ascii || "font"}-${hashString(familyName)}`;
}

function normalizeStyleTokens(name: string): string {
  return name
    .replace(FONT_EXT_RE, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase();
}

function inferWeightFromStyle(name: string): number {
  const tokens = normalizeStyleTokens(name);
  if (/\b(thin|hairline)\b/.test(tokens)) return 100;
  if (/\b(extralight|extra light|ultralight|ultra light)\b/.test(tokens)) {
    return 200;
  }
  if (/\blight\b/.test(tokens)) return 300;
  if (/\bmedium\b/.test(tokens)) return 500;
  if (/\b(semibold|semi bold|demibold|demi bold)\b/.test(tokens)) return 600;
  if (/\b(extrabold|extra bold|ultrabold|ultra bold)\b/.test(tokens))
    return 800;
  if (/\b(black|heavy)\b/.test(tokens)) return 900;
  if (/\bbold\b/.test(tokens)) return 700;
  return 400;
}

function inferItalicFromStyle(name: string): boolean {
  const tokens = normalizeStyleTokens(name);
  return /\b(italic|oblique)\b/.test(tokens);
}

function inferCategoryFromName(name: string): FontCategory | "unknown" {
  const lower = name.toLowerCase();
  if (/\b(mono|code|console|terminal|courier)\b/.test(lower)) {
    return "monospace";
  }
  if (
    /\b(sans|grotesk|grotesque|gothic|inter|helvetica|arial|roboto|geist)\b/.test(
      lower,
    )
  ) {
    return "sans-serif";
  }
  if (
    /\b(serif|garamond|times|georgia|baskerville|caslon|palatino|plex serif)\b/.test(
      lower,
    )
  ) {
    return "serif";
  }
  if (/\b(script|hand|brush|cursive|calligraph)\b/.test(lower)) {
    return "handwriting";
  }
  if (/\b(display|poster|headline|black|condensed)\b/.test(lower)) {
    return "display";
  }
  return "unknown";
}

function cleanFamilyFromFilename(filename: string): string {
  const base = filename.replace(FONT_EXT_RE, "");
  return (
    base
      .replace(
        /[-_](thin|hairline|extralight|ultralight|light|regular|normal|book|medium|semibold|demibold|bold|extrabold|ultrabold|black|heavy|italic|oblique|variable|vf)+/gi,
        "",
      )
      .replace(/[-_]+/g, " ")
      .trim() || base
  );
}

async function unwrapWoffIfNeeded(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  if (buffer.byteLength < 44) return buffer;
  const view = new DataView(buffer);
  const sig = view.getUint32(0, false);
  if (sig !== 0x774f4646 || typeof DecompressionStream === "undefined") {
    return buffer;
  }

  const flavor = view.getUint32(4, false);
  const numTables = view.getUint16(12, false);
  if (44 + numTables * 20 > buffer.byteLength) return buffer;

  // Each table inflates on its own stream, all at once; the order is kept by the array.
  const pending: Array<Promise<{ tag: number; bytes: Uint8Array }>> = [];
  for (let i = 0; i < numTables; i++) {
    const rec = 44 + i * 20;
    const tag = view.getUint32(rec, false);
    const offset = view.getUint32(rec + 4, false);
    const compLen = view.getUint32(rec + 8, false);
    const origLen = view.getUint32(rec + 12, false);
    if (offset + compLen > buffer.byteLength) return buffer;
    const rawSlice = new Uint8Array(buffer, offset, compLen);
    if (compLen === origLen) {
      pending.push(Promise.resolve({ tag, bytes: rawSlice }));
    } else {
      const stream = new Blob([rawSlice])
        .stream()
        .pipeThrough(new DecompressionStream("deflate"));
      pending.push(
        new Response(stream)
          .arrayBuffer()
          .then((inflated) => ({ tag, bytes: new Uint8Array(inflated) })),
      );
    }
  }
  const tables = await Promise.all(pending);

  const headerSize = 12 + numTables * 16;
  let totalSize = headerSize;
  for (const t of tables) {
    totalSize += (t.bytes.byteLength + 3) & ~3;
  }
  const out = new ArrayBuffer(totalSize);
  const outView = new DataView(out);
  const outBytes = new Uint8Array(out);
  outView.setUint32(0, flavor, false);
  outView.setUint16(4, numTables, false);

  let writeOffset = headerSize;
  for (let i = 0; i < tables.length; i++) {
    const t = tables[i];
    const rec = 12 + i * 16;
    outView.setUint32(rec, t.tag, false);
    outView.setUint32(rec + 8, writeOffset, false);
    outView.setUint32(rec + 12, t.bytes.byteLength, false);
    outBytes.set(t.bytes, writeOffset);
    writeOffset += (t.bytes.byteLength + 3) & ~3;
  }
  return out;
}

export function isLocalFontAccessSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.queryLocalFonts === "function"
  );
}

export async function collectDroppedFontFiles(
  dataTransfer: DataTransfer,
): Promise<File[]> {
  const files: File[] = [];
  const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];

  const readEntry = (entry: FileSystemEntry): Promise<void> =>
    new Promise((resolve) => {
      if (entry.isFile) {
        (entry as FileSystemFileEntry).file(
          (file) => {
            if (FONT_EXT_RE.test(file.name)) files.push(file);
            resolve();
          },
          () => resolve(),
        );
      } else if (entry.isDirectory) {
        const reader = (entry as FileSystemDirectoryEntry).createReader();
        const readBatch = () => {
          reader.readEntries(
            async (entries) => {
              if (entries.length === 0) {
                resolve();
                return;
              }
              await Promise.all(entries.map(readEntry));
              readBatch();
            },
            () => resolve(),
          );
        };
        readBatch();
      } else {
        resolve();
      }
    });

  const entries = items
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => Boolean(entry));

  if (entries.length > 0) {
    await Promise.all(entries.map(readEntry));
    return files;
  }

  return Array.from(dataTransfer.files).filter((file) =>
    FONT_EXT_RE.test(file.name),
  );
}

export async function ingestLocalFontFiles(
  rawFiles: FileList | File[],
): Promise<{
  entries: FontEntry[];
  failed: string[];
  /** What to keep so these fonts can be loaded again after a reload. */
  files: StoredFontFile[];
}> {
  const files = Array.from(rawFiles).filter((f) => FONT_EXT_RE.test(f.name));
  const grouped = new Map<
    string,
    {
      familyName: string;
      cssFamily: string;
      weights: Set<number>;
      styles: Set<string>;
      features: Set<string>;
      isVariable: boolean;
    }
  >();
  const failed: string[] = [];
  const stored: StoredFontFile[] = [];

  // One file at a time: a folder of fonts read at once holds every buffer in memory.
  for (const file of files) {
    try {
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      const buffer = await file.arrayBuffer();
      const sfntBuffer = await unwrapWoffIfNeeded(buffer);
      const sfnt = parseSfntMetadata(sfntBuffer);
      const rawFamily = sfnt.familyName?.trim();
      const validFamily =
        rawFamily &&
        !["false", "null", "undefined"].includes(rawFamily.toLowerCase())
          ? rawFamily
          : undefined;
      const familyName = validFamily || cleanFamilyFromFilename(file.name);
      const fallbackWeight = sfnt.weight ?? inferWeightFromStyle(file.name);
      const italic = sfnt.italic ?? inferItalicFromStyle(file.name);
      const style = italic ? "italic" : "normal";
      const slug = makeFamilySlug(familyName);
      const cssFamily = `typediff-local-${slug}`;

      const weightDescriptor = sfnt.weightRange
        ? `${sfnt.weightRange[0]} ${sfnt.weightRange[1]}`
        : String(fallbackWeight);

      const face = new FontFace(cssFamily, buffer, {
        weight: weightDescriptor,
        style,
      });
      await face.load();
      const fontId = `local:file:${slug}`;
      const key = `${fontId}|${file.name}|${buffer.byteLength}`;
      registerFace(fontId, key, face);
      stored.push({
        key,
        fontId,
        fileName: file.name,
        data: buffer,
        addedAt: Date.now() + stored.length,
      });

      let group = grouped.get(slug);
      if (!group) {
        group = {
          familyName,
          cssFamily,
          weights: new Set(),
          styles: new Set(),
          features: new Set(),
          isVariable: false,
        };
        grouped.set(slug, group);
      }
      if (sfnt.weightRange) {
        group.isVariable = true;
        const [minW, maxW] = sfnt.weightRange;
        for (const step of STANDARD_WEIGHT_STEPS) {
          if (step >= minW && step <= maxW) {
            group.weights.add(step);
          }
        }
        if (group.weights.size === 0) {
          group.weights.add(fallbackWeight);
        }
      } else {
        group.weights.add(fallbackWeight);
      }
      group.styles.add(style);
      for (const feat of sfnt.features) {
        group.features.add(feat);
      }
    } catch {
      failed.push(file.name);
    }
  }

  const entries: FontEntry[] = [];
  for (const [slug, group] of grouped.entries()) {
    entries.push({
      id: `local:file:${slug}`,
      slug: `local-${slug}`,
      familyName: group.familyName,
      cssFamily: group.cssFamily,
      category: inferCategoryFromName(group.familyName),
      source: "local",
      weights: Array.from(group.weights).sort((a, b) => a - b),
      styles: Array.from(group.styles),
      isVariable: group.isVariable,
      commercialStatus: "verify",
      detectedFeatures: Array.from(group.features).sort((a, b) =>
        a.localeCompare(b),
      ),
      // Every distinct file of the family, earlier uploads included.
      fileCount: registeredFaces.get(`local:file:${slug}`)?.size ?? 0,
      localOrigin: "file",
    });
  }

  return { entries, failed, files: stored };
}

/** `only` limits the scan to these font ids: reconnecting the ones imported before. */
export async function importSystemFonts(only?: Set<string>): Promise<{
  entries: FontEntry[];
  records: StoredSystemFont[];
}> {
  if (!window.queryLocalFonts) {
    throw new Error(
      "Local Font Access API is only available in Chromium browsers on localhost or HTTPS.",
    );
  }

  const systemFaces = await window.queryLocalFonts();
  const grouped = new Map<
    string,
    {
      familyName: string;
      cssFamily: string;
      weights: Set<number>;
      styles: Set<string>;
      postscriptNames: string[];
    }
  >();

  for (const fd of systemFaces) {
    const slug = makeFamilySlug(fd.family);
    if (only && !only.has(`local:sys:${slug}`)) continue;
    const cssFamily = `typediff-sys-${slug}`;
    const weight = inferWeightFromStyle(fd.style);
    const italic = inferItalicFromStyle(fd.style);
    const style = italic ? "italic" : "normal";

    const safePs = fd.postscriptName.replace(/["\\]/g, "\\$&");
    const face = new FontFace(cssFamily, `local("${safePs}")`, {
      weight: String(weight),
      style,
    });
    registerFace(`local:sys:${slug}`, fd.postscriptName, face);

    let group = grouped.get(slug);
    if (!group) {
      group = {
        familyName: fd.family,
        cssFamily,
        weights: new Set(),
        styles: new Set(),
        postscriptNames: [],
      };
      grouped.set(slug, group);
      systemFontBlobs.set(`local:sys:${slug}`, () => fd.blob());
    }
    group.weights.add(weight);
    group.styles.add(style);
    group.postscriptNames.push(fd.postscriptName);
  }

  const entries: FontEntry[] = [];
  for (const [slug, group] of grouped.entries()) {
    entries.push({
      id: `local:sys:${slug}`,
      slug: `sys-${slug}`,
      familyName: group.familyName,
      cssFamily: group.cssFamily,
      category: inferCategoryFromName(group.familyName),
      source: "local",
      weights: Array.from(group.weights).sort((a, b) => a - b),
      styles: Array.from(group.styles),
      isVariable: false,
      commercialStatus: "verify",
      fileCount: group.postscriptNames.length,
      localOrigin: "system",
    });
  }
  entries.sort((a, b) => a.familyName.localeCompare(b.familyName));
  const records = Array.from(grouped, ([slug, group]) => ({
    fontId: `local:sys:${slug}`,
    familyName: group.familyName,
    postscriptNames: group.postscriptNames,
  }));
  return { entries, records };
}

/** Whether the user's earlier consent still stands; querying it never prompts. */
async function mayQuerySystemFonts(): Promise<boolean> {
  if (!isLocalFontAccessSupported()) return false;
  try {
    const status = await navigator.permissions.query({
      name: "local-fonts" as PermissionName,
    });
    return status.state === "granted";
  } catch {
    return false;
  }
}

/**
 * Loads what earlier visits kept. System fonts come back only while permission is still
 * granted; otherwise `system` lists them for the user to reconnect. Throws when the
 * browser's storage cannot be read at all.
 */
export async function restoreLocalFonts(): Promise<{
  entries: FontEntry[];
  system: StoredSystemFont[];
  failed: string[];
}> {
  const [files, system] = await Promise.all([
    readStoredFontFiles(),
    readStoredSystemFonts(),
  ]);
  const fromFiles = await ingestLocalFontFiles(
    files.map((f) => new File([f.data], f.fileName)),
  );
  let entries = fromFiles.entries;
  if (system.length > 0 && (await mayQuerySystemFonts())) {
    try {
      const found = await importSystemFonts(new Set(system.map((f) => f.fontId)));
      entries = [...entries, ...found.entries];
    } catch {
      // Still listed as disconnected.
    }
  }
  return { entries, system, failed: fromFiles.failed };
}
