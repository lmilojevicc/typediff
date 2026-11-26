import { describe, expect, test } from "bun:test";
import { pickClosestWeight, rewriteFontFamilyCss } from "./bunny";
import { DEFAULT_OPENTYPE_STATE, DEFAULT_SCALE_SLOTS } from "./defaults";
import { formatSourceLabel, getCommercialBadge } from "./fontLoader";
import { getFontshareCatalog } from "./fontshare";
import { classifyLicense } from "./fontsource";
import { buildOpenTypePresentation, parseSfntMetadata } from "./opentype";

function buildSyntheticSfnt(): ArrayBuffer {
  // Minimal SFNT with 3 tables: GSUB, OS/2, name
  // Header: 12 bytes, 3 table records: 48 bytes => tables start at offset 60
  const encoder = new TextEncoder();
  const familyBytes = encoder.encode("TestMono");

  // GSUB table: version (4), scriptListOffset (2), featureListOffset (2), lookupListOffset (2)
  // FeatureList at offset 10: featureCount=2 (2 bytes), then 2 records * 6 bytes = 12 bytes => total 24 bytes
  const gsubLen = 24;
  const os2Len = 64;
  // name table: format(2), count(2), stringOffset(2), 1 record(12) = 18 bytes + familyBytes.length
  const nameLen = 18 + familyBytes.length;

  const fvarLen = 36;
  const gsubOffset = 76;
  const os2Offset = gsubOffset + gsubLen;
  const nameOffset = os2Offset + os2Len;
  const fvarOffset = nameOffset + nameLen;
  const totalLen = fvarOffset + fvarLen;

  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  const writeTag = (off: number, tag: string) => {
    for (let i = 0; i < 4; i++) view.setUint8(off + i, tag.charCodeAt(i));
  };

  // sfnt header (OTTO), 4 tables
  writeTag(0, "OTTO");
  view.setUint16(4, 4, false);

  // Table 1: GSUB
  writeTag(12, "GSUB");
  view.setUint32(12 + 8, gsubOffset, false);
  view.setUint32(12 + 12, gsubLen, false);

  // Table 2: OS/2
  writeTag(28, "OS/2");
  view.setUint32(28 + 8, os2Offset, false);
  view.setUint32(28 + 12, os2Len, false);

  // Table 3: name
  writeTag(44, "name");
  view.setUint32(44 + 8, nameOffset, false);
  view.setUint32(44 + 12, nameLen, false);

  // Table 4: fvar
  writeTag(60, "fvar");
  view.setUint32(60 + 8, fvarOffset, false);
  view.setUint32(60 + 12, fvarLen, false);

  // Populate GSUB FeatureList at relative offset 10
  view.setUint16(gsubOffset + 6, 10, false);
  view.setUint16(gsubOffset + 10, 2, false); // 2 features
  writeTag(gsubOffset + 12, "ss01");
  writeTag(gsubOffset + 18, "zero");

  // Populate OS/2 weight=600, fsSelection=OBLIQUE (0x0200)
  view.setUint16(os2Offset + 4, 600, false);
  view.setUint16(os2Offset + 62, 0x0200, false);

  // Populate name table (platform 1 ASCII)
  view.setUint16(nameOffset + 2, 1, false); // count = 1
  view.setUint16(nameOffset + 4, 18, false); // stringOffset
  view.setUint16(nameOffset + 6, 1, false); // platformId = 1 (Mac Roman)
  view.setUint16(nameOffset + 6 + 6, 16, false); // nameId = 16 (Preferred Family)
  view.setUint16(nameOffset + 6 + 8, familyBytes.length, false);
  view.setUint16(nameOffset + 6 + 10, 0, false); // string rel offset
  bytes.set(familyBytes, nameOffset + 18);

  // Populate fvar header (16 bytes) + 1 wght axis (20 bytes): 100..900
  view.setUint16(fvarOffset + 4, 16, false);
  view.setUint16(fvarOffset + 8, 1, false);
  view.setUint16(fvarOffset + 10, 20, false);
  writeTag(fvarOffset + 16, "wght");
  view.setInt32(fvarOffset + 20, 100 * 65536, false);
  view.setInt32(fvarOffset + 24, 400 * 65536, false);
  view.setInt32(fvarOffset + 28, 900 * 65536, false);

  return buf;
}

