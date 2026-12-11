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
import { formatSourceLabel } from "../lib/fontLoader";
import {
  ensureFacesReady,
  facesLoaded,
  knownFontState,
  type FaceSpec,
} from "../lib/fontReady";
import { MOTION } from "../lib/motion";
import { suppressNextFlip, useFlipList } from "../lib/useFlip";
import type { AnimatedItem } from "../lib/usePresence";
import { useAnimatedList, useHeightPresence } from "../lib/usePresence";
import { useSortableList } from "../lib/useSortable";
import type { CompareColumnOverride, FontEntry, ScaleSlot } from "../types";
import { CheckIcon, CloseIcon, DropIcon, GripIcon, PinIcon } from "./Icons";
import { LoadFailedBadge } from "./LoadFailedBadge";
import { SampleField } from "./SampleField";
import { pickSampleWeights, slotTextStyle } from "./ScalePreview";
import { SlotLabel } from "./SlotSettings";
import { ShowToggles } from "./ShowToggles";
import { SpecimenSkeleton } from "./SpecimenSkeleton";

/**
 * One row per font, its chosen specimens stacked inside it: heading over paragraph over
 * numerals, like a column of the side-by-side view turned on its side. Built for
 * narrowing a long list (10-30 fonts) down to a few. Every specimen shares one left edge
 * and one measure across rows, so reading DOWN the list compares a role across fonts,
 * and where a heading or paragraph wraps is the width comparison itself.
 */

const SHORTLIST_KEY = "typediff:table-shortlist-v1";

type CellKind = "line" | "para" | "ramp";

interface TableRole {
  id: string;
  label: string;
  cell: CellKind;
  slot: ScaleSlot;
}

/* Module scope on purpose: useAnimatedList re-runs its layout effect whenever the key
   function's identity changes, so a fresh closure per render would loop forever. */
const roleKey = (role: TableRole): string => role.id;

function buildRoles(slots: ScaleSlot[]): TableRole[] {
  return slots.map((slot) => ({
    id: `slot:${slot.id}`,
    label: slot.label,
    cell: slot.kind === "body" ? "para" : slot.kind === "ramp" ? "ramp" : "line",
    slot,
  }));
}

type Mark = "keep" | "drop";

interface Shortlist {
  pinned: string | null;
  marks: Record<string, Mark>;
}

function readShortlist(): Shortlist {
  try {
    const raw = localStorage.getItem(SHORTLIST_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Shortlist>) : null;
    if (parsed && typeof parsed === "object") {
      return {
        pinned: typeof parsed.pinned === "string" ? parsed.pinned : null,
        marks:
          parsed.marks && typeof parsed.marks === "object" ? parsed.marks : {},
      };
    }
  } catch {
    // ignore
  }
  return { pinned: null, marks: {} };
}

interface FontTableProps {
  fonts: FontEntry[];
  rows: AnimatedItem<FontEntry>[];
  /** The row in `rows` the panel is only previewing: in none of the saved state. */
  ghostId?: string;
  scaleSlots: ScaleSlot[];
  /** The styles the Show toggles have on; shared with the other layouts. */
  shownSlots: ScaleSlot[];
  onToggleSlot: (slotId: string) => void;
  overrides: Record<string, CompareColumnOverride>;
  onSlotChange: (slotId: string, patch: Partial<ScaleSlot>) => void;
  onReorderOrder: (ids: string[]) => void;
  onRemoveFont: (fontId: string) => void;
  /** Opens the font detail drawer: licence, CSS and download. */
  onOpenFontDetail: (fontId: string) => void;
}

