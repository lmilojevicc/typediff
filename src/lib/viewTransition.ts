type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Runs a view swap through the View Transitions API when the browser supports it,
 * so the outgoing page cross-fades instead of unmounting instantly. Falls back to a
 * plain synchronous update (covered by the CSS enter animation on `.view-panel`).
 */
export function runViewTransition(update: () => void): void {
  if (prefersReducedMotion()) {
    update();
    return;
  }

  const doc = document as ViewTransitionDocument;
  if (typeof doc.startViewTransition !== "function") {
    update();
    return;
  }

  try {
    doc.startViewTransition(update).finished.catch(() => undefined);
  } catch {
    update();
  }
}
