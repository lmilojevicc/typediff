import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { EASE_STANDARD, MOTION, prefersReducedMotion } from "./motion";

/**
 * FLIP for keyed lists: after each change, items that moved slide from where they were
 * to where layout put them. A grid track or flex line cannot be transitioned when an
 * item leaves or is reordered, so without this survivors jump into the gap in one frame.
 *
 * Positions are kept in document coordinates. Viewport rects went stale as soon as the
 * page scrolled, so the next change made every survivor jump by the scroll distance and
 * slide back. The baseline is also refreshed on resize, for the same reason.
 */

// A drag-and-drop has already animated its own drop (useSortable). The commit that
// adopts the new order must not fly the same items again from their pre-drag slots.
let suppressUntil = 0;
export function suppressNextFlip(): void {
  suppressUntil = performance.now() + 300;
}

interface Point {
  x: number;
  y: number;
}

interface Measured {
  el: HTMLElement;
  left: number;
  top: number;
  height: number;
  offX: number;
  offY: number;
}

const FLIP_ID = "flip-list";

// Elements with a glide in flight. Asking each element for getAnimations() instead forced a
// style recalc per card; with ~300 cards mounted that was ~20k recalcs while typing a search.
// The glide itself is kept so a new one can cancel it without asking the element.
const gliding = new Map<HTMLElement, Animation>();