describe("buildOpenTypePresentation", () => {
  test("maps standard properties instead of raw feature tags when CSS properties exist", () => {
    const res = buildOpenTypePresentation({
      ...DEFAULT_OPENTYPE_STATE,
      tnum: true,
      zero: true,
      smcp: true,
      stylisticSets: ["ss01", "ss04"],
    });
    expect(res.style.fontVariantNumeric).toBe("tabular-nums slashed-zero");
    expect(res.style.fontVariantCaps).toBe("small-caps");
    expect(res.style.fontFeatureSettings).toBe('"ss01" 1, "ss04" 1');
    expect(res.cssLines).toEqual([
      "font-variant-numeric: tabular-nums slashed-zero;",
      "font-variant-caps: small-caps;",
      'font-feature-settings: "ss01" 1, "ss04" 1;',
    ]);
  });
});

describe("parseSfntMetadata", () => {
  test("extracts family name, weight, oblique italic flag, fvar range, and GSUB tags from SFNT", () => {
    const parsed = parseSfntMetadata(buildSyntheticSfnt());
    expect(parsed.familyName).toBe("TestMono");
    expect(parsed.weight).toBe(600);
    expect(parsed.italic).toBe(true);
    expect(parsed.weightRange).toEqual([100, 900]);
    expect(parsed.features).toEqual(["ss01", "zero"]);
  });
});

describe("CSS namespacing & license classification", () => {
  test("rewrites @font-face family names to isolated provider namespace", () => {
    const css =
      "@font-face { font-family: 'JetBrains Mono'; src: url(x.woff2); }";
    expect(rewriteFontFamilyCss(css, "typediff-gf-jetbrains-mono")).toBe(
      "@font-face { font-family: 'typediff-gf-jetbrains-mono'; src: url(x.woff2); }",
    );
  });

  test("classifies open-source vs non-commercial licenses without false substring matches", () => {
    expect(classifyLicense("OFL-1.1")).toBe("commercial");
    expect(classifyLicense("MIT")).toBe("commercial");
    expect(classifyLicense("Limited Personal Use")).toBe("verify");
    expect(classifyLicense("CC BY-NC 4.0")).toBe("non-commercial");
    expect(classifyLicense("Non-Commercial Only")).toBe("non-commercial");
  });
});

describe("pickClosestWeight", () => {
  test("picks nearest available weight", () => {
    expect(pickClosestWeight([300, 500, 700], 600)).toBe(500);
    expect(pickClosestWeight([400, 700], 800)).toBe(700);
  });
});

describe("default scale order", () => {
  test("places H1, H2, H3, Body Paragraph, then Weight Ramp", () => {
    expect(DEFAULT_SCALE_SLOTS.map((s) => s.id)).toEqual([
      "h1",
      "h2",
      "h3",
      "body",
      "ramp",
    ]);
  });
});

describe("fontshare catalog & source labels", () => {
  test("normalizes bundled Fontshare fonts with OpenType feature tags", () => {
    const fonts = getFontshareCatalog();
    expect(fonts.length).toBe(100);
    const satoshi = fonts.find((f) => f.slug === "satoshi");
    expect(satoshi?.familyName).toBe("Satoshi");
    expect(satoshi?.category).toBe("sans-serif");
    expect(satoshi?.detectedFeatures).toContain("ss01");
    expect(satoshi ? formatSourceLabel(satoshi) : "").toBe("Fontshare");
    expect(satoshi ? getCommercialBadge(satoshi).label : "").toBe(
      "Commercial OK",
    );
    expect(
      getCommercialBadge({
        id: "local:file:custom",
        slug: "local-custom",
        familyName: "Custom",
        cssFamily: "local-custom",
        category: "sans-serif",
        source: "local",
        weights: [400],
        styles: ["normal"],
        isVariable: false,
      }).label,
    ).toBe("Check License");
  });
});
