import type { CommercialStatus, FontEntry } from "../types";
import { faceFilesFor } from "./faceFiles";
import { getCommercialBadge, type CommercialBadgeInfo } from "./fontLoader";

/**
 * What the font detail drawer says about licences, sources and CSS.
 *
 * The badge on a card is a verdict; this is the evidence behind it. Every source states
 * its licence differently ("OFL-1.1", "SIL OFL", "Open Source", "MIT AND
 * Bitstream-Vera"), and several families are carried by two providers under two
 * licences, so the drawer explains the licence of each variant instead of one label for
 * the family.
 */

export interface LicenseDetails {
  /** The licence itself, e.g. "SIL Open Font License 1.1". */
  name: string;
  /** What it means for commercial work, in plain language. */
  commercialUse: string;
  /** The licence text, when the licence has a stable published home. */
  termsUrl: string | null;
  /** The provider's own wording, when it adds anything to the name above. */
  raw: string | null;
}

const OFL_TERMS = "https://openfontlicense.org/open-font-license-official-text/";
const APACHE_TERMS = "https://www.apache.org/licenses/LICENSE-2.0";
const MIT_TERMS = "https://opensource.org/license/mit";
const BSD_TERMS = "https://opensource.org/license/bsd-2-clause";
const GPL_TERMS = "https://opensource.org/license/gpl-3.0";
const UFL_TERMS = "https://canonical.com/legal/font-licence";
const ITF_TERMS = "https://www.fontshare.com/licenses/itf-ffl";
const WTFPL_TERMS = "https://www.wtfpl.net/about/";
const GUST_TERMS = "https://www.gust.org.pl/projects/e-foundry/licenses";
const CC_TERMS = "https://creativecommons.org/licenses/";

const NOT_PUBLISHED: LicenseDetails = {
  name: "No licence published",
  commercialUse:
    "This entry comes without a licence statement, so nothing here vouches for commercial use. Find who supplied the font and read their terms first.",
  termsUrl: null,
  raw: null,
};

interface LicenseRule {
  test: RegExp;
  details: (raw: string | null) => LicenseDetails;
}

/* Ordered: the first rule wins, and the combined licences come before their parts
   ("MIT AND Bitstream-Vera" is not plain MIT). */
