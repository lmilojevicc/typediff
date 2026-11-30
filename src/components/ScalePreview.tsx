import type { JSX } from "preact";
import { pickClosestWeight } from "../lib/bunny";
import { buildOpenTypePresentation } from "../lib/opentype";
import type { FontEntry, OpenTypeFeatureState, ScaleSlot } from "../types";

interface ScalePreviewProps {
  font: FontEntry;
  slots: ScaleSlot[];
  openType: OpenTypeFeatureState;
  overrideItalic?: boolean;
  compact?: boolean;
}

function pickSampleWeights(weights: number[], maxCount: number): number[] {
  if (weights.length <= maxCount) return weights;
  const picked = new Set<number>([weights[0], weights[weights.length - 1]]);
  if (weights.includes(400)) picked.add(400);
  if (weights.includes(700)) picked.add(700);
  for (let i = 0; i < weights.length && picked.size < maxCount; i++) {
    const idx = Math.round((i * (weights.length - 1)) / (maxCount - 1));
    picked.add(weights[idx]);
  }
  return Array.from(picked).toSorted((a, b) => a - b);
}

interface ScaleSlotSpecimenProps {
  font: FontEntry;
  slot: ScaleSlot;
  openType: OpenTypeFeatureState;
  overrideItalic?: boolean;
  compact?: boolean;
  /** The style's label row; the by-style layout prints it once per section instead. */
  showLabel?: boolean;
}

/** One text style set in one font: the unit both comparison layouts are built from. */
export function ScaleSlotSpecimen({
  font,
  slot,
  openType,
  overrideItalic,
  compact = false,
  showLabel = true,
}: ScaleSlotSpecimenProps): JSX.Element {
  const openTypeCss = buildOpenTypePresentation(openType);
  const canItalic = font.styles.includes("italic");
  const useItalic = (overrideItalic ?? slot.italic) && canItalic;
  const base = {
    fontFamily: `"${font.cssFamily}", system-ui, sans-serif`,
    fontSize: `${slot.sizePx}px`,
    lineHeight: String(slot.lineHeight),
    letterSpacing: `${slot.letterSpacingEm}em`,
    fontStyle: useItalic ? "italic" : "normal",
    ...openTypeCss.style,
  };

  if (slot.kind === "ramp") {
    const displayWeights = compact
      ? pickSampleWeights(font.weights, 6)
      : font.weights;
    return (
      <div className="scale-slot scale-slot--ramp">
        <div className="scale-slot__meta">
          {showLabel && <span>{slot.label}</span>}
          <span className="tabular">
            {slot.sizePx}px · {font.weights.length}{" "}
            {font.weights.length === 1 ? "weight" : "weights"}
          </span>
        </div>
        <div className="weight-ramp-list">
          {displayWeights.map((w) => (
            <div className="weight-ramp-row" key={w}>
              <span className="weight-ramp-row__num tabular">{w}</span>
              <span
                className="weight-ramp-row__text"
                style={{ ...base, fontWeight: w }}
              >
                {slot.text}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const actualWeight = pickClosestWeight(font.weights, slot.weight);
  const snapped = actualWeight !== slot.weight;
  return (
    <div className={`scale-slot scale-slot--${slot.kind}`}>
      <div className="scale-slot__meta">
        {showLabel && <span>{slot.label}</span>}
        <span className="tabular">
          {slot.sizePx}px ·{" "}
          {snapped ? `${slot.weight}→${actualWeight}` : actualWeight} · lh{" "}
          {slot.lineHeight}
        </span>
      </div>
      <p
        className={`scale-slot__text scale-slot__text--${slot.kind}`}
        style={{ ...base, fontWeight: actualWeight }}
      >
        {slot.text}
      </p>
    </div>
  );
}

export function ScalePreview({
  font,
  slots,
  openType,
  overrideItalic,
  compact = false,
}: ScalePreviewProps): JSX.Element {
  return (
    <div className="scale-preview">
      {slots.map((slot) => (
        <ScaleSlotSpecimen
          key={slot.id}
          font={font}
          slot={slot}
          openType={openType}
          overrideItalic={overrideItalic}
          compact={compact}
        />
      ))}
    </div>
  );
}
