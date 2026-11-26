import { useEffect, useState } from "preact/hooks";

/**
 * A counter that ticks whenever the document finishes loading fonts.
 *
 * Metrics refuse to cache a fallback measurement, so surfaces have to ask again once a
 * lazily loaded face actually arrives.
 */
export function useFontsReady(): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    if (!fonts) return undefined;
    let cancelled = false;
    const bump = (): void => {
      if (!cancelled) setTick((value) => value + 1);
    };
    void fonts.ready.then(bump);
    fonts.addEventListener("loadingdone", bump);
    return () => {
      cancelled = true;
      fonts.removeEventListener("loadingdone", bump);
    };
  }, []);

  return tick;
}