const RULES: LicenseRule[] = [
  {
    test: /bitstream[-\s]?vera/,
    details: (raw) =>
      /mit/.test(raw?.toLowerCase() ?? "")
        ? {
            name: "MIT + Bitstream Vera",
            commercialUse:
              "Free for commercial use and modification. Keep both licences' notices with the files.",
            termsUrl: MIT_TERMS,
            raw,
          }
        : {
            name: "Bitstream Vera license",
            commercialUse:
              "Free to use, including commercially. A modified version must not use the original name.",
            termsUrl: null,
            raw,
          },
  },
  {
    test: /\b(ofl|sil)\b|open font license/,
    details: (raw) => ({
      name: "SIL Open Font License 1.1",
      commercialUse:
        "Free for commercial work — websites, apps, print, client projects. You may not sell the fonts on their own, and a modified version must not use the original name.",
      termsUrl: OFL_TERMS,
      raw,
    }),
  },
  {
    test: /\bapache\b/,
    details: (raw) => ({
      name: "Apache License 2.0",
      commercialUse:
        "Free for commercial use and modification, including bundling in a product. Keep the licence and copyright notice with the files.",
      termsUrl: APACHE_TERMS,
      raw,
    }),
  },
  {
    test: /\bmit\b/,
    details: (raw) => ({
      name: "MIT License",
      commercialUse:
        "Free for commercial use and modification. Keep the copyright and permission notice with the files.",
      termsUrl: MIT_TERMS,
      raw,
    }),
  },
  {
    test: /\bbsd\b/,
    details: (raw) => ({
      name: "BSD License",
      commercialUse:
        "Free for commercial use and modification. Keep the copyright notice and licence text with the files.",
      termsUrl: BSD_TERMS,
      raw,
    }),
  },
  {
    test: /\bgpl\b|gnu general public/,
    details: (raw) => ({
      name: "GNU General Public License",
      commercialUse:
        "Commercial use is allowed, but distributing a modified font puts it under the GPL too — a real constraint inside a closed product.",
      termsUrl: GPL_TERMS,
      raw,
    }),
  },
  {
    test: /\bufl\b|ubuntu font licen[cs]e/,
    details: (raw) => ({
      name: "Ubuntu Font Licence 1.0",
      commercialUse:
        "Free for commercial use. A modified version has to carry a different name and stay under the same licence.",
      termsUrl: UFL_TERMS,
      raw,
    }),
  },
  {
    test: /\bitf\b|\bffl\b|free font licen[cs]e/,
    details: (raw) => ({
      name: "ITF Free Font License (FFL)",
      commercialUse:
        "Free for personal and commercial work, including client projects. You may not resell the font files, and a modified version must not use the original name.",
      termsUrl: ITF_TERMS,
      raw,
    }),
  },
  {
    test: /wtfpl/,
    details: (raw) => ({
      name: "WTFPL",
      commercialUse: "No conditions at all: use, modify and redistribute it freely.",
      termsUrl: WTFPL_TERMS,
      raw,
    }),
  },
  {
    test: /\bcc0\b|public domain/,
    details: (raw) => ({
      name: "Public domain / CC0",
      commercialUse:
        "No conditions set by the licence. Some foundries still ask for credit.",
      termsUrl: CC_TERMS,
      raw,
    }),
  },
  {
    test: /cc by[- ]?nd|attribution[- ]no[- ]?deriv/,
    details: (raw) => ({
      name: "Creative Commons BY-ND",
      commercialUse:
        "Free for commercial use with credit. Modified versions may not be distributed; using the files as they are is fine.",
      termsUrl: CC_TERMS,
      raw,
    }),
  },
  {
    test: /cc by[- ]?sa|attribution[- ]share/,
    details: (raw) => ({
      name: "Creative Commons BY-SA",
      commercialUse:
        "Free for commercial use with credit. A modified version must carry the same licence.",
      termsUrl: CC_TERMS,
      raw,
    }),
  },
  {
    test: /cc by|creative commons/,
    details: (raw) => ({
      name: "Creative Commons BY",
      commercialUse: "Free for commercial use as long as you credit the author.",
      termsUrl: CC_TERMS,
      raw,
    }),
  },
  {
    test: /gust/,
    details: (raw) => ({
      name: "GUST Font License",
      commercialUse:
        "Free to use, including commercially. The licence sets conditions on modified and resold versions; read it before editing.",
      termsUrl: GUST_TERMS,
      raw,
    }),
  },
  {
    test: /luxi/,
    details: (raw) => ({
      name: "Luxi license",
      commercialUse:
        "Freeware with conditions on redistribution. Read the licence shipped with the font before client work.",
      termsUrl: null,
      raw,
    }),
  },
];

export function describeLicense(font: FontEntry): LicenseDetails {
  const raw = font.license?.trim() || null;
  const lower = raw?.toLowerCase() ?? "";

  // Google Fonts only accepts open licences, so "Open Source" is a truthful summary
  // even though the family's page is the only place that names which one.
  if (font.source === "google" && (!raw || /open source/.test(lower))) {
    return {
      name: "Open source (Google Fonts)",
      commercialUse:
        "Google Fonts only hosts families under open licences — usually SIL OFL 1.1, some Apache 2.0 or the Ubuntu Font Licence. Every one of them allows commercial use; the family's Google Fonts page names the exact licence.",
      termsUrl: OFL_TERMS,
      raw,
    };
  }
  if (!raw) return NOT_PUBLISHED;

  for (const rule of RULES) {
    if (rule.test.test(lower)) return rule.details(raw);
  }
  // A provider label we cannot expand ("commercial", "freeware", "permissive") is
  // shown as it is, with the status that label already produced on the card.
  return {
    name: raw,
    commercialUse: `The provider labels this font “${raw}”, without terms typediff can check. Read the foundry’s own terms before using it for client work.`,
    termsUrl: null,
    raw,
  };
}

