import type { StoredFontFile, StoredSystemFont } from "./localFontStore";

/**
 * A typediff backup: favourites, local fonts and preferences as one JSON file.
 *
 * - Favourites keep the source that was starred, plus the family name, so a favourite
 *   whose source is gone can fall back to the same family from another source.
 * - Installed fonts (Local Font Access) are kept by name only, as in this browser's own
 *   storage. Importing never asks for font access: they come back disconnected, with
 *   the sidebar's Reconnect, so the prompt only appears when the operator asks for it.
 * - Uploaded files are names only unless the export was asked to include them; a
 *   re-upload of the same family gets the same id, so its favourite reconnects.
 * - Settings are the raw values of an allowlist of this app's own storage keys. Each
 *   reader already validates its key, so a hand-edited value falls back to a default.
 */

const BACKUP_VERSION = 1;

/** Preferences a backup carries. Comparison state and caches are left out. */
export const SETTINGS_KEYS = [
  "typediff:theme",
  "typediff:sample-text-v2",
  "typediff:specimen-v2",
  "typediff:scale-slots-v2",
  "typediff:scale-layout-v1",
  "typediff:code-v1",
  "typediff:group-languages-v1",
  "typediff:table-columns-v1",
] as const;

interface BackupFavorite {
  id: string;
  family: string;
}

interface BackupUploadedFile {
  fileName: string;
  /** Base64 of the file; absent when the export left the files out. */
  data?: string;
}

type BackupLocalFont =
  | { id: string; family: string; origin: "file"; files: BackupUploadedFile[] }
  | { id: string; family: string; origin: "system"; postscriptNames: string[] };

export interface Backup {
  app: "typediff";
  kind: "backup";
  version: number;
  exportedAt: string;
  favorites: BackupFavorite[];
  localFonts: BackupLocalFont[];
  settings: Record<string, string>;
}

/* Limits: a backup is read whole into memory, and every string ends up in storage. */
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
const MAX_FAVORITES = 5000;
const MAX_LOCAL_FONTS = 2000;
const MAX_FILES_PER_FONT = 200;
const MAX_NAME = 200;
const MAX_SETTING = 256 * 1024;
const FONT_ID = /^(google|fontshare|fontsource|programmingfonts|codefonts|collletttivo|openfoundry|system|local):[^\s]{1,200}$/;
const LOCAL_FILE_ID = /^local:file:[a-z0-9-]{1,200}$/;
const LOCAL_SYSTEM_ID = /^local:sys:[a-z0-9-]{1,200}$/;
const FONT_FILE = /\.(ttf|otf|woff2?)$/i;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/* ------------------------------------ Export ------------------------------------ */

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export interface BackupSource {
  favorites: BackupFavorite[];
  uploads: Array<{ id: string; family: string }>;
  installed: StoredSystemFont[];
  /** The stored upload files, read only when they are to be included. */
  files: StoredFontFile[];
  includeFiles: boolean;
  storage: Pick<Storage, "getItem">;
  now?: Date;
}

export function buildBackup(source: BackupSource): Backup {
  const settings: Record<string, string> = {};
  for (const key of SETTINGS_KEYS) {
    const value = source.storage.getItem(key);
    if (value !== null) settings[key] = value;
  }
  const filesById = new Map<string, StoredFontFile[]>();
  for (const file of source.files) {
    const list = filesById.get(file.fontId) ?? [];
    list.push(file);
    filesById.set(file.fontId, list);
  }
  const localFonts: BackupLocalFont[] = [
    ...source.uploads.map((font): BackupLocalFont => ({
      id: font.id,
      family: font.family,
      origin: "file",
      files: (filesById.get(font.id) ?? []).map((file) =>
        source.includeFiles
          ? { fileName: file.fileName, data: toBase64(file.data) }
          : { fileName: file.fileName },
      ),
    })),
    ...source.installed.map((record): BackupLocalFont => ({
      id: record.fontId,
      family: record.familyName,
      origin: "system",
      postscriptNames: record.postscriptNames,
    })),
  ];
  return {
    app: "typediff",
    kind: "backup",
    version: BACKUP_VERSION,
    exportedAt: (source.now ?? new Date()).toISOString(),
    favorites: source.favorites,
    localFonts,
    settings,
  };
}

export function backupFileName(now = new Date()): string {
  return `typediff-backup-${now.toISOString().slice(0, 10)}.json`;
}

/** What the uploads add to a backup when included, base64 counted. */
export function includedFilesBytes(files: StoredFontFile[]): number {
  return files.reduce((sum, file) => sum + Math.ceil(file.data.byteLength / 3) * 4, 0);
}

/* ------------------------------------ Import ------------------------------------ */

export class BackupError extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const cleanName = (value: unknown): string | null =>
  typeof value === "string" && value.trim() && value.length <= MAX_NAME
    ? value.trim()
    : null;

function readFavorites(raw: unknown): BackupFavorite[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: BackupFavorite[] = [];
  for (const item of raw.slice(0, MAX_FAVORITES)) {
    if (!isRecord(item) || typeof item.id !== "string" || !FONT_ID.test(item.id)) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push({ id: item.id, family: cleanName(item.family) ?? item.id.split(":").pop() ?? item.id });
  }
  return out;
}

function readFiles(raw: unknown): BackupUploadedFile[] {
  if (!Array.isArray(raw)) return [];
  const out: BackupUploadedFile[] = [];
  for (const item of raw.slice(0, MAX_FILES_PER_FONT)) {
    if (!isRecord(item)) continue;
    // A name, not a path: only the last segment is kept.
    const fileName = cleanName(item.fileName)?.split(/[\\/]/).pop();
    if (!fileName || !FONT_FILE.test(fileName)) continue;
    const data =
      typeof item.data === "string" && item.data.length > 0 && BASE64.test(item.data)
        ? item.data
        : undefined;
    out.push(data ? { fileName, data } : { fileName });
  }
  return out;
}

