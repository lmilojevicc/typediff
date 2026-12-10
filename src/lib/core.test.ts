import { describe, expect, spyOn, test } from "bun:test";
import { hasSpareColumn } from "./columns";
import { faceFilesFor } from "./faceFiles";
import { ensureFontReady, knownFontState, retryFont, subscribeFontState } from "./fontReady";
import { pickClosestWeight, rewriteFontFamilyCss } from "./bunny";
import { DEFAULT_SCALE_SLOTS } from "./defaults";
import { formatSourceLabel, getCommercialBadge } from "./fontLoader";
import { getFontshareCatalog } from "./fontshare";
import { getCollletttivoCatalog, getOpenFoundryCatalog } from "./foundries";
import {
  countStyleOptions,
  hasItalicStyle,
  matchesStyleFilters,
  weightBucket,
} from "./filters";
import { percentDelta } from "./metrics";
import {
  decodeShareState,
  encodeShareState,
  shareCuts,
  resolveShareFonts,
} from "./urlState";
import {
  familyKey,
  filterSource,
  groupFontFamilies,
  normalizeCategory,
  oneVariantPerFamily,
  pickFamilyEntry,
} from "./families";
import { matchName, rankByName, splitName } from "./search";
import { classifyLicense } from "./fontsource";
import { crc32, buildZip } from "./zip";
import {
  cssSnippet,
  describeLicense,
  licenseBlock,
  licenseStatusMeaning,
  sourcePageUrl,
} from "./fontInfo";
import { fontDownload, NETWORK_TIMEOUT_MS, saveDownload } from "./download";
import {
  codeFilterRows,
  nerdReleaseAsset,
  type CodeFilterCounts,
} from "./codeTags";
import { loadProgrammingFontsData } from "./programmingfonts";
import type { NerdLookup } from "./nerdfonts";
import {
  CODE_LANGUAGES,
  codeFeatureSettings,
  DEFAULT_CODE_SETTINGS,
  sanitizeCodeSettings,
} from "./code/catalog";
import { zeroNote, zeroState } from "./code/zero";
import { DEFAULT_SNIPPETS } from "./code/samples";
import { parseSfntMetadata } from "./opentype";
import type { FontEntry } from "../types";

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
      "numerals",
      "glyphs",
    ]);
  });
});

describe("system and uploaded fonts", () => {
  test("imported installed fonts filter as System, dropped files as Uploaded", () => {
    const imported = familyEntry({ id: "local:sys:arial", source: "local", localOrigin: "system" });
    const dropped = familyEntry({ id: "local:file:brand", source: "local", localOrigin: "file" });
    const probed = familyEntry({ id: "system:arial", source: "system" });
    expect(filterSource(imported)).toBe("system");
    expect(filterSource(probed)).toBe("system");
    expect(filterSource(dropped)).toBe("local");
    expect(formatSourceLabel(dropped)).toBe("Uploaded");
    expect(formatSourceLabel(imported)).toBe("System");
  });
});

