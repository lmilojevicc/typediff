import type { JSX, RefObject } from "preact";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
import {
  codeFilterRows,
  DEFAULT_CODE_FILTERS,
  matchesCodeFilters,
  type CodeFilterCounts,
  type CodeFilters,
  type CodeTags,
} from "../lib/codeTags";
import { DEFAULT_SAMPLE_TEXT } from "../lib/defaults";
import { familySourceList, type FontFamily } from "../lib/families";
import { quoteFamily } from "../lib/family";
import { formatSourceLabel, loadRemoteFont } from "../lib/fontLoader";
import {
  ensureFacesReady,
  ensureFontReady,
  knownFontState,
  type FaceSpec,
} from "../lib/fontReady";
import { matchName } from "../lib/search";
import { MOTION } from "../lib/motion";
import type { ComparisonMode, FontCategory, FontEntry, ScaleSlot } from "../types";
import { ChevronIcon, CloseIcon, SearchIcon } from "./Icons";
import { HighlightedName } from "./HighlightedName";

/** Enough to browse, few enough to stay quick with thousands of families. */
const RESULT_CAP = 60;
/* Arrowing through the list only loads and previews the face it comes to rest on. */
const PREVIEW_SETTLE_MS = MOTION.quick;
const CODE_SAMPLE = "0O1lI => != {}";
const SCALE_BODY_SAMPLE = "Body text sets the rhythm of a page.";
const LIST_ID = "add-fonts-results";
const FILTERS_ID = "add-fonts-filters";
const FILTERS_OPEN_KEY = "typediff:add-filters-open-v1";

function readFiltersOpen(): boolean {
  try {
    return localStorage.getItem(FILTERS_OPEN_KEY) === "true";
  } catch {
    return false;
  }
}

const CATEGORY_CHIPS: Array<{ id: FontCategory; label: string }> = [
  { id: "sans-serif", label: "Sans" },
  { id: "serif", label: "Serif" },
  { id: "monospace", label: "Mono" },
  { id: "display", label: "Display" },
];

/* Chips and options leave the caret in the search field, so the arrows keep working. */
const keepFocus = (e: Event): void => e.preventDefault();

interface SampleLine {
  text: string;
  weight: number;
  className: string;
}

function sampleLines(
  font: FontEntry,
  mode: ComparisonMode,
  sampleText: string,
  sampleWeight: number,
): SampleLine[] {
  const at = (weight: number): number => pickClosestWeight(font.weights, weight);
  if (mode === "code") {
    return [{ text: CODE_SAMPLE, weight: at(400), className: "is-code" }];
  }
  if (mode === "sample") {
    return [
      {
        text: sampleText.trim() || DEFAULT_SAMPLE_TEXT,
        weight: at(sampleWeight),
        className: "is-line",
      },
    ];
  }
  return [
    { text: font.familyName, weight: at(700), className: "is-heading" },
    { text: SCALE_BODY_SAMPLE, weight: at(400), className: "is-body" },
  ];
}

const fontSpec = (font: FontEntry, weight: number): string =>
  `${weight} 1em ${quoteFamily(font.cssFamily)}`;

/**
 * True once every line can be painted in its own face. ensureFontReady gives up waiting
 * after a few seconds, so the faces are awaited again here: a sample revealed early would
 * show the fallback and then swap.
 */
async function loadSample(font: FontEntry, lines: SampleLine[]): Promise<boolean> {
  const [first] = lines;
  const state = await ensureFontReady(font, first.weight, false, first.text);
  if (state === "failed") return false;
  if (font.source === "local" || font.source === "system") return true;
  await loadRemoteFont(font);
  const results = await Promise.all(
    lines.map((line) =>
      document.fonts.load(fontSpec(font, line.weight), line.text.slice(0, 120)),
    ),
  );
  return results.every(
    (faces) => faces.length > 0 && faces.every((face) => face.status === "loaded"),
  );
}

type SampleState = "loading" | "ready" | "failed";