/** What the card's badge means, in one sentence, next to the licence it came from. */
export function licenseStatusMeaning(status: CommercialStatus): string {
  switch (status) {
    case "commercial":
      return "Commercial OK: the licence permits commercial work, such as client projects and products. It still comes with conditions — credit, no resale, reserved names — and they are listed above.";
    case "non-commercial":
      return "Non-commercial: the licence restricts use to personal or non-commercial projects. Get a commercial licence from the foundry before client work.";
    case "system":
      return "System: the font is installed on this device. typediff cannot download or share it, and its licence depends on where it came from.";
    case "verify":
    default:
      return "Check licence: the provider published no licence we can verify, or one with conditions we cannot check. Treat it as unusable for client work until you have read the foundry’s terms.";
  }
}

/** One source's licence block: its verdict, the licence, and what the verdict means. */
export function licenseBlock(font: FontEntry): {
  badge: CommercialBadgeInfo;
  license: LicenseDetails;
  meaning: string;
} {
  const badge = getCommercialBadge(font);
  return {
    badge,
    license: describeLicense(font),
    meaning: licenseStatusMeaning(badge.status),
  };
}

/** The provider's own page for this family, where it publishes one. */
export function sourcePageUrl(font: FontEntry): string | null {
  switch (font.source) {
    case "google":
      return `https://fonts.google.com/specimen/${encodeURIComponent(font.familyName).replace(/%20/g, "+")}`;
    case "fontshare":
      return `https://www.fontshare.com/fonts/${encodeURIComponent(font.slug)}`;
    case "fontsource":
      return `https://fontsource.org/fonts/${encodeURIComponent(font.slug)}`;
    case "programmingfonts":
      return `https://www.programmingfonts.org/#${encodeURIComponent(font.slug)}`;
    case "codefonts":
    case "collletttivo":
    case "openfoundry":
      return font.homepage ?? null;
    case "local":
    case "system":
      return null;
    default: {
      const unreachable: never = font.source;
      return unreachable;
    }
  }
}

const FORMAT_BY_EXTENSION: Record<string, string> = {
  woff2: "woff2",
  woff: "woff",
  ttf: "truetype",
  otf: "opentype",
};

function fallbackStack(font: FontEntry): string {
  if (font.category === "monospace") return "monospace";
  if (font.category === "serif") return "serif";
  return "sans-serif";
}

/**
 * A copy-pasteable `@font-face`/`@import` block for the source that serves the font.
 * The CSS family the app uses is scoped (`typediff-gf-lora`) so it can never collide
 * with an installed face; what is copied here is the upstream name instead.
 */
export function cssSnippet(font: FontEntry): string | null {
  const family = font.familyName.replace(/["\\]/g, "");
  const usage = `\n\nbody {\n  font-family: "${family}", ${fallbackStack(font)};\n}`;

  switch (font.source) {
    case "google": {
      const tokens = font.weights.map(String);
      if (font.styles.includes("italic")) {
        tokens.push(...font.weights.map((weight) => `${weight}i`));
      }
      return `@import url("https://fonts.bunny.net/css?family=${encodeURIComponent(font.slug)}:${tokens.join(",")}&display=swap");${usage}`;
    }
    case "fontshare": {
      const tokens = (font.fontshareTokens ?? font.weights).join(",");
      return `@import url("https://api.fontshare.com/v2/css?f[]=${encodeURIComponent(font.slug)}@${tokens}&display=swap");${usage}`;
    }
    case "fontsource":
      return `@import url("https://cdn.jsdelivr.net/fontsource/css/${encodeURIComponent(font.slug)}@latest/index.css");${usage}`;
    case "programmingfonts":
    case "codefonts":
    case "collletttivo":
    case "openfoundry": {
      const files = faceFilesFor(font);
      if (files.length === 0) return null;
      const blocks = files.map((file) => {
        const ext = file.url.split("?")[0].split(".").pop() ?? "";
        return `@font-face {\n  font-family: "${family}";\n  src: url("${file.url}") format("${FORMAT_BY_EXTENSION[ext.toLowerCase()] ?? "woff2"}");\n  font-weight: ${file.weight};\n  font-style: ${file.style};\n  font-display: swap;\n}`;
      });
      return `${blocks.join("\n\n")}${usage}`;
    }
    case "local":
    case "system":
      return null;
    default: {
      const unreachable: never = font.source;
      return unreachable;
    }
  }
}
