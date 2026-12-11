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
import type { Highlighted } from "../../lib/code/highlight";
import { LoadFailedBadge, useFontFailures } from "../LoadFailedBadge";
import {
  CodeControls,
  GlyphStrip,
  NerdExtras,
  NerdNote,
  codeFontStyle,
  themeVars,
  useHighlighted,
  useNerdFamily,
} from "./CodeParts";
import { zeroNote } from "../../lib/code/zero";
import { CodeEditor } from "./CodeEditor";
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

interface CodePaneProps {
  role: Role;
  font: FontEntry;
  /** The pinned font: F comes back to it. */
  isRef: boolean;
  isGhost: boolean;
  settings: CodeSettings;
  tags: CodeTags | undefined;
  code: string;
  result: Highlighted | null;
  failed: boolean;
  highlightCurrent: boolean;
  scheme: "light" | "dark";
  edited: boolean;
  onEditing: (on: boolean) => void;
  onReset: () => void;
  onCode: (code: string) => void;
  onOpenFontDetail: (fontId: string) => void;
}

function CodePane({
  role,
  font,
  isRef,
  isGhost,
  settings,
  tags,
  code,
  result,
  failed,
  highlightCurrent,
  scheme,
  edited,
  onEditing,
  onReset,
  onCode,
  onOpenFontDetail,
}: CodePaneProps): JSX.Element {
  const zero = settings.slashedZero ? zeroNote(font, tags) : null;
  // With Nerd Font on, the code itself is drawn in the patched release, not just the icons.
  const { family: nerdFamily } = useNerdFamily(font, tags, settings.nerdGlyphs);
  const what = isGhost ? "Preview" : isRef ? "Pinned" : "Compared";
  return (
    <section
      className={`code-pane is-${role} ${isRef ? "is-ref" : ""} ${isGhost ? "is-ghost" : ""}`}
      data-role={role}
      data-scheme={scheme}
      aria-label={`${what}: code in ${font.familyName}`}
      aria-describedby="code-edit-hint"
      // A scrolling region has to be reachable from the keyboard (WCAG 2.1.1).
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
    >
      <header className="code-pane__head">
        <div className="code-pane__title">
          {isGhost ? (
            <span className="code-pane__tag">Preview</span>
          ) : (
            isRef && (
              <span className="code-pane__ref" title="Pinned: F comes back to it">
                <PinIcon size={12} filled />
                <span className="sr-only">Pinned</span>
              </span>
            )
          )}
          <span className="code-pane__family">{font.familyName}</span>
          <span className="code-pane__source">{formatSourceLabel(font)}</span>
          {knownFontState(font) === "failed" && <LoadFailedBadge font={font} />}
        </div>
        <div className="code-pane__actions">
          {edited && (
            <button
              type="button"
              className="code-pane__edit"
              title="Put the language's sample back"
              onClick={onReset}
            >
              Reset
            </button>
          )}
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
      </header>
      <div
        className="code-pane__font"
        style={{ ...codeFontStyle(font, settings), fontFamily: nerdFamily }}
      >
        {settings.nerdGlyphs && (
          <>
            <GlyphStrip font={font} tags={tags} />
            <NerdNote tags={tags} />
          </>
        )}
        {zero && <p className="code-zero__note">{zero}</p>}
        <div className={`code-pane__body ${settings.wrap ? "is-wrap" : ""}`}>
          {/* The editor shows the plain snippet until the highlight lands, so colours
             arrive in place; a skeleton of guessed height made the pane jump. */}
          <CodeEditor
            code={code}
            result={result}
            pending={!result && !failed}
            current={highlightCurrent}
            wrap={settings.wrap}
            label={`Code snippet, shown in ${font.familyName}`}
            onChange={onCode}
            onFocus={() => onEditing(true)}
            onBlur={() => onEditing(false)}
            // Escape leaves the code onto the pane, so the shortcuts work straight away.
            onEscape={(el) => el.closest<HTMLElement>(".code-pane")?.focus()}
          />
          {settings.nerdGlyphs && <NerdExtras font={font} tags={tags} />}
        </div>
      </div>
    </section>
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
 * A pinned font (A) against the one being looked at (B). One tab strip lists every font:
 * a tab shows that font, its pin makes it the reference. Single shows one pane: ← → walk
 * through every font, the pinned one included, and F flips between the shown font and
 * the pinned one in place, which is the most exact comparison: the eye stays on the same
 * spot. Side by side keeps the pinned font on one side and walks the other through the
 * rest. The shortcuts work anywhere on the page except while the snippet is being typed.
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
  const { result, failed, current: highlightCurrent } = useHighlighted(
    code,
    settings.language,
    settings.theme,
  );

  const [pair, setPair] = useState<Pair>(readPair);
  // Single: B is showing. Side by side: B sits first.
  const [flipped, setFlipped] = useState(false);
  // The pane whose code has the caret; the snippet is shared, so the other pane follows
  // every keystroke.
  const [editing, setEditing] = useState<Role | null>(null);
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

  // Applied during render: the added font is B in the first frame it is part of the
  // list, so the preview does not blink back to the previous B. The parent hears after.
  const [appliedPick, setAppliedPick] = useState<string | null>(null);
  if (!pickedId && appliedPick) setAppliedPick(null);
  if (pickedId && pickedId !== appliedPick && fonts.some((f) => f.id === pickedId)) {
    const others = fonts.filter((f) => f.id !== pickedId);
    const keep = others.find((f) => f.id === pair.a) ?? others[0];
    setAppliedPick(pickedId);
    setPair(keep ? { a: keep.id, b: pickedId } : { a: pickedId, b: null });
    if (single && keep) setFlipped(true);
  }
  useLayoutEffect(() => {
    if (pickedId && pickedId === appliedPick) onPickedApplied();
  }, [pickedId, appliedPick, onPickedApplied]);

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

  // Single walks every font in strip order, the pinned one first; side by side walks the
  // other pane through the rest.
  const order = pinned ? [pinned, ...candidates] : [];
  const singleAt = !bUp || !b ? 0 : order.indexOf(b);
  const step = (dir: -1 | 1): void => {
    if (single) {
      if (order.length < 2) return;
      const next = order[(singleAt + dir + order.length) % order.length];
      if (next === pinned) setFlipped(false);
      else showB(next.id);
      return;
    }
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
  // Stepping from a focused tab takes the focus along, so its ring never marks a font
  // that is no longer on screen.
  const shownId = single ? (bUp ? shownB?.id : a?.id) : shownB?.id;
  useEffect(() => {
    const active = document.activeElement;
    if (!active?.classList.contains("code-tab__pick")) return;
    const tab = active.closest<HTMLElement>(".code-tab");
    if (!shownId || !tab || tab.dataset.fontId === shownId) return;
    // By id: the strip's classes catch up a render after the pair changes.
    for (const el of rootRef.current?.querySelectorAll<HTMLElement>(".code-tab") ?? []) {
      if (el.dataset.fontId === shownId) {
        el.querySelector<HTMLElement>(".code-tab__pick")?.focus();
        return;
      }
    }
  }, [shownId]);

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
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      // Typing goes to the field; a dialog or the drawer has the keys to itself.
      if (isTypingTarget(target) || document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowLeft" || e.key === "[") {
        e.preventDefault();
        latestRef.current.step(-1);
      } else if (e.key === "ArrowRight" || e.key === "]") {
        e.preventDefault();
        latestRef.current.step(1);
      } else if (
        e.key === "f" ||
        e.key === "F" ||
        // Space only on a pane: on a button it presses the button, elsewhere it scrolls.
        (e.key === " " && target.classList.contains("code-pane"))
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
    document.addEventListener("keydown", onKeyDown);
    root.addEventListener("dragstart", onDragStart);
    root.addEventListener("dragover", onDragOver);
    root.addEventListener("drop", onDrop);
    root.addEventListener("dragend", clearTargets);
    return () => {
      window.cancelAnimationFrame(release);
      root.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKeyDown);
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
  const resetSnippet = (): void => {
    const next = { ...settings.snippets };
    delete next[settings.language];
    onSettingsChange({ snippets: next });
  };
  const colors = result?.colors;

  if (isEmpty || !a) {
    return (
      <div className="empty-state">
        <h2>Nothing to compare yet</h2>
        <p>Search the Add fonts panel and click a font to see its code.</p>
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
      </div>

      <div className="code-ab">
        <fieldset ref={tabsRef} className="code-tabs">
          <legend className="sr-only">
            Fonts: a tab shows the font, its pin keeps it to compare against, Shift+Enter
            opens its details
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
                title={`${f.familyName} · ${formatSourceLabel(f)}`}
                onClick={() => pickTab(f)}
                onKeyDown={(e) => {
                  // Right-click and long press are the pointer doors to a tab's details;
                  // this is the keyboard one, for fonts that are neither A nor B.
                  if (e.key !== "Enter" || !e.shiftKey) return;
                  e.preventDefault();
                  onOpenFontDetail(f.id);
                }}
              >
                <span className="code-tab__name">{f.familyName}</span>
              </button>
              <button
                type="button"
                className="code-tab__pin"
                aria-pressed={isA}
                aria-label={
                  isA
                    ? `${f.familyName} is pinned`
                    : `Pin ${f.familyName}`
                }
                title={isA ? "Pinned: F comes back to it" : "Pin: keep it to compare against"}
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
        {/* How the fonts in the strip are shown sits with the strip. */}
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
        <div className="code-ab__step">
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous font"
            title="Previous font (← or [)"
            disabled={single ? order.length < 2 : candidates.length < 2}
            onClick={() => step(-1)}
          >
            <ArrowLeftIcon size={16} />
          </button>
          <span className="code-ab__pos tabular" aria-live="polite">
            {!canCompare ? (
              "–"
            ) : single ? (
              <>
                <span className="sr-only">Showing font </span>
                {singleAt + 1} / {order.length}
              </>
            ) : (
              <>
                <span className="sr-only">Compared font </span>
                {bIndex + 1} / {candidates.length}
              </>
            )}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Next font"
            title="Next font (→ or ])"
            disabled={single ? order.length < 2 : candidates.length < 2}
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
          const isGhost = font.id === ghost?.id && (role === "b" || !pinned);
          return (
            <CodePane
              // Single keeps one element across flips, so focus and the scroll survive.
              key={single ? "single" : role}
              role={role}
              font={font}
              isRef={role === "a" && canCompare && !isGhost}
              isGhost={isGhost}
              settings={settings}
              tags={codeTags.get(font.id)}
              code={code}
              result={result}
              failed={failed}
              highlightCurrent={highlightCurrent}
              scheme={colors?.dark === false ? "light" : "dark"}
              edited={editedSnippet}
              onEditing={(on) => setEditing(on ? role : null)}
              onReset={resetSnippet}
              onCode={(next) =>
                onSettingsChange({
                  snippets: { ...settings.snippets, [settings.language]: next },
                })
              }
              onOpenFontDetail={onOpenFontDetail}
            />
          );
        })}
      </div>
      <p className="code-compare__hint" id="code-edit-hint" aria-live="polite">
        {!canCompare ? (
          "Add another font to compare against."
        ) : editing ? (
          <span className="keyboard-hint">
            Editing the snippet, every pane follows. <kbd>Esc</kbd> stops editing.
          </span>
        ) : (
          <span className="keyboard-hint">
            <kbd>←</kbd> <kbd>→</kbd>{" "}
            {single ? "step through every font" : "step the other side through the rest"}
            <span className="code-compare__sep" aria-hidden="true">·</span>
            <kbd>F</kbd> {single ? "flip to the pinned font and back" : "swap sides"}
            <span className="code-compare__sep" aria-hidden="true">·</span>
            Click the code to edit it
          </span>
        )}
        {canCompare && (
          <span className="touch-hint">
            {single ? "" : "Scrolling is linked. "}Tap the code to edit it.
          </span>
        )}
      </p>
    </div>
  );
}
