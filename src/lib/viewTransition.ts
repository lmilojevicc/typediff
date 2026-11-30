type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

/**
 * Runs a view swap through the View Transitions API when the browser supports it,
 * so the outgoing page cross-fades instead of unmounting instantly. Falls back to a
 * plain synchronous update (covered by the CSS enter animation on `.view-panel`).
 * Runs under reduced motion too: the transition is an opacity cross-fade only.
 */
export function runViewTransition(update: () => void): void {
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

export function supportsViewTransitions(): boolean {
  return typeof (document as ViewTransitionDocument).startViewTransition === "function";
}
