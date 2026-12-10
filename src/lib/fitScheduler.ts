/**
 * Shared auto-height fitting for sample textareas where `field-sizing: content` is
 * missing (Firefox today).
 *
 * Each field used to fit itself in its own animation frame callback: write
 * `height: auto`, read `scrollHeight`, write the height. With N fields that was N forced
 * layouts per frame, and the sidebar toggle (which resizes every card for 260ms) ran it
 * on every frame. Here every queued field is fitted in one frame, in three passes (all
 * writes, then all reads, then all writes), so a frame costs one layout however many
 * fields changed. While the sidebar track animates, fits wait and run once at its end.
 */

const queued = new Set<HTMLTextAreaElement>();
let frame = 0;
let paused = false;

function flush(): void {
  frame = 0;
  if (paused) return;
  const fields = Array.from(queued).filter((el) => el.isConnected);
  queued.clear();
  if (fields.length === 0) return;
  for (const el of fields) el.style.height = "auto";
  const heights = fields.map((el) => el.scrollHeight);
  fields.forEach((el, i) => {
    el.style.height = `${heights[i]}px`;
    // A box that was briefly too short can keep a scroll offset and hide the first line.
    el.scrollTop = 0;
  });
}

/** Fits the field in the next frame, together with every other field queued for it. */
export function scheduleFit(el: HTMLTextAreaElement): void {
  queued.add(el);
  if (!paused && !frame) frame = requestAnimationFrame(flush);
}

/** Drops a field that unmounts before its fit ran. */
export function cancelFit(el: HTMLTextAreaElement): void {
  queued.delete(el);
}

/** Holds fits back while a layout animation resizes every field on every frame. */
export function pauseFits(): void {
  paused = true;
  cancelAnimationFrame(frame);
  frame = 0;
}

/** Ends a pause: whatever was queued meanwhile is fitted once, in the next frame. */
export function resumeFits(): void {
  paused = false;
  if (queued.size > 0 && !frame) frame = requestAnimationFrame(flush);
}
