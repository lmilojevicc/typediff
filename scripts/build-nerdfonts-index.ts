/**
 * Regenerates src/data/nerdfonts-styles.json from the Nerd Fonts git tree at a pinned tag.
 *
 * Nerd Fonts is not a browsable source; the index answers two questions about a font
 * from any source: does it have a patched Nerd Font release (the "Nerd Font version"
 * filter), and if its files are reachable, which ones (Code mode draws the icon samples
 * with the patched face). Each patched face is ~2.5 MB, so the app needs to know which
 * weights exist before it loads anything. Families that ship only as release archives
 * are listed by name: they count for the filter, but nothing can be loaded from them.
 * Run with: bun scripts/build-nerdfonts-index.ts
 */
import { writeFileSync } from "node:fs";

const TAG = "v3.5.1";
const REPO = "ryanoasis/nerd-fonts";
const OUT = new URL("../src/data/nerdfonts-styles.json", import.meta.url);

/* Folders that ship several families; the default pick (prefix equal to patchedName,
   else the one with most faces) lands on a variant nobody would compare first. */
const PREFERRED_PREFIX: Record<string, string> = {
  BigBlueTerminal: "BigBlueTermPlus",
  Gohu: "GohuFont14",
  LiberationMono: "LiterationMono",
  MPlus: "M+1Code",
  Meslo: "MesloLGM",
  Noto: "NotoSansM",
  ProFont: "ProFontIIx",
  ProggyClean: "ProggyClean",
  "iA-Writer": "iMWritingMono",
};

/* Style names whose weight/slope CSS can express; widths (Condensed) and pixel sizes are
   other axes and would collide with the Regular face under one family. */
const STYLE_RE =
  /^(Thin|ExtraLight|Light|SemiLight|Retina|Regular|Book|Medium|SemiBold|Bold|ExtraBold|Black|Heavy)?(Italic|Oblique)?$/;

interface TreeEntry {
  path: string;
  type: string;
  sha: string;
}

async function getTree(sha: string, recursive: boolean): Promise<TreeEntry[]> {
  const res = await fetch(
    `https://api.github.com/repos/${REPO}/git/trees/${sha}${recursive ? "?recursive=1" : ""}`,
    { headers: { Accept: "application/vnd.github+json" } },
  );
  if (!res.ok) throw new Error(`GitHub trees ${sha}: ${res.status}`);
  const body = (await res.json()) as { tree: TreeEntry[]; truncated: boolean };
  if (body.truncated) throw new Error(`tree ${sha} truncated`);
  return body.tree;
}

const normalize = (s: string): string => s.replace(/[^a-z0-9+]/gi, "").toLowerCase();

const catalogRes = await fetch(
  `https://raw.githubusercontent.com/${REPO}/${TAG}/bin/scripts/lib/fonts.json`,
);
const catalog = (await catalogRes.json()) as {
  fonts: Array<{ folderName: string; patchedName: string; unpatchedName: string }>;
};

const root = await getTree(TAG, false);
const patched = root.find((e) => e.path === "patched-fonts");
if (!patched) throw new Error("no patched-fonts in tree");
const files = (await getTree(patched.sha, true)).filter(
  (e) => e.type === "blob" && /NerdFont-[^/]+\.(ttf|otf)$/.test(e.path),
);

interface Group {
  dir: string;
  file: string;
  ext: string;
  faces: string[];
  /** Upstream and patched family names, as the app matches them (lowercase alnum). */
  names?: string[];
}

const matchName = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const families: Record<string, Group> = {};
const releaseOnly: string[] = [];
for (const { folderName, patchedName, unpatchedName } of catalog.fonts) {
  const names = Array.from(
    new Set([unpatchedName, patchedName].filter(Boolean).map(matchName)),
  );
  const groups = new Map<string, Group>();
  for (const { path } of files) {
    if (!path.startsWith(`${folderName}/`)) continue;
    const match = /^(.*)\/([^/]+)NerdFont-([^/.]+)\.(ttf|otf)$/.exec(path);
    if (!match) continue;
    const [, dir, file, style, ext] = match;
    if (!STYLE_RE.test(style)) continue;
    const key = `${dir}/${file}/${ext}`;
    const group = groups.get(key) ?? { dir, file, ext, faces: [] };
    group.faces.push(style);
    groups.set(key, group);
  }
  // TTF and OTF of the same family can both exist; TTF hints better on Windows.
  const candidates = Array.from(groups.values()).toSorted(
    (a, b) =>
      b.faces.length - a.faces.length ||
      (a.ext === "ttf" ? -1 : 1) - (b.ext === "ttf" ? -1 : 1),
  );
  const preferred = PREFERRED_PREFIX[folderName];
  const pick =
    candidates.find((g) => preferred && g.file === preferred) ??
    candidates.find((g) => normalize(g.file) === normalize(patchedName)) ??
    candidates[0];
  if (!pick) {
    releaseOnly.push(...names);
    continue;
  }
  families[folderName] = { ...pick, faces: pick.faces.toSorted(), names };
}

writeFileSync(
  OUT,
  `${JSON.stringify({ tag: TAG, families, releaseOnly: releaseOnly.toSorted() }, null, 1)}\n`,
);
process.stdout.write(
  `wrote ${Object.keys(families).length}/${catalog.fonts.length} families to ${OUT.pathname}\n`,
);
