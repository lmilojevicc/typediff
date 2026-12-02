import type { JSX } from "preact";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  codeFeatureSettings,
  CODE_LANGUAGES,
  CODE_THEMES,
} from "../../lib/code/catalog";
import {
  cloneHighlighted,
  highlightCode,
  peekHighlighted,
  type Highlighted,
  type ThemeColors,
} from "../../lib/code/highlight";
import {
  FILE_TREE,
  NERD_GLYPH_STRIP,
  POWERLINE_ARROW,
  PROMPT_SEGMENTS,
} from "../../lib/code/samples";
import type { CodeTags } from "../../lib/codeTags";
import { quoteFamily } from "../../lib/family";
import { ensureNerdFont, nerdCssFamily } from "../../lib/nerdfonts";
import { SlidersIcon } from "../Icons";
import type { CodeSettings, FontEntry } from "../../types";

export function useHighlighted(
  code: string,
  lang: string,
  theme: string,
): { result: Highlighted | null; failed: boolean; current: boolean } {
  const [state, setState] = useState<{
    key: string;
    result: Highlighted | null;
    failed: boolean;
  }>(() => ({
    key: "",
    result: peekHighlighted(code, lang, theme) ?? null,
    failed: false,
  }));
  const key = `${lang}\u0000${theme}\u0000${code}`;
  useEffect(() => {
    const ready = peekHighlighted(code, lang, theme);
    if (ready) {
      setState({ key, result: ready, failed: false });
      return undefined;
    }
    let cancelled = false;
    highlightCode(code, lang, theme).then(
      (result) => {
        if (!cancelled) setState({ key, result, failed: false });
      },
      () => {
        if (!cancelled) setState((prev) => ({ ...prev, key, failed: true }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [code, lang, theme, key]);
  // While a new language or theme loads, keep showing the previous result rather than
  // flashing the skeleton on every keystroke in the snippet editor. `current` says
  // whether the result is for this exact code, for the editor's overlay.
  return {
    result: state.result,
    failed: state.failed && state.key === key,
    current: state.key === key || (state.key === "" && state.result !== null),
  };
}

/** Theme colours as custom properties, so CSS can paint panes without re-rendering. */
export function themeVars(colors: ThemeColors | undefined): Record<string, string> {
  if (!colors) return {};
  return {
    "--code-bg": colors.bg,
    "--code-fg": colors.fg,
    "--code-muted": colors.muted,
    "--code-blue": colors.blue,
    "--code-green": colors.green,
    "--code-magenta": colors.magenta,
  };
}

export function codeFontStyle(
  font: FontEntry,
  settings: Pick<
    CodeSettings,
    "fontSizePx" | "lineHeight" | "ligatures" | "slashedZero"
  >,
): Record<string, string> {
  return {
    fontFamily: `${quoteFamily(font.cssFamily)}, ui-monospace, monospace`,
    fontSize: `${settings.fontSizePx}px`,
    lineHeight: String(settings.lineHeight),
    // calt carries most coding ligatures (Fira Code, JetBrains Mono); liga the rest.
    fontVariantLigatures: settings.ligatures ? "normal" : "none",
    fontFeatureSettings: codeFeatureSettings(settings),
  };
}

/** Inserts a clone of the shared parsed <pre>; the HTML string is parsed once in total. */
export function CodeBlock({
  html,
  numbered = true,
}: {
  html: string;
  numbered?: boolean;
}): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.replaceChildren(cloneHighlighted(html));
    const pre = host.querySelector("pre");
    // Shiki marks the <pre> focusable; the pane is the one keyboard stop.
    pre?.removeAttribute("tabindex");
    // Machine translation rewrites the token spans and the code stops being the code.
    pre?.setAttribute("translate", "no");
  }, [html]);
  return (
    <div
      ref={hostRef}
      className={`code-block ${numbered ? "code-block--numbered" : ""}`}
    />
  );
}

export function CodeSkeleton({ lines = 10 }: { lines?: number }): JSX.Element {
  return (
    <div className="code-skeleton" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span
          key={i}
          className="code-skeleton__bar"
          style={{ width: `${30 + ((i * 37) % 55)}%` }}
        />
      ))}
    </div>
  );
}

