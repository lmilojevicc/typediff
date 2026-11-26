import type { JSX } from "preact";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
import {
  formatSourceLabel,
  getCommercialBadge,
  loadRemoteFont,
} from "../lib/fontLoader";
import type { MetricNormalization } from "../lib/metrics";
import { useAnimatedList, usePresence } from "../lib/usePresence";
import type {
  CompareColumnOverride,
  ComparisonMode,
  FontEntry,
  GlyphSettings,
  OpenTypeFeatureState,
  ScaleSlot,
} from "../types";
import { GlyphPreview } from "./GlyphPreview";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  GripIcon,
  PlusIcon,
  SlidersIcon,
  StarIcon,
} from "./Icons";
import { MetricPanel } from "./MetricPanel";
import { RowCompare } from "./RowCompare";
import { ScalePreview } from "./ScalePreview";

interface CompareViewProps {
  fonts: FontEntry[];
  allFonts: FontEntry[];
  favorites: Set<string>;
  mode: ComparisonMode;
  glyphSettings: GlyphSettings;
  scaleSlots: ScaleSlot[];
  globalOpenType: OpenTypeFeatureState;
  overrides: Record<string, CompareColumnOverride>;
  onToggleFavorite: (fontId: string) => void;
  onAddFont: (fontId: string) => void;
  onRemoveFont: (fontId: string) => void;
  onMoveFont: (fontId: string, direction: -1 | 1) => void;
  onReorderFont: (fromId: string, toId: string) => void;
  onUpdateOverride: (
    fontId: string,
    patch: Partial<CompareColumnOverride>,
  ) => void;
  onOpenFontOpenType: (fontId: string) => void;
  onClearAll: () => void;
  onRestore: (ids: string[]) => void;
  onBackToBrowse: () => void;
  normalization: MetricNormalization;
  onNormalizationChange: (mode: MetricNormalization) => void;
  onOpenFit: () => void;
  onOpenReflow: () => void;
  onCopyLink: () => void;
}

interface LayoutRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface DragSession {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  active: boolean;
}

