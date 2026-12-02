/**
 * Regenerates src/data/collletttivo.json and src/data/openfoundry.json: two libre
 * foundries whose files load cross-origin, listed as sources of their own.
 *
 * - Collletttivo (collletttivo.it): each typeface's styles come from the site's Nuxt
 *   payload (weight, style, width, tags), its files from the family's GitHub repo through
 *   jsDelivr, pinned to the repo's current commit. A width (Condensed, Expanded, ...) is
 *   a family of its own, the way Google lists them, so every face fits one weight axis.
 * - Open Foundry (open-foundry.com): each family's page carries its licence and
 *   classification; the faces are read from the foundry's own webfont stylesheet.
 *
 * Every family the foundry publishes is listed, even one another source also carries:
 * the app folds same-named families into one card with a source switch, and the source
 * filter shows this foundry's copy.
 *
 * Run with: bun scripts/build-foundries-index.ts  (GITHUB_TOKEN is used when set)
 */
import { writeFileSync } from "node:fs";

const UA = { "User-Agent": "Mozilla/5.0 (typediff index build)" };

type Category = "sans-serif" | "serif" | "monospace" | "display" | "handwriting";

interface Face {
  weight: number;
  style: string;
  url: string;
}

interface Family {
  slug: string;
  name: string;
  category: Category;
  license: string;
  homepage: string;
  designers: string[];
  faces: Face[];
}

/** Progress and skips go to stderr, so a run shows what it left out and why. */
const note = (line: string): void => {
  process.stderr.write(`${line}\n`);
};

const matchName = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

