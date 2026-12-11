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

/**
 * The next list on screen: incoming items in their new order, with items that just left
 * kept in their old slots (marked exiting) until their exit has played. Pure.
 */
function reconcile<T>(
  prev: AnimatedItem<T>[],
  items: T[],
  getKey: (item: T) => string,
): AnimatedItem<T>[] {
  const incoming = new Set(items.map(getKey));
  const active = items.map((item) => ({ key: getKey(item), item, exiting: false }));
  const result: AnimatedItem<T>[] = [];
  let activeIdx = 0;
  // Leaving items hold their slot; the incoming ones fill the other slots in order.
  for (const entry of prev) {
    if (!incoming.has(entry.key)) {
      result.push(entry.exiting ? entry : { ...entry, exiting: true });
    } else if (activeIdx < active.length) {
      result.push(active[activeIdx]);
      activeIdx += 1;
    }
  }
  while (activeIdx < active.length) {
    result.push(active[activeIdx]);
    activeIdx += 1;
  }
  return result;
}

export function useAnimatedList<T>(
  items: T[],
  getKey: (item: T) => string,
  exitMs: number = MOTION.exitUnmount,
): AnimatedItem<T>[] {
  // The list is worked out during render, from the items of this render. Updated from an
  // effect, it lagged one render behind: a field fed from it got its previous text back
  // after each keystroke, and the caret jumped to the end.
  const [state, setState] = useState(() => ({
    items,
    rendered: items.map((item) => ({ key: getKey(item), item, exiting: false })),
  }));
  let rendered = state.rendered;
  if (state.items !== items) {
    rendered = reconcile(state.rendered, items, getKey);
    setState({ items, rendered });
  }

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
        if (due.size > 0) {
          setState((curr) => ({
            ...curr,
            rendered: curr.rendered.filter((x) => !due.has(x.key)),
          }));
        }
        schedule();
      },
      Math.max(0, next - performance.now()),
    );
  }, []);

  // Each item that starts leaving gets its deadline; one that came back loses it.
  useLayoutEffect(() => {
    const deadlines = deadlinesRef.current;
    const exiting = new Set<string>();
    const now = performance.now();
    for (const entry of rendered) {
      if (!entry.exiting) continue;
      exiting.add(entry.key);
      if (!deadlines.has(entry.key)) deadlines.set(entry.key, now + exitMs);
    }
    for (const key of deadlines.keys()) if (!exiting.has(key)) deadlines.delete(key);
    scheduleRemoval();
  }, [rendered, exitMs, scheduleRemoval]);

  useEffect(() => {
    const deadlines = deadlinesRef.current;
    return () => {
      window.clearTimeout(timerRef.current);
      deadlines.clear();
    };
  }, []);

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
 * The size animation running on each item (a grow, a collapse, or a collapse playing
 * back). Kept so a quick toggle can reverse or replace it instead of stacking a second
 * one on top, and so an item that comes back mid-exit doesn't stay filled at 0 size.
 */
const boxAnims = new WeakMap<HTMLElement, Animation>();
const COLLAPSE_ID = "box-presence-collapse";

