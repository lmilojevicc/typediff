import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
import { retryFont, subscribeFontState } from "../lib/fontReady";
import type { FontEntry } from "../types";

/** Re-renders the caller when any family fails to load or is retried. */
export function useFontFailures(): void {
  const [, setTick] = useState(0);
  useEffect(() => subscribeFontState(() => setTick((tick) => tick + 1)), []);
}

/** Says a specimen is not set in its own face, and tries that face again. */
export function LoadFailedBadge({ font }: { font: FontEntry }): JSX.Element {
  return (
    <button
      type="button"
      className="badge badge--warning badge--button badge--failed"
      title="This font could not be loaded, so its sample is set in a fallback face. Press to try again."
      aria-label={`${font.familyName} failed to load. Retry`}
      onClick={() => {
        void retryFont(font, pickClosestWeight(font.weights, 400), false, "Aa");
      }}
    >
      Failed to load · Retry
    </button>
  );
}