function readLocalFonts(raw: unknown): BackupLocalFont[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: BackupLocalFont[] = [];
  for (const item of raw.slice(0, MAX_LOCAL_FONTS)) {
    if (!isRecord(item) || typeof item.id !== "string" || seen.has(item.id)) continue;
    const family = cleanName(item.family);
    if (!family) continue;
    if (item.origin === "file" && LOCAL_FILE_ID.test(item.id)) {
      seen.add(item.id);
      out.push({ id: item.id, family, origin: "file", files: readFiles(item.files) });
    } else if (item.origin === "system" && LOCAL_SYSTEM_ID.test(item.id)) {
      seen.add(item.id);
      const names = Array.isArray(item.postscriptNames)
        ? item.postscriptNames
            .filter((n): n is string => typeof n === "string" && n.length <= MAX_NAME)
            .slice(0, MAX_FILES_PER_FONT)
        : [];
      out.push({ id: item.id, family, origin: "system", postscriptNames: names });
    }
  }
  return out;
}

function readSettings(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {};
  const out: Record<string, string> = {};
  for (const key of SETTINGS_KEYS) {
    const value = raw[key];
    if (typeof value === "string" && value.length <= MAX_SETTING) out[key] = value;
  }
  return out;
}

/** Reads a backup file's text; throws BackupError with a sentence for the operator. */
export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError("That file isn’t valid JSON.");
  }
  if (!isRecord(raw) || raw.app !== "typediff" || raw.kind !== "backup") {
    throw new BackupError("That file isn’t a Typediff backup.");
  }
  if (typeof raw.version !== "number" || raw.version > BACKUP_VERSION) {
    throw new BackupError(
      "That backup was made by a newer Typediff. Reload the page to get the latest version, then try again.",
    );
  }
  return {
    app: "typediff",
    kind: "backup",
    version: raw.version,
    exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt.slice(0, 40) : "",
    favorites: readFavorites(raw.favorites),
    localFonts: readLocalFonts(raw.localFonts),
    settings: readSettings(raw.settings),
  };
}

export type ImportMode = "merge" | "replace";

export interface ImportPlan {
  favorites: string[];
  /** Favourite id → family name, for the fallback once the catalogs have loaded. */
  favoriteNames: Record<string, string>;
  addedFavorites: number;
  /** Families the browser already had starred, kept as they were. */
  keptFavorites: number;
  settings: Record<string, string> | null;
  installed: StoredSystemFont[];
  files: StoredFontFile[];
  /** Uploaded families whose files the backup does not carry. */
  needsUpload: string[];
}

export interface ImportContext {
  favorites: string[];
  /** The family key of a font id the catalogs know; undefined for unknown ids. */
  familyKeyOf: (id: string) => string | undefined;
  /** Normalised family name, the key of a hosted family. */
  keyOfName: (name: string) => string;
  /** Installed and uploaded fonts already in this browser. */
  localIds: ReadonlySet<string>;
  now?: number;
}

function fromBase64(data: string): ArrayBuffer | null {
  try {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  } catch {
    return null;
  }
}

/**
 * What an import changes. Merge keeps every family already starred (one star per
 * family, the source it was starred on) and adds the rest; Replace makes favourites
 * exactly the backup's. Settings are taken only when asked for. Neither deletes a font
 * kept in this browser: local fonts are only ever added.
 */
export function planImport(
  backup: Backup,
  mode: ImportMode,
  withSettings: boolean,
  context: ImportContext,
): ImportPlan {
  const keyOf = (fav: BackupFavorite): string =>
    context.familyKeyOf(fav.id) ?? (fav.id.startsWith("local:") || fav.id.startsWith("system:")
      ? fav.id
      : context.keyOfName(fav.family));

  const base = mode === "merge" ? context.favorites : [];
  const starred = new Set(base.map((id) => context.familyKeyOf(id) ?? id));
  const favorites = [...base];
  const favoriteNames: Record<string, string> = {};
  let addedFavorites = 0;
  let keptFavorites = 0;
  for (const fav of backup.favorites) {
    const key = keyOf(fav);
    if (starred.has(key)) {
      if (mode === "merge") keptFavorites += 1;
      continue;
    }
    starred.add(key);
    favorites.push(fav.id);
    favoriteNames[fav.id] = fav.family;
    addedFavorites += 1;
  }

  const installed: StoredSystemFont[] = [];
  const files: StoredFontFile[] = [];
  const needsUpload: string[] = [];
  const now = context.now ?? Date.now();
  for (const font of backup.localFonts) {
    if (context.localIds.has(font.id)) continue;
    if (font.origin === "system") {
      installed.push({ fontId: font.id, familyName: font.family, postscriptNames: font.postscriptNames });
      continue;
    }
    const decoded = font.files
      .map((file) => ({ file, data: file.data ? fromBase64(file.data) : null }))
      .filter((entry): entry is { file: BackupUploadedFile; data: ArrayBuffer } => entry.data !== null);
    if (decoded.length === 0) {
      needsUpload.push(font.family);
      continue;
    }
    for (const { file, data } of decoded) {
      files.push({
        key: `${font.id}|${file.fileName}|${data.byteLength}`,
        fontId: font.id,
        fileName: file.fileName,
        data,
        addedAt: now + files.length,
      });
    }
  }

  return {
    favorites,
    favoriteNames,
    addedFavorites,
    keptFavorites,
    settings: withSettings ? backup.settings : null,
    installed,
    files,
    needsUpload,
  };
}