/**
 * Whether the patched face for this family has really arrived. `document.fonts.check()`
 * cannot answer this: it reports true for a family nothing has registered, which would
 * mark tofu as the font's own. The face list can.
 */
function nerdFaceState(family: string): "missing" | "loading" | "loaded" {
  const wanted = family.replace(/["']/g, "");
  let seen = false;
  let loaded = false;
  document.fonts.forEach((face) => {
    if (face.family.replace(/["']/g, "") !== wanted) return;
    seen = true;
    if (face.status === "loaded") loaded = true;
  });
  return loaded ? "loaded" : seen ? "loading" : "missing";
}

/**
 * The icon samples draw in the font's patched Nerd Font release when one can be loaded,
 * so the comparison shows the icons that font would really get. Without one the font
 * itself is used and the icons show as tofu, which is the honest answer; `ready` says
 * whether the patched face is really behind them, so the strip can mark the rest.
 */
function useNerdFamily(
  font: FontEntry,
  tags: CodeTags | undefined,
): { family: string; ready: boolean } {
  const folder = tags?.nerdFolder;
  const [ready, setReady] = useState(
    () => folder !== undefined && nerdFaceState(nerdCssFamily(folder)) === "loaded",
  );
  useEffect(() => {
    if (!folder) {
      setReady(false);
      return undefined;
    }
    const family = nerdCssFamily(folder);
    let cancelled = false;
    const settle = (): void => {
      if (!cancelled) setReady(nerdFaceState(family) === "loaded");
    };
    if (nerdFaceState(family) === "loaded") {
      setReady(true);
      return undefined;
    }
    setReady(false);
    // Registering the faces costs nothing; loading fetches one ~2.5 MB face, which the
    // browser would fetch anyway for the icons below.
    void ensureNerdFont(folder)
      .then(() => document.fonts.load(`1em "${family}"`))
      .then(settle)
      .catch(() => {
        // A missing patched face is not an error: the strip then shows the fallback.
      });
    return () => {
      cancelled = true;
    };
  }, [folder]);
  const own = `${quoteFamily(font.cssFamily)}, ui-monospace, monospace`;
  return { family: folder ? `"${nerdCssFamily(folder)}", ${own}` : own, ready };
}

export function NerdNote({ tags }: { tags: CodeTags | undefined }): JSX.Element | null {
  if (tags?.nerdFolder) return null;
  return (
    <p className="code-nerd__note">
      {tags?.nerd
        ? "Nerd Font version is a download only; icons can't be previewed"
        : "No Nerd Font version"}
    </p>
  );
}

interface NerdProps {
  font: FontEntry;
  tags: CodeTags | undefined;
}

/** Powerline prompt and devicon file tree, in the font's Nerd Font version if it has one. */
export function NerdExtras({
  font,
  tags,
  tree = true,
}: NerdProps & { tree?: boolean }): JSX.Element {
  const { family: fontFamily } = useNerdFamily(font, tags);
  return (
    <div className="code-nerd" style={{ fontFamily }} aria-label="Nerd Font glyph sample">
      <div className="code-nerd__prompt">
        {PROMPT_SEGMENTS.map((seg, i) => {
          const next = PROMPT_SEGMENTS[i + 1];
          return (
            <span key={seg.text} className="code-nerd__segment-wrap">
              <span className={`code-nerd__segment tone-${seg.tone}`}>
                {seg.text}
              </span>
              <span
                className={`code-nerd__arrow from-${seg.tone} ${next ? `next-${next.tone}` : "is-last"}`}
              >
                {POWERLINE_ARROW}
              </span>
            </span>
          );
        })}
        <span className="code-nerd__cursor"> bun dev</span>
      </div>
      {tree && (
        <pre className="code-nerd__tree">{FILE_TREE.join("\n")}</pre>
      )}
    </div>
  );
}

export function GlyphStrip({ font, tags }: NerdProps): JSX.Element {
  const { family: fontFamily, ready } = useNerdFamily(font, tags);
  const fallback = !ready;
  return (
    <>
      <ul
        className="glyph-strip"
        style={{ fontFamily }}
        aria-label="Nerd Font icons with codepoints"
      >
        {NERD_GLYPH_STRIP.map((g) => (
          <li
            key={g.code}
            className={`glyph-strip__item ${fallback ? "is-fallback" : ""}`}
            title={
              fallback
                ? `${g.name} (drawn by a fallback font)`
                : g.name
            }
          >
            <span className="glyph-strip__char">{g.char}</span>
            <span className="glyph-strip__code">U+{g.code}</span>
          </li>
        ))}
      </ul>
      {fallback && (
        <p className="glyph-strip__legend">
          Dimmed icons come from a fallback font, not this face.
        </p>
      )}
    </>
  );
}

interface CodeControlsProps {
  settings: CodeSettings;
  onChange: (patch: Partial<CodeSettings>) => void;
  /** Size and line height live in Compare; Browse keeps its bar short. */
  compact?: boolean;
}

export function CodeControls({
  settings,
  onChange,
  compact = false,
}: CodeControlsProps): JSX.Element {
  // Below 40em the secondary controls fold behind "Options"; wider, the button is hidden
  // and the wrapper dissolves into the row (see .code-controls__more).
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  return (
    <div className="code-controls">
      <label className="mini-control">
        <span>Language</span>
        <select
          className="select-control select-control--sm"
          value={settings.language}
          onChange={(e) =>
            onChange({ language: (e.target as HTMLSelectElement).value })
          }
        >
          {CODE_LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <label className="mini-control">
        <span>Theme</span>
        <select
          className="select-control select-control--sm"
          value={settings.theme}
          onChange={(e) => onChange({ theme: (e.target as HTMLSelectElement).value })}
        >
          {[true, false].map((dark) => (
            <optgroup key={String(dark)} label={dark ? "Dark" : "Light"}>
              {CODE_THEMES.filter((t) => t.dark === dark).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="mini-toggle code-controls__toggle"
        aria-expanded={moreOpen}
        aria-controls={moreId}
        onClick={() => setMoreOpen((open) => !open)}
      >
        <SlidersIcon size={16} />
        <span>Options</span>
      </button>
      <div id={moreId} className={`code-controls__more ${moreOpen ? "is-open" : ""}`}>
        {!compact && (
          <>
            <label className="mini-control code-controls__range">
              <span>Size</span>
              <input
                type="range"
                min={9}
                max={32}
                step={1}
                value={settings.fontSizePx}
                onInput={(e) =>
                  onChange({ fontSizePx: Number((e.target as HTMLInputElement).value) })
                }
              />
              <output className="tabular">{settings.fontSizePx}px</output>
            </label>
            <label className="mini-control code-controls__range">
              <span>Line height</span>
              <input
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={settings.lineHeight}
                onInput={(e) =>
                  onChange({ lineHeight: Number((e.target as HTMLInputElement).value) })
                }
              />
              <output className="tabular">{settings.lineHeight.toFixed(2)}</output>
            </label>
          </>
        )}
        <button
          type="button"
          className={`mini-toggle ${settings.ligatures ? "is-active" : ""}`}
          aria-pressed={settings.ligatures}
          title="Ligatures (font-variant-ligatures, calt)"
          onClick={() => onChange({ ligatures: !settings.ligatures })}
        >
          Ligatures
        </button>
        <button
          type="button"
          className={`mini-toggle ${settings.wrap ? "is-active" : ""}`}
          aria-pressed={settings.wrap}
          title="Soft-wrap long lines; off scrolls the panes sideways instead of clipping them"
          onClick={() => onChange({ wrap: !settings.wrap })}
        >
          Wrap
        </button>
        <button
          type="button"
          className={`mini-toggle ${settings.slashedZero ? "is-active" : ""}`}
          aria-pressed={settings.slashedZero}
          title="Slashed zero: asks for font-feature-settings 'zero' 1. Many hosted files ship without the feature, so a face that does not change may simply not have it."
          onClick={() => onChange({ slashedZero: !settings.slashedZero })}
        >
          Slashed zero
        </button>
        <button
          type="button"
          className={`mini-toggle ${settings.nerdGlyphs ? "is-active" : ""}`}
          aria-pressed={settings.nerdGlyphs}
          title="Icon strip, powerline prompt and file tree, drawn with each font's Nerd Font version"
          onClick={() => onChange({ nerdGlyphs: !settings.nerdGlyphs })}
        >
          Nerd Font glyphs
        </button>
      </div>
    </div>
  );
}
