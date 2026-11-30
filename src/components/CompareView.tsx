import type { JSX } from "preact";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import {
  formatSourceLabel,
  getCommercialBadge,
  loadRemoteFont,
} from "../lib/fontLoader";
import type { MetricNormalization } from "../lib/metrics";
import { useAnimatedList, usePresence } from "../lib/usePresence";
import { useSortableList } from "../lib/useSortable";
import type {
  CompareColumnOverride,
  ComparisonMode,
  FontEntry,
  SpecimenSettings,
  OpenTypeFeatureState,
  ScaleSlot,
} from "../types";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  ColumnsIcon,
  CopyIcon,
  GripIcon,
  PlusIcon,
  RowsIcon,
  SlidersIcon,
  StarIcon,
} from "./Icons";
import { RowCompare } from "./RowCompare";
import { ScalePreview, ScaleSlotSpecimen } from "./ScalePreview";
import { MOTION } from "../lib/motion";
import { useFlipList } from "../lib/useFlip";
import { runViewTransition } from "../lib/viewTransition";

type ScaleLayout = "columns" | "styles";
const SCALE_LAYOUT_KEY = "typediff:scale-layout-v1";
const AUTO_STYLES_ABOVE = 4;

interface CompareViewProps {
  fonts: FontEntry[];
  allFonts: FontEntry[];
  favorites: Set<string>;
  mode: ComparisonMode;
  specimen: SpecimenSettings;
  sampleText: string;
  onSampleChange: (value: string) => void;
  scaleSlots: ScaleSlot[];
  globalOpenType: OpenTypeFeatureState;
  overrides: Record<string, CompareColumnOverride>;
  onToggleFavorite: (fontId: string) => void;
  onAddFont: (fontId: string) => void;
  onRemoveFont: (fontId: string) => void;
  onMoveFont: (fontId: string, direction: -1 | 1) => void;
  onReorderOrder: (ids: string[]) => void;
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
  onOpenMetrics: () => void;
  onCopyLink: () => void;
}

