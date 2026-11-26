import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";
import Sortable from "sortablejs/modular/sortable.core.esm.js";

interface SortableOptions {
  /** CSS selector for the drag handle inside each item. */
  handle: string;
  /** Item selector; each item must carry `data-font-id`. */
  item: string;
}

/**
 * Drag-to-reorder for a list of `data-font-id` items, shared by both specimen surfaces.
 *
 * SortableJS owns the animation; the item ids are read back from the DOM on drop so the
 * state adopts the order the operator already sees. Attached per surface, because the
 * column grid and the row stack are different containers.
 */
export function useSortableList(
  containerRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  { handle, item }: SortableOptions,
  onOrder: (ids: string[]) => void,
): void {
  const onOrderRef = useRef(onOrder);
  useEffect(() => {
    onOrderRef.current = onOrder;
  }, [onOrder]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !enabled) return;

    const sortable = Sortable.create(container, {
      animation: 190,
      easing: "cubic-bezier(0.2, 0, 0, 1)",
      handle,
      draggable: item,
      filter: "button, select, input, textarea, a",
      preventOnFilter: false,
      forceFallback: true,
      fallbackOnBody: true,
      fallbackTolerance: 3,
      fallbackClass: "drag-fallback",
      ghostClass: "drag-ghost",
      chosenClass: "drag-chosen",
      // Cards are wide, so a high threshold means dragging a whole card before anything
      // moves. A low threshold makes the placeholder jump as soon as the pointer is
      // meaningfully over the neighbour; invertSwap must be off or it demands the far half.
      swapThreshold: 0.25,
      invertSwap: false,
      scroll: true,
      scrollSensitivity: 48,
      scrollSpeed: 12,
      onEnd: () => {
        const ids = Array.from(container.querySelectorAll<HTMLElement>(item))
          .map((node) => node.dataset.fontId ?? "")
          .filter((id) => id !== "");
        if (ids.length > 0) onOrderRef.current(ids);
      },
    });

    return () => sortable.destroy();
  }, [containerRef, enabled, handle, item]);
}
