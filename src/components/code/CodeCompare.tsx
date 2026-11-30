import type { JSX } from "preact";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { CODE_LAYOUTS } from "../../lib/code/catalog";
import { markOverflowX } from "../../lib/code/overflow";
import type { CodeTags } from "../../lib/codeTags";
import { formatSourceLabel } from "../../lib/fontLoader";
import { knownFontState } from "../../lib/fontReady";
import { MOTION } from "../../lib/motion";
import { useAnimatedList, useWidthPresence } from "../../lib/usePresence";
import type { CodeSettings, FontEntry } from "../../types";
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon, InfoIcon, PinIcon } from "../Icons";
import { LoadFailedBadge, useFontFailures } from "../LoadFailedBadge";
import {
  CodeBlock,
  CodeControls,
  CodeSkeleton,
  GlyphStrip,
  NerdExtras,
  NerdNote,
  codeFontStyle,
  themeVars,
  useHighlighted,
} from "./CodeParts";
import { zeroNote } from "../../lib/code/zero";
import { snippetFor } from "./CodeSample";

const AB_KEY = "typediff:code-ab-v1";

const DRAG_TYPE = "application/x-typediff-font";

type Role = "a" | "b";

interface Pair {
  a: string | null;
  b: string | null;
}

function readPair(): Pair {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(AB_KEY) ?? "null");
    if (parsed && typeof parsed === "object") {
      const { a, b } = parsed as Record<string, unknown>;
      return {
        a: typeof a === "string" ? a : null,
        b: typeof b === "string" ? b : null,
      };
    }
  } catch {
    // ignore
  }
  return { a: null, b: null };
}

function isTypingTarget(el: HTMLElement): boolean {
  return Boolean(el.closest("input, textarea, select, [contenteditable]"));
}

/** What a tab shows. A leaving tab keeps its last one, so it keeps its badge. */
interface Tab {
  font: FontEntry;
  isA: boolean;
  isB: boolean;
  showing: boolean;
}

const tabKey = (tab: Tab): string => tab.font.id;

interface PaneSwitchProps {
  side: Role;
  font: FontEntry;
  shown: boolean;
  preview?: boolean;
  onShow: () => void;
}

/** One side in Single's title bar: the shown font stands out, the other flips to it. */
function PaneSwitch({
  side,
  font,
  shown,
  preview = false,
  onShow,
}: PaneSwitchProps): JSX.Element {
  return (
    <button
      type="button"
      className={`code-pane__switch is-${side}`}
      aria-pressed={shown}
      title={
        shown
          ? `Showing ${side.toUpperCase()}: ${font.familyName}`
          : `Show ${side.toUpperCase()}: ${font.familyName}`
      }
      onClick={onShow}
    >
      <span className={`code-pane__badge ${preview ? "code-pane__badge--text" : ""}`}>
        <span className="code-badge__letter">
          {preview ? "Preview" : side.toUpperCase()}
        </span>
      </span>
      <span className="code-pane__family">{font.familyName}</span>
      {side === "a" && <PinIcon size={12} filled className="code-pane__pin" />}
    </button>
  );
}

interface CodeCompareProps {
  fonts: FontEntry[];
  codeTags: Map<string, CodeTags>;
  settings: CodeSettings;
  onSettingsChange: (patch: Partial<CodeSettings>) => void;
  /** Takes B's place on screen while the picker previews it; the pair is untouched. */
  ghost: FontEntry | null;
  /** A font the picker just added: it becomes B. */
  pickedId: string | null;
  onPickedApplied: () => void;
  onRemoveFont: (fontId: string) => void;
  /** Opens the font detail drawer: licence, CSS and download. */
  onOpenFontDetail: (fontId: string) => void;
}

/**
 * A reference font (A, pinned) against a candidate (B). One tab strip lists every font:
 * a tab makes that font B, its pin makes it A. Single shows one pane and F flips it in
 * place, which is the most exact comparison: the eye stays on the same spot. Side by
 * side shows both, A first. Arrow keys step B through the list, so a pinned favourite
 * can be held against every other font in turn.
 */