export function CompareView({
  fonts,
  allFonts,
  favorites,
  mode,
  specimen,
  sampleText,
  onSampleChange,
  scaleSlots,
  globalOpenType,
  overrides,
  onToggleFavorite,
  onAddFont,
  onRemoveFont,
  onMoveFont,
  onReorderOrder,
  onUpdateOverride,
  onOpenFontOpenType,
  onClearAll,
  onRestore,
  onBackToBrowse,
  normalization,
  onNormalizationChange,
  onOpenFit,
  onOpenReflow,
  onOpenMetrics,
  onCopyLink,
}: CompareViewProps): JSX.Element {
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [clearedIds, setClearedIds] = useState<string[] | null>(null);
  const clearedTimerRef = useRef<number | undefined>(undefined);
  const [poppedStarId, setPoppedStarId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const pickerWrapRef = useRef<HTMLDivElement>(null);
  const addFontBtnRef = useRef<HTMLButtonElement>(null);
  const pickerInputRef = useRef<HTMLInputElement>(null);
  const columnsRef = useRef<HTMLDivElement>(null);
  const orderRef = useRef<HTMLOListElement>(null);
  const styleSectionsRef = useRef<HTMLDivElement>(null);
  // Columns read well up to about four fonts; past that each column gets too narrow to
  // judge a display size. Without a saved choice the layout is picked from the count once,
  // when the view opens, and then stays: switching surfaces under the cursor as a fifth
  // font was added (and back as it was removed) replaced the whole page in one frame.
  const [layout, setLayout] = useState<ScaleLayout>(() => {
    try {
      const saved = localStorage.getItem(SCALE_LAYOUT_KEY);
      if (saved === "columns" || saved === "styles") return saved;
    } catch {
      // ignore
    }
    return fonts.length > AUTO_STYLES_ABOVE ? "styles" : "columns";
  });
  const chooseLayout = (next: ScaleLayout): void => {
    if (next === layout) return;
    // Cross-fade the swap instead of a hard cut between the two surfaces.
    runViewTransition(() => setLayout(next));
    try {
      localStorage.setItem(SCALE_LAYOUT_KEY, next);
    } catch {
      // ignore
    }
  };
  const pickerPresence = usePresence(pickerOpen, MOTION.exitUnmount);
  const menuPresence = usePresence(menuOpen, MOTION.exitUnmount);
  const getFontKey = useCallback((f: FontEntry) => f.id, []);
  const animatedColumns = useAnimatedList(fonts, getFontKey, MOTION.exitUnmount);

  // Survivors slide into the gap a removed column leaves, and reorders from the arrow
  // buttons glide like drags do. Same for the By Style chips and rows.
  useFlipList(columnsRef, ".compare-column", animatedColumns);
  useFlipList(orderRef, ".font-order__chip", animatedColumns);
  useFlipList(styleSectionsRef, ".style-row", animatedColumns);

  const closePicker = (restoreFocus: boolean): void => {
    setPickerOpen(false);
    if (restoreFocus) {
      window.setTimeout(() => addFontBtnRef.current?.focus(), 0);
    }
  };


  // Reordering is shared with the rows surface; this container is the horizontal one.
  // The whole card is the handle: people grab the specimen, not a 14px grip. Buttons
  // and fields are filtered out by the hook.
  useSortableList(
    columnsRef,
    mode === "scale" && layout === "columns" && fonts.length > 1,
    { handle: ".compare-column", item: ".compare-column" },
    onReorderOrder,
  );
  useSortableList(
    orderRef,
    mode === "scale" && layout === "styles" && fonts.length > 1,
    { handle: ".font-order__chip", item: ".font-order__chip" },
    onReorderOrder,
  );

  useEffect(() => {
    if (!menuOpen) return undefined;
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
    if (!pickerOpen) return undefined;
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
      void loadRemoteFont(font);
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
          {mode === "scale" && fonts.length > 0 && (
            <fieldset className="segmented segmented--sm">
              <legend className="sr-only">Comparison layout</legend>
              <button
                type="button"
                className={`segmented__btn ${layout === "columns" ? "is-active" : ""}`}
                aria-pressed={layout === "columns"}
                onClick={() => chooseLayout("columns")}
              >
                <ColumnsIcon size={13} />
                <span>Columns</span>
              </button>
              <button
                type="button"
                className={`segmented__btn ${layout === "styles" ? "is-active" : ""}`}
                aria-pressed={layout === "styles"}
                onClick={() => chooseLayout("styles")}
              >
                <RowsIcon size={13} />
                <span>By Style</span>
              </button>
            </fieldset>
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
                  <label className="sr-only" htmlFor="compare-add-search">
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
              {menuPresence.mounted && (
                <div
                  className={`menu-panel ${menuPresence.visible ? "is-open" : "is-closing"}`}
                  role="menu"
                  aria-label="Analysis"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenMetrics();
                    }}
                  >
                    Metrics
                  </button>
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
                  <hr className="menu-separator" />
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
            className="btn btn--secondary btn--sm btn--icon-left"
            onClick={onCopyLink}
          >
            <CopyIcon size={13} strokeWidth={2} />
            <span>Copy link</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onBackToBrowse}
          >
            Browse catalog
          </button>
        </div>
      </div>

      {mode === "rows" && (
        <div className="specimen-surface" key="rows">
          <RowCompare
            fonts={fonts}
            settings={specimen}
            sampleText={sampleText}
            onSampleChange={onSampleChange}
            onReorderOrder={onReorderOrder}
            normalization={normalization}
            overrides={overrides}
          />
        </div>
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
      ) : layout === "styles" ? (
        <div ref={styleSectionsRef} className="style-compare">
          <ol
            ref={orderRef}
            className="font-order"
            aria-label="Comparison order. Drag to reorder."
          >
            {animatedColumns.map(({ item: font, exiting }, index) => (
              <li
                key={font.id}
                data-font-id={font.id}
                className={`font-order__chip ${exiting ? "is-exiting" : ""}`}
              >
                {fonts.length > 1 && (
                  <GripIcon size={12} className="font-order__grip" />
                )}
                <span className="font-order__index tabular">{index + 1}</span>
                <span className="font-order__name">{font.familyName}</span>
                <button
                  type="button"
                  className="font-order__btn"
                  aria-label={`Move ${font.familyName} earlier`}
                  disabled={index === 0}
                  onClick={() => onMoveFont(font.id, -1)}
                >
                  <ArrowLeftIcon size={12} className="icon-directional" />
                </button>
                <button
                  type="button"
                  className="font-order__btn"
                  aria-label={`Move ${font.familyName} later`}
                  disabled={index === fonts.length - 1}
                  onClick={() => onMoveFont(font.id, 1)}
                >
                  <ArrowRightIcon size={12} className="icon-directional" />
                </button>
                <button
                  type="button"
                  className="font-order__btn"
                  aria-label={`Remove ${font.familyName} from comparison`}
                  onClick={() => onRemoveFont(font.id)}
                >
                  <CloseIcon size={12} />
                </button>
              </li>
            ))}
          </ol>

          {scaleSlots.map((slot) => (
            <section
              key={slot.id}
              className="style-section"
              aria-labelledby={`style-${slot.id}`}
            >
              <h3 id={`style-${slot.id}`} className="style-section__title">
                {slot.label}
              </h3>
              <div className="style-section__rows">
                {animatedColumns.map(({ item: font, exiting }) => {
                  const colOverride = overrides[font.id] ?? {};
                  return (
                    <div
                      key={font.id}
                      data-flip-id={`${slot.id}:${font.id}`}
                      className={`style-row ${exiting ? "is-exiting" : ""}`}
                    >
                      <span className="style-row__name">{font.familyName}</span>
                      <ScaleSlotSpecimen
                        font={font}
                        slot={slot}
                        openType={colOverride.openType ?? globalOpenType}
                        overrideItalic={colOverride.italic}
                        compact
                        showLabel={false}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div ref={columnsRef} className="compare-columns">
          {animatedColumns.map(({ item: font, exiting }, index) => {
            const colOverride = overrides[font.id] ?? {};
            const colOpenType = colOverride.openType ?? globalOpenType;
            const hasCustomOt = Boolean(colOverride.openType);
            const isFav = favorites.has(font.id);
            const supportsItalic = font.styles.includes("italic");
            const commercialBadge = getCommercialBadge(font);

            return (
              <article
                key={font.id}
                data-font-id={font.id}
                className={`compare-column ${exiting ? "is-exiting" : ""}`}
              >
                <header
                  className={`compare-column__header ${fonts.length > 1 ? "is-draggable" : ""}`}
                >
                  <div className="compare-column__title-row">
                    <div className="compare-column__identity">
                      <div className="compare-column__name-row">
                        {fonts.length > 1 && (
                          <span
                            className="drag-grip"
                            aria-hidden="true"
                            title="Drag to reorder"
                          >
                            <GripIcon size={14} />
                          </span>
                        )}
                        <h2 className="compare-column__name">
                          {font.familyName}
                        </h2>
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

                  {/* Badges and per-font toggles share one wrapping row; each used to take
                      a full row of its own with the right half empty. */}
                  <div className="compare-column__meta-row">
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
                    <div className="compare-column__controls">
                      {supportsItalic && (
                        <button
                          type="button"
                          className={`mini-toggle ${colOverride.italic ? "is-active" : ""}`}
                          aria-pressed={Boolean(colOverride.italic)}
                          onClick={() =>
                            onUpdateOverride(font.id, {
                              italic: !colOverride.italic,
                            })
                          }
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
                  </div>
                </header>

                <div className="compare-column__body">
                  <div className="specimen-panel" key={mode}>
                    <ScalePreview
                      font={font}
                      slots={scaleSlots}
                      openType={colOpenType}
                      overrideItalic={colOverride.italic}
                    />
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
