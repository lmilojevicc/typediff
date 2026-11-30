/**
 * Overlay scrollbars are invisible until they are used, and a clipped preview box never
 * had one, so a line cut off at the edge reads as truncated text. The element records
 * which side is cut off and CSS paints the inline shadow from that mark. `overflow:
 * hidden` still reports the full scroll width, so a non-scrolling box marks itself here.
 */
export function markOverflowX(el: HTMLElement): void {
  const max = el.scrollWidth - el.clientWidth;
  const state =
    max <= 1
      ? "none"
      : el.scrollLeft <= 1
        ? "end"
        : el.scrollLeft >= max - 1
          ? "start"
          : "both";
  if (el.dataset.overflowX !== state) el.dataset.overflowX = state;
}
