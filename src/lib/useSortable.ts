import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";
import Sortable, { AutoScroll } from "sortablejs/modular/sortable.core.esm.js";
import { EASE_STANDARD, MOTION, prefersReducedMotion } from "./motion";
import { suppressNextFlip } from "./useFlip";

// The core build ships without plugins. Without this mount, `scroll: true` below was a
// silent no-op: holding a dragged column or row at the window edge never scrolled, so
// nothing could be moved to a position that was not already on screen.
try {
  Sortable.mount(new AutoScroll());
} catch {
  // Already mounted: a hot reload re-runs this module against the cached library.
}

interface SortableOptions {
  /** CSS selector for the drag handle inside each item. */
  handle: string;
  /** Item selector; each item must carry `data-font-id`. */
  item: string;
}

/**
 * Drag-to-reorder for a list of `data-font-id` items, shared by both specimen surfaces.
 *
 * SortableJS owns the pointer tracking; motion is done here with the Web Animations API.
 * Its built-in sibling animation did not run in this app (neighbours jumped in one frame)
 * and it has no drop animation at all, so a release snapped the card into place. The ids
 * are read back from the DOM on drop so the state adopts the order the operator sees.
 */

const EASE = EASE_STANDARD;
const SHIFT_MS = MOTION.enter;
const DROP_MS = MOTION.slow;
/* Only our own glides count as "still moving". A hover box-shadow transition is also a
   running animation, and treating it as one blocked swaps whenever the cursor entered a
   card. */
const GLIDE_ID = "sortable-glide";

function glidesOn(el: Element): Animation[] {
  return el.getAnimations().filter((a) => a.id === GLIDE_ID);
}


