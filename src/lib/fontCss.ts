/**
 * Every injected stylesheet costs a full-document style recalc. With hundreds of cards
 * loading faces while scrolling, one <style> per family meant hundreds of recalcs over a
 * large DOM; batching per frame collapses a scroll burst into one.
 */
const pendingCss: string[] = [];
let flushWaiters: Array<() => void> = [];
let flushScheduled = false;

function flushCss(): void {
  flushScheduled = false;
  if (pendingCss.length > 0) {
    const style = document.createElement("style");
    style.dataset.typediffFonts = "";
    style.textContent = pendingCss.join("\n");
    pendingCss.length = 0;
    document.head.appendChild(style);
  }
  const waiters = flushWaiters;
  flushWaiters = [];
  for (const resolve of waiters) resolve();
}

/** Queues @font-face CSS; everything queued in the same frame lands in one <style>. */
export function injectFontCss(css: string): Promise<void> {
  pendingCss.push(css);
  return new Promise((resolve) => {
    flushWaiters.push(resolve);
    if (!flushScheduled) {
      flushScheduled = true;
      requestAnimationFrame(flushCss);
    }
  });
}
