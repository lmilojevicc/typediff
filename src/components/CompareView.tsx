import type { JSX } from "preact";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { formatSourceLabel, getCommercialBadge, loadRemoteFont } from "../lib/fontLoader";
import { ensureFontReady, knownFontState } from "../lib/fontReady";
import {
  useAnimatedList,
  useAnimatedListWithGhost,
  useHeightPresence,
  usePresence,
} from "../lib/usePresence";
import { useSortableList } from "../lib/useSortable";
import type {
  CompareColumnOverride,
  ComparisonMode,
  FontEntry,
  ScaleLayout,
  ScaleSlot,
} from "../types";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CloseIcon,
  ColumnsIcon,
  CopyIcon,
  GripIcon,
  PlusIcon,
  RowsIcon,
  StarIcon,
  TableIcon,
  TerminalIcon,
} from "./Icons";
import { FontTable } from "./FontTable";
import { LoadFailedBadge, useFontFailures } from "./LoadFailedBadge";
import { ScalePreview, ScaleSlotSpecimen } from "./ScalePreview";
import { ShowToggles, useShownSlots } from "./ShowToggles";
import { SlotLabel } from "./SlotSettings";
import { MOTION } from "../lib/motion";
import { hasSpareColumn } from "../lib/columns";
import { useFlipList } from "../lib/useFlip";
import { categoryLabel } from "../lib/defaults";

interface CompareViewProps {
  fonts: FontEntry[];
  favorites: Set<string>;
  mode: ComparisonMode;
  /** Owned by App: the address bar and share links carry it. */
  layout: ScaleLayout;
  onLayoutChange: (layout: ScaleLayout) => void;
  scaleSlots: ScaleSlot[];
  overrides: Record<string, CompareColumnOverride>;
  onSlotChange: (slotId: string, patch: Partial<ScaleSlot>) => void;
  onToggleFavorite: (fontId: string) => void;
  onRemoveFont: (fontId: string) => void;
  onMoveFont: (fontId: string, direction: -1 | 1) => void;
  onReorderOrder: (ids: string[]) => void;
  onUpdateOverride: (
    fontId: string,
    patch: Partial<CompareColumnOverride>,
  ) => void;
  onModeChange: (mode: ComparisonMode) => void;
  /** Opens the Add panel: focuses its search, or the drawer on a phone. */
  onOpenAddPanel: () => void;
  onCopyLink: () => void;
  onOpenMetrics: () => void;
  /** Opens the font detail drawer: licence, CSS and download. */
  onOpenFontDetail: (fontId: string, section?: "details" | "license") => void;
  /** A font the Add panel is previewing. Display only: it is in none of the saved state. */
  ghost: FontEntry | null;
  /** Code mode's surface, owned by components/code; this view only places it. */
  codeView?: JSX.Element;
}

/**
 * One line of tags, never a second row: a column whose badges wrapped got a taller header
 * than its neighbours, so the specimens below it no longer lined up. Tags that do not fit
 * fold into a "+N" counter, and every clamped tag stays in the DOM (inert) for the
 * columns' equal-height measurement.
 */
