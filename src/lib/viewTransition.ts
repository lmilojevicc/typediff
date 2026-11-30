type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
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
    const transition = doc.startViewTransition(update);
    // A second transition started before this one settled skips it, and both promises
    // reject with an AbortError. Navigations race in practice (mode then view, a theme
    // toggle mid-swap), and an uncaught rejection would surface as a console error.
    transition.ready.catch(() => undefined);
    transition.finished.catch(() => undefined);
  } catch {
    update();
  }
}

export function supportsViewTransitions(): boolean {
  return typeof (document as ViewTransitionDocument).startViewTransition === "function";
}
