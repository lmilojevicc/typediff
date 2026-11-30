import type { JSX } from "preact";

/**
 * The placeholder a specimen shows until its own face can draw the text.
 *
 * It is painted over the (invisible) real text rather than replacing it, because the
 * text's box is what decides the card's height: swapping a one-line placeholder in
 * would move the card when the face arrives. Bar heights are sized in `em`, so the
 * placeholder keeps the specimen's type scale instead of flattening to one size.
 */
export function SpecimenSkeleton({
  sizePx,
  lines = 1,
  className = "",
}: {
  sizePx: number;
  /** Approximate number of text lines; extra bars are clipped by the box. */
  lines?: number;
  className?: string;
}): JSX.Element {
  return (
    <span
      className={className ? `specimen-skeleton ${className}` : "specimen-skeleton"}
      // The card announces the wait in text; bars are decoration.
      aria-hidden="true"
      style={{ fontSize: `${sizePx}px` }}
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