function MetaRow({
  items,
}: {
  items: Array<{ key: string; label: string; node: JSX.Element }>;
}): JSX.Element {
  const rowRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(items.length);
  const [expanded, setExpanded] = useState(false);
  const keys = items.map((item) => item.key).join(" ");

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return undefined;
    const measure = (): void => {
      const nodes = Array.from(
        row.querySelectorAll<HTMLElement>("[data-meta-item]"),
      );
      if (nodes.length === 0) return;
      const toggle = row.querySelector<HTMLElement>("[data-meta-more]");
      const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 4;
      const available = row.clientWidth;
      // Clamped tags are laid out out-of-flow but keep their width, so every tag can be
      // measured without unhiding anything (which would feed the ResizeObserver).
      const widths = nodes.map((node) => node.getBoundingClientRect().width);
      const toggleWidth = toggle ? toggle.getBoundingClientRect().width : 0;
      const total = widths.reduce(
        (sum, width, index) => sum + width + (index > 0 ? gap : 0),
        0,
      );
      let count = widths.length;
      // Everything on one line: no counter, no reserve.
      if (total > available) {
        let used = 0;
        count = 0;
        for (let index = 0; index < widths.length; index += 1) {
          const width = widths[index] + (index > 0 ? gap : 0);
          const hidesRest = index < widths.length - 1;
          const reserve = hidesRest ? gap + toggleWidth : 0;
          if (used + width + reserve > available) break;
          used += width;
          count = index + 1;
        }
      }
      setVisible((prev) => (prev === count ? prev : count));
    };
    measure();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(row);
    // A badge's own box changes when its text or the UI font settles; the row's does not.
    for (const node of row.querySelectorAll("[data-meta-item]")) {
      observer?.observe(node);
    }
    return () => observer?.disconnect();
  }, [keys]);

  const hidden = expanded ? 0 : Math.max(0, items.length - visible);
  const canFold = items.length > visible;
  return (
    <div
      className="compare-column__meta-row"
      ref={rowRef}
      data-meta-row
      data-expanded={expanded || undefined}
    >
      {items.map((item, index) => {
        const clamped = !expanded && index >= visible;
        return (
          <span
            key={item.key}
            className="compare-column__meta-item"
            data-meta-item
            data-clamped={clamped || undefined}
            inert={clamped}
          >
            {item.node}
          </span>
        );
      })}
      <button
        type="button"
        className="badge badge--more tabular"
        data-meta-more
        data-empty={!canFold ? true : undefined}
        aria-expanded={expanded}
        aria-label={
          expanded
            ? "Fold the tags back onto one line"
            : hidden > 0
              ? `Show all ${items.length} tags`
              : undefined
        }
        title={
          hidden > 0
            ? `Also: ${items
                .slice(visible)
                .map((item) => item.label)
                .join(", ")}`
            : undefined
        }
        onClick={() => setExpanded((prev) => !prev)}
      >
        {expanded ? "\u2212" : `+${Math.max(hidden, 1)}`}
      </button>
    </div>
  );
}

/* Module scope: useAnimatedList re-runs whenever the key function's identity changes. */
const slotKey = (slot: ScaleSlot): string => slot.id;