/** The sample in the font's own face, loaded once its row scrolls into the list. */
function PickerSample({
  font,
  lines,
}: {
  font: FontEntry;
  lines: SampleLine[];
}): JSX.Element {
  const ref = useRef<HTMLSpanElement>(null);
  const signature = lines.map((l) => `${l.weight} ${l.text}`).join("\n");
  const [state, setState] = useState<SampleState>(() =>
    knownFontState(font) === "ready" &&
    lines.every((l) => document.fonts.check(fontSpec(font, l.weight), l.text))
      ? "ready"
      : "loading",
  );
  const linesRef = useRef(lines);
  useEffect(() => {
    linesRef.current = lines;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        void loadSample(font, linesRef.current)
          .catch(() => false)
          .then((ok) => {
            if (!cancelled) setState(ok ? "ready" : "failed");
          });
      },
      { root: el.closest(".picker-list"), rootMargin: "120px 0px" },
    );
    observer.observe(el);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [font, signature]);

  return (
    <span ref={ref} className="picker-sample" data-state={state} aria-hidden="true">
      {state === "failed" ? (
        <span className="picker-sample__failed">Preview unavailable</span>
      ) : (
        lines.map((line) => (
          <span
            key={line.className}
            className={`picker-sample__line ${line.className}`}
            style={{
              fontFamily: `${quoteFamily(font.cssFamily)}, system-ui, sans-serif`,
              fontWeight: line.weight,
            }}
          >
            {line.text}
          </span>
        ))
      )}
    </span>
  );
}

interface AddFontsPanelProps {
  /** One entry per family: a face carried by two sources is listed once. */
  families: FontFamily[];
  /** Family keys already in the comparison: listed in place, marked, removable. */
  comparedFamilies: Set<string>;
  mode: ComparisonMode;
  sampleText: string;
  sampleWeight: number;
  /** The comparison's text styles: a preview waits for every face they set. */
  scaleSlots: ScaleSlot[];
  codeTags: Map<string, CodeTags>;
  /** The same Code filters the Browse sidebar drives, so the two panels agree. */
  codeFilters: CodeFilters;
  onCodeFiltersChange: (patch: Partial<CodeFilters>) => void;
  codeCounts: CodeFilterCounts;
  searchRef?: RefObject<HTMLInputElement | null>;
  onAdd: (fontId: string) => void;
  onRemove: (fontId: string) => void;
  /** The font to try out in the comparison without adding it; null ends the preview. */
  onPreview: (font: FontEntry | null) => void;
}

/**
 * The Compare view's sidebar panel: search, chips that follow the specimen mode, and
 * results set in their own face. Resting on a result with the pointer or the arrows
 * previews it in the comparison; clicking or Enter adds it and the panel stays open.
 */
