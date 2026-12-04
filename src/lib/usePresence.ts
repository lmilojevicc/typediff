import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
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
  // When each leaving item is due to unmount. One shared timer removes every due item in a
  // single update: a timer per item meant a search hiding 250 cards re-rendered (and
  // re-measured for FLIP) the list 250 times in a row.
  const deadlinesRef = useRef<Map<string, number>>(new Map());
  const timerRef = useRef<number | undefined>(undefined);
  const scheduleRemoval = useCallback(function schedule(): void {
    window.clearTimeout(timerRef.current);
    const deadlines = deadlinesRef.current;
    if (deadlines.size === 0) return;
    const next = Math.min(...deadlines.values());
    timerRef.current = window.setTimeout(
      () => {
        const now = performance.now();
        const due = new Set<string>();
        // A frame of tolerance: items that left together go together.
        for (const [key, at] of deadlines) if (at <= now + 16) due.add(key);
        for (const key of due) deadlines.delete(key);
        if (due.size > 0) setRendered((curr) => curr.filter((x) => !due.has(x.key)));
        schedule();
      },
      Math.max(0, next - performance.now()),
    );
  }, []);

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
          deadlinesRef.current.delete(entry.key);
          next.push({ key: entry.key, item: fresh, exiting: false });
          seen.add(entry.key);
        } else {
          if (!deadlinesRef.current.has(entry.key)) {
            deadlinesRef.current.set(entry.key, performance.now() + exitMs);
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

      // The updater runs when the render happens, so the deadlines it just set are known here.
      scheduleRemoval();
      return result;
    });
  }, [items, getKey, exitMs, scheduleRemoval]);

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current);
      deadlinesRef.current.clear();
    },
    [],
  );

  return rendered;
}

/**
 * useAnimatedList for a list that may end in a preview entry (`ghostKey`, already part
 * of `items`). A preview that is dropped or replaced leaves at once: fading it out beside
 * its successor made the row hold two extra items. One that is added for real keeps its
 * key, so the same element stays where it is.
 */
export function useAnimatedListWithGhost<T>(
  items: T[],
  getKey: (item: T) => string,
  exitMs: number,
  ghostKey: string | undefined,
): AnimatedItem<T>[] {
  const animated = useAnimatedList(items, getKey, exitMs);
  const ghostsRef = useRef(new Set<string>());
  return useMemo(() => {
    const live = new Set(items.map(getKey));
    const ghosts = ghostsRef.current;
    for (const key of live) {
      if (key !== ghostKey) ghosts.delete(key);
    }
    if (ghostKey) ghosts.add(ghostKey);
    return animated.filter((entry) => live.has(entry.key) || !ghosts.has(entry.key));
  }, [animated, items, getKey, ghostKey]);
}

/**
 * Animates the size of items along one axis as they join or leave, so a row (or a stack
 * of specimens) resizes smoothly instead of snapping in a single frame.
 *
 * Leaving items are found by `.is-exiting`; pass the useAnimatedList output as `deps`
 * so this runs after each change. Items present on the first render are not animated:
 * the container has its own entrance. An item may carry `data-presence-key` when the
 * same slot is re-created (a row that moves between groups), so it does not re-enter.
 */
