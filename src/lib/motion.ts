/**
 * Durations mirrored from the motion tokens in styles.css (`--dur-*`). JS needs them
 * for timers that unmount an element once its CSS exit has played; a timer shorter
 * than the transition cuts the fade off, one much longer leaves a dead element.
 */
export const MOTION = {
  quick: 120,
  exit: 150,
  enter: 200,
  slow: 260,
  slowExit: 180,
  /** Unmount timer for something leaving: its exit plus a frame of slack. */
  exitUnmount: 170,
} as const;

/** `--ease-standard`: things arriving or moving on screen. */
export const EASE_STANDARD = "cubic-bezier(0.2, 0, 0, 1)";

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
