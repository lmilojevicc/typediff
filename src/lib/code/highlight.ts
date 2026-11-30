import type { HighlighterCore } from "shiki/core";

/* Explicit maps, not template-string imports: Vite needs a literal specifier per chunk,
   and this way each grammar and theme is its own small lazy chunk. */
const LANG_LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  typescript: () => import("@shikijs/langs/typescript"),
  javascript: () => import("@shikijs/langs/javascript"),
  python: () => import("@shikijs/langs/python"),
  rust: () => import("@shikijs/langs/rust"),
  go: () => import("@shikijs/langs/go"),
  html: () => import("@shikijs/langs/html"),
  css: () => import("@shikijs/langs/css"),
  json: () => import("@shikijs/langs/json"),
  bash: () => import("@shikijs/langs/bash"),
  c: () => import("@shikijs/langs/c"),
  cpp: () => import("@shikijs/langs/cpp"),
  java: () => import("@shikijs/langs/java"),
  swift: () => import("@shikijs/langs/swift"),
  ruby: () => import("@shikijs/langs/ruby"),
  sql: () => import("@shikijs/langs/sql"),
  yaml: () => import("@shikijs/langs/yaml"),
  markdown: () => import("@shikijs/langs/markdown"),
  php: () => import("@shikijs/langs/php"),
  haskell: () => import("@shikijs/langs/haskell"),
  clojure: () => import("@shikijs/langs/clojure"),
  "common-lisp": () => import("@shikijs/langs/common-lisp"),
  pascal: () => import("@shikijs/langs/pascal"),
  perl: () => import("@shikijs/langs/perl"),
  r: () => import("@shikijs/langs/r"),
  xml: () => import("@shikijs/langs/xml"),
  kotlin: () => import("@shikijs/langs/kotlin"),
  lua: () => import("@shikijs/langs/lua"),
};

/* Prose and ASCII art: Shiki's built-in "text" needs no grammar. */
const PLAIN_LANGUAGES = new Set(["text", "ascii"]);

const THEME_LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  "tokyo-night": () => import("@shikijs/themes/tokyo-night"),
  dracula: () => import("@shikijs/themes/dracula"),
  "catppuccin-mocha": () => import("@shikijs/themes/catppuccin-mocha"),
  "catppuccin-latte": () => import("@shikijs/themes/catppuccin-latte"),
  "gruvbox-dark-medium": () => import("@shikijs/themes/gruvbox-dark-medium"),
  "gruvbox-light-medium": () => import("@shikijs/themes/gruvbox-light-medium"),
  "one-dark-pro": () => import("@shikijs/themes/one-dark-pro"),
  nord: () => import("@shikijs/themes/nord"),
  "github-dark": () => import("@shikijs/themes/github-dark"),
  "github-light": () => import("@shikijs/themes/github-light"),
  "solarized-dark": () => import("@shikijs/themes/solarized-dark"),
  "solarized-light": () => import("@shikijs/themes/solarized-light"),
  "rose-pine": () => import("@shikijs/themes/rose-pine"),
  monokai: () => import("@shikijs/themes/monokai"),
  "material-theme": () => import("@shikijs/themes/material-theme"),
  "material-theme-darker": () => import("@shikijs/themes/material-theme-darker"),
  "ayu-dark": () => import("@shikijs/themes/ayu-dark"),
  "night-owl": () => import("@shikijs/themes/night-owl"),
  "one-light": () => import("@shikijs/themes/one-light"),
  "catppuccin-frappe": () => import("@shikijs/themes/catppuccin-frappe"),
  "catppuccin-macchiato": () => import("@shikijs/themes/catppuccin-macchiato"),
  "vitesse-dark": () => import("@shikijs/themes/vitesse-dark"),
  "vitesse-light": () => import("@shikijs/themes/vitesse-light"),
  "kanagawa-wave": () => import("@shikijs/themes/kanagawa-wave"),
  "everforest-dark": () => import("@shikijs/themes/everforest-dark"),
  poimandres: () => import("@shikijs/themes/poimandres"),
  "min-light": () => import("@shikijs/themes/min-light"),
  "github-dark-dimmed": () => import("@shikijs/themes/github-dark-dimmed"),
};

export interface ThemeColors {
  bg: string;
  fg: string;
  dark: boolean;
  /** Muted foreground for line numbers and the title bar. */
  muted: string;
  blue: string;
  green: string;
  magenta: string;
}

export interface Highlighted {
  html: string;
  colors: ThemeColors;
}