export function CompareView({
  fonts,
  favorites,
  mode,
  layout,
  onLayoutChange,
  scaleSlots,
  overrides,
  onSlotChange,
  onToggleFavorite,
  onRemoveFont,
  onMoveFont,
  onReorderOrder,
  onUpdateOverride,
  onModeChange,
  onOpenAddPanel,
  onCopyLink,
  onOpenMetrics,
  onOpenFontDetail,
  ghost,
  codeView,
}: CompareViewProps): JSX.Element {
  useFontFailures();
  const columnsRef = useRef<HTMLDivElement>(null);
  const orderRef = useRef<HTMLOListElement>(null);
  const styleSectionsRef = useRef<HTMLDivElement>(null);
  const getFontKey = useCallback((f: FontEntry) => f.id, []);
  const shownFonts = useMemo(
    () => (ghost ? [...fonts, ghost] : fonts),
    [fonts, ghost],
  );
  const animatedColumns = useAnimatedListWithGhost(
    shownFonts,
    getFontKey,
    MOTION.exitUnmount,
    ghost?.id,
  );
  // List rows keep a preview that was let go mounted for its exit, so it fades and folds
  // away instead of vanishing; the column list drops it at once (its tray animates).
  const tableRows = useAnimatedList(shownFonts, getFontKey, MOTION.exitUnmount);
  // The preview is a fixed trailing card in Columns, not a fifth column: a column
  // joining the grid re-flows every track, and the survivors then slid on every hover.
  const realColumns = useMemo(
    () => animatedColumns.filter((entry) => entry.item.id !== ghost?.id),
    [animatedColumns, ghost?.id],
  );
  const isColumns = mode === "scale" && layout === "columns";
  // The Show toggles: one choice of text styles for List, By Style and Columns. A role
  // switched off collapses out of every column and section instead of vanishing.
  const { shown: shownSlots, toggle: toggleSlot } = useShownSlots(scaleSlots);
  const presentSlots = useAnimatedList(shownSlots, slotKey, MOTION.exitUnmount);
  // The animated list catches up in a layout effect, after the render: rendered from it,
  // the render that follows a keystroke handed each specimen field its previous text, and
  // a textarea given a different value puts the caret at the end. It only decides which
  // slots are on screen and which are leaving; what each shows comes from the live slots.
  const animatedSlots = useMemo(() => {
    const live = new Map(scaleSlots.map((slot) => [slot.id, slot]));
    return presentSlots.map((entry) => ({ ...entry, item: live.get(entry.key) ?? entry.item }));
  }, [presentSlots, scaleSlots]);
  const columnSlots = useMemo(() => animatedSlots.map((entry) => entry.item), [animatedSlots]);
  const exitingSlotIds = useMemo(
    () => new Set(animatedSlots.filter((entry) => entry.exiting).map((entry) => entry.key)),
    [animatedSlots],
  );
  useHeightPresence(columnsRef, ".compare-column .scale-slot", presentSlots, {
    exitMs: MOTION.exit,
  });
  useHeightPresence(styleSectionsRef, ".style-section", presentSlots, {
    exitMs: MOTION.exit,
  });
  // The preview card carries the two slots a comparison is decided on; all five would
  // be taller than the window, and cover the columns it is being judged against.
  const traySlots = useMemo(
    () => scaleSlots.filter((slot) => slot.id === "h1" || slot.kind === "body"),
    [scaleSlots],
  );
  const ghostTray = usePresence(Boolean(ghost) && isColumns, MOTION.exitUnmount);
  const [shownGhost, setShownGhost] = useState<FontEntry | null>(ghost);
  useEffect(() => {
    if (ghost) setShownGhost(ghost);
  }, [ghost]);
  // By Style's preview row: it grows in once at the foot of each section, changes face
  // in place as the pointer moves down the Add panel, and collapses when it leaves.
  // Growing does push the sections below it down: the preview is read in place, beside
  // the rows it is judged against, which a floating card cannot do.
  const isStyles = mode === "scale" && layout === "styles";
  const styleGhost = usePresence(Boolean(ghost) && isStyles, MOTION.exitUnmount);
  const [columnsWidth, setColumnsWidth] = useState(0);
  const hasColumns = isColumns && realColumns.length > 0;
  useLayoutEffect(() => {
    const root = columnsRef.current;
    if (!root || !hasColumns) return undefined;
    setColumnsWidth(root.clientWidth);
    const observer = new ResizeObserver(() => setColumnsWidth(root.clientWidth));
    observer.observe(root);
    return () => observer.disconnect();
  }, [hasColumns]);
  // A preview that has just been added is a real column now: no fading twin of it.
  const showGhost =
    isColumns &&
    ghostTray.mounted &&
    shownGhost !== null &&
    !fonts.some((font) => font.id === shownGhost.id);
  const styleGhostFont =
    isStyles &&
    styleGhost.mounted &&
    shownGhost !== null &&
    !fonts.some((font) => font.id === shownGhost.id)
      ? shownGhost
      : null;
  // Its own trailing column while the grid has room; a floating tray only once it is full.
  // An empty comparison has every track free, so its preview is a column too.
  const ghostInSlot =
    isColumns &&
    (realColumns.length === 0 ||
      (hasColumns && hasSpareColumn(columnsWidth, realColumns.length)));
  const ghostCard = showGhost && shownGhost && (
    <aside
      className={`compare-ghost ${ghostInSlot ? "is-slot" : ""} ${ghostTray.visible ? "is-open" : "is-closing"}`}
      aria-label={`Preview of ${shownGhost.familyName}`}
    >
      <header className="compare-ghost__head">
        <span className="preview-tag preview-tag--inline">Preview</span>
        <h2 className="compare-ghost__name">{shownGhost.familyName}</h2>
        <span className="badge">{formatSourceLabel(shownGhost)}</span>
      </header>
      <div className="compare-ghost__body" inert>
        <ScalePreview font={shownGhost} slots={traySlots} />
      </div>
    </aside>
  );

  // Hovering the Add panel with nothing compared yet shows the layout with the preview
  // alone, as it would sit beside a first font, instead of the empty state. Each check
  // is that layout's own preview, so the empty state only returns once it has faded out.
  const previewOnly =
    mode === "scale" &&
    realColumns.length === 0 &&
    (layout === "table"
      ? tableRows.length > 0
      : layout === "styles"
        ? styleGhostFont !== null
        : showGhost);

  // Survivors slide into the gap a removed column leaves, and reorders from the arrow
  // buttons glide like drags do. Same for the By Style chips and rows.
  useFlipList(columnsRef, ".compare-column", realColumns);
  // The preview is left out: hovering fonts in the Add panel must not glide every row
  // and chip below the one it inserts.
  useFlipList(orderRef, ".font-order__chip:not(.is-ghost)", realColumns);
  useFlipList(styleSectionsRef, ".style-row:not(.is-ghost)", realColumns);

  // Reordering is shared with the rows surface; this container is the horizontal one.
  // The whole card is the handle: people grab the specimen, not a 14px grip. Buttons
  // and fields are filtered out by the hook.
  useSortableList(
    columnsRef,
    isColumns && fonts.length > 1,
    {
      handle: ".compare-column",
      item: ".compare-column",
    },
    onReorderOrder,
  );
  useSortableList(
    orderRef,
    mode === "scale" && layout === "styles" && fonts.length > 1,
    {
      handle: ".font-order__chip",
      item: ".font-order__chip",
    },
    onReorderOrder,
  );

  // The table loads each face as its row nears view; thirty families up front is the
  // slow first paint it exists to avoid.
  const lazyFaces = mode === "scale" && layout === "table";
  useEffect(() => {
    if (lazyFaces) return;
    for (const font of fonts) {
      // A failure is reported by the readiness check below, which shows the badge.
      loadRemoteFont(font).catch(() => undefined);
    }
  }, [fonts, lazyFaces]);

  const layouts: Array<{
    id: ScaleLayout;
    label: string;
    icon: JSX.Element;
  }> = [
    { id: "table", label: "List", icon: <TableIcon size={16} /> },
    { id: "styles", label: "By Style", icon: <RowsIcon size={16} /> },
    { id: "columns", label: "Columns", icon: <ColumnsIcon size={16} /> },
  ];

  // A column shows shimmer bars until its own face can draw the sample, so adding a font
  // never shows the fallback first. The probe is the first slot the layout prints: every
  // slot of a family comes from the same stylesheet.
  const probe = scaleSlots.find((slot) => !slot.listOnly) ?? scaleSlots[0];
  const probeWeight = probe?.weight ?? 400;
  const [readyIds, setReadyIds] = useState<Set<string>>(
    () =>
      new Set(fonts.filter((f) => knownFontState(f) !== "loading").map((f) => f.id)),
  );
  useEffect(() => {
    let alive = true;
    // The preview is drawn inline in By Style and List, so it waits on the same bars;
    // left out, its rows never left the loading state.
    for (const font of ghost ? [...fonts, ghost] : fonts) {
      if (knownFontState(font) !== "loading" || readyIds.has(font.id)) continue;
      void ensureFontReady(font, probeWeight, false, probe?.text ?? "Aa").then(
        () => {
          if (!alive) return;
          setReadyIds((prev) =>
            prev.has(font.id) ? prev : new Set(prev).add(font.id),
          );
        },
      );
    }
    return () => {
      alive = false;
    };
    // readyIds is read once per (re)subscribe; a face turning ready must not rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fonts, ghost, probeWeight, probe?.text]);

  // Ready either way: a face that finished loading before it got here (the Add panel
  // loads a preview before showing it) never passed through the effect above.
  const isLoading = (font: FontEntry): boolean =>
    !readyIds.has(font.id) && knownFontState(font) === "loading";

  // Equal header boxes line the specimens up across the row: a wrapped name or a licence
  // badge must not push one column's first specimen below its neighbours'. Only worth it
  // while columns share a row: the grid wraps to one column on narrow screens, where
  // equal heights would just add blank space under every header.
  useLayoutEffect(() => {
    const root = columnsRef.current;
    if (!root || !isColumns) return undefined;
    let frame = 0;
    const sync = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const headers = Array.from(
          root.querySelectorAll<HTMLElement>(".compare-column__header"),
        );
        // Same track count > 1 = columns share a row. Read from the resolved grid rather
        // than from box positions, which a FLIP transform would skew.
        const tracks = getComputedStyle(root)
          .gridTemplateColumns.split(" ")
          .filter((track) => track !== "");
        if (headers.length === 0 || tracks.length < 2) {
          root.style.removeProperty("--compare-header-h");
          return;
        }
        // Measure the rows inside each header, not the header itself: its own min-height
        // would feed back into the measurement.
        let tallest = 0;
        for (const header of headers) {
          const style = getComputedStyle(header);
          const rows = Array.from(header.children) as HTMLElement[];
          const content =
            rows.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0) +
            (Number.parseFloat(style.rowGap) || 0) * Math.max(0, rows.length - 1) +
            (Number.parseFloat(style.paddingBottom) || 0) +
            (Number.parseFloat(style.borderBottomWidth) || 0);
          tallest = Math.max(tallest, content);
        }
        const next = `${Math.ceil(tallest)}px`;
        if (root.style.getPropertyValue("--compare-header-h") !== next) {
          root.style.setProperty("--compare-header-h", next);
        }
      });
    };
    sync();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
    if (observer) {
      for (const header of root.querySelectorAll(".compare-column__header")) {
        observer.observe(header);
      }
    }
    // The card count per row changes with the container's width before any header's own
    // height does, so a resize listener decides when the alignment is needed at all.
    window.addEventListener("resize", sync);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [isColumns, fonts.length, layout, mode, readyIds.size]);

  return (
    <section
      className="compare-workspace"
      aria-label="Side-by-side font comparison"
    >
      <div className="compare-toolbar">
        <div className="compare-toolbar__left">
          <fieldset className="segmented segmented--sm compare-layout-switch">
            <legend className="sr-only">Comparison layout</legend>
            {layouts.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`segmented__btn ${mode === "scale" && layout === entry.id ? "is-active" : ""}`}
                aria-pressed={mode === "scale" && layout === entry.id}
                onClick={() => onLayoutChange(entry.id)}
              >
                {entry.icon}
                <span>{entry.label}</span>
              </button>
            ))}
            <button
              type="button"
              className={`segmented__btn ${mode === "code" ? "is-active" : ""}`}
              aria-pressed={mode === "code"}
              onClick={() => onModeChange("code")}
            >
              <TerminalIcon size={16} />
              <span>Code</span>
            </button>
          </fieldset>
          {/* After the switcher, which then stays put as the count changes width. */}
          <span className="compare-count tabular">
            {fonts.length} {fonts.length === 1 ? "font" : "fonts"} in comparison
          </span>
        </div>

        <div className="compare-toolbar__right">
          {/* Narrow screens only: on a desktop the whole sidebar is the Add panel. */}
          <button
            type="button"
            className="btn btn--secondary btn--sm btn--icon-left compare-add-btn"
            onClick={onOpenAddPanel}
          >
            <PlusIcon size={16} />
            <span>Add fonts</span>
          </button>
          {fonts.length > 0 && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onOpenMetrics}
            >
              Metrics
            </button>
          )}
          {fonts.length > 0 && (
            <button
              type="button"
              className="btn btn--secondary btn--sm btn--icon-left compare-copy-btn"
              aria-label="Copy link"
              onClick={onCopyLink}
            >
              <CopyIcon size={16} />
              <span className="compare-copy-btn__label">Copy link</span>
            </button>
          )}
        </div>
      </div>

      {mode === "code" && (
        <div className="specimen-surface" key="code">
          {codeView}
        </div>
      )}

      {mode === "scale" && layout !== "table" && realColumns.length > 0 && (
        <div className="font-table-bar">
          <ShowToggles slots={scaleSlots} shown={shownSlots} onToggle={toggleSlot} />
        </div>
      )}

      {mode === "scale" && realColumns.length === 0 && !previewOnly ? (
        <div className="empty-state">
          <h2>Nothing to compare yet</h2>
          <p>
            Search the Add fonts panel, hover a result to try it out, then click it
            to compare. You can also press “Compare” on any font in Browse.
          </p>
          <div className="empty-state__actions">
            <button type="button" className="btn btn--primary" onClick={onOpenAddPanel}>
              Add fonts
            </button>
          </div>
        </div>
      ) : mode !== "scale" ? null : layout === "table" ? (
        <FontTable
          fonts={fonts}
          rows={tableRows}
          ghostId={ghost?.id}
          scaleSlots={scaleSlots}
          shownSlots={shownSlots}
          onToggleSlot={toggleSlot}
          overrides={overrides}
          onSlotChange={onSlotChange}
          onReorderOrder={onReorderOrder}
          onRemoveFont={onRemoveFont}
          onOpenFontDetail={onOpenFontDetail}
        />
      ) : layout === "styles" ? (
        // With nothing compared, the preview is the whole view: on leaving it fades out as
        // one piece. Collapsing its rows would leave five empty section cards behind,
        // and the empty state would then replace them in one jump.
        <div
          ref={styleSectionsRef}
          className={`style-compare ${
            previewOnly ? `is-preview-only ${styleGhost.visible ? "" : "is-closing"}` : ""
          }`}
        >
          {/* The sections below are h3s: the layout names itself in an h2 first. */}
          <h2 className="sr-only">Comparison by text role</h2>
          {/* Nothing to order while the preview is alone: a bar holding only its chip
              offered arrows and a remove button that did nothing, and dropped out in one
              frame on leaving, lifting every section with it. */}
          {!previewOnly && (
            <ol
              ref={orderRef}
              className="font-order"
              aria-label="Comparison order. Drag to reorder."
            >
              {realColumns.map(({ item: font, exiting }, index) => {
                return (
                  <li
                    key={font.id}
                    data-font-id={font.id}
                    className={`font-order__chip ${exiting ? "is-exiting" : ""}`}
                  >
                    {/* A leaving chip keeps its grip, or it snapped narrower first. */}
                    {(fonts.length > 1 || exiting) && (
                      <GripIcon size={12} className="font-order__grip" />
                    )}
                    <span className="font-order__index tabular">{index + 1}</span>
                    <span className="font-order__name" title={font.familyName}>
                      {font.familyName}
                    </span>
                    {/* On the chip, once per font, rather than on each of its rows. */}
                    {knownFontState(font) === "failed" && <LoadFailedBadge font={font} />}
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
                );
              })}
              {/* The preview's chip follows the rows' presence, not the column list
                  (which drops it at once): it fades out with them as the pointer leaves. */}
              {styleGhostFont && (
                <li
                  key={`preview:${styleGhostFont.id}`}
                  className={`font-order__chip is-ghost ${styleGhost.visible ? "" : "is-exiting"}`}
                  inert
                >
                  <span className="font-order__index tabular">{realColumns.length + 1}</span>
                  <span className="font-order__name" title={styleGhostFont.familyName}>
                    {styleGhostFont.familyName}
                  </span>
                  <span className="preview-tag preview-tag--inline">Preview</span>
                </li>
              )}
            </ol>
          )}

          {animatedSlots.map(({ item: slot, exiting: slotExiting }) => (
            <section
              key={slot.id}
              className={`style-section ${slotExiting ? "is-exiting" : ""}`}
              aria-labelledby={`style-${slot.id}`}
            >
              <h3 id={`style-${slot.id}`} className="style-section__title">
                <SlotLabel
                  slot={slot}
                  onChange={(patch) => onSlotChange(slot.id, patch)}
                />
              </h3>
              <div className="style-section__rows">
                {realColumns.map(({ item: font, exiting }) => {
                  const colOverride = overrides[font.id] ?? {};
                  return (
                    <div
                      key={font.id}
                      data-flip-id={`${slot.id}:${font.id}`}
                      className={`style-row ${exiting ? "is-exiting" : ""}`}
                    >
                      <span className="style-row__name">
                        <button
                          type="button"
                          className="name-link"
                          title={`Details, licence and download for ${font.familyName}`}
                          onClick={() => onOpenFontDetail(font.id)}
                        >
                          {font.familyName}
                        </button>
                      </span>
                      <ScaleSlotSpecimen
                        font={font}
                        slot={slot}
                        overrideItalic={colOverride.italic}
                        compact
                        showLabel={false}
                        loading={isLoading(font)}
                        onSlotChange={onSlotChange}
                      />
                    </div>
                  );
                })}
                {styleGhostFont && (
                  <div
                    className={`style-ghost ${styleGhost.visible ? "is-open" : ""}`}
                    inert
                  >
                    <div className="style-ghost__clip">
                      {/* Keyed by font: the next hovered face takes the last one's place. */}
                      <div key={styleGhostFont.id} className="style-row is-ghost">
                        {/* The tag sits under the name: in the row's corner it covered
                            the end of any specimen line long enough to reach it. */}
                        <span className="style-row__name style-row__name--preview">
                          <span className="name-link">{styleGhostFont.familyName}</span>
                          <span className="preview-tag preview-tag--inline">Preview</span>
                        </span>
                        <ScaleSlotSpecimen
                          font={styleGhostFont}
                          slot={slot}
                          compact
                          showLabel={false}
                          loading={isLoading(styleGhostFont)}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div
          ref={columnsRef}
          className={`compare-columns ${previewOnly ? "is-preview-only" : ""}`}
        >
          {realColumns.map(({ item: font, exiting }, index) => {
            const colOverride = overrides[font.id] ?? {};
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
                  className={`compare-column__header ${fonts.length > 1 && !exiting ? "is-draggable" : ""}`}
                >
                  <div className="compare-column__title-row">
                    <div className="compare-column__identity">
                      <div className="compare-column__name-row">
                        {(fonts.length > 1 || exiting) && (
                          <span
                            className="drag-grip"
                            aria-hidden="true"
                            title="Drag to reorder"
                          >
                            <GripIcon size={12} />
                          </span>
                        )}
                        <h2 className="compare-column__name">
                          <button
                            type="button"
                            className="name-link"
                            title={`Details, licence and download for ${font.familyName}`}
                            onClick={() => onOpenFontDetail(font.id)}
                          >
                            {font.familyName}
                          </button>
                        </h2>
                      </div>
                    </div>
                    <div className="compare-column__actions">
                      <button
                        type="button"
                        className={`icon-btn ${isFav ? "is-active" : ""}`}
                        aria-label={
                          isFav
                            ? `Remove ${font.familyName} from favorites`
                            : `Favorite ${font.familyName}`
                        }
                        aria-pressed={isFav}
                        onClick={() => onToggleFavorite(font.id)}
                      >
                        <StarIcon size={16} filled={isFav} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${font.familyName} earlier`}
                        disabled={index === 0}
                        onClick={() => onMoveFont(font.id, -1)}
                      >
                        <ArrowLeftIcon size={16} className="icon-directional" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${font.familyName} later`}
                        disabled={index === fonts.length - 1}
                        onClick={() => onMoveFont(font.id, 1)}
                      >
                        <ArrowRightIcon size={16} className="icon-directional" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Remove ${font.familyName} from comparison`}
                        onClick={() => onRemoveFont(font.id)}
                      >
                        <CloseIcon size={16} />
                      </button>
                    </div>
                  </div>

                  {/* One line of tags: a wrapped row made this column's specimens sit
                      lower than its neighbours'. */}
                  <MetaRow
                    items={[
                      // First, so it is the last tag that would ever be folded away.
                      ...(knownFontState(font) === "failed"
                        ? [
                            {
                              key: "failed",
                              label: "Failed to load",
                              node: <LoadFailedBadge font={font} />,
                            },
                          ]
                        : []),
                      {
                        key: "source",
                        label: `Source: ${formatSourceLabel(font)}`,
                        node: <span className="badge">{formatSourceLabel(font)}</span>,
                      },
                      ...(font.category !== "unknown"
                        ? [
                            {
                              key: "category",
                              label: `Category: ${categoryLabel(font.category)}`,
                              node: (
                                <span className="badge badge--subtle">
                                  {categoryLabel(font.category)}
                                </span>
                              ),
                            },
                          ]
                        : []),
                      ...(font.isVariable
                        ? [
                            {
                              key: "variable",
                              label: "Variable font",
                              node: (
                                <span className="badge badge--subtle">Variable</span>
                              ),
                            },
                          ]
                        : []),
                      {
                        key: "weights",
                        label: `${font.weights.length} ${font.weights.length === 1 ? "weight" : "weights"}`,
                        node: (
                          // As on a Browse card: the same words, the same mono line.
                          <span className="font-card__weights tabular">
                            {font.weights.length}{" "}
                            {font.weights.length === 1 ? "weight" : "weights"}
                          </span>
                        ),
                      },
                      // Only the exceptions: a licence label on every column said
                      // "Commercial OK" beside each of them and read as a control.
                      ...(commercialBadge.status !== "commercial"
                        ? [
                            {
                              key: "license",
                              label: `Licence: ${commercialBadge.label}`,
                              node: (
                                <button
                                  type="button"
                                  className={`badge badge--license badge--license-${commercialBadge.status}`}
                                  title={`${commercialBadge.title}. Open the licence details.`}
                                  aria-label={`Licence: ${commercialBadge.label} for ${font.familyName}`}
                                  onClick={() => onOpenFontDetail(font.id, "license")}
                                >
                                  <span>{commercialBadge.label}</span>
                                </button>
                              ),
                            },
                          ]
                        : []),
                      ...(supportsItalic
                        ? [
                            {
                              key: "italic",
                              label: "Italic toggle",
                              node: (
                                <button
                                  type="button"
                                  className={`mini-toggle ${colOverride.italic ? "is-active" : ""}`}
                                  aria-pressed={Boolean(colOverride.italic)}
                                  title="Set this font's specimens in italic"
                                  onClick={() =>
                                    onUpdateOverride(font.id, {
                                      italic: !colOverride.italic,
                                    })
                                  }
                                >
                                  Italic
                                </button>
                              ),
                            },
                          ]
                        : []),
                    ]}
                  />
                </header>

                <div className="compare-column__body">
                  <div className="specimen-panel" key={mode}>
                    <ScalePreview
                      font={font}
                      slots={columnSlots}
                      includeExtras
                      exitingIds={exitingSlotIds}
                      overrideItalic={colOverride.italic}
                      loading={isLoading(font)}
                      onSlotChange={onSlotChange}
                    />
                  </div>
                </div>
              </article>
            );
          })}
          {ghostInSlot && ghostCard}
        </div>
      )}

      {!ghostInSlot && ghostCard}
    </section>
  );
}