/**
 * Animates the size of items along one axis as they join or leave, so a row (or a stack
 * of specimens) resizes smoothly instead of snapping in a single frame.
 *
 * Leaving items are found by `.is-exiting`; pass the useAnimatedList output as `deps`
 * so this runs after each change. Items present on the first render are not animated:
 * the container has its own entrance. An item may carry `data-presence-key` when the
 * same slot is re-created (a row that moves between groups), so it does not re-enter.
 *
 * Layout is read for every item first and written afterwards: reading after each item's
 * writes forced one synchronous layout per item (30 list rows, 30 layouts). Items far
 * outside the viewport snap instead of animating, as in useFlipList.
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
    const reduced = prefersReducedMotion();
    const inline = box === "inline";

    // Decide what each item does, without touching layout yet.
    const exits: HTMLElement[] = [];
    const enters: HTMLElement[] = [];
    // Every element sharing a key that is new in this pass grows: one role switched on
    // appears in each column at once.
    const fresh = new Set<unknown>();
    for (const el of items) {
      const key = keyOf(el);
      const exiting = el.classList.contains("is-exiting");
      if (exiting && el.dataset.collapsing === undefined) {
        el.dataset.collapsing = "";
        seen.add(key);
        if (!reduced) exits.push(el);
      } else if (!exiting && el.dataset.collapsing !== undefined) {
        // Back before it unmounted (a quick off-and-on). Play the collapse back from
        // where it is now; left alone, its forwards fill kept it at 0 size for good.
        delete el.dataset.collapsing;
        const anim = boxAnims.get(el);
        if (anim?.id !== COLLAPSE_ID) continue;
        const done = (): void => {
          if (boxAnims.get(el) !== anim) return;
          boxAnims.delete(el);
          // Drop the fill: it holds a fixed pixel size the content may outgrow.
          anim.cancel();
          el.style.overflow = "";
        };
        anim.reverse();
        // A reversal cancelled by the next change is not done; that change takes over.
        anim.finished.then(done, () => undefined);
      } else if (!exiting && (!seen.has(key) || fresh.has(key))) {
        seen.add(key);
        // Takes the place of an item that left in the same frame (one preview swapped
        // for the next): the space is already there, so there is nothing to grow.
        if (el.dataset.presenceInstant !== undefined) continue;
        fresh.add(key);
        if (!reduced) enters.push(el);
      }
    }
    if (exits.length === 0 && enters.length === 0) return;

    // Read pass: position, size and the gap of each item's own list (which need not be
    // the observed container), all against a single layout.
    const viewTop = -200;
    const viewBottom = window.innerHeight + 200;
    const viewLeft = -200;
    const viewRight = window.innerWidth + 200;
    const onScreen = (r: DOMRect): boolean =>
      r.bottom > viewTop && r.top < viewBottom && r.right > viewLeft && r.left < viewRight;
    const gaps = new Map<Element, number>();
    const gapOf = (el: HTMLElement): number => {
      const parent = el.parentElement ?? container;
      let gap = gaps.get(parent);
      if (gap === undefined) {
        const style = getComputedStyle(parent);
        gap = Number.parseFloat(inline ? style.columnGap : style.rowGap) || 0;
        gaps.set(parent, gap);
      }
      return gap;
    };
    const sizeOf = (r: DOMRect): number => (inline ? r.width : r.height);
    const exiting: { el: HTMLElement; size: number; gap: number }[] = [];
    const snapping: HTMLElement[] = [];
    for (const el of exits) {
      const rect = el.getBoundingClientRect();
      // Off screen: no one sees the space close, so it goes when the node does.
      if (!onScreen(rect)) {
        snapping.push(el);
        continue;
      }
      exiting.push({ el, size: sizeOf(rect), gap: gapOf(el) });
    }
    const entering: { el: HTMLElement; gap: number }[] = [];
    for (const el of enters) {
      if (!onScreen(el.getBoundingClientRect())) continue;
      entering.push({ el, gap: gapOf(el) });
    }

    // The margin is on the start side on purpose. As an end margin, a collapsed last
    // item's box began one gap past the row's content edge: that counted as scrollable
    // overflow, so a scrolling row (the dock) flashed a scrollbar while a pill grew.
    const collapsed = (gap: number): Keyframe =>
      inline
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
    const full = (size: number): Keyframe =>
      inline
        ? { width: `${size}px`, marginInlineStart: "0px" }
        : { height: `${size}px`, marginBlockStart: "0px" };

    // A content-visibility:auto item that has not been painted yet measures as its
    // placeholder size (the List's 260px), so it grew to that and then snapped to its
    // real height. Render the on-screen ones for the measurement and the growth; all
    // written before any is measured, so this costs one layout, not one per item.
    for (const { el } of entering) el.style.contentVisibility = "visible";
    const sizes = entering.map(({ el }) => sizeOf(el.getBoundingClientRect()));

    // Write pass.
    for (const el of snapping) {
      boxAnims.get(el)?.cancel();
      boxAnims.delete(el);
      el.style.overflow = "";
    }
    for (const { el, size, gap } of exiting) {
      // A grow still in flight would release the clip below when cancelled, so first.
      boxAnims.get(el)?.cancel();
      // clip, not hidden: hidden makes the item a scroll container, and a sticky child
      // (the List's font name) then jumped down by its sticky offset for the animation.
      el.style.overflow = "clip";
      // Padding and borders go too (border-box can't shrink below them), and a
      // negative margin takes back the flex gap so nothing is left to snap when the
      // node is removed.
      const collapse = el.animate(
        [full(size), collapsed(gap)],
        // The standard curve, not the exit one: the space closing is on-screen motion,
        // and an accelerating curve ended in one big step that read as a snap.
        { duration: exitMs, easing: EASE_STANDARD, fill: "forwards", id: COLLAPSE_ID },
      );
      boxAnims.set(el, collapse);
    }
    entering.forEach(({ el, gap }, i) => {
      // Only while growing: a permanent clip would cut off the focus ring.
      el.style.overflow = "clip";
      const grow = el.animate([collapsed(gap), full(sizes[i])], {
        duration: enterMs,
        easing: EASE_STANDARD,
      });
      boxAnims.set(el, grow);
      const release = (): void => {
        if (boxAnims.get(el) === grow) boxAnims.delete(el);
        el.style.overflow = "";
        el.style.contentVisibility = "";
      };
      // Released on finish and on cancel (a cancelled grow rejects).
      grow.finished.then(release, release);
    });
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
