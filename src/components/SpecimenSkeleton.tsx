import type { JSX } from "preact";
import { MOTION } from "../lib/motion";
import { usePresence } from "../lib/usePresence";

/* The bars fade out over the same beat the text fades in (--dur-quick on both), so the
   two cross; plus a frame of slack so the timer never cuts the fade off. */
const SKELETON_EXIT_MS = MOTION.quick + 20;
/* Bar height, in em of the specimen (matches .specimen-skeleton__bar). */
const BAR_EM = 0.72;

/**
 * The placeholder a specimen shows until its own face can draw the text.
 *
 * It is painted over the (invisible) real text rather than replacing it, because the
 * text's box is what decides the card's height: swapping a one-line placeholder in
 * would move the card when the face arrives. Bar heights are sized in `em`, so the
 * placeholder keeps the specimen's type scale instead of flattening to one size.
 *
 * It stays mounted while `active` turns false, long enough to fade out under the text
 * fading in. A specimen that was ready from the start never draws it.
 */
export function SpecimenSkeleton({
  sizePx,
  lines = 1,
  className = "",
  active = true,
  lineHeight,
}: {
  sizePx: number;
  /** Approximate number of text lines; extra bars are clipped by the box. */
  lines?: number;
  className?: string;
  /** Whether the face is still loading. */
  active?: boolean;
  /** The text's line height: one bar per text line, centred in it, none cut in half. */
  lineHeight?: number;
}): JSX.Element | null {
  const presence = usePresence(active, SKELETON_EXIT_MS);
  if (!presence.mounted) return null;
  const classes = ["specimen-skeleton", className, active ? "" : "is-leaving"]
    .filter(Boolean)
    .join(" ");
  return (
    <span
      className={classes}
      // The card announces the wait in text; bars are decoration.
      aria-hidden="true"
      style={{
        fontSize: `${sizePx}px`,
        ...(lineHeight
          ? {
              rowGap: `${lineHeight - BAR_EM}em`,
              paddingBlockStart: `${(lineHeight - BAR_EM) / 2}em`,
            }
          : {}),
      }}
    >
      {Array.from({ length: Math.max(1, lines) }, (_, index) => (
        <span
          key={index}
          className="specimen-skeleton__bar"
          style={{ width: `${[94, 78, 62][index % 3]}%` }}
        />
      ))}
    </span>
  );
}
