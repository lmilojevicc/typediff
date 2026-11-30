import type { FontEntry } from "../types";

/**
 * Language variants and writing systems.
 *
 * Google-hosted families ship one family per script: "Noto Sans" has ~150 siblings such
 * as "Noto Sans Arabic" or "Noto Sans JP" that are the same design for another writing
 * system. Listed flat they bury the catalog. A sibling is detected when its name is an
 * existing family plus a suffix that names one of its own subsets, which keeps design
 * variants ("Noto Sans Display", "Noto Sans Mono") and small caps ("Alegreya Sans SC")
 * as separate families.
 */

interface ScriptInfo {
  label: string;
  /** BCP 47 tag so the browser shapes and picks locale forms correctly. */
  lang: string;
  dir?: "rtl";
  sample?: string;
}

/* Samples are the opening of UDHR Article 1 where practical: real running text in the
   language, not a glyph dump, so joining, shaping and line rhythm can be judged. */
const SCRIPTS: Record<string, ScriptInfo> = {
  latin: { label: "Latin", lang: "en" },
  "latin-ext": { label: "Latin Extended", lang: "pl" },
  vietnamese: {
    label: "Vietnamese",
    lang: "vi",
    sample: "Tất cả mọi người sinh ra đều được tự do và bình đẳng về nhân phẩm",
  },
  cyrillic: {
    label: "Cyrillic",
    lang: "ru",
    sample: "Все люди рождаются свободными и равными в своём достоинстве и правах",
  },
  "cyrillic-ext": { label: "Cyrillic Extended", lang: "uk" },
  greek: {
    label: "Greek",
    lang: "el",
    sample:
      "Όλοι οι άνθρωποι γεννιούνται ελεύθεροι και ίσοι στην αξιοπρέπεια και τα δικαιώματα",
  },
  "greek-ext": { label: "Greek Extended", lang: "grc" },
  arabic: {
    label: "Arabic",
    lang: "ar",
    dir: "rtl",
    sample: "يولد جميع الناس أحرارًا متساوين في الكرامة والحقوق",
  },
  hebrew: {
    label: "Hebrew",
    lang: "he",
    dir: "rtl",
    sample: "כל בני האדם נולדו בני חורין ושווים בערכם ובזכויותיהם",
  },
  devanagari: {
    label: "Devanagari",
    lang: "hi",
    sample: "सभी मनुष्यों को गौरव और अधिकारों के मामले में जन्मजात स्वतन्त्रता प्राप्त है",
  },
  bengali: {
    label: "Bengali",
    lang: "bn",
    sample: "সমস্ত মানুষ স্বাধীনভাবে সমান মর্যাদা এবং অধিকার নিয়ে জন্মগ্রহণ করে",
  },
  gujarati: {
    label: "Gujarati",
    lang: "gu",
    sample: "પ્રતિષ્ઠા અને અધિકારોની દૃષ્ટિએ સર્વ માનવો જન્મથી સ્વતંત્ર અને સમાન હોય છે",
  },
  gurmukhi: {
    label: "Gurmukhi",
    lang: "pa",
    sample: "ਸਾਰਾ ਮਨੁੱਖੀ ਪਰਿਵਾਰ ਆਪਣੀ ਮਹਿਮਾ, ਸ਼ਾਨ ਅਤੇ ਹੱਕਾਂ ਦੇ ਪੱਖੋਂ ਜਨਮ ਤੋਂ ਹੀ ਆਜ਼ਾਦ ਹੈ",
  },
  kannada: {
    label: "Kannada",
    lang: "kn",
    sample: "ಎಲ್ಲಾ ಮಾನವರೂ ಸ್ವತಂತ್ರರಾಗಿಯೇ ಜನಿಸಿದ್ದಾರೆ",
  },
  malayalam: {
    label: "Malayalam",
    lang: "ml",
    sample: "മനുഷ്യരെല്ലാവരും തുല്യാവകാശങ്ങളോടും അന്തസ്സോടും സ്വാതന്ത്ര്യത്തോടുംകൂടി ജനിച്ചിട്ടുള്ളവരാണ്",
  },
  oriya: { label: "Odia", lang: "or", sample: "ସବୁ ମନୁଷ୍ୟ ଜନ୍ମକାଳରୁ ସ୍ୱାଧୀନ" },
  tamil: {
    label: "Tamil",
    lang: "ta",
    sample: "மனிதப் பிறவியினர் சகலரும் சுதந்திரமாகவே பிறக்கின்றனர்",
  },
  telugu: {
    label: "Telugu",
    lang: "te",
    sample: "ప్రతిపత్తిస్వత్వముల విషయమున మానవులెల్లరును జన్మతః స్వతంత్రులును సమానులును నగుదురు",
  },
  sinhala: {
    label: "Sinhala",
    lang: "si",
    sample: "සියලු මනුෂ්‍යයෝ නිදහස්ව උපත ලබා ඇත",
  },
  thai: {
    label: "Thai",
    lang: "th",
    sample: "มนุษย์ทั้งหลายเกิดมามีอิสระและเสมอภาคกันในเกียรติศักดิ์และสิทธิ",
  },
  lao: { label: "Lao", lang: "lo", sample: "ມະນຸດທຸກຄົນເກີດມາມີສິດເສລີພາບ" },
  khmer: { label: "Khmer", lang: "km", sample: "មនុស្សទាំងអស់កើតមកមានសេរីភាព" },
  myanmar: {
    label: "Myanmar",
    lang: "my",
    sample: "လူတိုင်းသည် တူညီ လွတ်လပ်သော ဂုဏ်သိက္ခာ ဖြင့်လည်းကောင်း",
  },
  tibetan: {
    label: "Tibetan",
    lang: "bo",
    sample: "འགྲོ་བ་མིའི་རིགས་རྒྱུད་ཡོངས་ལ་སྐྱེས་ཙམ་ཉིད་ནས་ཆེ་མཐོངས་དང༌།",
  },
  georgian: {
    label: "Georgian",
    lang: "ka",
    sample: "ყველა ადამიანი იბადება თავისუფალი და თანასწორი",
  },
  armenian: {
    label: "Armenian",
    lang: "hy",
    sample: "Բոլոր մարդիկ ծնվում են ազատ ու հավասար",
  },
  ethiopic: {
    label: "Ethiopic",
    lang: "am",
    sample: "የሰው ልጅ ሁሉ የተወለደው በነጻነት ነው",
  },
  japanese: {
    label: "Japanese",
    lang: "ja",
    sample: "すべての人間は、生まれながらにして自由であり、かつ、尊厳と権利とについて平等である",
  },
  korean: {
    label: "Korean",
    lang: "ko",
    sample: "모든 인간은 태어날 때부터 자유로우며 그 존엄과 권리에 있어 동등하다",
  },
  "chinese-simplified": {
    label: "Chinese (Simplified)",
    lang: "zh-Hans",
    sample: "人人生而自由，在尊严和权利上一律平等",
  },
  "chinese-traditional": {
    label: "Chinese (Traditional)",
    lang: "zh-Hant",
    sample: "人人生而自由，在尊嚴和權利上一律平等",
  },
  "chinese-hongkong": {
    label: "Chinese (Hong Kong)",
    lang: "zh-HK",
    sample: "人人生而自由，在尊嚴和權利上一律平等",
  },
};

