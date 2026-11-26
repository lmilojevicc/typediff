import { describe, expect, test } from "bun:test";
import { pickClosestWeight, rewriteFontFamilyCss } from "./bunny";
import { DEFAULT_OPENTYPE_STATE, DEFAULT_SCALE_SLOTS } from "./defaults";
import { formatSourceLabel, getCommercialBadge } from "./fontLoader";
import { getFontshareCatalog } from "./fontshare";
import {
  countStyleOptions,
  hasItalicStyle,
  matchesStyleFilters,
  weightBucket,
} from "./filters";
import { normalizationScale, percentDelta } from "./metrics";
import { splitWords } from "./reflow";
import { decodeShareState, encodeShareState } from "./urlState";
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

describe("shareable URL state", () => {
  test("round-trips a comparison and drops local font ids", () => {
    const encoded = encodeShareState({
      view: "compare",
      mode: "rows",
      fonts: ["google:inter", "fontshare:satoshi", "local:file:brand-1a2b"],
      size: 32,
      weight: 600,
      tracking: -0.01,
      italic: true,
      norm: "x",
      sample: "Handgloves 123",
    });

    const decoded = decodeShareState(`#${encoded}`);
    expect(decoded?.view).toBe("compare");
    expect(decoded?.mode).toBe("rows");
    expect(decoded?.fonts).toEqual(["google:inter", "fontshare:satoshi"]);
    expect(decoded?.size).toBe(32);
    expect(decoded?.weight).toBe(600);
    expect(decoded?.tracking).toBe(-0.01);
    expect(decoded?.italic).toBe(true);
    expect(decoded?.norm).toBe("x");
    expect(decoded?.sample).toBe("Handgloves 123");
  });

  test("rejects an unknown version and clamps hostile values", () => {
    expect(decodeShareState("#v2=1&f=google:inter")).toBeNull();

    const decoded = decodeShareState(
      "#v1=1&m=explode&s=9999&w=-5&f=../../etc/passwd,google:inter&n=nope",
    );
    expect(decoded?.mode).toBeUndefined();
    expect(decoded?.norm).toBeUndefined();
    expect(decoded?.size).toBe(160);
    expect(decoded?.weight).toBe(100);
    expect(decoded?.fonts).toEqual(["google:inter"]);
  });

  test("drops a mode that no longer exists instead of guessing", () => {
    expect(decodeShareState("#v1=1&m=glyphs")?.mode).toBeUndefined();
    expect(decodeShareState("#v1=1&m=scale")?.mode).toBe("scale");
  });

  test("caps the font list so a hand-edited hash cannot blow up the workspace", () => {
    const many = Array.from({ length: 40 }, (_, i) => `google:font-${i}`).join(
      ",",
    );
    const decoded = decodeShareState(`#v1=1&f=${many}`);
    expect(decoded?.fonts?.length).toBe(12);
  });
});

describe("metric math", () => {
  const base = {
    xHeight: 0.5,
    capHeight: 0.7,
    ascender: 0.75,
    descender: 0.2,
    lineAscent: 0.8,
    lineDescent: 0.2,
    advanceN: 0.55,
    advanceSpace: 0.25,
    avgWidth: 0.5,
  };

  test("keeps equal font size unless a parity mode is chosen", () => {
    expect(
      normalizationScale({ reference: base, current: base, mode: "none" }),
    ).toBe(1);
  });

  test("scales a smaller x-height face up to the reference", () => {
    const smaller = { ...base, xHeight: 0.4 };
    const scale = normalizationScale({
      reference: base,
      current: smaller,
      mode: "x",
    });
    expect(scale).toBeCloseTo(1.25, 5);
  });

  test("falls back to 1 rather than returning NaN or an absurd scale", () => {
    const broken = { ...base, capHeight: 0 };
    expect(
      normalizationScale({ reference: base, current: broken, mode: "cap" }),
    ).toBe(1);
    const tiny = { ...base, xHeight: 0.01 };
    expect(
      normalizationScale({ reference: base, current: tiny, mode: "x" }),
    ).toBe(3);
  });

  test("reports signed percentage delta", () => {
    expect(percentDelta(0.5, 0.55)).toBeCloseTo(10, 5);
    expect(percentDelta(0.5, 0.45)).toBeCloseTo(-10, 5);
    expect(percentDelta(0, 0.4)).toBe(0);
  });
});

describe("reflow splitting", () => {
  test("splits on runs of whitespace and keeps order", () => {
    expect(splitWords("  one   two\tthree\nfour ")).toEqual([
      "one",
      "two",
      "three",
      "four",
    ]);
    expect(splitWords("   ")).toEqual([]);
  });
});

describe("style filters", () => {
  const base = {
    id: "google:x",
    slug: "x",
    familyName: "X",
    cssFamily: "typediff-gf-x",
    category: "sans-serif" as const,
    source: "google" as const,
    weights: [400],
    styles: ["normal"],
    isVariable: false,
  };

  test("separates single weight, multi weight and variable faces", () => {
    expect(weightBucket(base)).toBe("single");
    expect(weightBucket({ ...base, weights: [300, 400, 700] })).toBe(
      "multiple",
    );
    // a variable file exposes one instance per axis position, not a static family
    expect(weightBucket({ ...base, isVariable: true, weights: [400] })).toBe(
      "variable",
    );
  });

  test("treats oblique as italic, since both move the same toggle", () => {
    expect(hasItalicStyle(base)).toBe(false);
    expect(hasItalicStyle({ ...base, styles: ["normal", "oblique"] })).toBe(
      true,
    );
    expect(hasItalicStyle({ ...base, styles: ["normal", "italic"] })).toBe(
      true,
    );
  });

  test("matches weight and italic filters independently", () => {
    const multiItalic = {
      ...base,
      weights: [400, 700],
      styles: ["normal", "italic"],
    };
    expect(matchesStyleFilters(multiItalic, "all", "all")).toBe(true);
    expect(matchesStyleFilters(multiItalic, "multiple", "has")).toBe(true);
    expect(matchesStyleFilters(multiItalic, "single", "all")).toBe(false);
    expect(matchesStyleFilters(multiItalic, "all", "none")).toBe(false);
    expect(matchesStyleFilters(base, "all", "none")).toBe(true);
  });

  test("counts each bucket and both italic states", () => {
    const counts = countStyleOptions([
      base,
      { ...base, id: "b", weights: [300, 700] },
      { ...base, id: "c", isVariable: true },
      { ...base, id: "d", styles: ["italic"] },
    ]);
    expect(counts).toEqual({
      single: 2,
      multiple: 1,
      variable: 1,
      hasItalic: 1,
      noItalic: 3,
    });
  });
});