export function useFlipList(
  containerRef: { current: HTMLElement | null },
  itemSelector: string,
  /** Changes whenever the list does: the useAnimatedList output (or the list itself). */
  deps: unknown,
  /** An inner scroll box the items move in (the table view). Its scroll offset is added
      to the baseline too; otherwise scrolling it between two changes made every row
      fly by the scrolled distance, the same bug window coordinates fixed for the page. */
  scrollerRef?: { current: HTMLElement | null },
  /** Leaving items fold their own size away (useHeightPresence). Once one unmounts the
      survivors are already in place, and the baseline (taken before the fold moved
      them) would fly them back by the folded height. */
  {
    exitsFold = false,
    shouldGlide,
  }: {
    exitsFold?: boolean;
    /** Asked when the order changes: false lets that change land instantly (the Browse
        list glides only for a removed favourite, not for every search keystroke). */
    shouldGlide?: () => boolean;
  } = {},
): void {
  const positionsRef = useRef(new Map<string, Point>());
  const exitingRef = useRef(new Set<string>());
  const orderRef = useRef("");

  // Layout position (what the next change compares against) and the offset a glide
  // still in flight adds to it. Several cards leaving in quick succession commit one
  // after another; measuring the visual rect as the baseline made the second glide
  // start from the wrong place and the card jumped hundreds of pixels.
  const measure = (container: HTMLElement): Map<string, Measured> => {
    const out = new Map<string, Measured>();
    for (const el of container.querySelectorAll<HTMLElement>(itemSelector)) {
      // A font can appear once per section (By Style), so a section-scoped key wins.
      const id = el.dataset.flipId ?? el.dataset.fontId;
      if (!id) continue;
      const rect = el.getBoundingClientRect();
      let offX = 0;
      let offY = 0;
      if (gliding.has(el)) {
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
        offX = m.m41;
        offY = m.m42;
      }
      out.set(id, {
        el,
        left: rect.left - offX,
        top: rect.top - offY,
        height: rect.height,
        offX,
        offY,
      });
    }
    return out;
  };
  const scrollOffset = (): Point => {
    const scroller = scrollerRef?.current;
    return {
      x: window.scrollX + (scroller?.scrollLeft ?? 0),
      y: window.scrollY + (scroller?.scrollTop ?? 0),
    };
  };
  const record = (measured: Map<string, Measured>): void => {
    const next = new Map<string, Point>();
    const scroll = scrollOffset();
    for (const [id, m] of measured) {
      next.set(id, { x: m.left + scroll.x, y: m.top + scroll.y });
    }
    positionsRef.current = next;
  };

  // A container that mounts without a list change (a layout switch) needs a baseline
  // of its own; otherwise its first reorder had nothing to animate from. Identity check
  // only, so ordinary re-renders don't measure anything.
  const containerSeenRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container === containerSeenRef.current) return;
    containerSeenRef.current = container;
    if (container) record(measure(container));
    else positionsRef.current = new Map();
  });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      positionsRef.current = new Map();
      return;
    }
    const rects = measure(container);
    const previous = positionsRef.current;
    const previousExiting = exitingRef.current;
    record(rects);
    exitingRef.current = new Set(
      Array.from(rects)
        .filter(([, m]) => m.el.classList.contains("is-exiting"))
        .map(([id]) => id),
    );
    // Only a real change in membership or order animates. A re-render with the same list
    // (a keystroke that matches the same fonts) would otherwise "correct" drift from
    // fonts finishing loading above, gliding cards that nobody moved.
    const order = Array.from(rects.keys()).join("\u0000");
    const orderChanged = order !== orderRef.current;
    orderRef.current = order;
    if (!orderChanged) return;
    if (prefersReducedMotion() || performance.now() < suppressUntil) return;
    if (shouldGlide && !shouldGlide()) return;
    if (exitsFold) {
      const onlyFoldedLeft =
        Array.from(rects.keys()).every((id) => previous.has(id)) &&
        Array.from(previous.keys()).every(
          (id) => rects.has(id) || previousExiting.has(id),
        );
      if (onlyFoldedLeft) return;
    }

    const scroll = scrollOffset();
    // Inside a scroll box the visible band is the box, not the window.
    const box = scrollerRef?.current?.getBoundingClientRect();
    const edgeTop = box ? Math.max(0, box.top) : 0;
    const edgeBottom = box ? Math.min(window.innerHeight, box.bottom) : window.innerHeight;
    const viewTop = edgeTop - 200;
    const viewBottom = edgeBottom + 200;
    for (const [id, m] of rects) {
      const was = previous.get(id);
      if (!was) continue;
      // Where it is on screen right now: its old layout slot plus any glide in flight.
      const dx = was.x - scroll.x + m.offX - m.left;
      let dy = was.y - scroll.y + m.offY - m.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      // Long lists: only what can be seen, at either end of the move.
      let fromTop = m.top + dy;
      const visible =
        (m.top + m.height > viewTop && m.top < viewBottom) ||
        (fromTop + m.height > viewTop && fromTop < viewBottom);
      if (!visible) continue;
      // A card coming from off screen (a filter can move one thousands of pixels) enters
      // from the nearest edge instead of flying the whole way, or popping in mid-screen.
      if (fromTop > edgeBottom) dy = edgeBottom - m.top;
      else if (fromTop + m.height < edgeTop) dy = edgeTop - m.height - m.top;
      fromTop = m.top + dy;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      gliding.get(m.el)?.cancel();
      const glide = m.el.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
        { duration: MOTION.slow, easing: EASE_STANDARD, id: FLIP_ID },
      );
      const el = m.el;
      gliding.set(el, glide);
      const settle = (): void => {
        // A replacement glide may already own the element; only the latest one clears it.
        if (gliding.get(el) === glide) gliding.delete(el);
      };
      // Settles on finish and on cancel (a cancelled glide rejects).
      glide.finished.then(settle, settle);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` is the trigger
  }, [containerRef, itemSelector, deps, scrollerRef]);

  // A resize moves everything without a list change; take a fresh baseline once it has
  // settled. Not per frame: the sidebar animates the list's width, and re-measuring
  // every card on every frame of that (hundreds of rects) made the toggle drop frames.
  // The observer is rebuilt only when the container itself changes (a layout switch):
  // rebuilt per list change, its initial callback re-measured every card after each
  // filter keystroke, although the effect above already records a fresh baseline.
  const rebaselineRef = useRef<(container: HTMLElement) => void>(() => undefined);
  useLayoutEffect(() => {
    rebaselineRef.current = (container) => record(measure(container));
  });
  const observedRef = useRef<{ container: HTMLElement; stop: () => void } | null>(null);
  // Cleaned up through `stop`, below: per container, not per render.
  // react-doctor-disable-next-line react-doctor/effect-needs-cleanup
  useEffect(() => {
    const container = containerRef.current;
    if (observedRef.current?.container === container) return;
    observedRef.current?.stop();
    observedRef.current = null;
    if (!container) return;
    let timer = 0;
    // Disconnected by `stop`: when the container changes, and in the unmount effect below.
    // Not returned from here, or every render would rebuild it.
    // react-doctor-disable-next-line react-doctor/effect-observer-needs-disconnect
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => rebaselineRef.current(container), MOTION.slow);
    });
    observer.observe(container);
    observedRef.current = {
      container,
      stop: () => {
        window.clearTimeout(timer);
        observer.disconnect();
      },
    };
  });
  useEffect(
    () => () => {
      observedRef.current?.stop();
      observedRef.current = null;
    },
    [],
  );
}