export function CompareView({
  fonts,
  allFonts,
  favorites,
  mode,
  glyphSettings,
  scaleSlots,
  globalOpenType,
  overrides,
  onToggleFavorite,
  onAddFont,
  onRemoveFont,
  onMoveFont,
  onReorderFont,
  onUpdateOverride,
  onOpenFontOpenType,
  onClearAll,
  onRestore,
  onBackToBrowse,
  normalization,
  onNormalizationChange,
  onOpenFit,
  onOpenReflow,
  onCopyLink,
}: CompareViewProps): JSX.Element {
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [clearedIds, setClearedIds] = useState<string[] | null>(null);
  const clearedTimerRef = useRef<number | undefined>(undefined);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [poppedStarId, setPoppedStarId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const pickerWrapRef = useRef<HTMLDivElement>(null);
  const addFontBtnRef = useRef<HTMLButtonElement>(null);
  const pickerInputRef = useRef<HTMLInputElement>(null);
  const columnRefs = useRef<Map<string, HTMLElement>>(new Map());
  const columnsRef = useRef<HTMLDivElement>(null);
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());
  // Layout boxes in the scroller's content space. Captured after each reorder and on mode
  // change, never read per pointermove: WAAPI FLIP transforms and scrolling both shift
  // getBoundingClientRect() while the layout box we want to hit-test against stays put.
  const layoutRectsRef = useRef<Map<string, LayoutRect>>(new Map());
  const lastSwapRef = useRef<{ pair: string; ts: number }>({ pair: "", ts: 0 });
  const dragSessionRef = useRef<DragSession | null>(null);
  const fontsRef = useRef<FontEntry[]>(fonts);
  fontsRef.current = fonts;
  const onReorderRef = useRef(onReorderFont);
  onReorderRef.current = onReorderFont;

  const pickerPresence = usePresence(pickerOpen, 160);
  const getFontKey = useCallback((f: FontEntry) => f.id, []);
  const animatedColumns = useAnimatedList(fonts, getFontKey, 160);

  const captureLayout = useCallback((rects?: Map<string, DOMRect>): void => {
    const container = columnsRef.current;
    if (!container) return;
    const box = container.getBoundingClientRect();
    const source =
      rects ??
      new Map(
        Array.from(columnRefs.current.entries(), ([id, el]) => [
          id,
          el.getBoundingClientRect(),
        ]),
      );
    const next = new Map<string, LayoutRect>();
    for (const [id, rect] of source.entries()) {
      next.set(id, {
        left: rect.left - box.left + container.scrollLeft,
        top: rect.top - box.top + container.scrollTop,
        right: rect.right - box.left + container.scrollLeft,
        bottom: rect.bottom - box.top + container.scrollTop,
      });
    }
    layoutRectsRef.current = next;
  }, []);

  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const session = dragSessionRef.current;
    const activeDragId = session?.active ? session.id : null;

    // Cancel any running WAAPI animations before measuring layout coordinates so mid-flight swaps stay exact.
    for (const el of columnRefs.current.values()) {
      for (const anim of el.getAnimations()) {
        anim.cancel();
      }
    }

    const draggedEl = activeDragId
      ? columnRefs.current.get(activeDragId)
      : undefined;
    if (draggedEl) {
      draggedEl.style.transform = "";
    }

    const nextRects = new Map<string, DOMRect>();
    for (const font of fonts) {
      const el = columnRefs.current.get(font.id);
      if (el) {
        nextRects.set(font.id, el.getBoundingClientRect());
      }
    }

    if (!prefersReduced) {
      for (const font of fonts) {
        if (font.id === activeDragId) continue;
        const el = columnRefs.current.get(font.id);
        const prev = prevRectsRef.current.get(font.id);
        const next = nextRects.get(font.id);
        if (!el || !prev || !next) continue;
        const dx = prev.left - next.left;
        const dy = prev.top - next.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          el.animate(
            [
              { transform: `translate(${dx}px, ${dy}px) scale(1.01)` },
              { transform: "translate(0, 0) scale(1)" },
            ],
            {
              duration: 280,
              easing: "cubic-bezier(0.2, 0, 0, 1)",
            },
          );
        }
      }
    }

    if (session?.active && draggedEl) {
      const rect = nextRects.get(session.id);
      if (rect) {
        const tx = session.lastX - (rect.left + session.grabOffsetX);
        const ty = session.lastY - (rect.top + session.grabOffsetY);
        draggedEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(1.015)`;
      }
    }

    prevRectsRef.current = nextRects;
    captureLayout(nextRects);
  }, [fonts, captureLayout]);

  useEffect(() => {
    const finishDrag = (event?: PointerEvent): void => {
      const session = dragSessionRef.current;
      if (!session) return;
      if (event && event.pointerId !== session.pointerId) return;
      if (session.active) {
        const el = columnRefs.current.get(session.id);
        const currentTransform = el?.style.transform ?? "";
        if (el) {
          for (const anim of el.getAnimations()) {
            anim.cancel();
          }
          el.style.transform = "";
          const prefersReduced = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;
          if (!prefersReduced && currentTransform) {
            el.animate(
              [
                { transform: currentTransform },
                { transform: "translate3d(0, 0, 0) scale(1)" },
              ],
              {
                duration: 240,
                easing: "cubic-bezier(0.2, 0, 0, 1)",
              },
            );
          }
        }
        document.body.classList.remove("is-dragging-column");
        setDraggedId(null);
      }
      dragSessionRef.current = null;
    };

    const onPointerMove = (e: PointerEvent): void => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;
      session.lastX = e.clientX;
      session.lastY = e.clientY;

      const el = columnRefs.current.get(session.id);
      if (!session.active) {
        const dx = Math.abs(e.clientX - session.startX);
        const dy = Math.abs(e.clientY - session.startY);
        if (Math.hypot(dx, dy) < 5) {
          return;
        }
        // Touch and pen keep vertical scrolling: only a sideways gesture grabs a column.
        if (e.pointerType !== "mouse" && dx < dy * 1.5) {
          dragSessionRef.current = null;
          return;
        }
        session.active = true;
        if (el) {
          for (const anim of el.getAnimations()) {
            anim.cancel();
          }
        }
        setDraggedId(session.id);
        document.body.classList.add("is-dragging-column");
      }

      const container = columnsRef.current;
      if (!container) return;
      // One read per move, in content space, so scrolling and FLIP transforms cannot skew it.
      const box = container.getBoundingClientRect();
      const pointerX = e.clientX - box.left + container.scrollLeft;
      const pointerY = e.clientY - box.top + container.scrollTop;

      if (el) {
        for (const anim of el.getAnimations()) {
          anim.cancel();
        }
        const self = layoutRectsRef.current.get(session.id);
        if (self) {
          // Position against the *layout* box: it moves with each swap, so a pointer delta
          // from the gesture start would double-count the reorder and jump the card.
          const tx = pointerX - (self.left + session.grabOffsetX);
          const ty = pointerY - (self.top + session.grabOffsetY);
          el.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(1.015)`;
        }
      }

      for (const other of fontsRef.current) {
        if (other.id === session.id) continue;
        const r = layoutRectsRef.current.get(other.id);
        if (!r) continue;
        const withinX = pointerX >= r.left && pointerX <= r.right;
        const withinY = pointerY >= r.top && pointerY <= r.bottom;
        if (withinX && withinY) {
          const pair = [session.id, other.id]
            .sort((a, b) => a.localeCompare(b))
            .join("|");
          const now = Date.now();
          if (
            lastSwapRef.current.pair === pair &&
            now - lastSwapRef.current.ts < 180
          ) {
            break;
          }
          lastSwapRef.current = { pair, ts: now };
          onReorderRef.current(session.id, other.id);
          break;
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape" && dragSessionRef.current?.active) {
        finishDrag();
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      window.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("is-dragging-column");
    };
  }, []);

  useEffect(() => {
    // A mode switch changes column heights, so the FLIP baseline must be re-measured
    // without animating; otherwise the first reorder after a switch flies from stale rects.
    const nextRects = new Map<string, DOMRect>();
    for (const el of columnRefs.current.entries()) {
      const [id, node] = el;
      for (const anim of node.getAnimations()) {
        anim.cancel();
      }
      node.style.transform = "";
      nextRects.set(id, node.getBoundingClientRect());
    }
    prevRectsRef.current = nextRects;
    captureLayout(nextRects);
  }, [mode, captureLayout]);

  const closePicker = (restoreFocus: boolean): void => {
    setPickerOpen(false);
    if (restoreFocus) {
      window.setTimeout(() => addFontBtnRef.current?.focus(), 0);
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent): void => {
      if (!menuWrapRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!pickerOpen) return;
    pickerInputRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setPickerOpen(false);
        window.setTimeout(() => addFontBtnRef.current?.focus(), 0);
      }
    };
    const onPointerDown = (e: PointerEvent): void => {
      if (!pickerWrapRef.current?.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [pickerOpen]);

  useEffect(() => {
    for (const font of fonts) {
      loadRemoteFont(font);
    }
  }, [fonts]);

  const compareIds = useMemo(() => new Set(fonts.map((f) => f.id)), [fonts]);

  const pickerResults = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return allFonts
      .filter(
        (f) =>
          !compareIds.has(f.id) &&
          (q === "" || f.familyName.toLowerCase().includes(q)),
      )
      .slice(0, 24);
  }, [allFonts, compareIds, pickerQuery]);

  return (
    <section
      className="compare-workspace"
      aria-label="Side-by-side font comparison"
    >
      <div className="compare-toolbar">
        <div className="compare-toolbar__left">
          <span className="compare-count tabular">
            {fonts.length} {fonts.length === 1 ? "font" : "fonts"} in comparison
          </span>
          {mode === "rows" && (
            <label className="mini-control">
              <span>Match</span>
              <select
                className="select-control select-control--sm"
                value={normalization}
                onChange={(e) =>
                  onNormalizationChange(
                    (e.target as HTMLSelectElement)
                      .value as MetricNormalization,
                  )
                }
              >
                <option value="none">font size</option>
                <option value="x">x-height</option>
                <option value="cap">cap height</option>
                <option value="width">width</option>
              </select>
            </label>
          )}
          <div ref={pickerWrapRef} className="add-font-wrap">
            <button
              ref={addFontBtnRef}
              type="button"
              className="btn btn--secondary btn--icon-left"
              aria-expanded={pickerOpen}
              onClick={() => setPickerOpen((v) => !v)}
            >
              <PlusIcon size={14} strokeWidth={2} />
              <span>Add font</span>
            </button>
            {pickerPresence.mounted && (
              <section
                className={`picker-popover ${pickerPresence.visible ? "is-open" : "is-closing"}`}
                aria-label="Add font to comparison"
              >
                <div className="picker-popover__head">
                  <label className="sr-only" for="compare-add-search">
                    Search fonts to add
                  </label>
                  <input
                    ref={pickerInputRef}
                    id="compare-add-search"
                    type="search"
                    className="text-input"
                    placeholder="Search font name…"
                    value={pickerQuery}
                    onInput={(e) =>
                      setPickerQuery((e.target as HTMLInputElement).value)
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Close font picker"
                    onClick={() => closePicker(true)}
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>
                <ul className="picker-list">
                  {pickerResults.length === 0 ? (
                    <li className="picker-empty">
                      No matching fonts left to add.
                    </li>
                  ) : (
                    pickerResults.map((candidate) => (
                      <li key={candidate.id}>
                        <button
                          type="button"
                          className="picker-item"
                          onClick={() => {
                            onAddFont(candidate.id);
                            setPickerQuery("");
                            pickerInputRef.current?.focus();
                          }}
                        >
                          <span className="picker-item__name">
                            {candidate.familyName}
                          </span>
                          <span className="picker-item__meta">
                            {candidate.source === "local"
                              ? "Local"
                              : `${formatSourceLabel(candidate)} · ${candidate.category}`}
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </section>
            )}
          </div>
        </div>

        <div className="compare-toolbar__right">
          {fonts.length > 0 && (
            <div ref={menuWrapRef} className="menu-wrap">
              <button
                ref={menuBtnRef}
                type="button"
                className="btn btn--secondary btn--sm menu-trigger"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((v) => !v)}
              >
                Analyze
                <span className="menu-trigger__caret" aria-hidden="true" />
              </button>
              {menuOpen && (
                <div className="menu-panel" role="menu" aria-label="Analysis">
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenFit();
                    }}
                  >
                    Fit text to width
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenReflow();
                    }}
                  >
                    Paragraph reflow
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onCopyLink();
                    }}
                  >
                    Copy share link
                  </button>
                  <span className="menu-separator" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item menu-item--danger"
                    onClick={() => {
                      setMenuOpen(false);
                      setClearedIds(fonts.map((f) => f.id));
                      if (clearedTimerRef.current !== undefined) {
                        window.clearTimeout(clearedTimerRef.current);
                      }
                      clearedTimerRef.current = window.setTimeout(() => {
                        setClearedIds(null);
                        clearedTimerRef.current = undefined;
                      }, 10000);
                      onClearAll();
                    }}
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onBackToBrowse}
          >
            Browse catalog
          </button>
        </div>
      </div>

      {fonts.length > 0 && mode !== "rows" && (
        <MetricPanel
          fonts={fonts}
          overrides={overrides}
          glyphWeight={glyphSettings.weight}
          glyphItalic={glyphSettings.italic}
        />
      )}

      {mode === "rows" && (
        <RowCompare
          fonts={fonts}
          settings={glyphSettings}
          normalization={normalization}
          overrides={overrides}
        />
      )}

      {mode === "rows" ? null : animatedColumns.length === 0 ? (
        <div className="empty-state">
          <h2>No fonts selected for comparison</h2>
          {clearedIds && clearedIds.length > 0 ? (
            <>
              <p>
                Cleared {clearedIds.length}{" "}
                {clearedIds.length === 1 ? "font" : "fonts"} from this
                comparison.
              </p>
              <div className="empty-state__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    onRestore(clearedIds);
                    setClearedIds(null);
                  }}
                >
                  Undo
                </button>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={onBackToBrowse}
                >
                  Browse fonts
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Add fonts from the catalog or use “Add font” above to compare
                them side by side.
              </p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={onBackToBrowse}
              >
                Browse fonts
              </button>
            </>
          )}
        </div>
      ) : (
        <div
          ref={columnsRef}
          className={`compare-columns ${fonts.length <= 3 ? `compare-columns--fit-${fonts.length}` : "compare-columns--scroll"}`}
        >
          {animatedColumns.map(({ item: font, exiting }, index) => {
            const colOverride = overrides[font.id] ?? {};
            const colOpenType = colOverride.openType ?? globalOpenType;
            const hasCustomOt = Boolean(colOverride.openType);
            const isFav = favorites.has(font.id);
            const supportsItalic = font.styles.includes("italic");
            const commercialBadge = getCommercialBadge(font);
            const isDragging = draggedId === font.id;

            return (
              <article
                key={font.id}
                ref={(el) => {
                  if (el) columnRefs.current.set(font.id, el);
                  else columnRefs.current.delete(font.id);
                }}
                className={`compare-column ${isDragging ? "is-dragging" : ""} ${exiting ? "is-exiting" : ""}`}
              >
                <header
                  className={`compare-column__header ${fonts.length > 1 ? "is-draggable" : ""}`}
                  onPointerDown={(e) => {
                    if (fonts.length <= 1 || e.button !== 0) return;
                    if (dragSessionRef.current) return;
                    const target = e.target as HTMLElement | null;
                    if (
                      target?.closest("button, select, input, textarea, option")
                    ) {
                      return;
                    }
                    const cardEl = columnRefs.current.get(font.id);
                    if (!cardEl) return;
                    const rect = cardEl.getBoundingClientRect();
                    dragSessionRef.current = {
                      id: font.id,
                      pointerId: e.pointerId,
                      startX: e.clientX,
                      startY: e.clientY,
                      lastX: e.clientX,
                      lastY: e.clientY,
                      grabOffsetX: e.clientX - rect.left,
                      grabOffsetY: e.clientY - rect.top,
                      active: false,
                    };
                  }}
                >
                  <div className="compare-column__title-row">
                    <div className="compare-column__identity">
                      <div className="compare-column__name-row">
                        {fonts.length > 1 && (
                          <span
                            className="drag-grip"
                            aria-hidden="true"
                            title="Drag header to reorder"
                          >
                            <GripIcon size={14} />
                          </span>
                        )}
                        <h2 className="compare-column__name">
                          {font.familyName}
                        </h2>
                      </div>
                      <div className="compare-column__badges">
                        <span className="badge">{formatSourceLabel(font)}</span>
                        {font.category !== "unknown" && (
                          <span className="badge badge--subtle">
                            {font.category}
                          </span>
                        )}
                        {font.isVariable && (
                          <span className="badge badge--subtle">Variable</span>
                        )}
                        <span
                          className={`badge badge--license badge--license-${commercialBadge.status}`}
                          title={commercialBadge.title}
                        >
                          {commercialBadge.status === "commercial" && (
                            <CheckIcon size={11} strokeWidth={2} />
                          )}
                          <span>{commercialBadge.label}</span>
                        </span>
                      </div>
                    </div>
                    <div className="compare-column__actions">
                      <button
                        type="button"
                        className={`icon-btn ${isFav ? "is-active" : ""} ${poppedStarId === font.id ? "is-popping" : ""}`}
                        aria-label={
                          isFav
                            ? `Remove ${font.familyName} from favorites`
                            : `Favorite ${font.familyName}`
                        }
                        aria-pressed={isFav}
                        onClick={() => {
                          if (!isFav) {
                            setPoppedStarId(font.id);
                            window.setTimeout(() => {
                              setPoppedStarId((curr) =>
                                curr === font.id ? null : curr,
                              );
                            }, 280);
                          }
                          onToggleFavorite(font.id);
                        }}
                      >
                        <StarIcon size={15} filled={isFav} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${font.familyName} earlier`}
                        disabled={index === 0}
                        onClick={() => onMoveFont(font.id, -1)}
                      >
                        <ArrowLeftIcon size={14} className="icon-directional" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${font.familyName} later`}
                        disabled={index === fonts.length - 1}
                        onClick={() => onMoveFont(font.id, 1)}
                      >
                        <ArrowRightIcon
                          size={14}
                          className="icon-directional"
                        />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Remove ${font.familyName} from comparison`}
                        onClick={() => onRemoveFont(font.id)}
                      >
                        <CloseIcon size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="compare-column__controls">
                    {mode === "glyphs" && (
                      <label className="mini-control">
                        <span>Weight</span>
                        <select
                          className="select-control select-control--sm"
                          value={pickClosestWeight(
                            font.weights,
                            colOverride.weight ?? glyphSettings.weight,
                          )}
                          onChange={(e) =>
                            onUpdateOverride(font.id, {
                              weight: Number(
                                (e.target as HTMLSelectElement).value,
                              ),
                            })
                          }
                        >
                          {font.weights.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {supportsItalic && (
                      <button
                        type="button"
                        className={`mini-toggle ${
                          (colOverride.italic ??
                          (mode === "glyphs" ? glyphSettings.italic : false))
                            ? "is-active"
                            : ""
                        }`}
                        aria-pressed={
                          colOverride.italic ??
                          (mode === "glyphs" ? glyphSettings.italic : false)
                        }
                        onClick={() => {
                          const current =
                            colOverride.italic ??
                            (mode === "glyphs" ? glyphSettings.italic : false);
                          onUpdateOverride(font.id, {
                            italic: !current,
                          });
                        }}
                      >
                        Italic
                      </button>
                    )}

                    <button
                      type="button"
                      className={`mini-toggle ${hasCustomOt ? "is-active" : ""}`}
                      onClick={() => onOpenFontOpenType(font.id)}
                    >
                      <SlidersIcon size={12} strokeWidth={2} />
                      <span>
                        {hasCustomOt ? "OpenType (Custom)" : "OpenType"}
                      </span>
                    </button>
                  </div>
                </header>

                <div className="compare-column__body">
                  <div className="specimen-panel" key={mode}>
                    {mode === "glyphs" ? (
                      <GlyphPreview
                        font={font}
                        settings={glyphSettings}
                        openType={colOpenType}
                        overrideWeight={colOverride.weight}
                        overrideItalic={colOverride.italic}
                      />
                    ) : (
                      <ScalePreview
                        font={font}
                        slots={scaleSlots}
                        openType={colOpenType}
                        overrideItalic={colOverride.italic}
                      />
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