let highlighterPromise: Promise<HighlighterCore> | null = null;
const loadedLangs = new Map<string, Promise<void>>();
const loadedThemes = new Map<string, Promise<void>>();
const results = new Map<string, Promise<Highlighted>>();
const settled = new Map<string, Highlighted>();
const MAX_RESULTS = 64;

function getHighlighter(): Promise<HighlighterCore> {
  // The JavaScript regex engine instead of Oniguruma: no WASM download or compile.
  highlighterPromise ??= Promise.all([
    import("shiki/core"),
    import("@shikijs/engine-javascript"),
  ]).then(([core, engine]) =>
    core.createHighlighterCore({
      themes: [],
      langs: [],
      engine: engine.createJavaScriptRegexEngine({ forgiving: true }),
    }),
  );
  return highlighterPromise;
}

function ensure(
  cache: Map<string, Promise<void>>,
  id: string,
  loaders: Record<string, () => Promise<{ default: unknown }>>,
  register: (mod: unknown) => Promise<void>,
): Promise<void> {
  let pending = cache.get(id);
  if (!pending) {
    const loader = loaders[id];
    if (!loader) return Promise.reject(new Error(`Unknown id ${id}`));
    pending = loader()
      .then((mod) => register(mod.default))
      .catch((err: unknown) => {
        // A failed chunk (offline) must be retryable on the next request.
        cache.delete(id);
        throw err;
      });
    cache.set(id, pending);
  }
  return pending;
}

function pick(colors: Record<string, string> | undefined, keys: string[], fallback: string): string {
  for (const key of keys) {
    const value = colors?.[key];
    if (value) return value;
  }
  return fallback;
}

/**
 * Highlights once per (language, theme, code); every pane and card that shows the same
 * snippet reuses the same HTML and only sets its own font-family.
 */
export function highlightCode(
  code: string,
  lang: string,
  theme: string,
): Promise<Highlighted> {
  const key = `${lang}\u0000${theme}\u0000${code}`;
  const hit = results.get(key);
  if (hit) return hit;
  const promise = (async (): Promise<Highlighted> => {
    const hl = await getHighlighter();
    const plain = PLAIN_LANGUAGES.has(lang);
    await Promise.all([
      plain
        ? undefined
        : ensure(loadedLangs, lang, LANG_LOADERS, (mod) =>
            hl.loadLanguage(mod as Parameters<HighlighterCore["loadLanguage"]>[0]),
          ),
      ensure(loadedThemes, theme, THEME_LOADERS, (mod) =>
        hl.loadTheme(mod as Parameters<HighlighterCore["loadTheme"]>[0]),
      ),
    ]);
    const resolved = hl.getTheme(theme);
    const dark = resolved.type !== "light";
    const c = resolved.colors;
    const html = hl.codeToHtml(code, { lang: plain ? "text" : lang, theme });
    return {
      html,
      colors: {
        bg: resolved.bg,
        fg: resolved.fg,
        dark,
        muted: pick(c, ["editorLineNumber.foreground", "editorLineNumber.activeForeground"], resolved.fg),
        blue: pick(c, ["terminal.ansiBlue"], dark ? "#7aa2f7" : "#2e7de9"),
        green: pick(c, ["terminal.ansiGreen"], dark ? "#9ece6a" : "#587539"),
        magenta: pick(c, ["terminal.ansiMagenta"], dark ? "#bb9af7" : "#9854f1"),
      },
    };
  })();
  promise.then(
    (value) => settled.set(key, value),
    () => results.delete(key),
  );
  results.set(key, promise);
  if (results.size > MAX_RESULTS) {
    const oldest = results.keys().next().value;
    if (oldest !== undefined) {
      results.delete(oldest);
      settled.delete(oldest);
    }
  }
  return promise;
}

/** Synchronous peek so a remounting pane can skip the skeleton frame. */
export function peekHighlighted(
  code: string,
  lang: string,
  theme: string,
): Highlighted | undefined {
  return settled.get(`${lang}\u0000${theme}\u0000${code}`);
}

const templates = new Map<string, HTMLTemplateElement>();

/**
 * Parses the HTML once; callers clone the <pre>. Ten cards showing one snippet cost one
 * parse instead of ten innerHTML assignments.
 */
export function cloneHighlighted(html: string): Node {
  let template = templates.get(html);
  if (!template) {
    template = document.createElement("template");
    template.innerHTML = html;
    templates.set(html, template);
    if (templates.size > MAX_RESULTS) {
      const oldest = templates.keys().next().value;
      if (oldest !== undefined) templates.delete(oldest);
    }
  }
  return template.content.cloneNode(true);
}