export function AddFontsPanel({
  families,
  comparedFamilies,
  mode,
  sampleText,
  sampleWeight,
  scaleSlots,
  codeTags,
  codeFilters,
  onCodeFiltersChange,
  codeCounts,
  searchRef,
  onAdd,
  onRemove,
  onPreview,
}: AddFontsPanelProps): JSX.Element {
  const [query, setQuery] = useState("");
  // Scope, not a filter: Code lists monospace faces unless this is on.
  const [allCategories, setAllCategories] = useState(false);
  const [category, setCategory] = useState<FontCategory | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  // Only a deliberate move previews: after typing or adding, the comparison stays put.
  const [previewing, setPreviewing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Only the arrow keys may scroll the list. Wheel-scrolling slides rows under a resting
  // pointer, which makes a new one active; scrolling to it would fight the wheel.
  const followActiveRef = useRef(false);
  const isCode = mode === "code";
  const [filtersOpen, setFiltersOpen] = useState(readFiltersOpen);
  const activeCodeFilters =
    Object.values(codeFilters).filter((value) => value !== "all").length +
    (allCategories ? 1 : 0);

  const toggleFilters = (): void => {
    const next = !filtersOpen;
    setFiltersOpen(next);
    try {
      localStorage.setItem(FILTERS_OPEN_KEY, String(next));
    } catch {
      // Storage blocked: the section still opens for this visit.
    }
  };

  useEffect(() => {
    if (searchRef) searchRef.current = inputRef.current;
  }, [searchRef]);

  const matches = useMemo(() => {
    const q = query.trim();
    const found = families.filter((family) => {
      const font = family.defaultEntry;
      if (q && !matchName(family.name, q)) return false;
      if (isCode) {
        if (!allCategories && font.category !== "monospace") return false;
        return matchesCodeFilters(codeTags.get(font.id), codeFilters);
      }
      return category === null || font.category === category;
    });
    // Exact and prefix name matches lead; in Code, monospace leads everything.
    const monoRank = (family: FontFamily): number =>
      isCode && family.defaultEntry.category !== "monospace" ? 1 : 0;
    return found.toSorted((x, y) => {
      const mono = monoRank(x) - monoRank(y);
      if (mono !== 0) return mono;
      const match =
        (matchName(x.name, q)?.score ?? 4) - (matchName(y.name, q)?.score ?? 4);
      if (match !== 0) return match;
      return x.name.localeCompare(y.name);
    });
  }, [families, query, isCode, allCategories, codeTags, codeFilters, category]);
  const results = useMemo(() => matches.slice(0, RESULT_CAP), [matches]);
  const active = Math.min(activeIndex, results.length - 1);
  const activeFont =
    active >= 0 ? (results[active]?.defaultEntry ?? undefined) : undefined;


  const restart = (): void => {
    setActiveIndex(-1);
    setPreviewing(false);
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  const previewFont = previewing ? (activeFont ?? null) : null;
  const previewRef = useRef({ font: previewFont, onPreview });
  useEffect(() => {
    previewRef.current = { font: previewFont, onPreview };
  });
  const previewId = previewFont?.id ?? null;
  // The weights and styles the comparison's roles set, as one key: a text edit in a role
  // must not restart the preview, a weight change must.
  const scaleFaceKey = scaleSlots
    .filter((slot) => slot.kind !== "ramp")
    .map((slot) => `${slot.weight}${slot.italic ? "i" : ""}`)
    .join(",");
  useEffect(() => {
    const font = previewRef.current.font;
    if (!font) {
      previewRef.current.onPreview(null);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      // The previous preview stays up until this face can be painted: every face the
      // comparison will set, or a heading arrives first and the body reflows the row.
      const canItalic = font.styles.includes("italic");
      const faces: FaceSpec[] =
        mode === "sample"
          ? [{ weight: pickClosestWeight(font.weights, sampleWeight), italic: false }]
          : mode === "code"
            ? [{ weight: pickClosestWeight(font.weights, 400), italic: false }]
            : scaleFaceKey.split(",").filter(Boolean).map((key) => ({
              weight: pickClosestWeight(font.weights, Number.parseInt(key, 10)),
              italic: key.endsWith("i") && canItalic,
            }));
      void ensureFacesReady(
        font,
        faces,
        mode === "sample" ? sampleText : font.familyName,
      ).then(() => {
        if (!cancelled) previewRef.current.onPreview(font);
      });
    }, PREVIEW_SETTLE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [previewId, mode, sampleWeight, sampleText, scaleFaceKey]);
  // Leaving the panel ends the preview rather than stranding it in the comparison.
  const previewCleanupRef = useRef(onPreview);
  useEffect(() => {
    previewCleanupRef.current = onPreview;
  });
  useEffect(() => () => previewCleanupRef.current(null), []);

  // Scrolls the list only; scrollIntoView would move the page as well.
  useLayoutEffect(() => {
    if (!followActiveRef.current) return;
    followActiveRef.current = false;
    const list = listRef.current;
    const option = list?.querySelector<HTMLElement>(".picker-item.is-active");
    if (!list || !option) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [activeFont?.id]);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length === 0) return;
      const dir = e.key === "ArrowDown" ? 1 : -1;
      const from = active < 0 && dir < 0 ? 0 : active;
      followActiveRef.current = true;
      setActiveIndex((from + dir + results.length) % results.length);
      setPreviewing(true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      // A typed name and Enter takes the best match.
      const targetFamily =
        active >= 0 ? results[active] : query.trim() ? results[0] : undefined;
      const target = targetFamily?.defaultEntry;
      // Shift takes an already-added family back out; nothing stays open either way.
      if (target && targetFamily) {
        if (!comparedFamilies.has(targetFamily.key)) onAdd(target.id);
        else if (e.shiftKey) onRemove(target.id);
        setPreviewing(false);
        inputRef.current?.focus();
      }
    }
  };

  return (
    <section className="add-panel" aria-label="Add fonts to the comparison">
      <label className="sr-only" htmlFor="compare-add-search">
        Search fonts to add
      </label>
      <div className="search-field">
        <SearchIcon size={16} className="search-field__icon" />
        <input
          ref={inputRef}
          id="compare-add-search"
          type="text"
          name="q"
          role="combobox"
          aria-expanded="true"
          aria-haspopup="grid"
          aria-controls={LIST_ID}
          aria-autocomplete="list"
          aria-activedescendant={
            activeFont ? `${LIST_ID}-${activeFont.id}` : undefined
          }
          className="text-input search-field__input"
          placeholder="Search fonts to add…"
          autocomplete="off"
          spellcheck={false}
          value={query}
          onInput={(e) => {
            setQuery((e.target as HTMLInputElement).value);
            restart();
          }}
          onKeyDown={onKeyDown}
        />
        {query ? (
          <button
            type="button"
            className="icon-btn search-field__clear"
            aria-label="Clear the search"
            onClick={() => {
              setQuery("");
              restart();
              inputRef.current?.focus();
            }}
          >
            <CloseIcon size={12} />
          </button>
        ) : (
          <kbd className="search-field__kbd" aria-hidden="true">
            /
          </kbd>
        )}
      </div>

      {isCode ? (
        // Six rows of chips: folded away by default, so they never read as results.
        <div className="add-filters">
          <div className="add-filters__head">
            <button
              type="button"
              className="add-filters__toggle"
              aria-expanded={filtersOpen}
              aria-controls={FILTERS_ID}
              onClick={toggleFilters}
            >
              <ChevronIcon size={12} className="add-filters__chevron" />
              <span>Filters</span>
              {activeCodeFilters > 0 && (
                <span className="count-pill tabular">
                  {activeCodeFilters}
                  <span className="sr-only"> active</span>
                </span>
              )}
            </button>
            {activeCodeFilters > 0 && (
              <button
                type="button"
                className="link-btn add-filters__clear"
                aria-label="Clear the filters"
                onClick={() => {
                  setAllCategories(false);
                  onCodeFiltersChange(DEFAULT_CODE_FILTERS);
                  restart();
                  inputRef.current?.focus();
                }}
              >
                Clear
              </button>
            )}
          </div>
          <fieldset
            id={FILTERS_ID}
            className="chip-group picker-chips add-filters__body"
            hidden={!filtersOpen}
          >
            <legend className="sr-only">Filter these results</legend>
            <button
              type="button"
              className={`filter-chip ${allCategories ? "is-active" : ""}`}
              aria-pressed={allCategories}
              title="Also list fonts that are not monospace, after the monospace ones"
              onMouseDown={keepFocus}
              onClick={() => {
                setAllCategories((v) => !v);
                restart();
              }}
            >
              Show all
            </button>
            {/* The same rows, options and state the Browse sidebar shows, captioned
                inline: the panel has to stay short to leave the results room. */}
            {codeFilterRows(codeCounts).map((row) => (
              <span key={row.key} className="picker-chips__group">
                <span className="picker-chips__label">{row.label}</span>
                {row.options.map((option) => {
                  const on = codeFilters[row.key] === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={`filter-chip ${on ? "is-active" : ""}`}
                      aria-pressed={on}
                      aria-label={`${row.label}: ${option.label}`}
                      title={`${row.label}: ${option.label}`}
                      onMouseDown={keepFocus}
                      onClick={() => {
                        onCodeFiltersChange({
                          [row.key]: on ? "all" : option.id,
                        } as Partial<CodeFilters>);
                        restart();
                      }}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </span>
            ))}
          </fieldset>
        </div>
      ) : (
        <fieldset className="chip-group picker-chips">
          <legend className="sr-only">Filter these results</legend>
          {CATEGORY_CHIPS.map((chip) => {
          const on = category === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              className={`filter-chip ${on ? "is-active" : ""}`}
              aria-pressed={on}
              onMouseDown={keepFocus}
              onClick={() => {
                setCategory(on ? null : chip.id);
                restart();
              }}
            >
              {chip.label}
            </button>
          );
        })}
        </fieldset>
      )}

      <div className="add-panel__results">
        <output className="tabular">
          {matches.length.toLocaleString()}{" "}
          {matches.length === 1 ? "family" : "families"}
        </output>
      </div>

      {/* A grid, not a listbox: a listbox may own only options, and an added row also
          holds a remove button. aria-selected follows the combobox's active cell; being
          in the comparison is said in the cell's own text ("Added"). */}
      <ul
        ref={listRef}
        id={LIST_ID}
        className="picker-list"
        // A native <table> cannot be a scrolling list of specimen cards.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/prefer-tag-over-role
        role="grid"
        aria-label="Fonts"
        onPointerLeave={() => {
          setPreviewing(false);
          setActiveIndex(-1);
        }}
      >
        {results.map((family, index) => {
          const font = family.defaultEntry;
          const added = comparedFamilies.has(family.key);
          return (
            <li
              key={family.key}
              // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/prefer-tag-over-role
              role="row"
              className={`picker-item ${index === active ? "is-active" : ""} ${added ? "is-added" : ""}`}
              // pointermove, not pointerenter: a list scrolled by the arrow keys under a
              // resting pointer must not steal the active option.
              onPointerMove={() => {
                followActiveRef.current = false;
                if (index === active && previewing) return;
                setActiveIndex(index);
                setPreviewing(true);
              }}
            >
              {/* Focus stays in the combobox, which handles the keys for its cells. */}
              {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus */}
              <div
                id={`${LIST_ID}-${font.id}`}
                // eslint-disable-next-line jsx-a11y/prefer-tag-over-role
                role="gridcell"
                aria-selected={index === active}
                className="picker-item__option"
                onMouseDown={keepFocus}
                onClick={() => {
                  if (!added) onAdd(font.id);
                  inputRef.current?.focus();
                }}
              >
                <span className="picker-item__head">
                  <span className="picker-item__name" title={font.familyName}>
                    <HighlightedName name={family.name} query={query} />
                  </span>
                  <span
                    className={`picker-item__meta ${added ? "picker-item__meta--added" : ""}`}
                  >
                    {added
                      ? `Added · ${formatSourceLabel(font)}`
                      : `${familySourceList(family)} · ${font.weights.length} ${
                          font.weights.length === 1 ? "weight" : "weights"
                        }`}
                  </span>
                </span>
                <PickerSample
                  font={font}
                  lines={sampleLines(font, mode, sampleText, sampleWeight)}
                />
              </div>
              {added && (
                // eslint-disable-next-line jsx-a11y/prefer-tag-over-role
                <div role="gridcell" className="picker-item__side">
                  <button
                    type="button"
                    className="picker-item__remove"
                    aria-label={`Remove ${font.familyName} from the comparison`}
                    title="Remove from comparison"
                    onMouseDown={keepFocus}
                    onClick={() => {
                      onRemove(font.id);
                      inputRef.current?.focus();
                    }}
                  >
                    <CloseIcon size={12} />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {results.length === 0 && (
        <p className="picker-empty">No families match that search.</p>
      )}

      <div className="add-panel__foot">
        {matches.length > RESULT_CAP && (
          <span className="tabular">First {RESULT_CAP} shown. Type to refine.</span>
        )}
        <span className="add-panel__hint keyboard-hint">
          <kbd>↵</kbd> add · <kbd>⇧↵</kbd> remove added
        </span>
        <span className="add-panel__hint touch-hint">
          Tap a family to add it · tap the × to remove
        </span>
      </div>
    </section>
  );
}
