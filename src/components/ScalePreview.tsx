import type { CSSProperties, JSX } from "preact";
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
  return Array.from(picked).sort((a, b) => a - b);
}

export function ScalePreview({
  font,
  slots,
  openType,
  overrideItalic,
  compact = false,
}: ScalePreviewProps): JSX.Element {
  const openTypeCss = buildOpenTypePresentation(openType);
  const canItalic = font.styles.includes("italic");
  const displayWeights = compact
    ? pickSampleWeights(font.weights, 6)
    : font.weights;

  return (
    <div className="scale-preview">
      {slots.map((slot) => {
        const useItalic = (overrideItalic ?? slot.italic) && canItalic;

        if (slot.kind === "ramp") {
          return (
            <div className="scale-slot scale-slot--ramp" key={slot.id}>
              <div className="scale-slot__meta">
                <span>{slot.label}</span>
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
                      style={{
                        fontFamily: `"${font.cssFamily}", system-ui, sans-serif`,
                        fontSize: `${slot.sizePx}px`,
                        lineHeight: String(slot.lineHeight),
                        letterSpacing: `${slot.letterSpacingEm}em`,
                        fontWeight: w,
                        fontStyle: useItalic ? "italic" : "normal",
                        ...(openTypeCss.style as CSSProperties),
                      }}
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
          <div className={`scale-slot scale-slot--${slot.kind}`} key={slot.id}>
            <div className="scale-slot__meta">
              <span>{slot.label}</span>
              <span className="tabular">
                {slot.sizePx}px ·{" "}
                {snapped ? `${slot.weight}→${actualWeight}` : actualWeight} · lh{" "}
                {slot.lineHeight}
              </span>
            </div>
            <p
              className={`scale-slot__text scale-slot__text--${slot.kind}`}
              style={{
                fontFamily: `"${font.cssFamily}", system-ui, sans-serif`,
                fontSize: `${slot.sizePx}px`,
                lineHeight: String(slot.lineHeight),
                letterSpacing: `${slot.letterSpacingEm}em`,
                fontWeight: actualWeight,
                fontStyle: useItalic ? "italic" : "normal",
                ...(openTypeCss.style as CSSProperties),
              }}
            >
              {slot.text}
            </p>
          </div>
        );
      })}
    </div>
  );
}
