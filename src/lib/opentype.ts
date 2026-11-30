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