/** Slides `el` from `from` (a visual rect) to wherever layout has put it now. */
function glide(el: HTMLElement, from: DOMRect, duration: number): Animation | null {
  // Cancel first so the read below is the layout position, not a mid-flight one.
  for (const running of glidesOn(el)) running.cancel();
  const to = el.getBoundingClientRect();
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return null;
  return el.animate(
    [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
    { duration, easing: EASE, id: GLIDE_ID },
  );
}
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

    const items = (): HTMLElement[] =>
      Array.from(container.querySelectorAll<HTMLElement>(item));
    // Visual rects (in-flight transforms included) taken just before Sortable moves a
    // node, so an interrupted glide continues from where the card actually is.
    let beforeMove = new Map<HTMLElement, DOMRect>();
    // Where the floating copy was at release; the drop flies the card from there.
    let releaseRect: DOMRect | null = null;
    const captureRelease = (): void => {
      const clone = document.querySelector<HTMLElement>(".drag-fallback");
      if (clone) releaseRect = clone.getBoundingClientRect();
    };
    // Capture phase on window runs before Sortable's own document listener removes the
    // copy, so its last position is still readable.
    // Last pointer position, replayed when a swap was held back by a gliding neighbour.
    let pointer: { x: number; y: number } | null = null;
    let dragging = false;
    const trackPointer = (e: PointerEvent | MouseEvent | TouchEvent): void => {
      const point = "touches" in e ? e.touches[0] : e;
      if (point) pointer = { x: point.clientX, y: point.clientY };
    };
    window.addEventListener("pointermove", trackPointer, true);
    window.addEventListener("mousemove", trackPointer, true);
    window.addEventListener("touchmove", trackPointer, true);
    window.addEventListener("pointerup", captureRelease, true);
    window.addEventListener("mouseup", captureRelease, true);
    window.addEventListener("touchend", captureRelease, true);

    const sortable = Sortable.create(container, {
      animation: 0,
      handle,
      draggable: item,
      filter: "button, select, input, textarea, a",
      preventOnFilter: false,
      forceFallback: true,
      fallbackOnBody: true,
      fallbackTolerance: 3,
      // Touch: a short press starts the drag, a swipe still scrolls the page.
      delay: 160,
      delayOnTouchOnly: true,
      touchStartThreshold: 4,
      fallbackClass: "drag-fallback",
      ghostClass: "drag-ghost",
      chosenClass: "drag-chosen",
      // The swap zone is the share of the target, centred, that triggers a move. 0.25
      // looked "responsive" on small chips but on a 350px column it left an 85px strip in
      // the middle: dropping on the near half of a neighbour did nothing. 1 = anywhere.
      swapThreshold: 1,
      invertSwap: false,
      scroll: true,
      scrollSensitivity: 48,
      scrollSpeed: 12,
      onStart: () => {
        document.documentElement.classList.add("is-sorting");
        releaseRect = null;
        dragging = true;
      },
      onMove: (evt) => {
        // A neighbour still gliding passes under a resting cursor and would count as a
        // new hover, swapping back and forth. Sortable's own animation guards the same way.
        // Once the glide ends, replay the pointer so a cursor resting over the target
        // still completes the swap instead of landing one slot short.
        const gliding = glidesOn(evt.related);
        if (gliding.length > 0) {
          void Promise.all(gliding.map((a) => a.finished.catch(() => undefined))).then(
            () => {
              if (!dragging || !pointer) return;
              // Sortable listens to exactly one of these (pointer events, or mouse
              // events in Safari), so sending both re-checks once either way.
              const init = {
                bubbles: true,
                cancelable: true,
                clientX: pointer.x,
                clientY: pointer.y,
              };
              document.dispatchEvent(new PointerEvent("pointermove", init));
              document.dispatchEvent(new MouseEvent("mousemove", init));
            },
          );
          return false;
        }
        beforeMove = new Map(
          items().map((el) => [el, el.getBoundingClientRect()]),
        );
        return true;
      },
      onChange: () => {
        if (prefersReducedMotion()) return;
        for (const el of items()) {
          const from = beforeMove.get(el);
          if (from) glide(el, from, SHIFT_MS);
        }
      },
      onEnd: (evt) => {
        dragging = false;
        document.documentElement.classList.remove("is-sorting");
        const { item: moved, from, oldIndex, newIndex } = evt;
        const ids = items()
          .map((node) => node.dataset.fontId ?? "")
          .filter((id) => id !== "");

        // Fly the card from where it was released into its slot. Started now, while
        // Sortable's DOM already has the final layout, so no frame shows it resting in
        // the slot first. The animation survives the put-back and re-render below.
        const flyFrom = releaseRect;
        releaseRect = null;
        if (flyFrom && !prefersReducedMotion()) {
          const flight = glide(moved, flyFrom, DROP_MS);
          if (flight) {
            moved.classList.add("is-landing");
            const done = (): void => moved.classList.remove("is-landing");
            flight.addEventListener("finish", done);
            flight.addEventListener("cancel", done);
          }
        }

        // Put the node back where Preact left it and let the state drive the move.
        // Preact's keyed diff assumes it owns child order; a list rearranged behind its
        // back can be reconciled into duplicated or misplaced rows on the next render.
        // Neighbours still gliding keep going: their animation is a relative transform
        // and the put-back ends in the same final layout before the next paint.
        if (oldIndex !== undefined && newIndex !== undefined && oldIndex !== newIndex) {
          from.removeChild(moved);
          from.insertBefore(moved, from.children[oldIndex] ?? null);
        }
        // The drop and the neighbours' glides are already animated; the list's own FLIP
        // must not replay them from the pre-drag slots when the new order commits.
        suppressNextFlip();
        if (ids.length > 0) onOrderRef.current(ids);
      },
    });

    return () => {
      window.removeEventListener("pointermove", trackPointer, true);
      window.removeEventListener("mousemove", trackPointer, true);
      window.removeEventListener("touchmove", trackPointer, true);
      window.removeEventListener("pointerup", captureRelease, true);
      window.removeEventListener("mouseup", captureRelease, true);
      window.removeEventListener("touchend", captureRelease, true);
      document.documentElement.classList.remove("is-sorting");
      sortable.destroy();
    };
  }, [containerRef, enabled, handle, item]);
}
