import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { EASE_STANDARD, MOTION, prefersReducedMotion } from "./motion";

export interface PresenceState {
  mounted: boolean;
  visible: boolean;
}

export function usePresence(open: boolean, exitMs: number = MOTION.exitUnmount): PresenceState {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }

    if (open) {
      setMounted(true);
      let raf1 = 0;
      let raf2 = 0;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    setVisible(false);
    timerRef.current = window.setTimeout(() => {
      setMounted(false);
      timerRef.current = undefined;
    }, exitMs);

    return () => {
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current);
        timerRef.current = undefined;
      }
    };
  }, [open, exitMs]);

  return { mounted, visible };
}

export interface AnimatedItem<T> {
  key: string;
  item: T;
  exiting: boolean;
}

export function useAnimatedList<T>(
  items: T[],
  getKey: (item: T) => string,
  exitMs: number = MOTION.exitUnmount,
): AnimatedItem<T>[] {
  const [rendered, setRendered] = useState<AnimatedItem<T>[]>(() =>
    items.map((item) => ({ key: getKey(item), item, exiting: false })),
  );
  const timersRef = useRef<Map<string, number>>(new Map());

  // Layout, not passive: a passive effect runs after paint, so every reorder (a drag
  // drop, the arrow buttons) showed one frame of the old order before the new one.
  useLayoutEffect(() => {
    const incomingMap = new Map<string, T>();
    for (const item of items) {
      incomingMap.set(getKey(item), item);
    }

    setRendered((prev) => {
      const next: AnimatedItem<T>[] = [];
      const seen = new Set<string>();

      for (const entry of prev) {
        const fresh = incomingMap.get(entry.key);
        if (fresh) {
          const t = timersRef.current.get(entry.key);
          if (t !== undefined) {
            window.clearTimeout(t);
            timersRef.current.delete(entry.key);
          }
          next.push({ key: entry.key, item: fresh, exiting: false });
          seen.add(entry.key);
        } else {
          if (!timersRef.current.has(entry.key)) {
            const keyToRemove = entry.key;
            const timerId = window.setTimeout(() => {
              timersRef.current.delete(keyToRemove);
              setRendered((curr) => curr.filter((x) => x.key !== keyToRemove));
            }, exitMs);
            timersRef.current.set(keyToRemove, timerId);
          }
          next.push({ key: entry.key, item: entry.item, exiting: true });
          seen.add(entry.key);
        }
      }

      // Preserve exact ordering of incoming active items while keeping exiting items in place.
      const orderedActive = items.map((item) => ({
        key: getKey(item),
        item,
        exiting: false,
      }));
      const result: AnimatedItem<T>[] = [];
      let activeIdx = 0;
      for (const entry of next) {
        if (entry.exiting) {
          result.push(entry);
        } else if (activeIdx < orderedActive.length) {
          result.push(orderedActive[activeIdx]);
          activeIdx += 1;
        }
      }
      while (activeIdx < orderedActive.length) {
        const added = orderedActive[activeIdx];
        if (!seen.has(added.key) || !result.some((r) => r.key === added.key)) {
          result.push(added);
        }
        activeIdx += 1;
      }

      return result;
    });
  }, [items, getKey, exitMs]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers.values()) {
        window.clearTimeout(t);
      }
      timers.clear();
    };
  }, []);

  return rendered;
}

/**
 * Animates the width of items in a horizontal flex row as they join or leave, so the
 * row (and any fit-content container around it) resizes smoothly. Without it a leaving
 * item faded out and then the container snapped narrower in a single frame.
 *
 * Leaving items are found by `.is-exiting`; pass the useAnimatedList output as `deps`
 * so this runs after each change. Items present on the row's first render are not
 * animated: the container has its own entrance.
 */
export function useWidthPresence(
  containerRef: { current: HTMLElement | null },
  itemSelector: string,
  deps: unknown,
  { enterMs = MOTION.enter as number, exitMs = MOTION.exit as number }: { enterMs?: number; exitMs?: number } = {},
): void {
  const seenRef = useRef(new WeakSet<Element>());
  const containerSeenRef = useRef<Element | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const seen = seenRef.current;
    const items = Array.from(container.querySelectorAll<HTMLElement>(itemSelector));
    // A newly mounted row: record what is there, animate only later changes.
    if (containerSeenRef.current !== container) {
      containerSeenRef.current = container;
      for (const el of items) seen.add(el);
      return;
    }
    const reduced = prefersReducedMotion();
    const gap = Number.parseFloat(getComputedStyle(container).columnGap) || 0;

    for (const el of items) {
      const exiting = el.classList.contains("is-exiting");
      if (exiting && el.dataset.collapsing === undefined) {
        el.dataset.collapsing = "";
        seen.add(el);
        if (reduced) continue;
        const width = el.getBoundingClientRect().width;
        el.style.overflow = "hidden";
        // Padding goes too (border-box can't shrink below it), and a negative margin
        // takes back the flex gap so nothing is left to snap when the node is removed.
        el.animate(
          [
            { width: `${width}px`, marginInlineEnd: "0px" },
            {
              width: "0px",
              paddingInline: "0px",
              marginInlineEnd: `${-gap}px`,
            },
          ],
          // The standard curve, not the exit one: the space closing is on-screen motion,
          // and an accelerating curve ended in one big step that read as a snap.
          { duration: exitMs, easing: EASE_STANDARD, fill: "forwards" },
        );
      } else if (!exiting && !seen.has(el)) {
        seen.add(el);
        if (reduced) continue;
        const width = el.getBoundingClientRect().width;
        // Only while growing: a permanent clip would cut off the focus ring.
        el.style.overflow = "hidden";
        const grow = el.animate(
          [
            { width: "0px", paddingInline: "0px", marginInlineEnd: `${-gap}px` },
            { width: `${width}px`, marginInlineEnd: "0px" },
          ],
          { duration: enterMs, easing: EASE_STANDARD },
        );
        const release = (): void => {
          el.style.overflow = "";
        };
        grow.addEventListener("finish", release);
        grow.addEventListener("cancel", release);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` is the trigger
  }, [containerRef, itemSelector, deps, enterMs, exitMs]);
}
