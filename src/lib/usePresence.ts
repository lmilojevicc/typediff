import { useEffect, useRef, useState } from "preact/hooks";

export interface PresenceState {
  mounted: boolean;
  visible: boolean;
}

export function usePresence(open: boolean, exitMs = 160): PresenceState {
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
  exitMs = 160,
): AnimatedItem<T>[] {
  const [rendered, setRendered] = useState<AnimatedItem<T>[]>(() =>
    items.map((item) => ({ key: getKey(item), item, exiting: false })),
  );
  const timersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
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