export function FontTable({
  fonts,
  rows,
  ghostId,
  scaleSlots,
  shownSlots,
  onToggleSlot,
  overrides,
  onSlotChange,
  onReorderOrder,
  onRemoveFont,
  onOpenFontDetail,
}: FontTableProps): JSX.Element {
  const gridRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLOListElement>(null);
  const droppedRef = useRef<HTMLOListElement>(null);

  const visibleRoles = useMemo(() => buildRoles(shownSlots), [shownSlots]);

  // A specimen leaves as well as arrives: the animated list keeps it mounted for one
  // exit, so the cell can shrink and fade instead of vanishing in a frame.
  const presentRoles = useAnimatedList(visibleRoles, roleKey, MOTION.exitUnmount);
  // The animated list catches up after the render, so the render after a keystroke
  // would hand each specimen field its previous text and the caret would jump to the
  // end. It decides which roles are on screen; what each shows comes from the live ones.
  const animatedRoles = useMemo(() => {
    const live = new Map(visibleRoles.map((role) => [roleKey(role), role]));
    return presentRoles.map((entry) => ({ ...entry, item: live.get(entry.key) ?? entry.item }));
  }, [presentRoles, visibleRoles]);
  // Cells grow and shrink; the rows below follow the animated height.
  useHeightPresence(gridRef, ".font-stack__item", presentRoles, {
    exitMs: MOTION.exit,
  });

  const [shortlist, setShortlist] = useState<Shortlist>(readShortlist);
  const updateShortlist = (fn: (prev: Shortlist) => Shortlist): void => {
    setShortlist((prev) => {
      const next = fn(prev);
      try {
        localStorage.setItem(SHORTLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const setMark = (id: string, mark: Mark): void =>
    updateShortlist((prev) => {
      const marks = { ...prev.marks };
      if (marks[id] === mark) delete marks[id];
      else marks[id] = mark;
      // The reference is what everything else is judged against; dropping it unpins.
      const pinned = marks[id] === "drop" && prev.pinned === id ? null : prev.pinned;
      return { pinned, marks };
    });
  const togglePin = (id: string): void =>
    updateShortlist((prev) => {
      if (prev.pinned === id) return { ...prev, pinned: null };
      const marks = { ...prev.marks };
      if (marks[id] === "drop") delete marks[id];
      return { pinned: id, marks };
    });

  const inComparison = useMemo(() => new Set(fonts.map((f) => f.id)), [fonts]);

  // A preview turned into a real row must stay where it was shown. A pin or mark left
  // from an earlier time in the comparison would send it to another group, so it is
  // ignored from the first frame and then forgotten. Nothing is written for a preview.
  const previewedRef = useRef<string | undefined>(undefined);
  if (ghostId) previewedRef.current = ghostId;
  // Every font shown as a preview, so one let go keeps its dashed frame while it folds.
  const previewsRef = useRef(new Set<string>());
  if (ghostId) previewsRef.current.add(ghostId);
  const previews = previewsRef.current;
  // An adopted preview is an ordinary row now; removing it later is a normal exit.
  for (const id of inComparison) if (id !== ghostId) previews.delete(id);
  const previewed = previewedRef.current;
  const adoptedId =
    previewed && previewed !== ghostId && inComparison.has(previewed)
      ? previewed
      : undefined;
  useLayoutEffect(() => {
    if (!adoptedId) return;
    previewedRef.current = undefined;
    if (shortlist.pinned !== adoptedId && !shortlist.marks[adoptedId]) return;
    updateShortlist((prev) => {
      const marks = { ...prev.marks };
      delete marks[adoptedId];
      return { pinned: prev.pinned === adoptedId ? null : prev.pinned, marks };
    });
  });

  const pinnedId =
    shortlist.pinned &&
    shortlist.pinned !== adoptedId &&
    inComparison.has(shortlist.pinned)
      ? shortlist.pinned
      : null;
  const markOf = (id: string): Mark | undefined =>
    id === ghostId || id === adoptedId ? undefined : shortlist.marks[id];

  // Hovering down the Add panel swaps one preview for the next. Like By Style, the new
  // face takes the old one's place: the leaving preview goes at once instead of folding
  // while the next one grows in under it, which replayed the whole row on every step.
  const swappedPreview =
    ghostId !== undefined &&
    rows.some((r) => r.exiting && r.key !== ghostId && previews.has(r.key));

  // Display order is the comparison order, partitioned: reference first, then the
  // live candidates, then the dropped group. Stable within each part.
  const { mainRows, droppedRows } = useMemo(() => {
    const pinned: AnimatedItem<FontEntry>[] = [];
    const main: AnimatedItem<FontEntry>[] = [];
    const dropped: AnimatedItem<FontEntry>[] = [];
    for (const row of rows) {
      if (ghostId && row.exiting && row.key !== ghostId && previews.has(row.key)) {
        continue;
      }
      if (row.key === pinnedId) pinned.push(row);
      else if (
        row.key !== ghostId &&
        row.key !== adoptedId &&
        shortlist.marks[row.key] === "drop"
      ) {
        dropped.push(row);
      } else main.push(row);
    }
    return { mainRows: [...pinned, ...main], droppedRows: dropped };
    // previews is a ref's Set, read fresh each time rows or ghostId change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, pinnedId, shortlist.marks, ghostId, adoptedId]);
  const displayRows = useMemo(
    () => [...mainRows, ...droppedRows],
    [mainRows, droppedRows],
  );

  const keptCount = fonts.filter((f) => markOf(f.id) === "keep").length;
  const droppedCount = fonts.filter((f) => markOf(f.id) === "drop").length;
  const hasMarks = keptCount > 0 || droppedCount > 0 || pinnedId !== null;

  // A group's new order goes back into the slots that group occupies in the full
  // comparison order, so the other group and the reference keep their places.
  const reorderSubset = (ids: string[]): void => {
    const subset = new Set(ids);
    let i = 0;
    onReorderOrder(fonts.map((f) => (subset.has(f.id) ? ids[i++] : f.id)));
  };
  const sortableIds = (group: AnimatedItem<FontEntry>[]): string[] =>
    group
      .filter((r) => !r.exiting && r.key !== pinnedId && r.key !== ghostId)
      .map((r) => r.key);
  const mainSortable = sortableIds(mainRows);
  const droppedSortable = sortableIds(droppedRows);

  useSortableList(
    mainRef,
    mainSortable.length > 1,
    { handle: ".font-table__name", item: ".font-table__row.is-sortable" },
    reorderSubset,
  );
  useSortableList(
    droppedRef,
    droppedSortable.length > 1,
    { handle: ".font-table__name", item: ".font-table__row.is-sortable" },
    reorderSubset,
  );

  // Alt+Up/Down: the keyboard path for the same reorder, within the row's group.
  const moveInGroup = (id: string, dir: -1 | 1): void => {
    const group = mainSortable.includes(id) ? mainSortable : droppedSortable;
    const from = group.indexOf(id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= group.length) return;
    const next = [...group];
    [next[from], next[to]] = [next[to], next[from]];
    reorderSubset(next);
  };

  // Delegated from the list: focus sits on a row's buttons, and the row itself is not
  // an interactive element that could take the handler.
  const moveInGroupRef = useRef(moveInGroup);
  useLayoutEffect(() => {
    moveInGroupRef.current = moveInGroup;
  });
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      const row = (e.target as HTMLElement).closest<HTMLElement>(".font-table__row");
      const id = row?.dataset.fontId;
      if (!id) return;
      e.preventDefault();
      // Keyboard reorders land at once: a shortcut repeats, and a glide per press made
      // the row trail behind the keys. Drags and the pin/keep/drop clicks still glide.
      suppressNextFlip();
      moveInGroupRef.current(id, e.key === "ArrowUp" ? -1 : 1);
    };
    grid.addEventListener("keydown", onKey);
    return () => grid.removeEventListener("keydown", onKey);
  }, []);

  // Pin, keep/drop and drags all change the display order; the rows glide (not on Alt+↑/↓).
  useFlipList(gridRef, ".font-table__row", displayRows, undefined, { exitsFold: true });
  // A row that comes or goes (a preview most of all) grows and folds its height, so the
  // rows below glide instead of jumping by a whole row.
  useHeightPresence(gridRef, ".font-table__row", displayRows, {
    exitMs: MOTION.exit,
  });

  // Faces load as their row nears the viewport, not all 30 up front.
  const [readyIds, setReadyIds] = useState<Set<string>>(
    () =>
      new Set(fonts.filter((f) => knownFontState(f) !== "loading").map((f) => f.id)),
  );
  const probe = visibleRoles[0]?.slot ?? scaleSlots[0];
  // Every weight and style the shown roles set, per font: a row is ready when all of them
  // are, or a heading loaded first and the body reflowed the row when its face arrived.
  const facesFor = useCallback(
    (font: FontEntry): FaceSpec[] => {
      const canItalic = font.styles.includes("italic");
      const seen = new Map<string, FaceSpec>();
      for (const role of visibleRoles) {
        const italic =
          (overrides[font.id]?.italic ?? role.slot.italic) && canItalic;
        // A ramp sets each weight it shows: left out, the row dropped its skeleton while
        // the "Ag"s were still swapping in and shifting sideways.
        const weights =
          role.cell === "ramp"
            ? pickSampleWeights(font.weights, 9)
            : [pickClosestWeight(font.weights, role.slot.weight)];
        for (const weight of weights) {
          seen.set(`${weight}${italic ? "i" : ""}`, { weight, italic });
        }
      }
      return seen.size > 0 ? [...seen.values()] : [{ weight: 400, italic: false }];
    },
    [visibleRoles, overrides],
  );
  // From the rows, not `fonts`: a preview row loads its face like any other.
  const fontsById = useMemo(
    () => new Map(rows.map((r) => [r.key, r.item])),
    [rows],
  );
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return undefined;
    let alive = true;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          const id = (entry.target as HTMLElement).dataset.fontId;
          const font = id ? fontsById.get(id) : undefined;
          if (!font) continue;
          void ensureFacesReady(font, facesFor(font), probe?.text ?? "Aa").then(() => {
            if (!alive) return;
            setReadyIds((prev) => (prev.has(font.id) ? prev : new Set(prev).add(font.id)));
          });
        }
      },
      { rootMargin: "600px 0px" },
    );
    for (const el of grid.querySelectorAll<HTMLElement>(".font-table__row")) {
      if (el.dataset.fontId && !readyIds.has(el.dataset.fontId)) observer.observe(el);
    }
    return () => {
      alive = false;
      observer.disconnect();
    };
    // readyIds is read once per (re)subscribe; a font turning ready must not rebuild it.
    // displayRows: a row moving between groups is a new node and needs observing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontsById, probe, facesFor, displayRows]);

  const renderSpecimen = (
    font: FontEntry,
    role: TableRole,
    exiting: boolean,
    readOnly: boolean,
    ready: boolean,
  ): JSX.Element => {
    const override = overrides[font.id] ?? {};
    const slot = role.slot;
    const base = slotTextStyle(font, slot, override.italic);
    const weight = pickClosestWeight(font.weights, slot.weight);
    const substituted = role.cell !== "ramp" && weight !== slot.weight;
    return (
      <div
        key={role.id}
        data-presence-key={`${font.id}:${role.id}`}
        className={`font-stack__item font-stack__item--${role.cell} ${exiting ? "is-exiting" : ""}`}
        inert={exiting || readOnly}
      >
        <SlotLabel
          slot={slot}
          className="font-stack__label"
          meta={
            substituted
              ? `${slot.sizePx}px · ${weight}*`
              : `${slot.sizePx}px · ${slot.kind === "ramp" ? "all" : slot.weight}`
          }
          onChange={
            readOnly ? () => undefined : (patch) => onSlotChange(slot.id, patch)
          }
        />
        <div
          className={`font-stack__body ${ready ? "" : "is-loading"}`}
          aria-busy={ready ? undefined : true}
        >
          {role.cell === "ramp" ? (
            <span className="font-stack__ramp" style={base} dir="auto">
              {pickSampleWeights(font.weights, 9).map((w) => (
                <span key={w} style={{ fontWeight: w }} title={String(w)}>
                  Ag
                </span>
              ))}
            </span>
          ) : (
            // The sample's own direction, not the page's: Latin text in an RTL UI otherwise
            // starts at the far edge.
            <SampleField
              className={role.cell === "para" ? "font-stack__para" : "font-stack__line"}
              value={slot.text}
              onInput={(text) => onSlotChange(slot.id, { text })}
              label={`${slot.label} sample text, shown in ${font.familyName}`}
              placeholder="Type to set the sample…"
              readOnly={readOnly}
              style={{ ...base, fontWeight: weight }}
            />
          )}
          <SpecimenSkeleton
            sizePx={slot.sizePx}
            lines={role.cell === "para" ? 2 : 1}
            active={!ready}
          />
        </div>
      </div>
    );
  };

  const renderRow = ({ item: font, exiting }: AnimatedItem<FontEntry>): JSX.Element => {
    const mark = markOf(font.id);
    const pinned = font.id === pinnedId;
    // A preview that was let go keeps its dashed frame while it folds away.
    const isGhost = font.id === ghostId || (exiting && previews.has(font.id));
    const sortable = !exiting && !pinned && !isGhost;
    const weightCount = font.weights.length;
    const ready = readyIds.has(font.id) || facesLoaded(font, facesFor(font));
    return (
      <li
        key={font.id}
        data-font-id={font.id}
        data-ghost={isGhost || undefined}
        data-presence-instant={
          (swappedPreview && font.id === ghostId) || undefined
        }
        className={[
          "font-table__row",
          sortable ? "is-sortable" : "",
          pinned ? "is-pinned" : "",
          mark === "keep" ? "is-kept" : "",
          mark === "drop" ? "is-dropped" : "",
          // The panel waits for a preview's face before showing it.
          ready ? "is-ready" : "",
          isGhost ? "is-ghost" : "",
          swappedPreview && font.id === ghostId ? "is-swapped" : "",
          exiting ? "is-exiting" : "",
        ].join(" ")}
      >
        <div className="font-table__name">
          <div className="font-table__name-row">
            {/* Hidden, not absent, in a preview: adding it must not shift the name. */}
            {(sortable || isGhost || (exiting && !pinned)) && (
              <GripIcon size={12} className="font-table__grip" />
            )}
            <h3 className="font-table__family" title={font.familyName}>
              <button
                type="button"
                className="name-link"
                title={`Details, licence and download for ${font.familyName}`}
                onClick={() => onOpenFontDetail(font.id)}
              >
                {font.familyName}
              </button>
            </h3>
          </div>
          <span className="font-table__meta tabular">
            {pinned && <strong>Reference · </strong>}
            {formatSourceLabel(font)} · {weightCount}{" "}
            {weightCount === 1 ? "weight" : "weights"}
          </span>
          {knownFontState(font) === "failed" && <LoadFailedBadge font={font} />}
          {isGhost ? (
            <div className="font-table__actions">
              <span className="preview-tag preview-tag--inline">Preview</span>
            </div>
          ) : (
            <div className="font-table__actions">
              <button
                type="button"
                className={`icon-btn font-table__act ${pinned ? "is-active" : ""}`}
                aria-pressed={pinned}
                aria-label={
                  pinned
                    ? `Unpin ${font.familyName}`
                    : `Pin ${font.familyName} as reference`
                }
                title={pinned ? "Unpin reference" : "Pin as reference"}
                onClick={() => togglePin(font.id)}
              >
                <PinIcon size={16} filled={pinned} />
              </button>
              <button
                type="button"
                className={`icon-btn font-table__act ${mark === "keep" ? "is-active" : ""}`}
                aria-pressed={mark === "keep"}
                aria-label={`Keep ${font.familyName}`}
                title="Keep"
                onClick={() => setMark(font.id, "keep")}
              >
                <CheckIcon size={16} />
              </button>
              <button
                type="button"
                className={`icon-btn font-table__act ${mark === "drop" ? "is-active" : ""}`}
                aria-pressed={mark === "drop"}
                aria-label={`Drop ${font.familyName}`}
                title={mark === "drop" ? "Restore" : "Drop"}
                onClick={() => setMark(font.id, "drop")}
              >
                <DropIcon size={16} />
              </button>
              <button
                type="button"
                className="icon-btn font-table__act"
                aria-label={`Remove ${font.familyName} from comparison`}
                title="Remove from comparison"
                onClick={() => onRemoveFont(font.id)}
              >
                <CloseIcon size={16} />
              </button>
            </div>
          )}
        </div>
        <div className="font-stack">
          {animatedRoles.map(({ item: role, exiting: roleExiting }) =>
            renderSpecimen(font, role, roleExiting, isGhost || exiting, ready),
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="font-table-wrap">
      {/* The page's h1 is the brand; each row's family name is an h3, so the layout
          needs its own h2 or the list skips a level. */}
      <h2 className="sr-only">Comparison by text role</h2>
      <div className="font-table-bar">
        <ShowToggles slots={scaleSlots} shown={shownSlots} onToggle={onToggleSlot} />
        <div className="font-table-bar__summary">
          {/* Only once something is marked: "3 fonts · 0 kept · 0 dropped" before any
              triage is three numbers that mean nothing to a first-time reader. */}
          {hasMarks && (
            <>
              <span className="font-table-bar__count tabular">
                {fonts.length} {fonts.length === 1 ? "font" : "fonts"} · {keptCount}{" "}
                kept · {droppedCount} dropped
              </span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => updateShortlist(() => ({ pinned: null, marks: {} }))}
              >
                Reset marks
              </button>
            </>
          )}
        </div>
      </div>

      <span id="font-table-hint" className="sr-only">
        Drag the grip beside a font name, or press Alt with the up or down arrow on a row,
        to reorder. A font's name opens its details, licence and download. Type in a
        specimen to change the shared text for that style.
      </span>
      <div
        ref={gridRef}
        className="font-table"
        aria-label="Fonts compared by text role"
        aria-describedby="font-table-hint"
      >
        <ol ref={mainRef} className="font-table__group">
          {mainRows.map(renderRow)}
        </ol>

        {droppedRows.length > 0 && (
          <div className="font-table__group font-table__group--dropped">
            <h3 className="font-table__group-label">
              Dropped <span className="tabular">· {droppedRows.length}</span>
            </h3>
            <ol ref={droppedRef} className="font-table__list">
              {droppedRows.map(renderRow)}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