function useBoxPresence(
  box: "inline" | "block",
  containerRef: { current: HTMLElement | null },
  itemSelector: string,
  deps: unknown,
  { enterMs = MOTION.enter as number, exitMs = MOTION.exit as number }: { enterMs?: number; exitMs?: number } = {},
): void {
  const seenRef = useRef(new Set<unknown>());
  const containerSeenRef = useRef<Element | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const seen = seenRef.current;
    const keyOf = (el: HTMLElement): unknown =>
      el.dataset.presenceKey ?? el;
    const items = Array.from(container.querySelectorAll<HTMLElement>(itemSelector));
    // A newly mounted container: record what is there, animate only later changes.
    if (containerSeenRef.current !== container) {
      containerSeenRef.current = container;
      for (const el of items) seen.add(keyOf(el));
      return;
    }
    // A key that is no longer on screen can come back (a role toggled off and on).
    const present = new Set(items.map(keyOf));
    for (const key of seen) if (!present.has(key)) seen.delete(key);
    // Every element sharing a key that is new in this pass grows: one role switched on
    // appears in each column at once.
    const fresh = new Set<unknown>();
    const reduced = prefersReducedMotion();
    const inline = box === "inline";
    // The gap of the item's own list, which need not be the observed container.
    const gapOf = (el: HTMLElement): number => {
      const style = getComputedStyle(el.parentElement ?? container);
      return Number.parseFloat(inline ? style.columnGap : style.rowGap) || 0;
    };
    // The margin is on the start side on purpose. As an end margin, a collapsed last
    // item's box began one gap past the row's content edge: that counted as scrollable
    // overflow, so a scrolling row (the dock) flashed a scrollbar while a pill grew.
    const collapsedFor = (el: HTMLElement): Keyframe => {
      const gap = gapOf(el);
      return inline
        ? {
            width: "0px",
            paddingInline: "0px",
            borderInlineWidth: "0px",
            marginInlineStart: `${-gap}px`,
          }
        : {
            height: "0px",
            paddingBlock: "0px",
            borderBlockWidth: "0px",
            marginBlockStart: `${-gap}px`,
          };
    };
    for (const el of items) {
      const key = keyOf(el);
      const exiting = el.classList.contains("is-exiting");
      if (exiting && el.dataset.collapsing === undefined) {
        el.dataset.collapsing = "";
        seen.add(key);
        if (reduced) continue;
        const size = inline
          ? el.getBoundingClientRect().width
          : el.getBoundingClientRect().height;
        // clip, not hidden: hidden makes the item a scroll container, and a sticky child
        // (the List's font name) then jumped down by its sticky offset for the animation.
        el.style.overflow = "clip";
        // Padding and borders go too (border-box can't shrink below them), and a
        // negative margin takes back the flex gap so nothing is left to snap when the
        // node is removed.
        el.animate(
          [inline ? { width: `${size}px`, marginInlineStart: "0px" } : { height: `${size}px`, marginBlockStart: "0px" }, collapsedFor(el)],
          // The standard curve, not the exit one: the space closing is on-screen motion,
          // and an accelerating curve ended in one big step that read as a snap.
          { duration: exitMs, easing: EASE_STANDARD, fill: "forwards" },
        );
      } else if (!exiting && (!seen.has(key) || fresh.has(key))) {
        seen.add(key);
        // Takes the place of an item that left in the same frame (one preview swapped
        // for the next): the space is already there, so there is nothing to grow.
        if (el.dataset.presenceInstant !== undefined) continue;
        fresh.add(key);
        if (reduced) continue;
        // A content-visibility:auto item that has not been painted yet measures as its
        // placeholder size (the List's 260px), so it grew to that and then snapped to its
        // real height. Render it for the measurement and the growth.
        el.style.contentVisibility = "visible";
        const size = inline
          ? el.getBoundingClientRect().width
          : el.getBoundingClientRect().height;
        // Only while growing: a permanent clip would cut off the focus ring.
        el.style.overflow = "clip";
        const grow = el.animate(
          [
            collapsedFor(el),
            inline
              ? { width: `${size}px`, marginInlineStart: "0px" }
              : { height: `${size}px`, marginBlockStart: "0px" },
          ],
          { duration: enterMs, easing: EASE_STANDARD },
        );
        const release = (): void => {
          el.style.overflow = "";
          el.style.contentVisibility = "";
        };
        grow.addEventListener("finish", release);
        grow.addEventListener("cancel", release);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` is the trigger
  }, [box, containerRef, itemSelector, deps, enterMs, exitMs]);
}

/** Width presence, for pills in a horizontal row. */
export function useWidthPresence(
  containerRef: { current: HTMLElement | null },
  itemSelector: string,
  deps: unknown,
  options: { enterMs?: number; exitMs?: number } = {},
): void {
  useBoxPresence("inline", containerRef, itemSelector, deps, options);
}

/** Height presence, for specimens stacked in a list row. */
export function useHeightPresence(
  containerRef: { current: HTMLElement | null },
  itemSelector: string,
  deps: unknown,
  options: { enterMs?: number; exitMs?: number } = {},
): void {
  useBoxPresence("block", containerRef, itemSelector, deps, options);
}
