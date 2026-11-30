/* Mirrors .compare-columns in styles.css: repeat(auto-fit, minmax(300px, 1fr)), 16px gap. */
const COLUMN_MIN_PX = 300;
const COLUMN_GAP_PX = 16;

/**
 * True when a grid this wide has a track left over beside `count` columns, so a preview
 * can take it instead of floating on top of a real column.
 */
export function hasSpareColumn(width: number, count: number): boolean {
  const tracks = Math.floor((width + COLUMN_GAP_PX) / (COLUMN_MIN_PX + COLUMN_GAP_PX));
  return count > 0 && tracks > count;
}
