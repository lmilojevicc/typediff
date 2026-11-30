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

export function useFlipList(
  containerRef: { current: HTMLElement | null },
  itemSelector: string,
  /** Changes whenever the list does: the useAnimatedList output. */
  deps: unknown,
): void {
  const positionsRef = useRef(new Map<string, Point>());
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
      if (el.getAnimations().some((a) => a.id === FLIP_ID)) {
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
  const record = (measured: Map<string, Measured>): void => {
    const next = new Map<string, Point>();
    for (const [id, m] of measured) {
      next.set(id, { x: m.left + window.scrollX, y: m.top + window.scrollY });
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
    record(rects);
    // Only a real change in membership or order animates. A re-render with the same list
    // (a keystroke that matches the same fonts) would otherwise "correct" drift from
    // fonts finishing loading above, gliding cards that nobody moved.
    const order = Array.from(rects.keys()).join("\u0000");
    const orderChanged = order !== orderRef.current;
    orderRef.current = order;
    if (!orderChanged) return;
    if (prefersReducedMotion() || performance.now() < suppressUntil) return;

    const viewTop = -200;
    const viewBottom = window.innerHeight + 200;
    for (const [id, m] of rects) {
      const was = previous.get(id);
      if (!was) continue;
      // Where it is on screen right now: its old layout slot plus any glide in flight.
      const dx = was.x - window.scrollX + m.offX - m.left;
      let dy = was.y - window.scrollY + m.offY - m.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      // Long lists: only what can be seen, at either end of the move.
      let fromTop = m.top + dy;
      const visible =
        (m.top + m.height > viewTop && m.top < viewBottom) ||
        (fromTop + m.height > viewTop && fromTop < viewBottom);
      if (!visible) continue;
      // A card coming from off screen (a filter can move one thousands of pixels) enters
      // from the nearest edge instead of flying the whole way, or popping in mid-screen.
      if (fromTop > window.innerHeight) dy = window.innerHeight - m.top;
      else if (fromTop + m.height < 0) dy = -m.height - m.top;
      fromTop = m.top + dy;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      for (const running of m.el.getAnimations()) {
        if (running.id === FLIP_ID) running.cancel();
      }
      m.el.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
        { duration: MOTION.slow, easing: EASE_STANDARD, id: FLIP_ID },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` is the trigger
  }, [containerRef, itemSelector, deps]);

  // A resize moves everything without a list change; take a fresh baseline once it has
  // settled. Not per frame: the sidebar animates the list's width, and re-measuring
  // every card on every frame of that (hundreds of rects) made the toggle drop frames.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let timer = 0;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => record(measure(container)), MOTION.slow);
    });
    observer.observe(container);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measure/record are pure helpers
  }, [containerRef, itemSelector, deps]);
}
