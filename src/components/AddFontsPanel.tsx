import type { ComponentChildren, JSX, RefObject } from "preact";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { CodeFilterGrid } from "./CodeFilterGrid";
import { FilterDisclosure } from "./FilterDisclosure";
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
import type { ComparisonMode, FontEntry, ScaleSlot } from "../types";
import { CloseIcon, SearchIcon } from "./Icons";
import { HighlightedName } from "./HighlightedName";

/** Enough to browse, few enough to stay quick with thousands of families. */
/* Rows render a page at a time; the next page joins as the list nears its end, or as
   the arrow keys walk past the last row. Faces still load only for rows on screen. */
const RESULT_PAGE = 60;
/* Arrowing through the list only loads and previews the face it comes to rest on. */
const PREVIEW_SETTLE_MS = MOTION.quick;
/* Once arrowing rests, the faces of the next few rows in that direction start loading
   too, so the next press can preview without waiting on the network. */
const PREVIEW_PREFETCH_AHEAD = 3;
const PREVIEW_PREFETCH_BEHIND = 1;
/* Row samples load in batches ahead of the scroll position: the first batch from where
   the list rests, the next once the view is halfway through it, so a fast scroll lands
   on rows already set in their own face. A dragged thumb starts a batch where it lands. */
const SAMPLE_PREFETCH_BATCH = 50;
const SCALE_BODY_SAMPLE = "Body text sets the rhythm of a page.";
const LIST_ID = "add-fonts-results";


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
  // Code: the name in its own face is the specimen; the details sit under it.
  if (mode === "code") {
    return [{ text: font.familyName, weight: at(400), className: "is-name" }];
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

/** The faces the comparison sets for `font`, so a preview waits for all of them. */
function previewFaces(
  font: FontEntry,
  mode: ComparisonMode,
  sampleWeight: number,
  scaleFaceKey: string,
): FaceSpec[] {
  if (mode === "sample") {
    return [{ weight: pickClosestWeight(font.weights, sampleWeight), italic: false }];
  }
  if (mode === "code") {
    return [{ weight: pickClosestWeight(font.weights, 400), italic: false }];
  }
  const canItalic = font.styles.includes("italic");
  return scaleFaceKey
    .split(",")
    .filter(Boolean)
    .map((key) => ({
      weight: pickClosestWeight(font.weights, Number.parseInt(key, 10)),
      italic: key.endsWith("i") && canItalic,
    }));
}

/**
 * Warms the cache for a preview that may come next. Kept off ensureFontReady on purpose:
 * that registers loads the app's first reveal waits for, and a guess must not hold it up.
 */
function prefetchFaces(font: FontEntry, faces: FaceSpec[], text: string): void {
  if (font.source === "local" || font.source === "system") return;
  if (knownFontState(font) === "failed") return;
  const sample = text.slice(0, 120) || "Aa";
  void loadRemoteFont(font)
    .then(() =>
      Promise.all(
        faces.map((face) =>
          document.fonts.load(
            `${face.italic ? "italic " : ""}${face.weight} 1em ${quoteFamily(font.cssFamily)}`,
            sample,
          ),
        ),
      ),
    )
    .catch(() => undefined);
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
  /** Browse's filters outside Code: the same controls and the same choices, so the
      list arrives here already narrowed by them. */
  typeFilters: {
    fields: ComponentChildren;
    activeCount: number;
    onClear: () => void;
  };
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
  typeFilters,
}: AddFontsPanelProps): JSX.Element {
  const [query, setQuery] = useState("");
  // Scope, not a filter: Code lists monospace faces unless this is on.
  const [allCategories, setAllCategories] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  // Only a deliberate move previews: after typing or adding, the comparison stays put.
  const [previewing, setPreviewing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Only the arrow keys may scroll the list. Wheel-scrolling slides rows under a resting
  // pointer, which makes a new one active; scrolling to it would fight the wheel.
  const followActiveRef = useRef(false);
  // Which way the arrows last moved, so prefetching runs ahead of the walk.
  const directionRef = useRef<1 | -1>(1);
  const prefetchedRef = useRef(new Set<string>());
  const isCode = mode === "code";
  const activeFilters = isCode
    ? Object.values(codeFilters).filter((value) => value !== "all").length +
      (allCategories ? 1 : 0)
    : typeFilters.activeCount;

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
      return true;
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
  }, [families, query, isCode, allCategories, codeTags, codeFilters]);
  const [paged, setPaged] = useState({ matches, limit: RESULT_PAGE });
  // A new search or filter starts again from the first page.
  const limit = paged.matches === matches ? paged.limit : RESULT_PAGE;
  const setLimit = (next: (prev: number) => number): void =>
    setPaged((prev) => ({
      matches,
      limit: next(prev.matches === matches ? prev.limit : RESULT_PAGE),
    }));
  const results = useMemo(() => matches.slice(0, limit), [matches, limit]);
  const hasMore = matches.length > results.length;
  const active = Math.min(activeIndex, results.length - 1);
  const activeFont =
    active >= 0 ? (results[active]?.defaultEntry ?? undefined) : undefined;


  const restart = (): void => {
    setActiveIndex(-1);
    setPreviewing(false);
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  const previewFont = previewing ? (activeFont ?? null) : null;
  const previewRef = useRef({ font: previewFont, onPreview, matches, active });
  useEffect(() => {
    previewRef.current = { font: previewFont, onPreview, matches, active };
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
    const textFor = (f: FontEntry): string =>
      mode === "sample" ? sampleText : f.familyName;
    const timer = window.setTimeout(() => {
      // The previous preview stays up until this face can be painted: every face the
      // comparison will set, or a heading arrives first and the body reflows the row.
      void ensureFacesReady(
        font,
        previewFaces(font, mode, sampleWeight, scaleFaceKey),
        textFor(font),
      ).then(() => {
        if (!cancelled) previewRef.current.onPreview(font);
      });
      // Started after the active row's request, so the browser queues that one first.
      const { matches: list, active: at } = previewRef.current;
      const dir = directionRef.current;
      const offsets = [
        ...Array.from({ length: PREVIEW_PREFETCH_AHEAD }, (_, i) => (i + 1) * dir),
        ...Array.from({ length: PREVIEW_PREFETCH_BEHIND }, (_, i) => -(i + 1) * dir),
      ];
      for (const offset of offsets) {
        const next = list[at + offset]?.defaultEntry;
        if (!next) continue;
        const faces = previewFaces(next, mode, sampleWeight, scaleFaceKey);
        const key = `${next.id}|${mode}|${scaleFaceKey}|${sampleWeight}|${textFor(next)}`;
        if (prefetchedRef.current.has(key)) continue;
        prefetchedRef.current.add(key);
        prefetchFaces(next, faces, textFor(next));
      }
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

  /* The rows not rendered yet still take their room: a spacer as tall as they would be,
     from the average row so far. The scrollbar shows the whole list from the start, and
     as rows replace the spacer the thumb neither shrinks nor jumps. Rows are added up to
     wherever the view is, so a dragged thumb lands on rows, not on blank space. */
  const moreRef = useRef<HTMLLIElement>(null);
  const [rowHeight, setRowHeight] = useState(80);
  const remaining = matches.length - results.length;
  const fillToView = (): void => {
    const list = listRef.current;
    const more = moreRef.current;
    if (!list || !more || remaining <= 0) return;
    // Rows counted on the page, not from this render's list: the two can differ by a page.
    const rows = list.querySelectorAll<HTMLElement>(".picker-item");
    const first = rows[0];
    let row = rowHeight;
    if (first && rows.length > 0) {
      row = (more.offsetTop - first.offsetTop) / rows.length;
      // Whole pixels, so a measurement that wobbles by a fraction does not re-render.
      if (Math.abs(row - rowHeight) >= 1) setRowHeight(Math.round(row));
    }
    // Rows enough to cover the view and a screen beyond it.
    const want = list.scrollTop + list.clientHeight * 2 - more.offsetTop;
    if (want <= 0) return;
    const pages = Math.ceil(Math.ceil(want / row) / RESULT_PAGE);
    setLimit((n) => Math.min(matches.length, n + pages * RESULT_PAGE));
  };
  const fillRef = useRef(fillToView);
  // Layout, and declared first, so the fill below always runs this render's version.
  useLayoutEffect(() => {
    fillRef.current = fillToView;
  });
  // After each render, before paint: a page that did not reach the view adds another.
  useLayoutEffect(() => fillRef.current(), [results.length]);
  /* Rows are loaded up to `until`: once the view is within half a batch of it, the next
     batch starts there. A view outside the loaded stretch (a dragged thumb, a jump back)
     starts a batch where it lands. `requested` keeps a family from being asked twice. */
  const prefetchRef = useRef({ from: 0, until: 0, requested: new Set<string>() });
  const prefetchSamples = (): void => {
    const list = listRef.current;
    if (!list || matches.length === 0) return;
    const first = list.querySelector<HTMLElement>(".picker-item");
    const top = Math.max(
      0,
      Math.floor((list.scrollTop - (first?.offsetTop ?? 0)) / rowHeight),
    );
    const state = prefetchRef.current;
    let from: number;
    if (top < state.from || top >= state.until) {
      from = top;
      state.from = top;
    } else if (top >= state.until - SAMPLE_PREFETCH_BATCH / 2) {
      from = state.until;
    } else return;
    const to = Math.min(matches.length, from + SAMPLE_PREFETCH_BATCH);
    state.until = to;
    for (const family of matches.slice(from, to)) {
      const font = family.defaultEntry;
      const key = `${font.id}|${mode}|${sampleWeight}|${sampleText}`;
      if (state.requested.has(key) || knownFontState(font) === "failed") continue;
      state.requested.add(key);
      void loadSample(font, sampleLines(font, mode, sampleText, sampleWeight)).catch(
        () => false,
      );
    }
  };
  const prefetchSamplesRef = useRef(prefetchSamples);
  useLayoutEffect(() => {
    prefetchSamplesRef.current = prefetchSamples;
  });
  useEffect(() => {
    prefetchRef.current.from = 0;
    prefetchRef.current.until = 0;
    prefetchSamplesRef.current();
  }, [matches, mode, sampleText, sampleWeight]);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    let frame = 0;
    const onScroll = (): void => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        fillRef.current();
        prefetchSamplesRef.current();
      });
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      list.removeEventListener("scroll", onScroll);
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length === 0) return;
      const dir = e.key === "ArrowDown" ? 1 : -1;
      directionRef.current = dir;
      const from = active < 0 && dir < 0 ? 0 : active;
      followActiveRef.current = true;
      if (dir > 0 && from === results.length - 1 && hasMore) {
        // Past the last loaded row: the next page joins instead of wrapping to the top.
        setLimit((n) => n + RESULT_PAGE);
        setActiveIndex(from + 1);
      } else {
        setActiveIndex((from + dir + results.length) % results.length);
      }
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

  /* The list answers the arrow keys while the pointer rests on it, wherever the focus
     is, as Code's panes answer ← →: hover the families, then walk them with ↑ ↓ and add
     with Enter. Typing in a field, the field's own keys win. */
  const hoverRef = useRef(false);
  const keysRef = useRef(onKeyDown);
  useEffect(() => {
    keysRef.current = onKeyDown;
  });
  useEffect(() => {
    const onDocKey = (e: KeyboardEvent): void => {
      if (!hoverRef.current || e.defaultPrevented) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      // Enter on a focused button presses that button.
      if (e.key === "Enter" && target.closest("button")) return;
      if (document.querySelector("dialog[open]")) return;
      keysRef.current(e);
    };
    document.addEventListener("keydown", onDocKey);
    return () => document.removeEventListener("keydown", onDocKey);
  }, []);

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

      <FilterDisclosure
        activeCount={activeFilters}
        contentKey={isCode ? "code" : "type"}
        onClear={() => {
          if (isCode) {
            setAllCategories(false);
            onCodeFiltersChange(DEFAULT_CODE_FILTERS);
          } else {
            typeFilters.onClear();
          }
          restart();
          inputRef.current?.focus();
        }}
      >
        {isCode ? (
          <>
            <div className="toggle-row">
              <input
                id="add-include-all"
                type="checkbox"
                className="toggle-row__input"
                checked={allCategories}
                onMouseDown={keepFocus}
                onChange={() => {
                  setAllCategories((v) => !v);
                  restart();
                }}
              />
              <label htmlFor="add-include-all" className="toggle-row__text">
                Include non-monospace
                <span className="toggle-row__hint">Listed after monospace fonts.</span>
              </label>
            </div>
            <CodeFilterGrid
              rows={codeFilterRows(codeCounts)}
              filters={codeFilters}
              onButtonMouseDown={keepFocus}
              onChange={(patch) => {
                onCodeFiltersChange(patch);
                restart();
              }}
            />
            <p className="code-filters__hint">
              Tags from programmingfonts.org; width is measured from the “0”.
            </p>
          </>
        ) : (
          // Chips leave the caret in the search field, so the arrows keep working; the
          // selects still take focus to open. The handlers only hear the controls inside.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, react-doctor/click-events-have-key-events, react-doctor/no-static-element-interactions
          <div
            className="add-panel__filters"
            onMouseDown={(e) => {
              if ((e.target as Element).closest("button")) e.preventDefault();
            }}
            // A changed filter starts the list again from the top, as typing does.
            onClick={(e) => {
              if ((e.target as Element).closest("button")) restart();
            }}
            onChange={restart}
          >
            {typeFilters.fields}
          </div>
        )}
      </FilterDisclosure>

      <div className="add-panel__results">
        <output className="tabular">
          {matches.length.toLocaleString()}{" "}
          {matches.length === 1 ? "family" : "families"}
        </output>
      </div>

      {/* A grid, not a listbox: a listbox may own only options, and an added row also
          holds a remove button. aria-selected follows the combobox's active cell; being
          in the comparison is said in the cell's own text ("Comparing"). */}
      <ul
        ref={listRef}
        id={LIST_ID}
        className="picker-list"
        // A native <table> cannot be a scrolling list of specimen cards.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/prefer-tag-over-role, react-doctor/no-noninteractive-element-to-interactive-role
        role="grid"
        aria-label="Fonts"
        onPointerEnter={() => {
          hoverRef.current = true;
        }}
        onPointerLeave={() => {
          hoverRef.current = false;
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
              // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/prefer-tag-over-role, react-doctor/no-noninteractive-element-to-interactive-role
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
                {mode === "code" ? (
                  <>
                    <span className="sr-only">{family.name}</span>
                    <PickerSample
                      font={font}
                      lines={sampleLines(font, mode, sampleText, sampleWeight)}
                    />
                    <span className="picker-item__head">
                      <span
                        className={`picker-item__meta ${added ? "picker-item__meta--added" : ""}`}
                      >
                        {added
                          ? `Comparing · ${formatSourceLabel(font)}`
                          : `${familySourceList(family)} · ${font.weights.length} ${
                              font.weights.length === 1 ? "weight" : "weights"
                            }`}
                      </span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="picker-item__head">
                      <span className="picker-item__name" title={font.familyName}>
                        <HighlightedName name={family.name} query={query} />
                      </span>
                      <span
                        className={`picker-item__meta ${added ? "picker-item__meta--added" : ""}`}
                      >
                        {added
                          ? `Comparing · ${formatSourceLabel(font)}`
                          : `${familySourceList(family)} · ${font.weights.length} ${
                              font.weights.length === 1 ? "weight" : "weights"
                            }`}
                      </span>
                    </span>
                    <PickerSample
                      font={font}
                      lines={sampleLines(font, mode, sampleText, sampleWeight)}
                    />
                  </>
                )}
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
        {hasMore && (
          <li
            ref={moreRef}
            className="picker-more"
            aria-hidden="true"
            style={{ height: `${remaining * rowHeight}px` }}
          />
        )}
      </ul>
      {results.length === 0 && (
        <p className="picker-empty">No matching fonts. Try another search, or clear a filter.</p>
      )}

      <div className="add-panel__foot">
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