/** Subsets every Latin-capable family carries; they say nothing about a language. */
const GENERIC_SUBSETS = new Set([
  "latin",
  "latin-ext",
  "math",
  "symbols",
  "emoji",
  "music",
  "menu",
]);

/* Bunny slices CJK families into numbered unicode-range chunks, so the script comes from
   the name. "SC" alone is ambiguous (small caps), hence the numbered-slice requirement. */
const CJK_SUFFIX: Record<string, string> = {
  jp: "japanese",
  kr: "korean",
  sc: "chinese-simplified",
  tc: "chinese-traditional",
  hk: "chinese-hongkong",
};

const NUMBERED_SLICE = /^\d+$/;

export function scriptLabel(slug: string): string {
  const known = SCRIPTS[slug];
  if (known) return known.label;
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export interface LanguageIndex {
  /** Variant font id → parent family id. */
  parentOf: Map<string, string>;
  /** Parent family id → number of language variants folded into it. */
  variantCount: Map<string, number>;
  /** Font id → the writing system its specimen should be set in, when not Latin. */
  primaryScript: Map<string, string>;
  /** Font id → writing systems it is filed under (subset slugs). Latin only when Latin
   *  is the design's main script, not when a script variant merely includes it. */
  scripts: Map<string, Set<string>>;
}

function matchVariant(
  font: FontEntry,
  byName: Map<string, FontEntry>,
): { parent: FontEntry; script: string } | null {
  const words = font.familyName.split(" ");
  const subsets = font.subsets ?? [];
  const hasNumberedSlices = subsets.some((s) => NUMBERED_SLICE.test(s));
  const subsetSet = new Set(subsets);
  // Shortest base wins in the end: "Noto Sans Adlam Unjoined" belongs to "Noto Sans",
  // not to "Noto Sans Adlam".
  let best: { parent: FontEntry; script: string } | null = null;
  for (let i = words.length - 1; i >= 1; i -= 1) {
    const parent = byName.get(words.slice(0, i).join(" "));
    if (!parent || parent.id === font.id || parent.source !== font.source) {
      continue;
    }
    const suffix = words.slice(i).map((w) => w.toLowerCase());
    if (suffix.length === 1 && CJK_SUFFIX[suffix[0]] && hasNumberedSlices) {
      best = { parent, script: CJK_SUFFIX[suffix[0]] };
      continue;
    }
    for (let j = suffix.length; j >= 1; j -= 1) {
      const slug = suffix.slice(0, j).join("-");
      if (subsetSet.has(slug) && !GENERIC_SUBSETS.has(slug)) {
        best = { parent, script: slug };
        break;
      }
    }
  }
  return best;
}

export function buildLanguageIndex(fonts: FontEntry[]): LanguageIndex {
  const byName = new Map<string, FontEntry>();
  for (const font of fonts) {
    if (!byName.has(font.familyName)) byName.set(font.familyName, font);
  }

  const parentOf = new Map<string, string>();
  const variantCount = new Map<string, number>();
  const primaryScript = new Map<string, string>();
  const scripts = new Map<string, Set<string>>();

  for (const font of fonts) {
    const covered = new Set<string>();
    for (const subset of font.subsets ?? []) {
      if (!NUMBERED_SLICE.test(subset) && subset !== "latin-ext") {
        covered.add(subset);
      }
    }
    if (!font.subsets || font.subsets.length === 0) covered.add("latin");

    const variant = matchVariant(font, byName);
    if (variant) {
      parentOf.set(font.id, variant.parent.id);
      variantCount.set(
        variant.parent.id,
        (variantCount.get(variant.parent.id) ?? 0) + 1,
      );
      primaryScript.set(font.id, variant.script);
      covered.add(variant.script);
    } else if (font.subsets && !font.subsets.includes("latin")) {
      const own = font.subsets.find(
        (s) => !GENERIC_SUBSETS.has(s) && !NUMBERED_SLICE.test(s),
      );
      if (own) primaryScript.set(font.id, own);
    }
    // "IBM Plex Sans Arabic" ships Latin glyphs too, but it is an Arabic design. Listing
    // it under Latin filled that filter with every family's language siblings, so a
    // font whose main script is another one does not count as Latin.
    const primary = primaryScript.get(font.id);
    if (primary && primary !== "latin") covered.delete("latin");
    scripts.set(font.id, covered);
  }

  return { parentOf, variantCount, primaryScript, scripts };
}

/** Writing systems with font counts, most common first; Latin pinned to the top. */
export function countScripts(
  fonts: FontEntry[],
  index: LanguageIndex,
): Array<{ id: string; label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const font of fonts) {
    for (const script of index.scripts.get(font.id) ?? []) {
      if (GENERIC_SUBSETS.has(script) && script !== "latin") continue;
      counts.set(script, (counts.get(script) ?? 0) + 1);
    }
  }
  return Array.from(counts, ([id, count]) => ({
    id,
    label: scriptLabel(id),
    count,
  })).toSorted((a, b) => {
    if (a.id === "latin") return -1;
    if (b.id === "latin") return 1;
    return b.count - a.count || a.label.localeCompare(b.label);
  });
}

