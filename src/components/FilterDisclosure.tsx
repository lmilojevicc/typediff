import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { CloseIcon } from "./Icons";

const FILTERS_OPEN_KEY = "typediff:sidebar-filters-open-v1";
const MOBILE_QUERY = "(max-width: 60em)";

function readFiltersOpen(): boolean | null {
  try {
    const raw = localStorage.getItem(FILTERS_OPEN_KEY);
    return raw === null ? null : raw === "true";
  } catch {
    return null;
  }
}

interface FilterDisclosureProps {
  activeCount: number;
  onClear: () => void;
  /** The kind of filters inside. When it changes the section folds: one set swapped for
      a much taller one (Code's) pushed everything below it hundreds of pixels down,
      away from a click made elsewhere. Folding is not saved as the reader's choice. */
  contentKey?: string;
  children: ComponentChildren;
}

/**
 * The sidebar's "Filters" section, the same in Browse and in Compare's Add panel: a
 * bordered <details> with the active count and a Clear pill in its summary row. Open on
 * a desktop and folded in the phone drawer, until the reader opens or closes it; that
 * choice is one setting for both sidebars.
 */
export function FilterDisclosure({
  activeCount,
  onClear,
  contentKey,
  children,
}: FilterDisclosureProps): JSX.Element {
  const [initialOpen] = useState<boolean>(
    () => readFiltersOpen() ?? !window.matchMedia(MOBILE_QUERY).matches,
  );
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const shownKeyRef = useRef(contentKey);
  useLayoutEffect(() => {
    if (shownKeyRef.current === contentKey) return;
    shownKeyRef.current = contentKey;
    if (detailsRef.current) detailsRef.current.open = false;
  }, [contentKey]);
  return (
    <details ref={detailsRef} className="sidebar-filters" open={initialOpen}>
      <summary
        className="sidebar-filters__summary"
        onClick={(e) => {
          // Persist here, not on `toggle`: setting the open attribute at mount fires a
          // toggle event too, and writing the responsive default would follow the reader
          // to the other breakpoint as if they had chosen it. A click is always a choice.
          // The browser flips `open` after this handler runs, and the Clear button
          // inside the row stops propagation before it gets here.
          const el = e.currentTarget.parentElement;
          if (!(el instanceof HTMLDetailsElement)) return;
          try {
            localStorage.setItem(FILTERS_OPEN_KEY, String(!el.open));
          } catch {
            // Storage blocked: the section still opens for this visit.
          }
        }}
      >
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="count-pill tabular" aria-label={`${activeCount} active`}>
            {activeCount}
          </span>
        )}
        {activeCount > 0 && (
          <button
            type="button"
            className="sidebar-filters__clear"
            aria-label="Clear all filters"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onClear();
            }}
          >
            <CloseIcon size={12} />
            <span>Clear</span>
          </button>
        )}
      </summary>
      <div className="sidebar-filters__body">{children}</div>
    </details>
  );
}