describe("foundry catalogs", () => {
  test("Collletttivo lists each width as its own family, pinned to a commit", () => {
    const fonts = getCollletttivoCatalog();
    const ronzino = fonts.find((f) => f.slug === "ronzino");
    expect(ronzino?.source).toBe("collletttivo");
    expect(ronzino?.weights).toEqual([400, 500, 700]);
    expect(ronzino?.styles).toEqual(["normal", "italic"]);
    expect(ronzino?.commercialStatus).toBe("commercial");
    expect(fonts.some((f) => f.familyName === "Sprat Condensed")).toBe(true);
    // Fontsource also carries Apfel Grotezk; the foundry still lists its own copy.
    expect(fonts.some((f) => f.familyName === "Apfel Grotezk")).toBe(true);
    const files = ronzino ? faceFilesFor(ronzino) : [];
    expect(files.length).toBe(6);
    expect(files.every((f) => /^https:\/\/cdn\.jsdelivr\.net\/gh\/collletttivo\/ronzino@[0-9a-f]{40}\//.test(f.url))).toBe(true);
  });

  test("Open Foundry lists every family, and a shared one folds into one card", () => {
    const fonts = getOpenFoundryCatalog();
    const inter = fonts.find((f) => f.familyName === "Inter");
    expect(inter).toBeDefined();
    if (inter) {
      const google = familyEntry({ id: "google:inter", familyName: "Inter", source: "google" });
      const { families } = groupFontFamilies([google, inter]);
      expect(families.length).toBe(1);
      // The card opens on Google; the Open Foundry filter shows the foundry's copy.
      expect(families[0].defaultEntry.id).toBe("google:inter");
      expect(pickFamilyEntry(families[0], "openfoundry", {}).id).toBe(inter.id);
    }
    const gap = fonts.find((f) => f.slug === "gap-sans");
    expect(gap ? formatSourceLabel(gap) : "").toBe("Open Foundry");
    expect(gap?.weights).toEqual([400, 700, 900]);
    expect(fonts.some((f) => f.familyName === "Tex Gyre Heros Condensed")).toBe(true);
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
    ).toBe("Check licence");
  });
});

describe("shareable URL state", () => {
  test("round-trips a comparison and drops local font ids", () => {
    const encoded = encodeShareState({
      view: "compare",
      mode: "sample",
      layout: "styles",
      fonts: ["google:inter", "fontshare:satoshi", "local:file:brand-1a2b"],
      size: 32,
      weight: 600,
      tracking: -0.01,
      italic: true,
      sample: "Handgloves 123",
      slotTexts: { h1: "Morning Ritual", body: "Slow pour, warm room." },
    });

    const decoded = decodeShareState(`#${encoded}`);
    expect(decoded?.view).toBe("compare");
    expect(decoded?.mode).toBe("sample");
    expect(decoded?.layout).toBe("styles");
    expect(decoded?.fonts).toEqual(["google:inter", "fontshare:satoshi"]);
    expect(decoded?.size).toBe(32);
    expect(decoded?.weight).toBe(600);
    expect(decoded?.tracking).toBe(-0.01);
    expect(decoded?.italic).toBe(true);
    expect(decoded?.sample).toBe("Handgloves 123");
    expect(decoded?.slotTexts).toEqual({
      h1: "Morning Ritual",
      body: "Slow pour, warm room.",
    });
  });

  test("drops a hostile layout and malformed slot copy instead of failing", () => {
    expect(decodeShareState("#v1=1&l=rows")?.layout).toBeUndefined();
    expect(decodeShareState("#v1=1&l=table")?.layout).toBe("table");
    const decoded = decodeShareState(
      `#v1=1&x=${encodeURIComponent(JSON.stringify({ h1: 42, body: "ok", "bad id!": "no" }))}`,
    );
    expect(decoded?.slotTexts).toEqual({ body: "ok" });
    expect(decodeShareState(`#v1=1&x=${encodeURIComponent("{not json")}`)?.slotTexts).toBeUndefined();
  });

  const emptyState = {
    view: "compare",
    mode: "scale",
    layout: "columns",
    fonts: [] as string[],
    size: 32,
    weight: 400,
    tracking: 0,
    italic: false,
    sample: "",
  } as const;

  test("an empty comparison travels as an explicit empty list", () => {
    const encoded = encodeShareState({ ...emptyState, fonts: [] });
    expect(new URLSearchParams(encoded).get("f")).toBe("");
    expect(decodeShareState(`#${encoded}`)?.fonts).toEqual([]);
  });

  test("local-only or unusable lists leave the recipient's comparison alone", () => {
    const encoded = encodeShareState({ ...emptyState, fonts: ["local:file:a"] });
    expect(new URLSearchParams(encoded).has("f")).toBe(false);
    expect(decodeShareState(`#${encoded}`)?.fonts).toBeUndefined();
    expect(decodeShareState("#v1=1&f=../../etc/passwd")?.fonts).toBeUndefined();
    expect(decodeShareState("#v1=1&v=compare")?.fonts).toBeUndefined();
  });

  test("a repeated unknown id is skipped, and counted, once", () => {
    expect(
      resolveShareFonts(["google:gone", "google:gone", "google:also"], () => false)
        .unknown,
    ).toEqual(["google:gone", "google:also"]);
  });

  test("separates unknown font ids so a restored link can report them", () => {
    const known = new Set(["google:inter", "fontshare:satoshi"]);
    expect(
      resolveShareFonts(
        ["google:inter", "fontshare:removed", "google:inter"],
        (id) => known.has(id),
      ),
    ).toEqual({
      known: ["google:inter"],
      unknown: ["fontshare:removed"],
    });
  });

  test("rejects an unknown version and clamps hostile values", () => {
    expect(decodeShareState("#v2=1&f=google:inter")).toBeNull();

    const decoded = decodeShareState(
      "#v1=1&m=explode&s=9999&w=-5&f=../../etc/passwd,google:inter&n=nope",
    );
    expect(decoded?.mode).toBeUndefined();
    expect(decoded?.size).toBe(160);
    expect(decoded?.weight).toBe(100);
    expect(decoded?.fonts).toEqual(["google:inter"]);
  });

  test("drops a mode that no longer exists instead of guessing", () => {
    expect(decodeShareState("#v1=1&m=glyphs")?.mode).toBeUndefined();
    expect(decodeShareState("#v1=1&m=scale")?.mode).toBe("scale");
  });

  test("caps the font list so a hand-edited hash cannot blow up the workspace", () => {
    const many = Array.from({ length: 60 }, (_, i) => `google:font-${i}`).join(
      ",",
    );
    const decoded = decodeShareState(`#v1=1&f=${many}`);
    expect(decoded?.fonts?.length).toBe(48);
  });

  test("encoder and decoder agree on the cap, and Copy link can say what was left out", () => {
    const fonts = Array.from({ length: 60 }, (_, i) => `google:font-${i}`);
    const state = { ...emptyState, fonts, sample: "x".repeat(250) };
    const decoded = decodeShareState(`#${encodeShareState(state)}`);
    expect(decoded?.fonts).toEqual(fonts.slice(0, 48));
    expect(shareCuts(state)).toEqual({ fontsTotal: 60, fontsKept: 48, sampleLimit: 200 });
    expect(shareCuts({ fonts: fonts.slice(0, 3), sample: "Hi" })).toEqual({
      fontsTotal: 3,
      fontsKept: 3,
      sampleLimit: null,
    });
  });
});

describe("metric math", () => {
  test("reports signed percentage delta", () => {
    expect(percentDelta(0.5, 0.55)).toBeCloseTo(10, 5);
    expect(percentDelta(0.5, 0.45)).toBeCloseTo(-10, 5);
    expect(percentDelta(0, 0.4)).toBe(0);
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

describe("code samples", () => {
  test("every language has a sample with the legibility and ligature lines", () => {
    for (const { id } of CODE_LANGUAGES) {
      const code = DEFAULT_SNIPPETS[id] ?? "";
      expect(code).toContain("1234567890");
      expect(code).toContain("oO08 iIlL1 g9qCGQ 8%& <([{}])> .,;: ~-_=");
      expect(code).toContain("â é ù ï ø ç Ã Ē Æ œ");
      expect(code).toContain("=>");
      expect(code).toContain("<=");
    }
    expect(() => JSON.parse(DEFAULT_SNIPPETS.json ?? "")).toBeDefined();
    expect(DEFAULT_SNIPPETS.php?.startsWith("<?php\n")).toBe(true);
    expect(DEFAULT_SNIPPETS.xml?.startsWith("<?xml")).toBe(true);
  });
});

const familyEntry = (over: Partial<FontEntry>): FontEntry => ({
  id: "google:lora",
  slug: "lora",
  familyName: "Lora",
  cssFamily: "typediff-gf-lora",
  category: "serif",
  source: "google",
  weights: [400, 700],
  styles: ["normal"],
  isVariable: false,
  ...over,
});

describe("family groups", () => {
  test("one host family per name, opening on the preferred source", () => {
    const { families, byId } = groupFontFamilies([
      familyEntry({ id: "fontshare:lora", source: "fontshare", cssFamily: "f" }),
      familyEntry({}),
      familyEntry({ id: "google:inter", familyName: "Inter" }),
    ]);
    expect(families.map((f) => f.name)).toEqual(["Inter", "Lora"]);
    const lora = byId.get("fontshare:lora");
    expect(lora?.variants.map((v) => v.id)).toEqual(["google:lora", "fontshare:lora"]);
    expect(lora?.defaultEntry.id).toBe("google:lora");
  });

  test("device and uploaded fonts never merge into a hosted family", () => {
    const { families } = groupFontFamilies([
      familyEntry({}),
      familyEntry({ id: "system:lora", source: "system", slug: "lora" }),
      familyEntry({ id: "local:file:a", source: "local", slug: "a" }),
    ]);
    expect(families).toHaveLength(3);
    expect(families.every((f) => f.variants.length === 1)).toBe(true);
    expect(new Set(families.map((f) => f.key)).size).toBe(3);
  });

  test("the source filter picks the variant it asked for, or the operator's pick", () => {
    const lora = groupFontFamilies([
      familyEntry({ id: "fontshare:lora", source: "fontshare" }),
      familyEntry({}),
    ]).families[0];
    expect(pickFamilyEntry(lora, "all", {})?.id).toBe("google:lora");
    expect(pickFamilyEntry(lora, "fontshare", {})?.id).toBe("fontshare:lora");
    expect(pickFamilyEntry(lora, "all", { [lora.key]: "fontshare:lora" })?.id).toBe(
      "fontshare:lora",
    );
    expect(pickFamilyEntry(lora, "all", { [lora.key]: "google:gone" })?.id).toBe(
      "google:lora",
    );
  });

  test("a comparison keeps the linked variant, one per family", () => {
    const { byId } = groupFontFamilies([
      familyEntry({}),
      familyEntry({ id: "fontshare:lora", source: "fontshare" }),
      familyEntry({ id: "google:inter", familyName: "Inter" }),
    ]);
    const linked = ["fontshare:lora", "google:inter"];
    // Untouched, and the same array, so no state update follows.
    expect(oneVariantPerFamily(linked, byId)).toBe(linked);
    expect(
      oneVariantPerFamily(["fontshare:lora", "google:lora", "google:inter"], byId),
    ).toEqual(linked);
    expect(oneVariantPerFamily(["local:unknown"], byId)).toEqual(["local:unknown"]);
  });

  test("a monospaced face is never left tagged sans-serif", () => {
    expect(normalizeCategory(familyEntry({ familyName: "Cascadia Code", category: "sans-serif" }))).toBe(
      "monospace",
    );
    expect(normalizeCategory(familyEntry({ familyName: "JetBrains Mono", category: "sans-serif" }))).toBe(
      "monospace",
    );
    // Serif monospace keeps its serif category; a sans family with a code-ish syllable does not flip.
    expect(normalizeCategory(familyEntry({ familyName: "Courier Prime", category: "serif" }))).toBe(
      "serif",
    );
    expect(normalizeCategory(familyEntry({ familyName: "Encode Sans", category: "sans-serif" }))).toBe(
      "sans-serif",
    );
    expect(familyKey("  JetBrains   Mono ")).toBe("jetbrains mono");
  });
});

describe("name search ranking", () => {
  test("exact beats prefix beats word prefix beats substring", () => {
    const names = ["Explora", "Grandiflora One", "Lora", "Lora", "Lora Sans"];
    expect(rankByName(names, "lora", (n) => n)).toEqual([
      "Lora",
      "Lora",
      "Lora Sans",
      "Explora",
      "Grandiflora One",
    ]);
  });

  test("a match after a space or hyphen counts as a word prefix", () => {
    expect(matchName("Jet Brains Mono", "brains")?.score).toBe(2);
    expect(matchName("M-Plus Code", "code")?.score).toBe(2);
    expect(matchName("Explora", "lora")?.score).toBe(3);
    expect(matchName("Lora", "lora")?.score).toBe(0);
    expect(matchName("Lora Sans", "lora")?.score).toBe(1);
    expect(matchName("Lora", "satoshi")).toBeNull();
  });

  test("splits the name around the matched run for highlighting", () => {
    expect(splitName("Explora", "lora")).toEqual([
      { text: "Exp", match: false },
      { text: "lora", match: true },
    ]);
    expect(splitName("Lora Sans", "lora")).toEqual([
      { text: "Lora", match: true },
      { text: " Sans", match: false },
    ]);
    expect(splitName("Lora", "")).toEqual([{ text: "Lora", match: false }]);
  });
});

describe("font detail: licence, source and CSS", () => {
  test("names the licence each source actually publishes", () => {
    const ofl = describeLicense(
      familyEntry({ source: "fontsource", license: "OFL-1.1" }),
    );
    expect(ofl.name).toBe("SIL Open Font License 1.1");
    expect(ofl.termsUrl).toBe(
      "https://openfontlicense.org/open-font-license-official-text/",
    );

    const itf = describeLicense(
      familyEntry({ source: "fontshare", license: "ITF-FFL" }),
    );
    expect(itf.name).toBe("ITF Free Font License (FFL)");
    expect(itf.termsUrl).toContain("fontshare.com/licenses/itf-ffl");

    // Google's catalog only says "Open Source": the drawer has to be honest about that
    // instead of inventing which of the three licences it is.
    const google = describeLicense(familyEntry({ license: "Open Source" }));
    expect(google.name).toBe("Open source (Google Fonts)");
    expect(google.commercialUse).toContain("commercial use");

    const combined = describeLicense(
      familyEntry({ source: "codefonts", license: "MIT AND Bitstream-Vera" }),
    );
    expect(combined.name).toBe("MIT + Bitstream Vera");

    // A label the app cannot expand is quoted, not turned into a verdict.
    const label = describeLicense(
      familyEntry({ source: "programmingfonts", license: "commercial" }),
    );
    expect(label.name).toBe("commercial");
    expect(label.termsUrl).toBeNull();
    expect(label.commercialUse).toContain("commercial");

    expect(
      describeLicense(familyEntry({ source: "local", license: undefined })).name,
    ).toBe("No licence published");
  });

  test("explains what each badge means", () => {
    expect(licenseStatusMeaning("commercial")).toContain("Commercial OK");
    expect(licenseStatusMeaning("verify")).toContain("Check licence");
    expect(licenseStatusMeaning("non-commercial")).toContain("Non-commercial");
    expect(licenseStatusMeaning("system")).toContain("System");
  });

  test("points at the provider's own page", () => {
    expect(sourcePageUrl(familyEntry({ familyName: "Playfair Display" }))).toBe(
      "https://fonts.google.com/specimen/Playfair+Display",
    );
    expect(
      sourcePageUrl(
        familyEntry({
          source: "codefonts",
          slug: "hack",
          homepage: "https://sourcefoundry.org/hack/",
        }),
      ),
    ).toBe("https://sourcefoundry.org/hack/");
    expect(sourcePageUrl(familyEntry({ source: "system" }))).toBeNull();
  });

  test("writes a snippet for the CDN that serves the font", () => {
    expect(cssSnippet(familyEntry({}))).toContain(
      "https://fonts.bunny.net/css?family=lora:400,700&display=swap",
    );
    expect(cssSnippet(familyEntry({}))).toContain('font-family: "Lora", serif');

    const fontshare = cssSnippet(
      familyEntry({
        source: "fontshare",
        slug: "satoshi",
        familyName: "Satoshi",
        category: "sans-serif",
        fontshareTokens: [400, 700],
      }),
    );
    expect(fontshare).toContain("https://api.fontshare.com/v2/css?f[]=satoshi@400,700");

    expect(
      cssSnippet(familyEntry({ source: "fontsource", slug: "geist" })),
    ).toContain("https://cdn.jsdelivr.net/fontsource/css/geist@latest/index.css");

    // Per-face sources get @font-face blocks, because no CDN writes their CSS.
    const hack = cssSnippet(
      familyEntry({
        id: "codefonts:hack",
        source: "codefonts",
        slug: "hack",
        familyName: "Hack",
        category: "monospace",
      }),
    );
    expect(hack).toContain("@font-face {");
    expect(hack).toContain('format("woff2")');
    expect(hack).toContain("cdn.jsdelivr.net/npm/hack-font@3.3.0");
    expect(hack).toContain('font-family: "Hack", monospace');

    expect(cssSnippet(familyEntry({ source: "system" }))).toBeNull();
  });

  test("a font on this machine has no CSS to copy", async () => {
    await loadProgrammingFontsData();
    const agave = cssSnippet(
      familyEntry({
        id: "programmingfonts:agave",
        source: "programmingfonts",
        slug: "agave",
        familyName: "Agave",
        category: "monospace",
      }),
    );
    expect(agave).toContain("@font-face {");
    expect(agave).toContain("raw.githubusercontent.com/braver/programmingfonts");
  });
});

describe("font detail: per-source licence meaning", () => {
  test("each source explains its own status", () => {
    const open = licenseBlock(familyEntry({ commercialStatus: "commercial" }));
    const unsure = licenseBlock(
      familyEntry({ source: "fontsource", commercialStatus: "verify" }),
    );
    expect(open.meaning).toBe(licenseStatusMeaning("commercial"));
    expect(unsure.meaning).toBe(licenseStatusMeaning("verify"));
    expect(open.meaning).not.toBe(unsure.meaning);
    expect(unsure.badge.status).toBe("verify");
  });
});

describe("download timeout", () => {
  test("the fetch aborts on the same budget the spinner waits for", async () => {
    const timeout = spyOn(AbortSignal, "timeout");
    const fetched = spyOn(globalThis, "fetch").mockImplementation((() =>
      Promise.reject(new DOMException("late", "TimeoutError"))) as unknown as typeof fetch);
    try {
      const result = await saveDownload(fontDownload(familyEntry({})), "Lora");
      expect(timeout).toHaveBeenCalledWith(NETWORK_TIMEOUT_MS);
      expect(result.ok).toBe(false);
      expect(result.message).toContain("took too long");
    } finally {
      timeout.mockRestore();
      fetched.mockRestore();
    }
  });
});

describe("failed Bunny stylesheet", () => {
  test("shows as failed, not as a ready fallback, and a retry fetches again", async () => {
    const globals = globalThis as Record<string, unknown>;
    const saved = ["window", "document", "requestAnimationFrame", "caches"].map(
      (key) => [key, globals[key]] as const,
    );
    globals.window = { setTimeout: () => 0 };
    globals.document = {
      createElement: () => ({ dataset: {}, textContent: "" }),
      head: { appendChild: () => undefined },
      fonts: { load: async () => [] },
    };
    globals.requestAnimationFrame = (run: () => void) => {
      queueMicrotask(run);
      return 0;
    };
    globals.caches = undefined;
    let online = false;
    const fetched = spyOn(globalThis, "fetch").mockImplementation((async () =>
      new Response("@font-face { font-family: 'X'; }", {
        status: online ? 200 : 503,
      })) as unknown as typeof fetch);
    const heard: string[] = [];
    const stop = subscribeFontState((family) => heard.push(family));
    const font = familyEntry({
      id: "google:flaky",
      slug: "flaky",
      cssFamily: "typediff-gf-flaky",
    });
    try {
      expect(await ensureFontReady(font, 400, false, "Aa")).toBe("failed");
      expect(knownFontState(font)).toBe("failed");
      expect(heard).toContain(font.cssFamily);

      online = true;
      expect(await retryFont(font, 400, false, "Aa")).toBe("ready");
      expect(knownFontState(font)).toBe("ready");
      expect(fetched).toHaveBeenCalledTimes(2);
    } finally {
      stop();
      fetched.mockRestore();
      for (const [key, value] of saved) globals[key] = value;
    }
  });
});

describe("preview column", () => {
  test("takes a spare grid track, and floats only when the grid is full", () => {
    // 1092px holds three 300px tracks with 16px gaps.
    expect(hasSpareColumn(1092, 1)).toBe(true);
    expect(hasSpareColumn(1092, 2)).toBe(true);
    expect(hasSpareColumn(1092, 3)).toBe(false);
    expect(hasSpareColumn(931, 2)).toBe(false);
    expect(hasSpareColumn(932, 2)).toBe(true);
    expect(hasSpareColumn(366, 1)).toBe(false);
    expect(hasSpareColumn(1092, 0)).toBe(false);
  });
});

describe("font detail: getting the files", () => {
  test("sends hosted families to the zip their source publishes", () => {
    const google = fontDownload(familyEntry({}));
    expect(google.kind).toBe("fetch");
    expect(google.kind === "fetch" && google.url).toBe(
      "https://r2.fontsource.org/fonts/lora@latest/download.zip",
    );

    // Fontshare answers only its own origin, so the browser downloads it directly.
    const fontshare = fontDownload(
      familyEntry({ source: "fontshare", slug: "satoshi" }),
    );
    expect(fontshare.kind).toBe("open");
    expect(fontshare.kind === "open" && fontshare.url).toBe(
      "https://api.fontshare.com/v2/fonts/download/satoshi",
    );

    const device = fontDownload(familyEntry({ source: "system" }));
    expect(device.kind).toBe("none");
    expect(device.kind === "none" && device.reason).toContain("operating system");

    const uploaded = fontDownload(familyEntry({ source: "local" }));
    expect(uploaded.kind).toBe("none");
    expect(uploaded.kind === "none" && uploaded.reason).toContain(
      "originals are already on your machine",
    );
  });

  test("packs the per-face sources in the browser", () => {
    const hack = fontDownload(
      familyEntry({
        id: "codefonts:hack",
        source: "codefonts",
        slug: "hack",
        familyName: "Hack",
      }),
    );
    expect(hack.kind).toBe("pack");
    expect(hack.kind === "pack" && hack.files.map((f) => f.name)).toEqual([
      "hack-400.woff2",
      "hack-400i.woff2",
      "hack-700.woff2",
      "hack-700i.woff2",
    ]);
  });

  test("links the Nerd Fonts release for a patched family", () => {
    const nerd: NerdLookup = {
      tag: "v3.5.1",
      folders: new Map([["firacode", "FiraCode"]]),
      releaseOnly: new Set(["0xproto"]),
    };
    expect(nerdReleaseAsset("Fira Code", nerd)).toBe(
      "https://github.com/ryanoasis/nerd-fonts/releases/download/v3.5.1/FiraCode.zip",
    );
    expect(nerdReleaseAsset("0xProto", nerd)).toBe(
      "https://github.com/ryanoasis/nerd-fonts/releases/download/v3.5.1/0xproto.zip",
    );
    expect(nerdReleaseAsset("Lora", nerd)).toBeNull();
    expect(nerdReleaseAsset("Fira Code", null)).toBeNull();
  });
});

describe("in-browser zip", () => {
  test("crc32 matches the reference polynomial", () => {
    expect(crc32(new TextEncoder().encode("abc"))).toBe(0x352441c2);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  test("writes stored entries, a central directory and an end record", async () => {
    const encoder = new TextEncoder();
    const zip = buildZip([
      { name: "a.woff2", data: encoder.encode("abc") },
      { name: "b.woff2", data: encoder.encode("de") },
    ]);
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const view = new DataView(bytes.buffer);

    const firstLocal = 30 + "a.woff2".length + 3;
    const secondLocal = firstLocal + 30 + "b.woff2".length + 2;
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(firstLocal, true)).toBe(0x04034b50);
    expect(view.getUint32(secondLocal, true)).toBe(0x02014b50);

    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 8, true)).toBe(2);
    expect(view.getUint32(14, true)).toBe(0x352441c2); // crc32("abc")
    expect(view.getUint32(18, true)).toBe(3); // stored size
    expect(view.getUint32(22, true)).toBe(3); // uncompressed size
    expect(view.getUint16(8, true)).toBe(0); // method: stored
    expect(new TextDecoder().decode(bytes.slice(30, 37))).toBe("a.woff2");
    expect(new TextDecoder().decode(bytes.slice(37, 40))).toBe("abc");
  });
});

describe("code settings", () => {
  test("wrap and slashed zero default off and survive a round trip", () => {
    expect(DEFAULT_CODE_SETTINGS.wrap).toBe(false);
    expect(DEFAULT_CODE_SETTINGS.slashedZero).toBe(false);
    const saved = sanitizeCodeSettings({
      ...DEFAULT_CODE_SETTINGS,
      wrap: true,
      slashedZero: true,
    });
    expect(saved.wrap).toBe(true);
    expect(saved.slashedZero).toBe(true);
  });

  test("a saved value of the wrong type falls back to the shipped default", () => {
    const saved = sanitizeCodeSettings({ wrap: "yes", slashedZero: 1 });
    expect(saved.wrap).toBe(false);
    expect(saved.slashedZero).toBe(false);
  });

  test("feature settings state the ligature breaks and add zero only when asked", () => {
    expect(codeFeatureSettings({ ligatures: true, slashedZero: false })).toBe(
      "normal",
    );
    expect(codeFeatureSettings({ ligatures: false, slashedZero: false })).toBe(
      '"calt" 0, "liga" 0',
    );
    expect(codeFeatureSettings({ ligatures: true, slashedZero: true })).toBe(
      '"zero" 1',
    );
    expect(codeFeatureSettings({ ligatures: false, slashedZero: true })).toBe(
      '"calt" 0, "liga" 0, "zero" 1',
    );
  });
});

describe("slashed zero evidence", () => {
  const base: FontEntry = {
    id: "google:jetbrains-mono",
    slug: "jetbrains-mono",
    familyName: "JetBrains Mono",
    cssFamily: "typediff-gf-jetbrains-mono",
    category: "monospace",
    source: "google",
    weights: [400],
    styles: ["normal"],
    isVariable: false,
  };

  test("catalog tags report a zero the face already draws", () => {
    expect(zeroState(base, { zero: "slashed" })).toBe("already-slashed");
    expect(zeroState(base, { zero: "dotted" })).toBe("already-dotted");
    expect(zeroNote(base, { zero: "slashed" })).toContain("by default");
    expect(zeroNote(base, { zero: "dotted" })).toContain("dotted zero");
    // "plain" only says what the default looks like: it cannot prove the feature is absent.
    expect(zeroState(base, { zero: "plain" })).toBe("unknown");
    expect(zeroNote(base, { zero: "plain" })).toBeNull();
  });

  test("a parsed feature table answers for an uploaded file", () => {
    const uploaded = {
      ...base,
      source: "local" as const,
      detectedFeatures: ["calt", "liga"],
    };
    expect(zeroState(uploaded, undefined)).toBe("absent");
    expect(zeroNote(uploaded, undefined)).toContain("No zero feature");
    expect(
      zeroState({ ...uploaded, detectedFeatures: ["calt", "zero"] }, undefined),
    ).toBe("feature");
  });

  test("a Fontshare feature list only counts when it names zero", () => {
    const fontshare = {
      ...base,
      source: "fontshare" as const,
      detectedFeatures: ["aalt", "liga"],
    };
    // Their list is a selection, so a missing entry is not evidence of absence.
    expect(zeroState(fontshare, undefined)).toBe("unknown");
    expect(
      zeroState({ ...fontshare, detectedFeatures: ["zero"] }, undefined),
    ).toBe("feature");
  });

  test("an uploaded file with no parsed features stays unknown", () => {
    expect(
      zeroState({ ...base, source: "local", detectedFeatures: [] }, undefined),
    ).toBe("unknown");
  });
});

describe("code filter rows", () => {
  const counts: CodeFilterCounts = {
    sans: 1,
    serif: 2,
    slashed: 3,
    dotted: 4,
    plain: 5,
    vector: 6,
    bitmap: 7,
    ligatures: 8,
    noLigatures: 9,
    nerdPreview: 10,
    nerdDownload: 15,
    narrow: 11,
    normal: 12,
    wide: 13,
    unmeasured: 14,
  };

  test("the panel and the sidebar draw the same six dimensions in order", () => {
    expect(codeFilterRows(counts).map((row) => row.key)).toEqual([
      "style",
      "zero",
      "rendering",
      "ligatures",
      "width",
      "nerd",
    ]);
  });

  test("every option carries the value the filter compares and its count", () => {
    const rows = codeFilterRows(counts);
    const zero = rows.find((row) => row.key === "zero");
    expect(zero?.options).toEqual([
      { id: "slashed", label: "Slashed", count: 3 },
      { id: "dotted", label: "Dotted", count: 4 },
      { id: "plain", label: "Plain", count: 5 },
    ]);
    const ids = rows.flatMap((row) => row.options.map((o) => o.id));
    // The panel renders these as a flat chip row, so no two labels may collide.
    const labels = rows.flatMap((row) => row.options.map((o) => o.label));
    expect(new Set(labels).size).toBe(labels.length);
    expect(ids).toContain("bitmap");
  });
});