export interface ScriptSample {
  script: string;
  label: string;
  lang: string;
  dir?: "rtl";
  /** Undefined when no curated text exists; generate it from the face's own range. */
  text?: string;
}

export function scriptSampleFor(script: string): ScriptSample {
  const info = SCRIPTS[script];
  return {
    script,
    label: scriptLabel(script),
    lang: info?.lang ?? "und",
    dir: info?.dir,
    text: info?.sample,
  };
}

const MARK = /\p{M}|\p{Cn}|\p{Cc}|\p{Cf}|\p{Zs}/u;

/**
 * Builds a specimen from a unicode-range when no curated text exists (historic and
 * minority scripts). Takes the first real letters of the block, in groups of five, so
 * the card shows what the face is for instead of tofu or a Latin fallback.
 */
export function sampleFromUnicodeRange(range: string, max = 28): string {
  const chars: string[] = [];
  for (const part of range.split(",")) {
    const match = /U\+([0-9A-F]+)(?:-([0-9A-F]+))?/i.exec(part.trim());
    if (!match) continue;
    const start = Number.parseInt(match[1], 16);
    const end = match[2] ? Number.parseInt(match[2], 16) : start;
    // Skip the Latin/punctuation scaffolding every subset repeats.
    if (end < 0x0370 || (start >= 0x2000 && end <= 0x206f)) continue;
    if (start === 0x25cc || start === 0xfeff || start === 0xfffd) continue;
    for (let cp = start; cp <= end && chars.length < max; cp += 1) {
      const ch = String.fromCodePoint(cp);
      if (!MARK.test(ch)) chars.push(ch);
    }
    if (chars.length >= max) break;
  }
  const groups: string[] = [];
  for (let i = 0; i < chars.length; i += 5) {
    groups.push(chars.slice(i, i + 5).join(""));
  }
  return groups.join(" ");
}
