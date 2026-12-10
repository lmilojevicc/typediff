import type { JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { DEFAULT_SNIPPETS } from "../../lib/code/samples";
import { markOverflowX } from "../../lib/code/overflow";
import type { CodeTags } from "../../lib/codeTags";
import type { CodeSettings, FontEntry } from "../../types";
import {
  CodeBlock,
  CodeSkeleton,
  NerdExtras,
  codeFontStyle,
  themeVars,
  useHighlighted,
  useNerdFamily,
} from "./CodeParts";

const CARD_LINES = 9;

export function snippetFor(settings: CodeSettings): string {
  return (
    settings.snippets[settings.language] ??
    DEFAULT_SNIPPETS[settings.language] ??
    ""
  );
}

/** The card preview: the head of the snippet, highlighted once for every card. */
export function CodeSample({
  font,
  settings,
  tags,
}: {
  font: FontEntry;
  settings: CodeSettings;
  tags?: CodeTags;
}): JSX.Element {
  const headLines = snippetFor(settings).split("\n").slice(0, CARD_LINES);
  const head = headLines.join("\n");
  const { result, failed } = useHighlighted(head, settings.language, settings.theme);
  // With Nerd Font on, the code itself is drawn in the patched release, not just the icons.
  const { family: nerdFamily } = useNerdFamily(font, tags, settings.nerdGlyphs);
  // The preview clips instead of scrolling, so a wide line is cut at the card edge with
  // nothing to show for it. The mark is refreshed on every render: the size, the features
  // and a late face all change the width without changing the card's own box.
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return undefined;
    const mark = (): void => {
      for (const el of card.querySelectorAll<HTMLElement>(".code-block")) {
        markOverflowX(el);
      }
    };
    const frame = window.requestAnimationFrame(mark);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mark);
    observer?.observe(card);
    // A card below the fold is laid out but reports no observer callback, so the window
    // is the one signal every card gets when its width changes.
    window.addEventListener("resize", mark);
    document.fonts?.addEventListener?.("loadingdone", mark);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", mark);
      document.fonts?.removeEventListener?.("loadingdone", mark);
    };
  });
  return (
    <div
      ref={cardRef}
      className={`code-card ${settings.wrap ? "is-wrap" : ""}`}
      style={{
        ...themeVars(result?.colors),
        ...codeFontStyle(font, settings),
        fontFamily: nerdFamily,
      }}
      data-scheme={result?.colors.dark === false ? "light" : "dark"}
    >
      {result ? (
        <CodeBlock html={result.html} numbered={false} />
      ) : failed ? (
        <pre className="code-card__plain">{head}</pre>
      ) : (
        <CodeSkeleton lines={headLines.length} />
      )}
      {settings.nerdGlyphs && <NerdExtras font={font} tags={tags} tree={false} />}
    </div>
  );
}