async function getText(url: string, headers: Record<string, string> = UA): Promise<string> {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

const getJson = async <T>(url: string, headers?: Record<string, string>): Promise<T> =>
  JSON.parse(await getText(url, headers)) as T;

function githubHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN;
  return {
    ...UA,
    Accept: "application/vnd.github+json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/* Nuxt serialises its payload with devalue: a flat array where objects and arrays hold
   indices into it. This resolves one index into plain data. */
function devalue(table: unknown[], index: number, depth = 0): unknown {
  const value = table[index];
  if (depth > 12) return undefined;
  if (Array.isArray(value)) {
    if (
      typeof value[0] === "string" &&
      ["ShallowReactive", "Reactive", "Ref", "ShallowRef"].includes(value[0])
    ) {
      return devalue(table, value[1] as number, depth + 1);
    }
    return value.map((item) => (typeof item === "number" ? devalue(table, item, depth + 1) : item));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = typeof item === "number" ? devalue(table, item, depth + 1) : item;
    }
    return out;
  }
  return value;
}

/* ---------------------------------- Collletttivo --------------------------------- */

interface CollStyle {
  name: string;
  weight: number;
  style: string;
  stretch: string;
}

interface CollTypeface {
  name: string;
  handle: string;
  tags: string[];
  pricing: string;
  designers: Array<{ people_id: { name: string; surname: string } }>;
  font_families: Array<{ name: string | null; font_styles: CollStyle[] }>;
}

/* Words that name a weight or slope; what is left of a style name is its width. */
const WEIGHT_WORDS = new Set([
  "thin", "hairline", "extralight", "ultralight", "light", "book", "regular", "normal",
  "medium", "demi", "semibold", "demibold", "bold", "extrabold", "ultrabold", "black",
  "heavy", "dark", "italic", "oblique", "extra",
]);

/* The site and the repo disagree on a few file names. */
const COLL_FILE_ALIASES: Record<string, string> = {
  "sprat:condensedregular": "Sprat-CondesedRegular.woff2",
};

function collCategory(tags: string[]): Category {
  const has = (t: string) => tags.includes(t);
  if (has("Monospaced")) return "monospace";
  if (has("Text") && has("Sans") && !has("Serif")) return "sans-serif";
  if (has("Text") && has("Serif")) return "serif";
  if (has("Display")) return "display";
  if (has("Serif")) return "serif";
  return "sans-serif";
}

function widthLabel(style: CollStyle): string {
  if (style.stretch === "normal") return "";
  return style.name
    .split(/\s+/)
    .filter((word) => !WEIGHT_WORDS.has(word.toLowerCase()))
    .join(" ");
}

async function collletttivo(): Promise<Family[]> {
  const repos = await getJson<
    Array<{ name: string; default_branch: string; license: { spdx_id: string } | null }>
  >("https://api.github.com/users/collletttivo/repos?per_page=100", githubHeaders());
  const index = await getText("https://www.collletttivo.it/typefaces");
  const handles = [...new Set([...index.matchAll(/href="\/typefaces\/([a-z0-9-]+)"/g)].map((m) => m[1]))];

  const out: Family[] = [];
  for (const handle of handles) {
    const repo = repos.find((r) => r.name === handle);
    if (!repo) {
      note(`collletttivo: ${handle} has no repo, skipped`);
      continue;
    }
    const license = repo.license?.spdx_id ?? "";
    if (license !== "OFL-1.1") {
      note(`collletttivo: ${handle} is ${license || "unlicensed"}, skipped`);
      continue;
    }
    const table = await getJson<unknown[]>(
      `https://www.collletttivo.it/typefaces/${handle}/_payload.json`,
    );
    const data = devalue(table, 0) as { data: Record<string, unknown> };
    const typeface = Object.values(data.data).find(
      (v): v is CollTypeface => !!v && typeof v === "object" && (v as CollTypeface).handle === handle,
    );
    if (!typeface || typeface.pricing !== "free") {
      note(`collletttivo: ${handle} has no free typeface entry, skipped`);
      continue;
    }

    const commit = await getJson<{ sha: string }>(
      `https://api.github.com/repos/collletttivo/${handle}/commits/${repo.default_branch}`,
      githubHeaders(),
    );
    const listing = await getJson<{ files: Array<{ name: string }> }>(
      `https://data.jsdelivr.com/v1/packages/gh/collletttivo/${handle}@${commit.sha}?structure=flat`,
    );
    const woff2 = listing.files
      .map((f) => f.name)
      .filter((name) => name.endsWith(".woff2") && !/VF\.woff2$/i.test(name));
    const fileFor = (familyName: string | null, style: CollStyle): string | undefined => {
      const want = matchName(`${typeface.name}${familyName ?? ""}${style.name}`);
      const alias = COLL_FILE_ALIASES[`${handle}:${matchName(style.name)}`];
      return woff2.find((path) => {
        const file = path.split("/").pop() ?? "";
        return alias ? file === alias : matchName(file.replace(/\.woff2$/, "")) === want;
      });
    };

    const designers = typeface.designers.map((d) => `${d.people_id.name} ${d.people_id.surname}`);
    const groups = new Map<string, Family>();
    for (const fam of typeface.font_families) {
      for (const style of fam.font_styles) {
        let path = fileFor(fam.name, style);
        // A one-face typeface often drops "Regular" from its file name.
        if (!path && typeface.font_families.length === 1 && fam.font_styles.length === 1) {
          path = woff2.length === 1 ? woff2[0] : undefined;
        }
        if (!path) {
          note(`collletttivo: no file for ${typeface.name} ${fam.name ?? ""} ${style.name}`);
          continue;
        }
        const name = [typeface.name, fam.name, widthLabel(style)].filter(Boolean).join(" ");
        const slug = matchName(name) === matchName(typeface.name)
          ? handle
          : name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        let group = groups.get(slug);
        if (!group) {
          group = {
            slug,
            name,
            category: collCategory(typeface.tags),
            license,
            homepage: `https://www.collletttivo.it/typefaces/${handle}`,
            designers,
            faces: [],
          };
          groups.set(slug, group);
        }
        group.faces.push({
          weight: style.weight,
          style: style.style === "italic" ? "italic" : "normal",
          url: `https://cdn.jsdelivr.net/gh/collletttivo/${handle}@${commit.sha}${path}`,
        });
      }
    }
    out.push(...groups.values());
  }
  return out;
}

/* ---------------------------------- Open Foundry --------------------------------- */

interface OfFont {
  name: string;
  slug: string;
  classification?: string;
  licence?: { name: string; slug: string };
  creator?: Array<{ name: string }>;
}

const OF_LICENSES: Record<string, string> = {
  "sil-open-font-license-1-1": "OFL-1.1",
  "cc0-1-0": "CC0-1.0",
  "gust-font-license-1-0": "GUST-Font-License",
  "gnu-general-public-license-3-0": "GPL-3.0",
};

const OF_CATEGORY: Record<string, Category> = {
  serif: "serif",
  "sans-serif": "sans-serif",
  sans: "sans-serif",
  monospace: "monospace",
  mono: "monospace",
  display: "display",
  script: "handwriting",
  handwriting: "handwriting",
};

/* Where the foundry's classification is wrong for a comparison tool. */
const OF_CATEGORY_FIX: Record<string, Category> = {
  "mplus-mtype-1": "monospace",
};

function nuxtData(html: string): unknown[] {
  const match = /<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!match) throw new Error("no __NUXT_DATA__");
  return JSON.parse(match[1]) as unknown[];
}