export function CodeCompare({
  fonts,
  codeTags,
  settings,
  onSettingsChange,
  ghost,
  pickedId,
  onPickedApplied,
  onRemoveFont,
  onOpenFontDetail,
}: CodeCompareProps): JSX.Element {
  // This view is handed down as one element, so a parent re-render does not reach it.
  useFontFailures();
  const code = snippetFor(settings);
  const { result, failed } = useHighlighted(code, settings.language, settings.theme);

  const [pair, setPair] = useState<Pair>(readPair);
  // Single: B is showing. Side by side: B sits first.
  const [flipped, setFlipped] = useState(false);
  // The pane whose code is being typed into; the snippet is shared, so the other pane
  // keeps showing it highlighted and updates as it is edited.
  const [editing, setEditing] = useState<Role | null>(null);
  // The editor is mounted on demand, so the focus has to be taken here: the autoFocus
  // attribute gives up on a textarea that joins after the page has settled.
  const editorRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);
  useEffect(() => {
    try {
      localStorage.setItem(AB_KEY, JSON.stringify(pair));
    } catch {
      // ignore
    }
  }, [pair]);

  // A removed font falls back to the first one; B to the first that is not A.
  const pinned = fonts.find((f) => f.id === pair.a) ?? fonts[0];
  // With nothing to compare yet, a preview stands in as A.
  const lead = pinned ?? ghost ?? undefined;
  const candidates = lead ? fonts.filter((f) => f.id !== lead.id) : [];
  const b = candidates.find((f) => f.id === pair.b) ?? candidates[0];
  const bIndex = b ? candidates.indexOf(b) : -1;
  const single = settings.layout === "single";
  const preview = pinned ? ghost : null;
  const shownB = preview ?? b;
  // Single shows a preview at once, whichever side was up.
  const bUp = preview ? true : flipped;

  const shownTabs = useMemo((): Tab[] => {
    if (!pinned) return [];
    const others = fonts.filter((f) => f.id !== pinned.id);
    return [pinned, ...others].map((font) => {
      const isA = font === pinned;
      const isB = font === b;
      const showing = single
        ? isA
          ? !bUp
          : isB && bUp && !preview
        : isA || (isB && !preview);
      return { font, isA, isB, showing };
    });
  }, [fonts, pinned, b, single, bUp, preview]);
  const tabs = useAnimatedList(shownTabs, tabKey, MOTION.exitUnmount);
  // The strip closes the gap as a tab leaves, and opens one for a tab that joins.
  const tabsRef = useRef<HTMLFieldSetElement>(null);
  useWidthPresence(tabsRef, ".code-tab", tabs);

  /* Touch has no context menu on this platform, so a held tab is the drawer's door there;
     anything that moves is a drag or a scroll and cancels the press. A press that opened
     the drawer must not also land as a tap on the tab's pick/pin/remove buttons. */
  const longPressRef = useRef<{ timer: number; x: number; y: number } | null>(null);
  const pressFiredRef = useRef(false);
  const cancelLongPress = (): void => {
    if (!longPressRef.current) return;
    window.clearTimeout(longPressRef.current.timer);
    longPressRef.current = null;
  };
  useEffect(() => cancelLongPress, []);
  // After the only font is removed, it stays on screen while its tab leaves.
  const a = lead ?? tabs[0]?.item.font;

  // Layout, not passive: the added font is B in the first frame it is part of the list,
  // so the preview does not blink back to the previous B.
  useLayoutEffect(() => {
    if (!pickedId || !fonts.some((f) => f.id === pickedId)) return;
    const others = fonts.filter((f) => f.id !== pickedId);
    const keep = others.find((f) => f.id === pair.a) ?? others[0];
    setPair(keep ? { a: keep.id, b: pickedId } : { a: pickedId, b: null });
    if (single && keep) setFlipped(true);
    onPickedApplied();
  }, [pickedId, fonts, pair.a, single, onPickedApplied]);

  /** Removing A hands the pin to the next in line; removing B brings up its neighbour. */
  const remove = (id: string): void => {
    const rest = fonts.filter((f) => f.id !== id);
    const nextA = rest.find((f) => f.id === a?.id) ?? rest[0];
    const others = rest.filter((f) => f !== nextA);
    const nextB =
      others.find((f) => f.id === b?.id) ??
      others[Math.min(Math.max(bIndex, 0), others.length - 1)];
    setPair({ a: nextA?.id ?? null, b: nextB?.id ?? null });
    if (!nextB) setFlipped(false);
    onRemoveFont(id);
  };

  /** Puts a font on one side; the font already there trades places if it was the other. */
  const assign = (role: Role, id: string): void => {
    if (!a) return;
    // Single: pinning is asking to see the new A, however it was pinned.
    if (role === "a" && single) setFlipped(false);
    const current = role === "a" ? a.id : b?.id;
    if (id === current) return;
    const other = role === "a" ? b?.id : a.id;
    if (id === other) {
      setPair({ a: b?.id ?? null, b: a.id });
      return;
    }
    setPair(role === "a" ? { a: id, b: b?.id ?? null } : { a: a.id, b: id });
  };

  const showB = (id: string): void => {
    assign("b", id);
    // Single: picking a candidate is asking to see it.
    if (single) setFlipped(true);
  };

  const step = (dir: -1 | 1): void => {
    if (candidates.length === 0) return;
    const at = bIndex < 0 ? 0 : bIndex;
    const next = candidates[(at + dir + candidates.length) % candidates.length];
    showB(next.id);
  };

  const pickTab = (font: FontEntry): void => {
    if (font.id === a?.id) {
      if (single) setFlipped(false);
      return;
    }
    showB(font.id);
  };

  // Native listeners, delegated: scroll does not bubble, so it is caught in the capture
  // phase. Writing scrollTop fires scroll on the followers too, so the pane that started
  // the gesture leads until it has been quiet for a frame.
  const rootRef = useRef<HTMLDivElement>(null);
  const flip = (): void => setFlipped((v) => !v);
  const latestRef = useRef({ step, assign, flip });
  useEffect(() => {
    latestRef.current = { step, assign, flip };
  });
  // Empty only once the last tab has finished leaving.
  const isEmpty = fonts.length === 0 && !ghost && tabs.length === 0;
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let leader: Element | null = null;
    let release = 0;
    const onScroll = (e: Event): void => {
      const el = e.target as HTMLElement;
      if (!el.classList?.contains("code-pane__body")) return;
      if (leader && leader !== el) return;
      leader = el;
      for (const other of root.querySelectorAll<HTMLElement>(".code-pane__body")) {
        if (other === el) continue;
        other.scrollTop = el.scrollTop;
        other.scrollLeft = el.scrollLeft;
        markOverflowX(other);
      }
      markOverflowX(el);
      window.cancelAnimationFrame(release);
      release = window.requestAnimationFrame(() => {
        leader = null;
      });
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(target)) return;
      if (e.key === "ArrowLeft" || e.key === "[") {
        e.preventDefault();
        latestRef.current.step(-1);
      } else if (e.key === "ArrowRight" || e.key === "]") {
        e.preventDefault();
        latestRef.current.step(1);
      } else if (
        (e.key === "f" || e.key === "F" || e.key === " ") &&
        // Only on a pane: Space on a button keeps pressing the button.
        target.classList.contains("code-pane")
      ) {
        e.preventDefault();
        latestRef.current.flip();
      }
    };
    // Tabs drag onto a pane to take that side. Clicking a tab and its pin do the same
    // from the keyboard, so this is a shortcut, not the only way.
    const onDragStart = (e: DragEvent): void => {
      const tab = (e.target as HTMLElement).closest<HTMLElement>(".code-tab");
      const id = tab?.dataset.fontId;
      if (!id || !e.dataTransfer) return;
      e.dataTransfer.setData(DRAG_TYPE, id);
      e.dataTransfer.effectAllowed = "move";
    };
    const paneOf = (e: DragEvent): HTMLElement | null =>
      e.dataTransfer?.types.includes(DRAG_TYPE)
        ? (e.target as HTMLElement).closest<HTMLElement>(".code-pane")
        : null;
    const onDragOver = (e: DragEvent): void => {
      const pane = paneOf(e);
      for (const el of root.querySelectorAll(".code-pane.is-drop-target")) {
        if (el !== pane) el.classList.remove("is-drop-target");
      }
      if (!pane) return;
      e.preventDefault();
      pane.classList.add("is-drop-target");
    };
    const clearTargets = (): void => {
      for (const el of root.querySelectorAll(".code-pane.is-drop-target")) {
        el.classList.remove("is-drop-target");
      }
    };
    const onDrop = (e: DragEvent): void => {
      const pane = paneOf(e);
      clearTargets();
      const id = e.dataTransfer?.getData(DRAG_TYPE);
      const role = pane?.dataset.role;
      if (!pane || !id || (role !== "a" && role !== "b")) return;
      e.preventDefault();
      latestRef.current.assign(role, id);
    };
    root.addEventListener("scroll", onScroll, true);
    root.addEventListener("keydown", onKeyDown);
    root.addEventListener("dragstart", onDragStart);
    root.addEventListener("dragover", onDragOver);
    root.addEventListener("drop", onDrop);
    root.addEventListener("dragend", clearTargets);
    return () => {
      window.cancelAnimationFrame(release);
      root.removeEventListener("scroll", onScroll, true);
      root.removeEventListener("keydown", onKeyDown);
      root.removeEventListener("dragstart", onDragStart);
      root.removeEventListener("dragover", onDragOver);
      root.removeEventListener("drop", onDrop);
      root.removeEventListener("dragend", clearTargets);
    };
    // The root is absent while the comparison is empty; attach once it renders.
  }, [isEmpty]);

  // Long lines and late-loading faces change scrollWidth without a render, so the
  // marks are refreshed after every paint, on resize and when a face finishes loading.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const markAll = (): void => {
      for (const el of root.querySelectorAll<HTMLElement>(".code-pane__body")) {
        markOverflowX(el);
      }
    };
    const frame = window.requestAnimationFrame(markAll);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(markAll);
    if (observer) {
      for (const el of root.querySelectorAll<HTMLElement>(".code-pane__font")) {
        observer.observe(el);
      }
    }
    window.addEventListener("resize", markAll);
    document.fonts?.addEventListener?.("loadingdone", markAll);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", markAll);
      document.fonts?.removeEventListener?.("loadingdone", markAll);
    };
  });

  const editedSnippet = settings.snippets[settings.language] !== undefined;
  const colors = result?.colors;

  if (isEmpty || !a) {
    return (
      <div className="empty-state">
        <h2>No fonts selected for comparison</h2>
        <p>Add a font to compare its code rendering.</p>
      </div>
    );
  }

  const panes: Array<{ role: Role; font: FontEntry }> = !shownB
    ? [{ role: "a", font: a }]
    : single
      ? [bUp ? { role: "b", font: shownB } : { role: "a", font: a }]
      : flipped
        ? [
            { role: "b", font: shownB },
            { role: "a", font: a },
          ]
        : [
            { role: "a", font: a },
            { role: "b", font: shownB },
          ];
  const canCompare = Boolean(b);

  return (
    <div ref={rootRef} className="code-compare">
      <div className="code-compare__bar">
        <CodeControls settings={settings} onChange={onSettingsChange} />
        {editedSnippet && (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              const next = { ...settings.snippets };
              delete next[settings.language];
              onSettingsChange({ snippets: next });
            }}
          >
            Reset snippet
          </button>
        )}
        <fieldset className="segmented segmented--sm" disabled={!canCompare}>
          <legend className="sr-only">Layout</legend>
          {CODE_LAYOUTS.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`segmented__btn ${settings.layout === l.id ? "is-active" : ""}`}
              aria-pressed={settings.layout === l.id}
              onClick={() => {
                setFlipped(false);
                onSettingsChange({ layout: l.id });
              }}
            >
              {l.label}
            </button>
          ))}
        </fieldset>
      </div>

      <div className="code-ab">
        <fieldset ref={tabsRef} className="code-tabs">
          <legend className="sr-only">
            Fonts: a tab picks B, its pin makes it A, Shift+Enter opens its details
          </legend>
          {tabs.map(({ item: { font: f, isA, isB, showing }, exiting }) => (
            <div
              key={f.id}
              data-font-id={f.id}
              className={`code-tab ${isA ? "is-a" : ""} ${isB ? "is-b" : ""} ${showing ? "is-showing" : ""} ${exiting ? "is-exiting" : ""}`}
              draggable={canCompare && !exiting}
              inert={exiting}
              /* The tabs are the only place every font is listed in Code, so the tab is
                 the drawer's second door here: right-click on a pointer, a held press
                 on touch. The pane header's info button is the keyboard one. */
              onContextMenu={(e) => {
                e.preventDefault();
                onOpenFontDetail(f.id);
              }}
              onPointerDown={(e) => {
                if (exiting || e.pointerType !== "touch") return;
                pressFiredRef.current = false;
                cancelLongPress();
                longPressRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  timer: window.setTimeout(() => {
                    longPressRef.current = null;
                    pressFiredRef.current = true;
                    onOpenFontDetail(f.id);
                  }, 550),
                };
              }}
              onClickCapture={(e) => {
                if (!pressFiredRef.current) return;
                // The finger that held the tab is lifting: this is not a choice of B.
                pressFiredRef.current = false;
                e.preventDefault();
                e.stopPropagation();
              }}
              onPointerMove={(e) => {
                const press = longPressRef.current;
                if (!press) return;
                if (
                  Math.abs(e.clientX - press.x) > 10 ||
                  Math.abs(e.clientY - press.y) > 10
                ) {
                  cancelLongPress();
                }
              }}
              onPointerUp={() => {
                cancelLongPress();
                // Late enough for the click that follows the lift to be swallowed.
                if (pressFiredRef.current) {
                  window.setTimeout(() => {
                    pressFiredRef.current = false;
                  }, 700);
                }
              }}
              onPointerCancel={cancelLongPress}
              onPointerLeave={cancelLongPress}
            >
              <button
                type="button"
                className="code-tab__pick"
                aria-pressed={showing}
                aria-keyshortcuts="Shift+Enter"
                title={
                  isA
                    ? `${f.familyName} is A, the reference`
                    : `Compare ${f.familyName} as B · ${formatSourceLabel(f)}`
                }
                onClick={() => pickTab(f)}
                onKeyDown={(e) => {
                  // Right-click and long press are the pointer doors to a tab's details;
                  // this is the keyboard one, for fonts that are neither A nor B.
                  if (e.key !== "Enter" || !e.shiftKey) return;
                  e.preventDefault();
                  onOpenFontDetail(f.id);
                }}
              >
                {(isA || isB) && (
                  <span className="code-tab__badge" aria-hidden="true">
                    <span className="code-badge__letter">{isA ? "A" : "B"}</span>
                  </span>
                )}
                <span className="code-tab__name">{f.familyName}</span>
              </button>
              <button
                type="button"
                className="code-tab__pin"
                aria-pressed={isA}
                aria-label={
                  isA
                    ? `${f.familyName} is pinned as A`
                    : `Pin ${f.familyName} as A`
                }
                title={isA ? "Pinned as A, the reference" : "Pin as A, the reference"}
                onClick={() => assign("a", f.id)}
              >
                <PinIcon size={12} filled={isA} />
              </button>
              <button
                type="button"
                className="code-tab__remove"
                aria-label={`Remove ${f.familyName} from comparison`}
                title="Remove from comparison"
                onClick={() => remove(f.id)}
              >
                <CloseIcon size={12} />
              </button>
            </div>
          ))}
        </fieldset>
        <div className="code-ab__step">
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous font as B"
            title="Previous B (← or [)"
            disabled={candidates.length < 2}
            onClick={() => step(-1)}
          >
            <ArrowLeftIcon size={16} />
          </button>
          <span className="code-ab__pos tabular" aria-live="polite">
            {canCompare ? (
              <>
                <span className="sr-only">B is font </span>
                {bIndex + 1} / {candidates.length}
              </>
            ) : (
              "–"
            )}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Next font as B"
            title="Next B (→ or ])"
            disabled={candidates.length < 2}
            onClick={() => step(1)}
          >
            <ArrowRightIcon size={16} />
          </button>
        </div>
      </div>

      <div
        // With the last font gone, its pane leaves along with its tab.
        className={`code-panes ${fonts.length === 0 && !ghost ? "is-exiting" : ""}`}
        data-layout={panes.length === 1 ? "single" : "side"}
        style={themeVars(colors)}
      >
        {panes.map(({ role, font }) => {
          const tags = codeTags.get(font.id);
          const zero = settings.slashedZero ? zeroNote(font, tags) : null;
          const isGhost =
            font.id === ghost?.id && (role === "b" || !pinned);
          const roleName = isGhost ? "Preview" : role.toUpperCase();
          return (
            <section
              // Single keeps one element across flips, so focus (and with it F),
              // and the scroll position survive.
              key={single ? "single" : role}
              className={`code-pane is-${role} ${isGhost ? "is-ghost" : ""}`}
              data-role={role}
              data-scheme={colors?.dark === false ? "light" : "dark"}
              aria-label={`${roleName}: code in ${font.familyName}`}
              aria-keyshortcuts="F"
              aria-describedby="code-edit-hint"
              // A scrolling region has to be reachable from the keyboard (WCAG 2.1.1),
              // and focus on it is where F flips or swaps the fonts.
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
            >
              <div className="code-pane__name">
                {single && shownB ? (
                  <>
                    <PaneSwitch
                      side="a"
                      font={a}
                      shown={role === "a"}
                      onShow={() => setFlipped(false)}
                    />
                    <span className="code-pane__swap" aria-hidden="true">
                      ⇄
                    </span>
                    <PaneSwitch
                      side="b"
                      font={shownB}
                      preview={Boolean(preview)}
                      shown={role === "b"}
                      onShow={() => setFlipped(true)}
                    />
                  </>
                ) : (
                  <>
                    <span
                      className={`code-pane__badge ${isGhost ? "code-pane__badge--text" : ""}`}
                    >
                      <span className="code-badge__letter">{roleName}</span>
                    </span>
                    <span className="code-pane__family">{font.familyName}</span>
                  </>
                )}
                <span className="code-pane__source">{formatSourceLabel(font)}</span>
                {knownFontState(font) === "failed" && <LoadFailedBadge font={font} />}
                {!single && role === "a" && canCompare && (
                  <PinIcon size={12} filled className="code-pane__pin" />
                )}
                <button
                  type="button"
                  className="code-pane__edit"
                  aria-pressed={editing === role}
                  aria-label={`Edit the code snippet shown in ${font.familyName}, or click the code`}
                  title="Edit the snippet in place"
                  onClick={() => setEditing(editing === role ? null : role)}
                >
                  Edit
                </button>
                {!isGhost && (
                  <button
                    type="button"
                    className="icon-btn code-pane__details"
                    aria-label={`Details, licence and download for ${font.familyName}`}
                    title="Details, licence and download"
                    onClick={() => onOpenFontDetail(font.id)}
                  >
                    <InfoIcon size={16} />
                  </button>
                )}
              </div>
              <div className="code-pane__font" style={codeFontStyle(font, settings)}>
                {settings.nerdGlyphs && (
                  <>
                    <GlyphStrip font={font} tags={tags} />
                    <NerdNote tags={tags} />
                  </>
                )}
                {zero && <p className="code-zero__note">{zero}</p>}
                <div
                  className={`code-pane__body ${settings.wrap ? "is-wrap" : ""}`}
                >
                  {editing === role ? (
                    <textarea
                      ref={editorRef}
                      className="code-pane__editor"
                      aria-label={`Code snippet, edited in ${font.familyName}`}
                      spellcheck={false}
                      wrap={settings.wrap ? "soft" : "off"}
                      rows={Math.min(30, code.split("\n").length + 1)}
                      value={code}
                      onInput={(e) =>
                        onSettingsChange({
                          snippets: {
                            ...settings.snippets,
                            [settings.language]: (e.target as HTMLTextAreaElement)
                              .value,
                          },
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key !== "Escape") return;
                        e.stopPropagation();
                        // Escape ends the edit onto the pane, not onto the page body, so
                        // F and the arrow keys keep working straight afterwards.
                        e.currentTarget
                          .closest<HTMLElement>(".code-pane")
                          ?.focus();
                        setEditing(null);
                      }}
                      onBlur={() => setEditing(null)}
                    />
                  ) : result ? (
                    // A click anywhere in the code starts editing it there; the
                    // header's Edit button is the keyboard path to the same thing.
                    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                    <div
                      className="code-pane__highlight"
                      onClick={() => setEditing(role)}
                    >
                      <CodeBlock html={result.html} />
                    </div>
                  ) : failed ? (
                    <pre className="code-card__plain">{code}</pre>
                  ) : (
                    <CodeSkeleton lines={14} />
                  )}
                  {settings.nerdGlyphs && <NerdExtras font={font} tags={tags} />}
                </div>
              </div>
            </section>
          );
        })}
      </div>
      <p className="code-compare__hint" id="code-edit-hint">
        {!canCompare ? (
          "Add another font to compare A against B."
        ) : single ? (
          <>
            <span className="keyboard-hint">
              Focus the pane and press <kbd>F</kbd> or <kbd>Space</kbd> to flip between A
              and B. <kbd>←</kbd> <kbd>→</kbd> step B through the list.
            </span>
            <span className="touch-hint">Tap the code to edit it.</span>
          </>
        ) : (
          <>
            <span className="keyboard-hint">
              Scrolling is synchronised. <kbd>F</kbd> or <kbd>Space</kbd> in a pane swaps
              the sides; <kbd>←</kbd> <kbd>→</kbd> step B. Click the code to edit it.
            </span>
            <span className="touch-hint">Scrolling is synchronised. Tap the code to edit it.</span>
          </>
        )}
      </p>
    </div>
  );
}