/** The stylesheet's faces, grouped by its font-family (a width can be a family). */
function parseFaces(css: string, base: string): Map<string, Face[]> {
  const families = new Map<string, Face[]>();
  for (const block of css.match(/@font-face\s*{[^}]*}/g) ?? []) {
    const family = /font-family:\s*["']?([^"';]+)/.exec(block)?.[1]?.trim() ?? "";
    const url = /url\(["']?([^"')]+\.woff2)["']?\)/.exec(block)?.[1];
    const weight = Number(/font-weight:\s*(\d+)/.exec(block)?.[1] ?? 400);
    const style = /font-style:\s*italic/.test(block) ? "italic" : "normal";
    if (!url) continue;
    const faces = families.get(family) ?? [];
    faces.push({ weight, style, url: new URL(url, base).href });
    families.set(family, faces);
  }
  return families;
}

async function openFoundry(): Promise<Family[]> {
  const index = nuxtData(await getText("https://www.open-foundry.com/fonts"));
  const slugs = new Set<string>();
  for (const value of index) {
    if (value && typeof value === "object" && !Array.isArray(value) && "instances" in value) {
      const slug = index[(value as { slug: number }).slug];
      if (typeof slug === "string") slugs.add(slug);
    }
  }

  const out: Family[] = [];
  for (const slug of [...slugs].toSorted()) {
    const table = nuxtData(await getText(`https://www.open-foundry.com/fonts/${slug}`));
    const at = table.findIndex(
      (v) =>
        !!v && typeof v === "object" && !Array.isArray(v) && "classification" in v &&
        table[(v as { slug: number }).slug] === slug,
    );
    if (at < 0) {
      note(`open foundry: ${slug} has no font entry, skipped`);
      continue;
    }
    const font = devalue(table, at) as OfFont;
    const license = OF_LICENSES[font.licence?.slug ?? ""];
    if (!license) {
      note(`open foundry: ${font.name} is "${font.licence?.name ?? "unlicensed"}" (${font.licence?.slug ?? "-"}), skipped`);
      continue;
    }
    const base = `https://fonts.open-foundry.com/${slug}/`;
    const groups = parseFaces(await getText(`${base}stylesheet.css`), base);
    if (groups.size === 0) {
      note(`open foundry: ${font.name} has no woff2 faces, skipped`);
      continue;
    }
    for (const [cssFamily, faces] of groups) {
      // "tex-gyre-heros-condensed" next to "tex-gyre-heros": a width of its own.
      const rest = cssFamily.startsWith(slug) ? cssFamily.slice(slug.length) : "";
      const suffix = rest
        .split("-")
        .filter(Boolean)
        .map((word) => word[0].toUpperCase() + word.slice(1))
        .join(" ");
      out.push({
        slug: suffix ? `${slug}${rest}` : slug,
        name: suffix ? `${font.name} ${suffix}` : font.name,
        category:
          OF_CATEGORY_FIX[slug] ??
          OF_CATEGORY[(font.classification ?? "").toLowerCase()] ??
          "sans-serif",
        license,
        homepage: `https://www.open-foundry.com/fonts/${slug}`,
        designers: (font.creator ?? []).map((c) => c.name),
        faces,
      });
    }
  }
  return out;
}

/* ------------------------------------- Write ------------------------------------- */

function write(file: string, families: Family[]): void {
  const sorted = families
    .map((f) => ({
      ...f,
      faces: f.faces.toSorted((a, b) => a.weight - b.weight || a.style.localeCompare(b.style)),
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
  writeFileSync(new URL(`../src/data/${file}`, import.meta.url), `${JSON.stringify(sorted, null, 2)}\n`);
  note(`${file}: ${sorted.length} families, ${sorted.reduce((n, f) => n + f.faces.length, 0)} faces`);
}

write("collletttivo.json", await collletttivo());
write("openfoundry.json", await openFoundry());
